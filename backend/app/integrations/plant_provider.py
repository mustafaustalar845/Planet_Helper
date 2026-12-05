"""Botanical species metadata provider (Adapter pattern, FR-03, NFR-03)."""

from abc import ABC, abstractmethod

from sqlalchemy.orm import Session

from app.models.plant import SpeciesMetadata


class IPlantMetadataProvider(ABC):
    """Adapter interface for querying botanical species metadata."""

    @abstractmethod
    def search_species(self, db: Session, query: str = "") -> list[SpeciesMetadata]:
        """Return matching species records."""

    @abstractmethod
    def get_species_details(self, db: Session, species_id: str) -> SpeciesMetadata | None:
        """Return a single species record by ID or None."""


class LocalCachedPlantProvider(IPlantMetadataProvider):
    """Serves approved species metadata from the local SQLite species_metadata cache."""

    def search_species(self, db: Session, query: str = "") -> list[SpeciesMetadata]:
        rows = db.query(SpeciesMetadata).order_by(SpeciesMetadata.common_name_tr.asc()).all()
        q = query.strip().lower()
        if not q:
            return rows
        return [
            r
            for r in rows
            if q in r.species_id.lower()
            or q in r.common_name_tr.lower()
            or q in r.common_name_en.lower()
            or (r.scientific_name and q in r.scientific_name.lower())
        ]

    def get_species_details(self, db: Session, species_id: str) -> SpeciesMetadata | None:
        return db.get(SpeciesMetadata, species_id)


plant_metadata_provider: IPlantMetadataProvider = LocalCachedPlantProvider()
