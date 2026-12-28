import io
import os
import re
import datetime

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, BackgroundTasks
from fastapi.responses import StreamingResponse, Response
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from uuid import UUID

from app.db.session import get_db
from app.models.activity_report import ActivityReport, Activity, ActivityPhoto
from app.models.board import BoardMember
from app.models.activity_secretary import ActivitySecretary
from app.models.user import User
from app.core.dependencies import get_current_user
from app.services.storage import upload_file, delete_folder, delete_file, _get_client, get_presigned_url
from app.core.config import get_settings

router = APIRouter()

ROLE_LABELS = {
    'presidente':              'Presidente',
    'vice_presidente':         'Vice-presidente',
    '1_secretario':            '1º Secretário (a)',
    '2_secretario':            '2º Secretário (a)',
    'tesoureiro':              'Tesoureiro (a)',
    'secretario_executivo':    'Sec. Executivo (a)',
    'secretario_presbiterial': 'Secretário (a)',
    'conselheiro':             'Conselheiro (a)',
}

ROLE_ORDER = [
    'presidente', 'vice_presidente', 'secretario_executivo',
    '1_secretario', '2_secretario', 'tesoureiro',
    'secretario_presbiterial', 'conselheiro',
]

VALID_CUNHOS = [
    "Social",
    "Evangelístico/Missional",
    "Espiritual",
    "Recreativo",
    "Oração/Vigília"
]


def _activity_out(a: Activity) -> dict:
    photos_out = []
    for p in a.photos:
        # Usa diretamente a URL pública da CDN (Cloudflare R2) para permitir cache no navegador
        # e evitar assinatura presigned repetitiva a cada listagem
        if p.photo_url and p.photo_url.startswith(('http://', 'https://')):
            url = p.photo_url
        else:
            try:
                url = get_presigned_url(p.photo_key, expires_in=3600)
            except Exception:
                url = p.photo_url
        photos_out.append({
            "id":            str(p.id),
            "photo_url":     url,
            "photo_key":     p.photo_key,
            "display_order": p.display_order,
        })
    return {
        "id":              str(a.id),
        "organization_id": str(a.organization_id),
        "fiscal_year":     a.fiscal_year,
        "title":           a.title,
        "cunho":           a.cunho,
        "description":     a.description,
        "start_date":      a.start_date.strftime('%Y-%m-%d') if a.start_date else None,
        "end_date":        a.end_date.strftime('%Y-%m-%d') if a.end_date else None,
        "photos":          photos_out,
    }


def _report_out(r: ActivityReport) -> dict:
    return {
        "id":              str(r.id),
        "organization_id": str(r.organization_id),
        "fiscal_year":     r.fiscal_year,
        "status":          r.status,
        "section_intro":               r.section_intro,
        "section_intro_verse":         r.section_intro_verse,
        "section_raio_x_strong":       r.section_raio_x_strong,
        "section_raio_x_weak":         r.section_raio_x_weak,
        "section_raio_x_achieved":     r.section_raio_x_achieved,
        "section_raio_x_not_achieved": r.section_raio_x_not_achieved,
        "section_final_word":          r.section_final_word,
        "section_final_sign_name":     r.section_final_sign_name,
        "section_final_sign_role":     r.section_final_sign_role,
        "report_url":  r.report_url,
        "updated_at":  r.updated_at.isoformat() if r.updated_at else None,
    }


def _get_org_data(db, current_user):
    org_type = current_user.organization_type.value \
        if hasattr(current_user.organization_type, 'value') \
        else str(current_user.organization_type)

    if org_type == 'federation':
        from app.models.federation import Federation
        org_obj = db.query(Federation).filter(
            Federation.id == current_user.organization_id).first()
        return {
            "name":            org_obj.name if org_obj else '',
            "presbytery_name": org_obj.presbytery_name if org_obj else '',
            "synodal_name":    getattr(org_obj, 'synodal_name', '') or '',
            "logo_url":        org_obj.logo_url if org_obj else None,
            "theme_color":     getattr(org_obj, 'theme_color', '#1a2a6c') or '#1a2a6c',
            "organization_type": org_type,
            "society_type":    getattr(org_obj, 'society_type', 'UMP') or 'UMP',
        }
    else:
        from app.models.local_ump import LocalUmp
        org_obj = db.query(LocalUmp).filter(
            LocalUmp.id == current_user.organization_id).first()
        return {
            "name":            org_obj.name if org_obj else '',
            "presbytery_name": org_obj.presbytery_name if org_obj else '',
            "synodal_name":    '',
            "logo_url":        org_obj.logo_url if org_obj else None,
            "theme_color":     getattr(org_obj, 'theme_color', '#1a2a6c') or '#1a2a6c',
            "organization_type": org_type,
            "society_type":    getattr(org_obj, 'society_type', 'UMP') or 'UMP',
        }


def _get_board_data(db, current_user, year):
    board_list = db.query(BoardMember).filter(
        BoardMember.organization_id == current_user.organization_id,
        BoardMember.fiscal_year == year,
        BoardMember.is_active == True,
    ).all()

    def _order(b):
        rv = b.role.value if hasattr(b.role, 'value') else str(b.role)
        return ROLE_ORDER.index(rv) if rv in ROLE_ORDER else 99

    result = []
    for b in sorted(board_list, key=_order):
        rv = b.role.value if hasattr(b.role, 'value') else str(b.role)
        result.append({
            "role_label":  ROLE_LABELS.get(rv, rv),
            "member_name": b.member_name,
            "contact":     b.contact or '',
        })
    return result


def _get_act_secs_data(db, current_user, year):
    secs = db.query(ActivitySecretary).filter(
        ActivitySecretary.organization_id == current_user.organization_id,
        ActivitySecretary.fiscal_year == year,
        ActivitySecretary.is_active == True,
    ).order_by(ActivitySecretary.activity_name).all()
    return [
        {"activity_name": s.activity_name, "member_name": s.member_name, "contact": s.contact or ''}
        for s in secs
    ]


def _get_logos(org_data, b2_client=None):
    settings_obj = get_settings()
    bucket = settings_obj.b2_bucket_name
    b2 = b2_client if b2_client is not None else _get_client()

    logo_bytes = None
    if org_data.get('logo_url'):
        match = re.search(r'(?:/file/[^/]+/|/)(activities/.+|receipts/.+|logos/.+|reports/.+|pix-qr/.+|signatures/.+)$', org_data['logo_url'])
        if match:
            try:
                resp = b2.get_object(Bucket=bucket, Key=match.group(1))
                logo_bytes = resp['Body'].read()
                # Redimensiona defensivamente para no máximo 500x500 pixels
                try:
                    from PIL import Image as PILImage
                    with PILImage.open(io.BytesIO(logo_bytes)) as pil_img:
                        pil_img.thumbnail((500, 500), PILImage.LANCZOS)
                        out_io = io.BytesIO()
                        fmt = pil_img.format if pil_img.format else 'PNG'
                        pil_img.save(out_io, format=fmt)
                        logo_bytes = out_io.getvalue()
                except Exception:
                    pass
            except Exception:
                pass

    ipb_logo_bytes = None
    try:
        ipb_path = os.path.join(os.path.dirname(__file__), '..', 'assets', 'ipb_logo.png')
        if os.path.exists(ipb_path):
            with open(ipb_path, 'rb') as f:
                ipb_logo_bytes = f.read()
                try:
                    from PIL import Image as PILImage
                    with PILImage.open(io.BytesIO(ipb_logo_bytes)) as pil_img:
                        pil_img.thumbnail((500, 500), PILImage.LANCZOS)
                        out_io = io.BytesIO()
                        pil_img.save(out_io, format='PNG')
                        ipb_logo_bytes = out_io.getvalue()
                except Exception:
                    pass
    except Exception:
        pass

    return logo_bytes, ipb_logo_bytes


def _build_activities_data(activities, with_photos=True):
    result = []
    for act in activities:
        photo_urls = []
        if with_photos:
            for p in act.photos:
                if p.photo_url and p.photo_url.startswith(('http://', 'https://')):
                    photo_urls.append(p.photo_url)
                elif p.photo_key:
                    try:
                        photo_urls.append(get_presigned_url(p.photo_key, expires_in=3600))
                    except Exception:
                        pass
        result.append({
            "id":          str(act.id),
            "title":       act.title,
            "description": act.description or '',
            "start_date":  act.start_date.strftime('%Y-%m-%d'),
            "end_date":    act.end_date.strftime('%Y-%m-%d') if act.end_date else None,
            "photo_keys":  [p.photo_key for p in act.photos] if with_photos else [],
            "photo_urls":  photo_urls,
        })
    return result


# ── Relatório (único por ano) ─────────────────────────────────

class ReportUpdate(BaseModel):
    section_intro:               Optional[str] = None
    section_intro_verse:         Optional[str] = None
    section_raio_x_strong:       Optional[str] = None
    section_raio_x_weak:         Optional[str] = None
    section_raio_x_achieved:     Optional[str] = None
    section_raio_x_not_achieved: Optional[str] = None
    section_final_word:          Optional[str] = None
    section_final_sign_name:     Optional[str] = None
    section_final_sign_role:     Optional[str] = None
    status:                      Optional[str] = None


@router.get("/report/{year}")
def get_or_create_report(
    year: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.query(ActivityReport).filter(
        ActivityReport.organization_id == current_user.organization_id,
        ActivityReport.fiscal_year == year,
    ).first()

    if not report:
        report = ActivityReport(
            organization_id = current_user.organization_id,
            fiscal_year     = year,
            status          = 'draft',
            created_by      = current_user.id,
        )
        db.add(report)
        db.commit()
        db.refresh(report)

    return _report_out(report)


@router.put("/report/{year}")
def update_report(
    year: int,
    payload: ReportUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.query(ActivityReport).filter(
        ActivityReport.organization_id == current_user.organization_id,
        ActivityReport.fiscal_year == year,
    ).first()
    if not report:
        raise HTTPException(status_code=404, detail="Relatório não encontrado")

    if report.status == 'published':
        raise HTTPException(
            status_code=400,
            detail="Relatório publicado não pode ser alterado. Gere uma nova versão.",
        )

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(report, field, value)
    db.commit()
    db.refresh(report)
    return _report_out(report)


# ── Atividades ────────────────────────────────────────────────

class ActivityCreate(BaseModel):
    title:       str
    cunho:       Optional[str] = None
    description: Optional[str] = None
    start_date:  str
    end_date:    Optional[str] = None
    fiscal_year: Optional[int] = None


class ActivityUpdate(BaseModel):
    title:       Optional[str] = None
    cunho:       Optional[str] = None
    description: Optional[str] = None
    start_date:  Optional[str] = None
    end_date:    Optional[str] = None


@router.get("/activities/{year}")
def list_activities(
    year: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    acts = db.query(Activity).filter(
        Activity.organization_id == current_user.organization_id,
        Activity.fiscal_year == year,
    ).order_by(Activity.start_date).all()
    return [_activity_out(a) for a in acts]


@router.post("/activities", status_code=status.HTTP_201_CREATED)
def create_activity(
    payload: ActivityCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.cunho and payload.cunho not in VALID_CUNHOS:
        raise HTTPException(status_code=400, detail=f"Cunho inválido. Opções permitidas: {', '.join(VALID_CUNHOS)}")

    year = payload.fiscal_year or datetime.date.today().year
    act = Activity(
        organization_id = current_user.organization_id,
        fiscal_year     = year,
        title           = payload.title,
        cunho           = payload.cunho or None,
        description     = payload.description,
        start_date      = datetime.date.fromisoformat(payload.start_date),
        end_date        = datetime.date.fromisoformat(payload.end_date) if payload.end_date else None,
    )
    db.add(act)
    db.commit()
    db.refresh(act)
    return _activity_out(act)


@router.put("/activities/{activity_id}")
def update_activity(
    activity_id: UUID,
    payload: ActivityUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    act = db.query(Activity).filter(
        Activity.id == activity_id,
        Activity.organization_id == current_user.organization_id,
    ).first()
    if not act:
        raise HTTPException(status_code=404, detail="Atividade não encontrada")

    if payload.cunho is not None:
        if payload.cunho != "" and payload.cunho not in VALID_CUNHOS:
            raise HTTPException(status_code=400, detail=f"Cunho inválido. Opções permitidas: {', '.join(VALID_CUNHOS)}")
        act.cunho = payload.cunho if payload.cunho != "" else None
    if payload.title is not None:
        act.title = payload.title
    if payload.description is not None:
        act.description = payload.description
    if payload.start_date:
        act.start_date = datetime.date.fromisoformat(payload.start_date)
    if payload.end_date is not None:
        act.end_date = datetime.date.fromisoformat(payload.end_date) if payload.end_date else None

    db.commit()
    db.refresh(act)
    return _activity_out(act)


@router.delete("/activities/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_activity(
    activity_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    act = db.query(Activity).filter(
        Activity.id == activity_id,
        Activity.organization_id == current_user.organization_id,
    ).first()
    if not act:
        raise HTTPException(status_code=404, detail="Atividade não encontrada")

    try:
        folder = f"activities/{current_user.organization_id}/{activity_id}/"
        delete_folder(folder)
    except Exception:
        pass

    db.delete(act)
    db.commit()


# ── Fotos das atividades ──────────────────────────────────────

@router.post("/activities/{activity_id}/photos", status_code=status.HTTP_201_CREATED)
async def upload_activity_photo(
    activity_id: UUID,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    act = db.query(Activity).filter(
        Activity.id == activity_id,
        Activity.organization_id == current_user.organization_id,
    ).first()
    if not act:
        raise HTTPException(status_code=404, detail="Atividade não encontrada")

    if len(act.photos) >= 4:
        raise HTTPException(status_code=400, detail="Máximo de 4 fotos por atividade")

    allowed = ["image/png", "image/jpeg", "image/webp"]
    if file.content_type not in allowed:
        raise HTTPException(status_code=400, detail="Formato inválido. Use PNG, JPG ou WEBP.")

    contents = await file.read()
    if len(contents) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Arquivo muito grande. Máx 15MB.")

    from app.services.storage import resize_image_max_size
    contents = resize_image_max_size(contents, max_size=1200)

    order = len(act.photos)
    safe_name = re.sub(r'[^a-zA-Z0-9._-]', '_', file.filename or 'photo')
    key = f"activities/{current_user.organization_id}/{activity_id}/{order}_{safe_name}"
    url = upload_file(contents, key, file.content_type)

    photo = ActivityPhoto(
        activity_id     = activity_id,
        organization_id = current_user.organization_id,
        photo_url       = url,
        photo_key       = key,
        display_order   = order,
    )
    db.add(photo)
    db.commit()
    db.refresh(photo)

    return {
        "id":            str(photo.id),
        "photo_url":     photo.photo_url,
        "photo_key":     photo.photo_key,
        "display_order": photo.display_order,
    }


@router.delete("/activities/{activity_id}/photos/{photo_id}",
               status_code=status.HTTP_204_NO_CONTENT)
def delete_activity_photo(
    activity_id: UUID,
    photo_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    photo = db.query(ActivityPhoto).filter(
        ActivityPhoto.id == photo_id,
        ActivityPhoto.activity_id == activity_id,
        ActivityPhoto.organization_id == current_user.organization_id,
    ).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto não encontrada")

    try:
        delete_file(photo.photo_key)
    except Exception:
        pass

    db.delete(photo)
    db.commit()


@router.get("/activities/{activity_id}/photos/{photo_id}/url")
def get_activity_photo_url(
    activity_id: UUID,
    photo_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    photo = db.query(ActivityPhoto).filter(
        ActivityPhoto.id == photo_id,
        ActivityPhoto.activity_id == activity_id,
        ActivityPhoto.organization_id == current_user.organization_id,
    ).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto não encontrada")

    if photo.photo_url and photo.photo_url.startswith(('http://', 'https://')):
        return {"url": photo.photo_url}
    url = get_presigned_url(photo.photo_key, expires_in=3600)
    return {"url": url}


import logging
logger = logging.getLogger("uvicorn.error")

class MockUser:
    def __init__(self, org_id, org_type):
        self.organization_id = org_id
        self.organization_type = org_type


def generate_and_publish_report_task(organization_id, org_type, year: int, report_id):
    from app.db.session import SessionLocal
    db = SessionLocal()
    try:
        report = db.query(ActivityReport).filter(ActivityReport.id == report_id).first()
        if not report:
            logger.error(f"Relatório {report_id} não encontrado na task de background")
            return

        mock_user = MockUser(organization_id, org_type)

        activities = db.query(Activity).filter(
            Activity.organization_id == organization_id,
            Activity.fiscal_year == year,
        ).order_by(Activity.start_date).all()

        b2_client = _get_client()
        org_data      = _get_org_data(db, mock_user)
        board_data    = _get_board_data(db, mock_user, year)
        act_secs_data = _get_act_secs_data(db, mock_user, year)
        logo_bytes, ipb_logo_bytes = _get_logos(org_data, b2_client=b2_client)
        activities_data = _build_activities_data(activities, with_photos=True)

        from app.services.pdf_generator import generate_activity_report
        pdf_bytes = generate_activity_report(
            org_data       = org_data,
            fiscal_year    = year,
            board_data     = board_data,
            act_secs_data  = act_secs_data,
            activities     = activities_data,
            report         = {
                "section_intro":              report.section_intro or '',
                "section_intro_verse":        report.section_intro_verse or '',
                "section_raio_x_strong":      report.section_raio_x_strong or '',
                "section_raio_x_weak":        report.section_raio_x_weak or '',
                "section_raio_x_achieved":    report.section_raio_x_achieved or '',
                "section_raio_x_not_achieved":report.section_raio_x_not_achieved or '',
                "section_final_word":         report.section_final_word or '',
                "section_final_sign_name":    report.section_final_sign_name or '',
                "section_final_sign_role":    report.section_final_sign_role or '',
            },
            logo_bytes     = logo_bytes,
            ipb_logo_bytes = ipb_logo_bytes,
            b2_client      = b2_client,
        )

        key = f"activity-reports/{organization_id}/{year}/relatorio_atividades_{year}.pdf"
        url = upload_file(pdf_bytes, key, 'application/pdf')

        # Mantém as fotos originais no Cloudflare R2 para que os links clicáveis no PDF
        # e as miniaturas na tela continuem acessíveis permanentemente sem reprocessamento.
        report.report_url = url
        report.status = 'published'
        db.commit()
        logger.info(f"Relatório de atividades de {year} publicado com sucesso em background para org {organization_id}")
    except Exception as e:
        logger.error(f"Erro na geração de relatório em background para {organization_id} ({year}): {e}")
        try:
            db.rollback()
            report = db.query(ActivityReport).filter(ActivityReport.id == report_id).first()
            if report:
                report.status = 'failed'
                db.commit()
        except Exception as ex:
            logger.error(f"Erro ao salvar status de falha no relatório: {ex}")
    finally:
        db.close()


@router.post("/report/{year}/publish")
def publish_report(
    year: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.query(ActivityReport).filter(
        ActivityReport.organization_id == current_user.organization_id,
        ActivityReport.fiscal_year == year,
    ).first()
    if not report:
        raise HTTPException(status_code=404, detail="Relatório não encontrado")

    if report.status == 'generating':
        return {"detail": "O relatório já está sendo gerado em background", "status": "generating"}

    report.status = 'generating'
    report.report_url = None
    db.commit()

    org_type_str = current_user.organization_type.value \
        if hasattr(current_user.organization_type, 'value') \
        else str(current_user.organization_type)

    background_tasks.add_task(
        generate_and_publish_report_task,
        organization_id=current_user.organization_id,
        org_type=org_type_str,
        year=year,
        report_id=report.id
    )

    return {"detail": "Geração do relatório iniciada em background", "status": "generating"}


@router.get("/report/{year}/preview-pdf")
def preview_report_pdf(
    year: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.query(ActivityReport).filter(
        ActivityReport.organization_id == current_user.organization_id,
        ActivityReport.fiscal_year == year,
    ).first()
    if not report:
        raise HTTPException(status_code=404, detail="Relatório não encontrado")

    activities = db.query(Activity).filter(
        Activity.organization_id == current_user.organization_id,
        Activity.fiscal_year == year,
    ).order_by(Activity.start_date).all()

    b2_client = _get_client()
    org_data      = _get_org_data(db, current_user)
    board_data    = _get_board_data(db, current_user, year)
    act_secs_data = _get_act_secs_data(db, current_user, year)
    logo_bytes, ipb_logo_bytes = _get_logos(org_data, b2_client=b2_client)
    activities_data = _build_activities_data(activities, with_photos=True)

    from app.services.pdf_generator import generate_activity_report
    pdf_bytes = generate_activity_report(
        org_data      = org_data,
        fiscal_year   = year,
        board_data    = board_data,
        act_secs_data = act_secs_data,
        activities    = activities_data,
        report        = {
            "section_intro":              report.section_intro or '',
            "section_intro_verse":        report.section_intro_verse or '',
            "section_raio_x_strong":      report.section_raio_x_strong or '',
            "section_raio_x_weak":        report.section_raio_x_weak or '',
            "section_raio_x_achieved":    report.section_raio_x_achieved or '',
            "section_raio_x_not_achieved":report.section_raio_x_not_achieved or '',
            "section_final_word":         report.section_final_word or '',
            "section_final_sign_name":    report.section_final_sign_name or '',
            "section_final_sign_role":    report.section_final_sign_role or '',
        },
        logo_bytes    = logo_bytes,
        ipb_logo_bytes= ipb_logo_bytes,
        b2_client     = b2_client,
    )

    filename = f"Previa_Relatorio_Atividades_{year}.pdf"
    return Response(
        content=pdf_bytes,
        media_type='application/pdf',
        headers={
            "Content-Disposition": f'inline; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        }
    )


@router.get("/report/{year}/published-url")
def get_published_url(
    year: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.query(ActivityReport).filter(
        ActivityReport.organization_id == current_user.organization_id,
        ActivityReport.fiscal_year == year,
        ActivityReport.status.in_(['published', 'publicado']),
    ).first()
    if not report or not report.report_url:
        raise HTTPException(status_code=404, detail="Relatório publicado não encontrado")

    from app.services.storage import get_presigned_url
    match = re.search(r'(?:/file/[^/]+/|/|^)(activity-reports/.+|activities/.+|receipts/.+|logos/.+|reports/.+|pix-qr/.+|signatures/.+)$', report.report_url)
    if not match:
        raise HTTPException(status_code=400, detail="URL inválida")

    url = get_presigned_url(match.group(1), expires_in=3600)
    return {"url": url}

