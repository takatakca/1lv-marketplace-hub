import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/ContentPage";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { formatLocalizedCAD, languageText } from "@/lib/marketplace-language";
import { checkoutText } from "@/lib/checkout-language";
import { usePublicMarketplaceSettings } from "@/hooks/use-marketplace-settings";

export const Route = createFileRoute("/shipping")({
  component: Shipping,
  head: () => ({
    meta: [
      { title: "Shipping across Canada — 1LV.CA" },
      {
        name: "description",
        content:
          "1LV.CA shipping information for Canadian marketplace orders, delivery estimates, tracking and vendor fulfilment.",
      },
    ],
  }),
});

function Shipping() {
  const { settings, loading, retry } = usePublicMarketplaceSettings();
  const language = useOneLvLanguage();
  const t = languageText(language);
  const labels = checkoutText(language);
  const amount = (value: number) => formatLocalizedCAD(value, language);
  return (
    <ContentPage
      kicker={t("Delivery", "Livraison", "Entrega")}
      title={t("Shipping across Canada", "Livraison au Canada", "Envíos en Canadá")}
    >
      <p>
        {t(
          "Carriers, shipping origins and delivery times vary by item and seller. Open your order to see tracking information as it becomes available.",
          "Le transporteur, le lieu d’expédition et les délais varient selon l’article et le vendeur. Consultez votre commande pour voir les renseignements de suivi dès qu’ils sont disponibles.",
          "El transportista, el origen y los plazos varían según el artículo y el vendedor. Abre tu pedido para ver el seguimiento cuando esté disponible.",
        )}
      </p>
      <h2>{t("Standard shipping", "Livraison standard", "Envío estándar")}</h2>
      {settings ? (
        <ul>
          <li>
            {t(
              `Standard shipping is free on eligible merchandise subtotals of ${amount(settings.free_shipping_threshold)} or more.`,
              `La livraison standard est gratuite dès ${amount(settings.free_shipping_threshold)} de marchandises admissibles.`,
              `El envío estándar es gratis a partir de ${amount(settings.free_shipping_threshold)} en artículos elegibles.`,
            )}
          </li>
          <li>
            {t(
              `Below this amount, standard shipping costs ${amount(settings.standard_shipping_fee)}.`,
              `Sous ce seuil, les frais de livraison standard sont de ${amount(settings.standard_shipping_fee)}.`,
              `Por debajo de ese importe, el envío estándar cuesta ${amount(settings.standard_shipping_fee)}.`,
            )}
          </li>
        </ul>
      ) : (
        <div role="status">
          <p>{loading ? labels.checkingRates : labels.ratesUnavailable}</p>
          {!loading && (
            <button
              type="button"
              className="min-h-11 font-semibold underline"
              onClick={() => void retry()}
            >
              {labels.retryRates}
            </button>
          )}
        </div>
      )}
      <p>
        {t(
          "Individual sellers may offer free or expedited shipping on specific products.",
          "Certains vendeurs proposent la livraison gratuite ou accélérée pour des articles précis.",
          "Algunos vendedores ofrecen envío gratuito o exprés en determinados productos.",
        )}
      </p>
      <h2>{t("Delivery estimates", "Délais estimés", "Plazos estimados")}</h2>
      <p>
        {t(
          "Delivery dates are estimates. Remote locations, weather, carrier delays, customs and handling times can affect arrival.",
          "Les dates de livraison sont estimatives. L’éloignement, la météo, les retards du transporteur, les douanes et la préparation peuvent modifier la date d’arrivée.",
          "Las fechas son estimadas. La distancia, el clima, los retrasos del transportista, la aduana y la preparación pueden afectar la entrega.",
        )}
      </p>
      <h2>
        {t(
          "Tracking and split shipments",
          "Suivi et envois séparés",
          "Seguimiento y envíos separados",
        )}
      </h2>
      <p>
        {t(
          "Items from different sellers can ship separately. Each parcel may have its own tracking number under the same order.",
          "Les articles de différents vendeurs peuvent arriver séparément. Chaque colis peut avoir son propre numéro de suivi dans la même commande.",
          "Los artículos de distintos vendedores pueden llegar por separado. Cada paquete puede tener su propio número de seguimiento en el mismo pedido.",
        )}
      </p>
      <h2>{t("Canadian taxes", "Taxes canadiennes", "Impuestos en Canadá")}</h2>
      <p>
        {t(
          "Checkout estimates taxes using the destination province or territory. The final amount depends on the items, shipping charge and applicable tax rules.",
          "La caisse estime les taxes selon la province ou le territoire de destination. Le montant final dépend des articles, des frais de livraison et des règles fiscales applicables.",
          "Al pagar se estiman los impuestos según la provincia o el territorio de destino. El importe final depende de los artículos, del envío y de las reglas fiscales aplicables.",
        )}
      </p>
    </ContentPage>
  );
}
