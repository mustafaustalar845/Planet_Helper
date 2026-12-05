"""Idempotent initial data seeding for species and demo/provisioned accounts."""

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.plant import SpeciesMetadata
from app.models.user import User

DEMO_PASSWORD = "leafguard-demo-2026"

INITIAL_SPECIES = [
    ("basil", "Fesleğen", "Basil", "Ocimum basilicum", 2, False),
    ("tomato", "Domates", "Tomato", "Solanum lycopersicum", 2, True),
    ("pepper", "Biber", "Pepper", "Capsicum annuum", 3, True),
    ("mint", "Nane", "Mint", "Mentha spicata", 2, False),
    ("rosemary", "Biberiye", "Rosemary", "Salvia rosmarinus", 7, False),
    ("lavender", "Lavanta", "Lavender", "Lavandula angustifolia", 7, False),
    ("geranium", "Sardunya", "Geranium", "Pelargonium hortorum", 4, False),
    ("strawberry", "Çilek", "Strawberry", "Fragaria x ananassa", 2, False),
    ("monstera", "Deve tabanı", "Monstera", "Monstera deliciosa", 7, False),
    ("pothos", "Salon sarmaşığı", "Pothos", "Epipremnum aureum", 7, False),
    ("snake", "Paşa kılıcı", "Snake plant", "Dracaena trifasciata", 14, False),
    ("aloe", "Aloe vera", "Aloe vera", "Aloe barbadensis", 14, False),
]

INITIAL_ACCOUNTS = [
    ("demo1@leafguard.test", "owner", "Ayşe D.", "istanbul", None, None),
    ("demo2@leafguard.test", "owner", "Mert K.", "istanbul", None, None),
    ("uzman@leafguard.test", "expert", "Dr. Elif Y.", None, "Plant Pathology", "EXP-2026-01"),
]


def seed_initial_data(db: Session) -> None:
    """Insert initial species and demo/provisioned accounts if missing."""
    for species_id, name_tr, name_en, scientific, water_days, screening in INITIAL_SPECIES:
        if db.get(SpeciesMetadata, species_id) is None:
            db.add(
                SpeciesMetadata(
                    species_id=species_id,
                    common_name_tr=name_tr,
                    common_name_en=name_en,
                    scientific_name=scientific,
                    default_watering_days=water_days,
                    is_screening_supported=screening,
                )
            )

    for email, role, display_name, city_id, expertise_field, license_number in INITIAL_ACCOUNTS:
        existing = db.query(User).filter(User.email == email).first()
        if existing is None:
            db.add(
                User(
                    email=email,
                    role=role,
                    display_name=display_name,
                    city_id=city_id,
                    password_hash=hash_password(DEMO_PASSWORD),
                    kvkk_consent=True,
                    expertise_field=expertise_field,
                    license_number=license_number,
                )
            )

    db.commit()
