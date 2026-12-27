from fastapi import APIRouter

from app.api.v1.achievements import router as achievements_router
from app.api.v1.books import router as books_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.habits import router as habits_router
from app.api.v1.health import router as health_router
from app.api.v1.kettlebell import router as kettlebell_router
from app.api.v1.reading import router as reading_router
from app.api.v1.routines import router as routines_router
from app.api.v1.sessions import router as sessions_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health_router)
api_router.include_router(habits_router)
api_router.include_router(routines_router)
api_router.include_router(kettlebell_router)
api_router.include_router(books_router)
api_router.include_router(reading_router)
api_router.include_router(achievements_router)
api_router.include_router(sessions_router)
api_router.include_router(dashboard_router)
