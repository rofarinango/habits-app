from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.kettlebell import (
    DailyWorkoutSessionCreate,
    GeneratedDailyWorkoutExercise,
    GeneratedDailyWorkoutResponse,
    KettlebellExerciseCatalogItem,
    KettlebellExerciseCatalogResponse,
    KettlebellHistoryResponse,
    RoutineSessionCreate,
    RoutineSessionCreatedResponse,
)
from app.schemas.routine import WeightUnit
from app.services import kettlebell_sessions as kettlebell_sessions_service
from app.services.habit import HabitNotFoundError
from app.services.kettlebell_catalog import list_catalog_exercises
from app.services.kettlebell_generator import (
    DEFAULT_DURATION_MINUTES,
    MAX_DURATION_MINUTES,
    MIN_DURATION_MINUTES,
    generate_daily_kettlebell_workout,
)
from app.services.routine import (
    RoutineConflictError,
    RoutineNotFoundError,
    RoutineValidationError,
)

router = APIRouter(tags=["kettlebell"])


@router.get(
    "/kettlebell/exercises",
    response_model=KettlebellExerciseCatalogResponse,
)
async def list_kettlebell_exercises() -> KettlebellExerciseCatalogResponse:
    """Return the canonical curated Kettlebell exercise catalog and form cues."""
    catalog = list_catalog_exercises()
    items = [
        KettlebellExerciseCatalogItem(
            animation_key=exercise.animation_key,
            name=exercise.name,
            movement_pattern=exercise.movement_pattern,
            default_reps=exercise.default_reps,
            default_weight_kg=exercise.default_weight_kg,
            default_weight_lb=exercise.default_weight_lb,
            form_cues=list(exercise.form_cues),
        )
        for exercise in catalog
    ]
    return KettlebellExerciseCatalogResponse(items=items, total=len(items))


@router.get(
    "/kettlebell/daily-workout",
    response_model=GeneratedDailyWorkoutResponse,
)
async def get_daily_kettlebell_workout(
    duration_minutes: Annotated[
        int,
        Query(ge=MIN_DURATION_MINUTES, le=MAX_DURATION_MINUTES),
    ] = DEFAULT_DURATION_MINUTES,
    local_date: Annotated[date | None, Query()] = None,
    weight_unit: Annotated[WeightUnit, Query()] = "kg",
) -> GeneratedDailyWorkoutResponse:
    """Generate a deterministic daily Kettlebell workout scaled to duration_minutes."""
    effective_date = local_date if local_date is not None else datetime.now(UTC).date()
    workout = generate_daily_kettlebell_workout(
        duration_minutes=duration_minutes,
        local_date=effective_date,
        weight_unit=weight_unit,
    )
    return GeneratedDailyWorkoutResponse(
        workout_key=workout.workout_key,
        local_date=workout.local_date,
        duration_minutes=workout.duration_minutes,
        estimated_duration_minutes=workout.estimated_duration_minutes,
        focus_slug=workout.focus_slug,
        focus_title=workout.focus_title,
        name=workout.name,
        description=workout.description,
        weight_unit=workout.weight_unit,
        exercises=[
            GeneratedDailyWorkoutExercise(
                position=ex.position,
                name=ex.name,
                animation_key=ex.animation_key,
                movement_pattern=ex.movement_pattern,
                target_sets=ex.target_sets,
                target_reps=ex.target_reps,
                target_weight=ex.target_weight,
                weight_unit=ex.weight_unit,
                estimated_minutes=ex.estimated_minutes,
                form_cues=list(ex.form_cues),
            )
            for ex in workout.exercises
        ],
    )


@router.post(
    "/kettlebell/daily-workout/sessions",
    response_model=RoutineSessionCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def complete_daily_workout_session(
    payload: DailyWorkoutSessionCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> RoutineSessionCreatedResponse:
    """Record a completed generated daily Kettlebell workout as an immutable Session/Log."""
    try:
        return kettlebell_sessions_service.complete_daily_workout_session(
            db,
            actor_id=request_context.actor_id,
            payload=payload,
            as_of_date=as_of_date,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RoutineValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except RoutineConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.post(
    "/routines/{routine_id}/sessions",
    response_model=RoutineSessionCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def complete_routine_session(
    routine_id: str,
    payload: RoutineSessionCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> RoutineSessionCreatedResponse:
    """Record a completed guided Kettlebell workout as an immutable Session/Log."""
    try:
        return kettlebell_sessions_service.complete_routine_session(
            db,
            actor_id=request_context.actor_id,
            routine_id=routine_id,
            payload=payload,
            as_of_date=as_of_date,
        )
    except RoutineNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RoutineConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.get(
    "/kettlebell/history",
    response_model=KettlebellHistoryResponse,
)
async def get_kettlebell_history(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    routine_id: Annotated[str | None, Query()] = None,
    habit_id: Annotated[str | None, Query()] = None,
    from_date: Annotated[date | None, Query()] = None,
    to_date: Annotated[date | None, Query()] = None,
    display_unit: Annotated[WeightUnit, Query()] = "kg",
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> KettlebellHistoryResponse:
    """Retrieve actor-scoped Kettlebell workout history and cumulative volume trends."""
    return kettlebell_sessions_service.get_kettlebell_history(
        db,
        actor_id=request_context.actor_id,
        routine_id=routine_id,
        habit_id=habit_id,
        from_date=from_date,
        to_date=to_date,
        display_unit=display_unit,
        limit=limit,
    )
