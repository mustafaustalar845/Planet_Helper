"""Server-side image validation and EXIF/GPS-stripping re-encoder (FR-07, NFR-05)."""

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
import uuid

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.exceptions import AppError

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MiB
MAX_IMAGE_DIM = 1600


@dataclass(frozen=True)
class SanitizedImage:
    jpeg_bytes: bytes
    width: int
    height: int
    brightness: float


def _sniff_image_type(raw: bytes) -> str | None:
    if len(raw) >= 3 and raw[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if len(raw) >= 4 and raw[:4] == b"\x89PNG":
        return "png"
    return None


def sanitize_image_bytes(raw: bytes, max_dim: int = MAX_IMAGE_DIM) -> SanitizedImage:
    """Validate JPEG/PNG magic bytes & size, decode, strip EXIF, and re-encode as JPEG."""
    if not raw:
        raise AppError(code="invalid_file", status_code=422, reason="empty")
    if len(raw) > MAX_IMAGE_BYTES:
        raise AppError(code="invalid_file", status_code=422, reason="size")
    if _sniff_image_type(raw) is None:
        raise AppError(code="invalid_file", status_code=422, reason="type")

    try:
        with Image.open(BytesIO(raw)) as img:
            img.load()
            img = ImageOps.exif_transpose(img)
            orig_w, orig_h = img.size
            if orig_w <= 0 or orig_h <= 0:
                raise AppError(code="invalid_file", status_code=422, reason="corrupt")

            if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                rgba = img.convert("RGBA")
                bg = Image.new("RGB", rgba.size, (255, 255, 255))
                bg.paste(rgba, mask=rgba.split()[-1])
                rgb = bg
            else:
                rgb = img.convert("RGB")

            if max(orig_w, orig_h) > max_dim:
                rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            sample = rgb.resize((32, 32), Image.Resampling.BILINEAR)
            pixels = list(sample.getdata())
            brightness = sum(0.299 * r + 0.587 * g + 0.114 * b for r, g, b in pixels) / len(pixels)

            out = BytesIO()
            # Re-encoding without exif/icc_profile strips all camera/GPS metadata.
            rgb.save(out, format="JPEG", quality=86, optimize=True)
            return SanitizedImage(
                jpeg_bytes=out.getvalue(),
                width=orig_w,
                height=orig_h,
                brightness=brightness,
            )
    except AppError:
        raise
    except (UnidentifiedImageError, OSError, ValueError):
        raise AppError(code="invalid_file", status_code=422, reason="corrupt")


def save_private_jpeg(jpeg_bytes: bytes, subdir: str) -> str:
    """Persist sanitized JPEG bytes inside MEDIA_STORE_DIR and return relative path."""
    target_dir = settings.media_store_dir / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.jpg"
    target_file = target_dir / filename
    target_file.write_bytes(jpeg_bytes)
    return f"{subdir}/{filename}"


def resolve_private_file(relative_path: str | None) -> Path | None:
    """Safely resolve a relative media_store path, preventing path traversal."""
    if not relative_path:
        return None
    root = settings.media_store_dir.resolve()
    candidate = (root / relative_path).resolve()
    if root not in candidate.parents or not candidate.is_file():
        return None
    return candidate


def delete_private_file(relative_path: str | None) -> None:
    """Delete a file from MEDIA_STORE_DIR if it exists."""
    target = resolve_private_file(relative_path)
    if target is not None:
        target.unlink(missing_ok=True)
