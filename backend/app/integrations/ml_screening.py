"""Leaf disease screening strategy interface and D1-D6 decision table (FR-08, NFR-07)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass

OUTCOME_CODES: dict[str, str] = {
    "D1": "retake",
    "D2": "retake",
    "D3": "unsupported",
    "D4": "unavailable",
    "D5": "inconclusive",
    "D6": "provisional",
}

MIN_USABLE_DIM = 256
MIN_BRIGHTNESS = 25.0
MAX_BRIGHTNESS = 235.0


@dataclass(frozen=True)
class ScreeningResult:
    image_usable: bool
    species_supported: bool
    model_ready: bool
    result_adequate: bool
    model_version: str | None = None
    label: str | None = None


def decide_screening(
    *,
    file_valid: bool,
    image_usable: bool,
    species_supported: bool,
    model_ready: bool,
    result_adequate: bool,
) -> tuple[str, str]:
    """Evaluate screening decision rules strictly in order D1 -> D6."""
    if not file_valid:
        return "D1", OUTCOME_CODES["D1"]
    if not image_usable:
        return "D2", OUTCOME_CODES["D2"]
    if not species_supported:
        return "D3", OUTCOME_CODES["D3"]
    if not model_ready:
        return "D4", OUTCOME_CODES["D4"]
    if not result_adequate:
        return "D5", OUTCOME_CODES["D5"]
    return "D6", OUTCOME_CODES["D6"]


class IDiseaseClassificationStrategy(ABC):
    """Strategy interface for leaf disease screening models."""

    @abstractmethod
    def predict(
        self,
        *,
        image_bytes: bytes,
        species_id: str,
        width: int,
        height: int,
        brightness: float,
        species_supported: bool,
    ) -> ScreeningResult:
        """Assess image usability and run model inference if a validated model is available."""


class NullScreeningStrategy(IDiseaseClassificationStrategy):
    """Default safe strategy while no validated ML model is deployed (NFR-07 -> D4)."""

    def predict(
        self,
        *,
        image_bytes: bytes,
        species_id: str,
        width: int,
        height: int,
        brightness: float,
        species_supported: bool,
    ) -> ScreeningResult:
        image_usable = (
            min(width, height) >= MIN_USABLE_DIM
            and MIN_BRIGHTNESS <= brightness <= MAX_BRIGHTNESS
        )
        return ScreeningResult(
            image_usable=image_usable,
            species_supported=species_supported,
            model_ready=False,
            result_adequate=False,
            model_version=None,
            label=None,
        )


screening_strategy: IDiseaseClassificationStrategy = NullScreeningStrategy()
