import logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s"
)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
from app.core.config import get_settings
from app.routers import auth, federations, local_umps, users, finances, members, board, member_fees, notices, signatures, meetings, activity_reports, uph_statistics, admin, member_portal, push_notifications, elections, calendar, ump_statistics, congresses, public_site
from app.db.session import engine, Base
import app.models # Ensure all models are loaded

# Create missing database tables automatically on start
try:
    Base.metadata.create_all(bind=engine)
    from sqlalchemy import text
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS cep VARCHAR(9);"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS logradouro VARCHAR(150);"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS numero VARCHAR(20);"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS bairro VARCHAR(100);"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS cidade VARCHAR(100);"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS estado VARCHAR(2);"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS latitude FLOAT;"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS longitude FLOAT;"))
        conn.execute(text("ALTER TABLE members ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500);"))
        conn.execute(text("ALTER TABLE board_members ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500);"))
        conn.execute(text("ALTER TABLE federations ADD COLUMN IF NOT EXISTS aci_year_value NUMERIC(10, 2) DEFAULT 0;"))

        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS cep VARCHAR(9);"))
        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS logradouro VARCHAR(150);"))
        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS numero VARCHAR(20);"))
        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS bairro VARCHAR(100);"))
        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS cidade VARCHAR(100);"))
        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS estado VARCHAR(2);"))
        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS latitude FLOAT;"))
        conn.execute(text("ALTER TABLE local_umps ADD COLUMN IF NOT EXISTS longitude FLOAT;"))
        conn.execute(text("ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS cunho VARCHAR(50);"))
        conn.execute(text("ALTER TABLE activities ADD COLUMN IF NOT EXISTS cunho VARCHAR(50);"))
        conn.execute(text("ALTER TABLE ump_statistic_collectors ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'draft';"))
        conn.execute(text("ALTER TABLE ump_statistic_collectors ADD COLUMN IF NOT EXISTS report_url TEXT;"))
        conn.execute(text("ALTER TABLE ump_statistic_collectors ADD COLUMN IF NOT EXISTS published_at TIMESTAMP WITH TIME ZONE;"))
        conn.execute(text("ALTER TABLE ump_statistic_collectors ALTER COLUMN local_ump_id DROP NOT NULL;"))
        conn.execute(text("ALTER TABLE ump_statistic_collectors ADD COLUMN IF NOT EXISTS federation_id UUID;"))
        conn.execute(text("ALTER TABLE ump_statistic_collectors ADD COLUMN IF NOT EXISTS validation_code VARCHAR(64);"))
        conn.execute(text("ALTER TABLE congress_commissions ADD COLUMN IF NOT EXISTS validation_code VARCHAR(64);"))
        conn.execute(text("ALTER TABLE congress_commissions ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'em_elaboracao';"))
        conn.execute(text("ALTER TABLE congress_commissions ADD COLUMN IF NOT EXISTS approval_date DATE;"))
        conn.execute(text("ALTER TABLE congress_commissions ADD COLUMN IF NOT EXISTS final_report_url TEXT;"))
        conn.execute(text("ALTER TABLE congress_commissions ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE;"))
        conn.execute(text("ALTER TABLE congress_commissions ADD COLUMN IF NOT EXISTS approved_by UUID;"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS min_delegates INTEGER DEFAULT 1;"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS max_delegates INTEGER DEFAULT 5;"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_type VARCHAR(30) DEFAULT 'texto';"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_file_url TEXT;"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_text TEXT;"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_status VARCHAR(30) DEFAULT 'rascunho';"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_date DATE;"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_city VARCHAR(100);"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_sent_at TIMESTAMP WITH TIME ZONE;"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_president_name VARCHAR(200);"))
        conn.execute(text("ALTER TABLE congresses ADD COLUMN IF NOT EXISTS convocation_secretary_name VARCHAR(200);"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_permissions JSON;"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS is_congress_closed BOOLEAN DEFAULT FALSE;"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS congress_closed_at TIMESTAMP WITH TIME ZONE;"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS congress_cutoff_date DATE;"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS congress_report_url TEXT;"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS congress_receipts_report_url TEXT;"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS congress_validation_code VARCHAR(64);"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS congress_data_hash TEXT;"))
        conn.execute(text("ALTER TABLE financial_periods ADD COLUMN IF NOT EXISTS congress_closing_balance NUMERIC(12, 2);"))
        conn.execute(text("ALTER TABLE election_sessions ADD COLUMN IF NOT EXISTS declined_candidates JSON DEFAULT '{}';"))
        conn.execute(text("ALTER TABLE election_sessions ADD COLUMN IF NOT EXISTS initial_voters_count INTEGER;"))
        conn.execute(text("ALTER TABLE election_sessions ADD COLUMN IF NOT EXISTS initial_votable_count INTEGER;"))
        conn.execute(text("ALTER TABLE election_sessions ADD COLUMN IF NOT EXISTS removed_voters JSON DEFAULT '[]';"))
        conn.execute(text("ALTER TABLE election_sessions ADD COLUMN IF NOT EXISTS decline_history JSON DEFAULT '[]';"))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS role_permissions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                role VARCHAR(50) UNIQUE NOT NULL,
                allowed_pages JSON NOT NULL,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        """))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS organization_aci_values (
                organization_id UUID NOT NULL,
                fiscal_year INTEGER NOT NULL,
                aci_year_value NUMERIC(10, 2) NOT NULL DEFAULT 0,
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                PRIMARY KEY (organization_id, fiscal_year)
            );
        """))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS federation_site_settings (
                federation_id UUID PRIMARY KEY,
                slug VARCHAR(100) UNIQUE NOT NULL,
                is_published BOOLEAN DEFAULT TRUE,
                hero_title VARCHAR(255),
                hero_subtitle TEXT,
                history_text TEXT,
                instagram_url VARCHAR(300),
                contact_email VARCHAR(200),
                contact_whatsapp VARCHAR(50),
                gallery_photos JSONB DEFAULT '[]'::jsonb,
                display_board_year INTEGER,
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        """))
        conn.execute(text("ALTER TABLE federation_site_settings ADD COLUMN IF NOT EXISTS display_board_year INTEGER;"))

        # Índices de performance nas consultas mais frequentes
        perf_indexes = [
            "CREATE INDEX IF NOT EXISTS ix_fin_tx_period_date ON financial_transactions (period_id, transaction_date);",
            "CREATE INDEX IF NOT EXISTS ix_fin_tx_org_type ON financial_transactions (organization_id, transaction_type);",
            "CREATE INDEX IF NOT EXISTS ix_fin_periods_org_year ON financial_periods (organization_id, fiscal_year);",
            "CREATE INDEX IF NOT EXISTS ix_members_local_active ON members (local_ump_id, is_active);",
            "CREATE INDEX IF NOT EXISTS ix_members_local_type ON members (local_ump_id, member_type);",
            "CREATE INDEX IF NOT EXISTS ix_board_org_year_active ON board_members (organization_id, fiscal_year, is_active);",
            "CREATE INDEX IF NOT EXISTS ix_monthly_fees_member_month ON member_monthly_fees (member_id, reference_month);",
            "CREATE INDEX IF NOT EXISTS ix_monthly_fees_tx_id ON member_monthly_fees (transaction_id);",
            "CREATE INDEX IF NOT EXISTS ix_aci_contrib_member_year ON member_aci_contributions (member_id, fiscal_year);",
            "CREATE INDEX IF NOT EXISTS ix_aci_contrib_local_year ON member_aci_contributions (local_ump_id, fiscal_year);",
            "CREATE INDEX IF NOT EXISTS ix_aci_contrib_tx_id ON member_aci_contributions (transaction_id);",
            "CREATE INDEX IF NOT EXISTS ix_activities_org_year ON activities (organization_id, fiscal_year);",
            "CREATE INDEX IF NOT EXISTS ix_activity_photos_act_id ON activity_photos (activity_id);",
            "CREATE INDEX IF NOT EXISTS ix_meetings_org_started ON meetings (organization_id, started_at DESC);",
            "CREATE INDEX IF NOT EXISTS ix_meeting_attendees_meeting_id ON meeting_attendees (meeting_id);",
            "CREATE INDEX IF NOT EXISTS ix_calendar_fed_date ON calendar_events (federation_id, start_date);",
            "CREATE INDEX IF NOT EXISTS ix_calendar_local_date ON calendar_events (local_ump_id, start_date);",
            "CREATE INDEX IF NOT EXISTS ix_election_voters_session ON election_voters (election_session_id);",
            "CREATE INDEX IF NOT EXISTS ix_election_votes_session ON election_votes (election_session_id);",
            "CREATE INDEX IF NOT EXISTS ix_users_org_id ON users (organization_id);",
            "CREATE INDEX IF NOT EXISTS ix_user_roles_user_id ON user_roles (user_id);",
            "CREATE INDEX IF NOT EXISTS ix_ump_stat_resp_collector ON ump_statistic_responses (collector_id, has_responded);",
        ]
        for idx_sql in perf_indexes:
            try:
                with conn.begin_nested():
                    conn.execute(text(idx_sql))
            except Exception:
                pass
except Exception as e:
    import logging
    logging.getLogger("uvicorn").error(f"Error creating database tables or migrating columns: {e}")

settings = get_settings()

app = FastAPI(
    title="Plataforma de Gestão UMP",
    description="API para gestão da União de Mocidade Presbiteriana v2",
    version="1.0.0",
    docs_url="/docs" if settings.app_env == "development" else None,
    redoc_url="/redoc" if settings.app_env == "development" else None,
)

from fastapi import Request
from fastapi.responses import JSONResponse
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

app.add_middleware(ProxyHeadersMiddleware, trusted_hosts=["*"])
app.add_middleware(GZipMiddleware, minimum_size=1000)
ALLOWED_ORIGINS = [
    "https://umpgestao.netlify.app",
    "https://ump-socio.netlify.app",
    "http://localhost:3000",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5500",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.netlify\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "Content-Type", "Content-Length"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.getLogger("uvicorn.error").exception(f"Unhandled error: {exc}")
    origin = request.headers.get("origin")
    response_headers = {}
    if origin and origin in ALLOWED_ORIGINS:
        response_headers["Access-Control-Allow-Origin"] = origin
        response_headers["Access-Control-Allow-Credentials"] = "true"
    return JSONResponse(
        status_code=500,
        content={"detail": f"Erro interno no servidor: {str(exc)}"},
        headers=response_headers,
    )

app.include_router(auth.router,         prefix="/api/auth",        tags=["Autenticação"])
app.include_router(federations.router,  prefix="/api/federations", tags=["Federações"])
app.include_router(local_umps.router,   prefix="/api/local-umps",  tags=["UMPs Locais"])
app.include_router(users.router,        prefix="/api/users",       tags=["Usuários"])
app.include_router(finances.router,     prefix="/api/finances",    tags=["Financeiro"])
app.include_router(members.router,      prefix="/api/members",     tags=["Sócios"])
app.include_router(board.router,        prefix="/api/board",       tags=["Diretoria"])
app.include_router(member_fees.router,  prefix="/api/member-fees", tags=["Mensalidades e ACI"])
app.include_router(notices.router,      prefix="/api/notices",     tags=["Avisos"])
app.include_router(signatures.router,   prefix="/api/signatures",  tags=["Assinaturas"])
app.include_router(meetings.router,          prefix="/api/meetings",         tags=["Reuniões"])
app.include_router(activity_reports.router,  prefix="/api/activity-reports",  tags=["Relatório de Atividades"])
app.include_router(uph_statistics.router,    prefix="/api/uph-statistics",    tags=["Estatística UPH"])
app.include_router(admin.router,             prefix="/api/admin",             tags=["Admin"])
app.include_router(member_portal.router,      prefix="/api/member-portal",      tags=["Portal do Socio"])
app.include_router(push_notifications.router, prefix="/api/push",          tags=["Push Notifications"])
app.include_router(elections.router,          prefix="/api/elections",     tags=["Eleições"])
app.include_router(calendar.router,           prefix="/api/calendar",      tags=["Calendário"])
app.include_router(ump_statistics.router,     prefix="/api/ump-statistics", tags=["Estatística UMP"])
app.include_router(congresses.router,         prefix="/api/congresses",    tags=["Congressos"])
app.include_router(public_site.router,        prefix="/api/site",          tags=["Site Público"])



@app.get("/health")
def health_check():
    return {"status": "ok", "env": settings.app_env}