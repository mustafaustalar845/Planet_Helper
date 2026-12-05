"""Standardized application exceptions matching the frontend API contract."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Domain or HTTP error serialized as {"code": ..., "fields": ...}."""

    def __init__(
        self,
        code: str,
        status_code: int = 400,
        fields: dict[str, str] | None = None,
        headers: dict[str, str] | None = None,
        reason: str | None = None,
    ) -> None:
        super().__init__(code)
        self.code = code
        self.status_code = status_code
        self.fields = fields
        self.headers = headers
        self.reason = reason


def register_exception_handlers(app: FastAPI) -> None:
    """Register global exception handlers on the FastAPI application."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        payload: dict[str, object] = {"code": exc.code}
        if exc.fields:
            payload["fields"] = exc.fields
        if exc.reason:
            payload["reason"] = exc.reason
        return JSONResponse(status_code=exc.status_code, content=payload, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        fields: dict[str, str] = {}
        for err in exc.errors():
            loc = [str(part) for part in err.get("loc", []) if part not in ("body", "query", "path")]
            field_name = loc[-1] if loc else "non_field"
            fields.setdefault(field_name, "validation.required")
        return JSONResponse(status_code=422, content={"code": "validation", "fields": fields})
