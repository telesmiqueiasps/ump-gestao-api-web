import datetime
from typing import Optional
from uuid import UUID
from sqlalchemy import text
from sqlalchemy.orm import Session


def get_aci_year_value(
    db: Session,
    organization_id: UUID,
    fiscal_year: int,
    fallback_org_value: Optional[float] = 0.0,
) -> float:
    """
    Retorna o valor unitário da ACI configurado especificamente para o ano fiscal.
    - Se houver registro na tabela `organization_aci_values` para (organization_id, fiscal_year), retorna-o.
    - Caso contrário, para o ano atual ou anteriores, faz fallback para o valor legado da organização
      (preservando dados já configurados em 2026 ou anteriores sem sobrescrever anos futuros).
    - Para anos futuros ainda não configurados, retorna 0.0.
    """
    try:
        row = db.execute(
            text(
                "SELECT aci_year_value FROM organization_aci_values "
                "WHERE organization_id = :org_id AND fiscal_year = :year"
            ),
            {"org_id": str(organization_id), "year": int(fiscal_year)},
        ).fetchone()
        if row is not None and row[0] is not None:
            return float(row[0])
    except Exception:
        pass

    current_year = datetime.date.today().year
    if int(fiscal_year) <= current_year:
        return float(fallback_org_value or 0.0)
    return 0.0


def set_aci_year_value(
    db: Session,
    organization_id: UUID,
    fiscal_year: int,
    aci_year_value: float,
) -> float:
    """Salva o valor unitário da ACI exclusivamente para o ano fiscal informado."""
    db.execute(
        text(
            "INSERT INTO organization_aci_values (organization_id, fiscal_year, aci_year_value, updated_at) "
            "VALUES (:org_id, :year, :val, NOW()) "
            "ON CONFLICT (organization_id, fiscal_year) "
            "DO UPDATE SET aci_year_value = EXCLUDED.aci_year_value, updated_at = NOW()"
        ),
        {
            "org_id": str(organization_id),
            "year": int(fiscal_year),
            "val": float(aci_year_value),
        },
    )
    return float(aci_year_value)
