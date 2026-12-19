import { createFileRoute, Link } from "@tanstack/react-router";
import { ContentPage } from "@/components/ContentPage";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";

export const Route = createFileRoute("/help")({ component: Help });

const help = {
  EN: {
    kicker: "Support",
    title: "Help center",
    intro: "How can we help? Browse common topics below or contact us at",
    orders: "Orders & shipping",
    track: "Track your orders",
    delivery:
      "Delivery options and estimates depend on the seller and the applicable shipping terms.",
    returns: "Returns",
    eligibility: "Return eligibility depends on the applicable marketplace and seller terms.",
    policy: "Read the returns policy",
    vendors: "Vendors",
    apply: "Apply to become a vendor",
  },
  FR: {
    kicker: "Soutien",
    title: "Centre d’aide",
    intro: "Comment pouvons-nous vous aider? Consultez les sujets ci-dessous ou écrivez-nous à",
    orders: "Commandes et livraison",
    track: "Suivre vos commandes",
    delivery:
      "Les options et les délais de livraison estimés dépendent du marchand et des conditions de livraison applicables.",
    returns: "Retours",
    eligibility:
      "L’admissibilité à un retour dépend des conditions de la place de marché et du marchand.",
    policy: "Consulter la politique de retour",
    vendors: "Marchands",
    apply: "Faire une demande pour devenir marchand",
  },
  ES: {
    kicker: "Asistencia",
    title: "Centro de ayuda",
    intro: "¿Cómo podemos ayudarte? Consulta los temas frecuentes o escríbenos a",
    orders: "Pedidos y envíos",
    track: "Seguir tus pedidos",
    delivery:
      "Las opciones y los plazos estimados de entrega dependen del vendedor y de las condiciones de envío aplicables.",
    returns: "Devoluciones",
    eligibility:
      "Las condiciones de la plataforma y del vendedor determinan si puedes devolver un artículo.",
    policy: "Consultar la política de devoluciones",
    vendors: "Vendedores",
    apply: "Solicitar una cuenta de vendedor",
  },
};

function Help() {
  const language = useOneLvLanguage();
  const copy = help[language];
  return (
    <ContentPage kicker={copy.kicker} title={copy.title}>
      <article
        lang={language.toLowerCase()}
        className="space-y-3 leading-7 [&_a]:font-semibold [&_a]:text-navy [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-7 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-navy"
      >
        <p>
          {copy.intro} <a href="mailto:help@1lv.ca">help@1lv.ca</a>.
        </p>
        <h2>{copy.orders}</h2>
        <p>{copy.delivery}</p>
        <p>
          <Link to="/orders">{copy.track}</Link>
        </p>
        <h2>{copy.returns}</h2>
        <p>{copy.eligibility}</p>
        <p>
          <Link to="/returns">{copy.policy}</Link>
        </p>
        <h2>{copy.vendors}</h2>
        <p>
          <Link to="/become-a-vendor">{copy.apply}</Link>
        </p>
      </article>
    </ContentPage>
  );
}
