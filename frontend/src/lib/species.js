// Demo species mapping. FR-03: a suggested watering interval may come only from an
// approved provider mapping. Until the team approves one, this local table is
// used in demo mode and is labelled as demo data in the UI.
// `screening` marks the species the (future) model is planned to support.

export const UNKNOWN_SPECIES = 'unknown';

export const SPECIES = [
  { id: 'basil', tr: 'Fesleğen', en: 'Basil', latin: 'Ocimum basilicum', water: 2, screening: false },
  { id: 'tomato', tr: 'Domates', en: 'Tomato', latin: 'Solanum lycopersicum', water: 2, screening: true },
  { id: 'pepper', tr: 'Biber', en: 'Pepper', latin: 'Capsicum annuum', water: 3, screening: true },
  { id: 'mint', tr: 'Nane', en: 'Mint', latin: 'Mentha spicata', water: 2, screening: false },
  { id: 'rosemary', tr: 'Biberiye', en: 'Rosemary', latin: 'Salvia rosmarinus', water: 7, screening: false },
  { id: 'lavender', tr: 'Lavanta', en: 'Lavender', latin: 'Lavandula angustifolia', water: 7, screening: false },
  { id: 'geranium', tr: 'Sardunya', en: 'Geranium', latin: 'Pelargonium hortorum', water: 4, screening: false },
  { id: 'strawberry', tr: 'Çilek', en: 'Strawberry', latin: 'Fragaria × ananassa', water: 2, screening: false },
  { id: 'monstera', tr: 'Deve tabanı', en: 'Monstera', latin: 'Monstera deliciosa', water: 7, screening: false },
  { id: 'pothos', tr: 'Salon sarmaşığı', en: 'Pothos', latin: 'Epipremnum aureum', water: 7, screening: false },
  { id: 'snake', tr: 'Paşa kılıcı', en: 'Snake plant', latin: 'Dracaena trifasciata', water: 14, screening: false },
  { id: 'aloe', tr: 'Aloe vera', en: 'Aloe vera', latin: 'Aloe barbadensis', water: 14, screening: false },
];

export const speciesById = (id) => SPECIES.find((s) => s.id === id) || null;

export function speciesName(id, lang) {
  const s = speciesById(id);
  if (!s) return null;
  return lang === 'en' ? s.en : s.tr;
}
