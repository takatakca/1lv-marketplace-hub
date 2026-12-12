export type OneLvLanguage = "EN" | "FR" | "ES";

export function resolveLanguage(
  stored: string | null,
  preferences: readonly string[],
): OneLvLanguage {
  for (const preference of [stored, ...preferences]) {
    const code = preference?.trim().split(/[-_]/)[0].toUpperCase();
    if (code === "EN" || code === "FR" || code === "ES") return code;
  }
  return "EN";
}

export function languageText(language: OneLvLanguage) {
  return (en: string, fr: string, es: string) =>
    language === "FR" ? fr : language === "ES" ? es : en;
}

export function localeFor(language: OneLvLanguage) {
  return languageText(language)("en-CA", "fr-CA", "es-MX");
}

const formatters = new Map<OneLvLanguage, Intl.NumberFormat>();

export function formatLocalizedCAD(amount: number, language: OneLvLanguage) {
  let formatter = formatters.get(language);
  if (!formatter) {
    formatter = new Intl.NumberFormat(localeFor(language), {
      style: "currency",
      currency: "CAD",
      currencyDisplay: "code",
    });
    formatters.set(language, formatter);
  }
  return formatter.format(amount);
}

// Localize known labels only. A vendor-defined name must never be inferred from a slug.
const categoryLabels = new Map<string, [string, string]>([
  ["Electronics", ["Électronique", "Electrónica"]],
  ["Home & Kitchen", ["Maison et cuisine", "Hogar y cocina"]],
  ["Fashion", ["Mode", "Moda"]],
  ["Beauty & Health", ["Beauté et santé", "Belleza y salud"]],
  ["Sports & Outdoors", ["Sports et plein air", "Deportes y aire libre"]],
  ["Toys & Games", ["Jeux et jouets", "Juegos y juguetes"]],
  ["Auto & Tools", ["Auto et outils", "Autos y herramientas"]],
  ["Pet Supplies", ["Articles pour animaux", "Artículos para mascotas"]],
  ["Office & School", ["Bureau et école", "Oficina y escuela"]],
  ["Garden & Patio", ["Jardin et terrasse", "Jardín y patio"]],
]);

export function categoryName(
  category: { name_en: string; name_fr?: string | null; name_es?: string | null },
  language: OneLvLanguage,
) {
  const fallback = categoryLabels.get(category.name_en);
  if (language === "FR") return category.name_fr?.trim() || fallback?.[0] || category.name_en;
  if (language === "ES") return category.name_es?.trim() || fallback?.[1] || category.name_en;
  return category.name_en;
}

const chipLabels = new Map<string, [string, string]>([
  ["Deals under $10", ["Offres à moins de 10 $", "Ofertas por menos de $10"]],
  ["Free shipping", ["Livraison gratuite", "Envío gratis"]],
  ["Canadian sellers", ["Vendeurs canadiens", "Vendedores de Canadá"]],
  ["Best sellers", ["Meilleures ventes", "Más vendidos"]],
  ["Top rated", ["Mieux notés", "Mejor valorados"]],
  ["On sale", ["En promotion", "En oferta"]],
]);

export function chipLabel(label: string, language: OneLvLanguage) {
  const pair = chipLabels.get(label);
  return pair ? languageText(language)(label, ...pair) : label;
}
