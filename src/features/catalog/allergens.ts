/** The 14 allergens of Regulation (EU) 1169/2011, Annex II. The codes are the ones the catalog API stores. */
export const EU_ALLERGENS = [
  { code: 'gluten', label: 'Gluten' },
  { code: 'crustaceos', label: 'Crustáceos' },
  { code: 'huevo', label: 'Huevo' },
  { code: 'pescado', label: 'Pescado' },
  { code: 'cacahuetes', label: 'Cacahuetes' },
  { code: 'soja', label: 'Soja' },
  { code: 'leche', label: 'Leche' },
  { code: 'frutos_secos', label: 'Frutos de cáscara' },
  { code: 'apio', label: 'Apio' },
  { code: 'mostaza', label: 'Mostaza' },
  { code: 'sesamo', label: 'Sésamo' },
  { code: 'sulfitos', label: 'Sulfitos' },
  { code: 'altramuces', label: 'Altramuces' },
  { code: 'moluscos', label: 'Moluscos' },
] as const

export type AllergenCode = (typeof EU_ALLERGENS)[number]['code']
