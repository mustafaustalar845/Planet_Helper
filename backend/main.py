"""FastAPI application entrypoint for LeafGuard Backend."""

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.auth import router as auth_router
from app.api.cases import router as cases_router
from app.api.expert import router as expert_router
from app.api.plants import router as plants_router
from app.api.swap import router as swap_router
from app.api.weather import router as weather_router
from app.core.config import settings
from app.core.database import SessionLocal, get_db, init_db
from app.core.exceptions import register_exception_handlers
from app.seed import seed_initial_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database schema, media store, and initial seed records."""
    settings.media_store_dir.mkdir(parents=True, exist_ok=True)
    init_db()
    with SessionLocal() as db:
        seed_initial_data(db)
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

app.include_router(auth_router, prefix="/api")
app.include_router(plants_router, prefix="/api")
app.include_router(weather_router, prefix="/api")
app.include_router(cases_router, prefix="/api")
app.include_router(expert_router, prefix="/api")
app.include_router(swap_router, prefix="/api")


@app.get("/")
def root():
    return {"service": "LeafGuard Backend", "status": "running"}


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "database_url": settings.database_url,
    }
