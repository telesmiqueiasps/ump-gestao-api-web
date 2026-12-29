import datetime
import json
import re
import uuid as _uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.dependencies import require_federation
from app.models.user import User
from app.models.federation import Federation
from app.models.local_ump import LocalUmp
from app.models.board import BoardMember
from app.models.member import Member
from app.models.calendar_event import CalendarEvent
from app.services.storage import upload_file, delete_file, resize_image_max_size

router = APIRouter()

ROLE_ORDER = [
    "presidente",
    "vice_presidente",
    "secretario_executivo",
    "1_secretario",
    "2_secretario",
    "tesoureiro",
    "secretario_presbiterial",
    "conselheiro",
]

ROLE_LABELS = {
    "presidente": "Presidente",
    "vice_presidente": "Vice-Presidente",
    "secretario_executivo": "Secretário(a) Executivo(a)",
    "1_secretario": "1º Secretário(a)",
    "2_secretario": "2º Secretário(a)",
    "tesoureiro": "Tesoureiro(a)",
    "secretario_presbiterial": "Secretário(a) Presbiterial",
    "conselheiro": "Conselheiro(a)",
}


def _role_sort_key(b: BoardMember):
    rv = b.role.value if hasattr(b.role, "value") else str(b.role)
    return (ROLE_ORDER.index(rv) if rv in ROLE_ORDER else 99, (b.member_name or "").lower())


def _dedupe_presbytery(value: Optional[str]) -> str:
    raw = (value or "").strip()
    if not raw:
        return ""
    return re.sub(r"(?i)\b(presbit[ée]rio)(?:\s+\1)+\b", r"\1", raw)


def _slugify(name: str) -> str:
    import unicodedata
    normalized = unicodedata.normalize("NFKD", name or "federacao")
    ascii_str = normalized.encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_str.lower()).strip("-")
    return s[:60] or "federacao"


def _unique_slug(db: Session, base_slug: str, exclude_fed_id: Optional[str] = None) -> str:
    candidate = base_slug
    counter = 2
    while True:
        if exclude_fed_id:
            row = db.execute(
                text("SELECT 1 FROM federation_site_settings WHERE slug = :slug AND federation_id != :fid"),
                {"slug": candidate, "fid": exclude_fed_id},
            ).fetchone()
        else:
            row = db.execute(
                text("SELECT 1 FROM federation_site_settings WHERE slug = :slug"),
                {"slug": candidate},
            ).fetchone()
        if not row:
            return candidate
        candidate = f"{base_slug[:55]}-{counter}"
        counter += 1


def _get_or_create_site_row(db: Session, fed: Federation) -> dict:
    row = db.execute(
        text(
            "SELECT federation_id, slug, is_published, hero_title, hero_subtitle, history_text, "
            "instagram_url, contact_email, contact_whatsapp, gallery_photos, display_board_year, updated_at "
            "FROM federation_site_settings WHERE federation_id = :fid"
        ),
        {"fid": str(fed.id)},
    ).mappings().first()

    if not row:
        default_slug = _unique_slug(db, _slugify(fed.name))
        default_sub = (
            _dedupe_presbytery(f"Presbitério {fed.presbytery_name}")
            if fed.presbytery_name
            else "União de Mocidade Presbiteriana"
        )
        db.execute(
            text(
                "INSERT INTO federation_site_settings "
                "(federation_id, slug, is_published, hero_title, hero_subtitle, history_text, gallery_photos, display_board_year, updated_at) "
                "VALUES (:fid, :slug, TRUE, :title, :sub, '', '[]'::jsonb, NULL, NOW()) "
                "ON CONFLICT (federation_id) DO NOTHING"
            ),
            {
                "fid": str(fed.id),
                "slug": default_slug,
                "title": fed.name,
                "sub": default_sub,
            },
        )
        db.commit()
        row = db.execute(
            text(
                "SELECT federation_id, slug, is_published, hero_title, hero_subtitle, history_text, "
                "instagram_url, contact_email, contact_whatsapp, gallery_photos, display_board_year, updated_at "
                "FROM federation_site_settings WHERE federation_id = :fid"
            ),
            {"fid": str(fed.id)},
        ).mappings().first()

    photos = row["gallery_photos"] if row and row["gallery_photos"] else []
    if isinstance(photos, str):
        try:
            photos = json.loads(photos)
        except Exception:
            photos = []

    return {
        "federation_id": str(row["federation_id"]),
        "slug": row["slug"],
        "is_published": bool(row["is_published"]),
        "hero_title": row["hero_title"] or fed.name,
        "hero_subtitle": _dedupe_presbytery(row["hero_subtitle"] or ""),
        "history_text": row["history_text"] or "",
        "instagram_url": row["instagram_url"] or "",
        "contact_email": row["contact_email"] or "",
        "contact_whatsapp": row["contact_whatsapp"] or "",
        "gallery_photos": photos,
        "display_board_year": row["display_board_year"],
        "updated_at": row["updated_at"].isoformat() if row["updated_at"] else None,
    }


def _available_board_years(db: Session, fed: Federation) -> list[int]:
    current_year = datetime.date.today().year
    years = {current_year, current_year + 1}
    rows = (
        db.query(BoardMember.fiscal_year)
        .filter(BoardMember.organization_id == fed.id, BoardMember.is_active == True)
        .distinct()
        .all()
    )
    for r in rows:
        if r[0]:
            years.add(int(r[0]))
    return sorted(years, reverse=True)


class SiteConfigUpdate(BaseModel):
    slug: Optional[str] = None
    is_published: Optional[bool] = None
    hero_title: Optional[str] = None
    hero_subtitle: Optional[str] = None
    history_text: Optional[str] = None
    instagram_url: Optional[str] = None
    contact_email: Optional[str] = None
    contact_whatsapp: Optional[str] = None
    display_board_year: Optional[int] = None


# ── ROTAS AUTENTICADAS (GESTÃO PELA FEDERAÇÃO) ────────────────

@router.get("/config")
def get_site_config(
    current_user: User = Depends(require_federation),
    db: Session = Depends(get_db),
):
    fed = db.query(Federation).filter(Federation.id == current_user.organization_id).first()
    if not fed:
        raise HTTPException(status_code=404, detail="Federação não encontrada")
    cfg = _get_or_create_site_row(db, fed)
    cfg["available_board_years"] = _available_board_years(db, fed)
    return cfg


@router.put("/config")
def update_site_config(
    payload: SiteConfigUpdate,
    current_user: User = Depends(require_federation),
    db: Session = Depends(get_db),
):
    fed = db.query(Federation).filter(Federation.id == current_user.organization_id).first()
    if not fed:
        raise HTTPException(status_code=404, detail="Federação não encontrada")

    current = _get_or_create_site_row(db, fed)
    next_slug = _slugify(payload.slug) if payload.slug is not None else current["slug"]

    # Verifica conflito de slug com outra federação
    conflict = db.execute(
        text("SELECT federation_id FROM federation_site_settings WHERE slug = :slug AND federation_id != :fid"),
        {"slug": next_slug, "fid": str(fed.id)},
    ).fetchone()
    if conflict:
        raise HTTPException(status_code=400, detail="Este endereço (slug) já está em uso por outra federação.")

    if "display_board_year" in payload.model_fields_set:
        next_board_year = payload.display_board_year
    else:
        next_board_year = current["display_board_year"]

    db.execute(
        text(
            "UPDATE federation_site_settings SET "
            "slug = :slug, is_published = :pub, hero_title = :title, hero_subtitle = :sub, "
            "history_text = :hist, instagram_url = :ig, contact_email = :email, "
            "contact_whatsapp = :wpp, display_board_year = :dby, updated_at = NOW() "
            "WHERE federation_id = :fid"
        ),
        {
            "fid": str(fed.id),
            "slug": next_slug,
            "pub": current["is_published"] if payload.is_published is None else payload.is_published,
            "title": current["hero_title"] if payload.hero_title is None else payload.hero_title,
            "sub": current["hero_subtitle"] if payload.hero_subtitle is None else payload.hero_subtitle,
            "hist": current["history_text"] if payload.history_text is None else payload.history_text,
            "ig": current["instagram_url"] if payload.instagram_url is None else payload.instagram_url,
            "email": current["contact_email"] if payload.contact_email is None else payload.contact_email,
            "wpp": current["contact_whatsapp"] if payload.contact_whatsapp is None else payload.contact_whatsapp,
            "dby": next_board_year,
        },
    )
    db.commit()
    cfg = _get_or_create_site_row(db, fed)
    cfg["available_board_years"] = _available_board_years(db, fed)
    return cfg


@router.post("/gallery", status_code=status.HTTP_201_CREATED)
async def upload_site_photo(
    caption: Optional[str] = Form(None),
    file: UploadFile = File(...),
    current_user: User = Depends(require_federation),
    db: Session = Depends(get_db),
):
    fed = db.query(Federation).filter(Federation.id == current_user.organization_id).first()
    if not fed:
        raise HTTPException(status_code=404, detail="Federação não encontrada")

    cfg = _get_or_create_site_row(db, fed)
    photos = list(cfg["gallery_photos"])
    if len(photos) >= 12:
        raise HTTPException(status_code=400, detail="Limite máximo de 12 fotos na galeria atingido.")

    allowed = ["image/png", "image/jpeg", "image/webp"]
    if file.content_type not in allowed:
        raise HTTPException(status_code=400, detail="Formato inválido. Use PNG, JPG ou WEBP.")

    contents = await file.read()
    if len(contents) > 12 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Arquivo muito grande. Máximo 12MB.")

    resized = resize_image_max_size(contents, max_size=1400)
    photo_id = _uuid.uuid4().hex[:12]
    key = f"site/{fed.id}/gallery/{photo_id}.jpg"
    url = upload_file(resized, key, "image/jpeg")

    photos.append({
        "id": photo_id,
        "url": url,
        "key": key,
        "caption": (caption or "").strip(),
    })

    db.execute(
        text(
            "UPDATE federation_site_settings SET gallery_photos = CAST(:photos AS jsonb), updated_at = NOW() "
            "WHERE federation_id = :fid"
        ),
        {"fid": str(fed.id), "photos": json.dumps(photos)},
    )
    db.commit()
    return _get_or_create_site_row(db, fed)


@router.delete("/gallery/{photo_id}")
def delete_site_photo(
    photo_id: str,
    current_user: User = Depends(require_federation),
    db: Session = Depends(get_db),
):
    fed = db.query(Federation).filter(Federation.id == current_user.organization_id).first()
    if not fed:
        raise HTTPException(status_code=404, detail="Federação não encontrada")

    cfg = _get_or_create_site_row(db, fed)
    photos = list(cfg["gallery_photos"])
    target = next((p for p in photos if p.get("id") == photo_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Foto não encontrada")

    if target.get("key"):
        try:
            delete_file(target["key"])
        except Exception:
            pass

    next_photos = [p for p in photos if p.get("id") != photo_id]
    db.execute(
        text(
            "UPDATE federation_site_settings SET gallery_photos = CAST(:photos AS jsonb), updated_at = NOW() "
            "WHERE federation_id = :fid"
        ),
        {"fid": str(fed.id), "photos": json.dumps(next_photos)},
    )
    db.commit()
    return _get_or_create_site_row(db, fed)


# ── ROTA PÚBLICA (CONSUMIDA PELO SITE NA NETLIFY) ─────────────

def _build_public_site_payload(db: Session, fed: Federation, cfg: dict) -> dict:
    configured_year = cfg.get("display_board_year")
    year = int(configured_year) if configured_year else datetime.date.today().year

    # Diretoria da Federação (ano configurado ou ano atual; fallback só no modo automático)
    fed_board = db.query(BoardMember).filter(
        BoardMember.organization_id == fed.id,
        BoardMember.fiscal_year == year,
        BoardMember.is_active == True,
    ).all()
    board_year = year
    if not fed_board and not configured_year:
        latest = db.query(BoardMember.fiscal_year).filter(
            BoardMember.organization_id == fed.id,
            BoardMember.is_active == True,
        ).order_by(BoardMember.fiscal_year.desc()).first()
        if latest:
            board_year = latest[0]
            fed_board = db.query(BoardMember).filter(
                BoardMember.organization_id == fed.id,
                BoardMember.fiscal_year == board_year,
                BoardMember.is_active == True,
            ).all()

    fed_board_out = [
        {
            "id": str(b.id),
            "member_name": b.member_name,
            "role": b.role.value if hasattr(b.role, "value") else str(b.role),
            "role_label": ROLE_LABELS.get(b.role.value if hasattr(b.role, "value") else str(b.role), str(b.role)),
            "avatar_url": b.avatar_url,
        }
        for b in sorted(fed_board, key=_role_sort_key)
    ]

    # UMPs Locais ativas
    locals_ = db.query(LocalUmp).filter(
        LocalUmp.federation_id == fed.id,
        LocalUmp.id != fed.id,
        LocalUmp.is_active == True,
        ~LocalUmp.name.ilike("%eleiç%"),
        ~LocalUmp.name.ilike("%eleic%"),
    ).order_by(LocalUmp.name.asc()).all()

    local_ids = [l.id for l in locals_]
    local_boards_map: dict = {}
    total_members = 0
    if local_ids:
        all_local_boards = db.query(BoardMember).filter(
            BoardMember.organization_id.in_(local_ids),
            BoardMember.fiscal_year == year,
            BoardMember.is_active == True,
        ).all()
        for b in all_local_boards:
            local_boards_map.setdefault(b.organization_id, []).append(b)
        total_members = (
            db.query(Member)
            .filter(
                Member.local_ump_id.in_(local_ids),
                Member.is_active == True,
            )
            .count()
        )

    # Próximos encontros do calendário da federação (a partir de hoje)
    today_start = datetime.datetime.combine(datetime.date.today(), datetime.time.min)
    upcoming_rows = (
        db.query(CalendarEvent)
        .filter(
            CalendarEvent.federation_id == fed.id,
            CalendarEvent.start_date >= today_start,
        )
        .order_by(CalendarEvent.start_date.asc())
        .limit(3)
        .all()
    )
    upcoming_events_out = []
    for ev in upcoming_rows:
        ev_city = (ev.location or "").strip()
        if not ev_city and ev.local_ump:
            ev_city = (ev.local_ump.cidade or ev.local_ump.name or "").strip()
        upcoming_events_out.append({
            "id": str(ev.id),
            "title": ev.title,
            "start_date": ev.start_date.isoformat() if ev.start_date else "",
            "city": ev_city or None,
        })

    locals_out = []
    for l in locals_:
        l_board = sorted(local_boards_map.get(l.id, []), key=_role_sort_key)
        locals_out.append({
            "id": str(l.id),
            "name": l.name,
            "church_name": l.church_name,
            "pastor_name": l.pastor_name,
            "organization_date": l.organization_date.isoformat() if l.organization_date else None,
            "logo_url": l.logo_url,
            "logradouro": l.logradouro,
            "numero": l.numero,
            "bairro": l.bairro,
            "cidade": l.cidade,
            "estado": l.estado,
            "latitude": l.latitude,
            "longitude": l.longitude,
            "board": [
                {
                    "id": str(b.id),
                    "member_name": b.member_name,
                    "role": b.role.value if hasattr(b.role, "value") else str(b.role),
                    "role_label": ROLE_LABELS.get(b.role.value if hasattr(b.role, "value") else str(b.role), str(b.role)),
                }
                for b in l_board
            ],
        })

    return {
        "fiscal_year": year,
        "board_year": board_year,
        "total_members": total_members,
        "upcoming_events": upcoming_events_out,
        "federation": {
            "id": str(fed.id),
            "name": fed.name,
            "presbytery_name": _dedupe_presbytery(fed.presbytery_name) or None,
            "synodal_name": fed.synodal_name,
            "address": fed.address,
            "logo_url": fed.logo_url,
            "theme_color": getattr(fed, "theme_color", "#101C4E") or "#101C4E",
            "society_type": getattr(fed, "society_type", "UMP") or "UMP",
        },
        "site": cfg,
        "board": fed_board_out,
        "local_umps": locals_out,
    }


def _get_admin_fed_id() -> Optional[str]:
    from app.core.config import get_settings
    admin_id = get_settings().admin_federation_id
    return str(admin_id).strip() if admin_id else None


@router.get("/public/directory")
def list_public_sites_directory(db: Session = Depends(get_db)):
    """Lista todas as federações com site público ativo (nunca expõe a federação admin)."""
    admin_fed_id = _get_admin_fed_id()
    rows = db.execute(
        text(
            "SELECT s.federation_id, s.slug, s.hero_title, s.hero_subtitle "
            "FROM federation_site_settings s "
            "WHERE s.is_published = TRUE "
            "ORDER BY s.slug ASC"
        )
    ).mappings().all()

    settings_by_fed = {str(r["federation_id"]): r for r in rows}
    if not settings_by_fed:
        return {"sites": []}

    feds = (
        db.query(Federation)
        .filter(Federation.is_active == True)
        .order_by(Federation.name.asc())
        .all()
    )

    sites_out = []
    for fed in feds:
        fid = str(fed.id)
        if admin_fed_id and fid == admin_fed_id:
            continue
        cfg = settings_by_fed.get(fid)
        if not cfg:
            continue
        sites_out.append({
            "id": fid,
            "name": fed.name,
            "society_type": getattr(fed, "society_type", "UMP") or "UMP",
            "presbytery_name": _dedupe_presbytery(fed.presbytery_name) or None,
            "logo_url": fed.logo_url,
            "slug": cfg["slug"],
            "hero_title": cfg["hero_title"] or fed.name,
            "hero_subtitle": _dedupe_presbytery(cfg["hero_subtitle"] or ""),
        })

    return {"sites": sites_out}


@router.get("/public")
def get_default_public_site(
    slug: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Retorna os dados públicos do site da federação (por slug ou primeira federação publicada não-admin)."""
    admin_fed_id = _get_admin_fed_id()
    fed = None

    if slug:
        row = db.execute(
            text("SELECT federation_id FROM federation_site_settings WHERE slug = :slug"),
            {"slug": slug.strip().lower()},
        ).fetchone()
        if row:
            candidate_id = str(row[0])
            if admin_fed_id and candidate_id == admin_fed_id:
                raise HTTPException(status_code=404, detail="Site não encontrado.")
            fed = db.query(Federation).filter(Federation.id == row[0], Federation.is_active == True).first()
    else:
        rows = db.execute(
            text(
                "SELECT federation_id FROM federation_site_settings "
                "WHERE is_published = TRUE ORDER BY updated_at DESC"
            )
        ).fetchall()
        for r in rows:
            candidate_id = str(r[0])
            if admin_fed_id and candidate_id == admin_fed_id:
                continue
            cand = db.query(Federation).filter(Federation.id == r[0], Federation.is_active == True).first()
            if cand:
                fed = cand
                break

    if not fed:
        raise HTTPException(status_code=404, detail="Federação não encontrada.")

    cfg = _get_or_create_site_row(db, fed)
    if not cfg["is_published"]:
        raise HTTPException(status_code=404, detail="Este site está em modo rascunho no momento.")

    return _build_public_site_payload(db, fed, cfg)
