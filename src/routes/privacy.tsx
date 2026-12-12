import { createFileRoute } from "@tanstack/react-router";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { ContentPage } from "@/components/ContentPage";
import { PrivacyPreferences } from "@/components/PrivacyPreferences";

export const Route = createFileRoute("/privacy")({
  component: Privacy,
  head: () => ({
    meta: [
      { title: "Privacy policy — 1LV.CA" },
      {
        name: "description",
        content:
          "How 1LV.CA collects, uses, shares and protects customer and merchant information in its Canadian marketplace.",
      },
    ],
  }),
});

const policies = {
  EN: {
    kicker: "Privacy",
    title: "Privacy policy",
    effective: "Effective September 30, 2026.",
    intro:
      "This policy explains how 1LV.CA handles personal information when customers shop, merchants sell, or people otherwise use the marketplace. Our privacy program is designed around applicable Canadian privacy requirements, including Québec private-sector privacy requirements and PIPEDA where applicable.",
    collect: "Information we collect",
    collectIntro: "The information we may collect depends on how you use 1LV.CA.",
    collected: [
      "Account information such as name, email address, phone number and preferred language.",
      "Shipping, billing and order information needed to complete marketplace transactions.",
      "Merchant and business information supplied during vendor onboarding and account administration.",
      "Support, dispute, refund and fraud-prevention information.",
      "Technical and usage information needed to secure, operate and improve the marketplace.",
    ],
    payment:
      "Payment card details are handled through payment providers such as Stripe when enabled. 1LV.CA does not need to store raw card numbers in its application database.",
    use: "How we use information",
    uses: [
      "To create accounts, authenticate users and provide customer or merchant services.",
      "To process orders, payments, shipping, returns, disputes and refunds.",
      "To prevent fraud, abuse and security incidents.",
      "To provide support and marketplace communications.",
      "To operate analytics, improve marketplace performance and meet legal or regulatory obligations.",
    ],
    platform: "TAKATAK master customer and merchant platform",
    identity:
      "1LV.CA is part of the TAKATAK-managed business ecosystem. Normalized customer, merchant, order and relationship events may be sent to the TAKATAK master platform for centralized identity resolution, CRM administration, support, security, reporting and cross-service account management where permitted by law.",
    merchantAccess:
      "TAKATAK may recognize that the same person interacts with more than one TAKATAK-managed business or platform. That global identity relationship does not give an individual 1LV.CA merchant unrestricted access to that person's activity with other merchants or businesses. Merchant-facing access remains scoped to the information required for that merchant's own marketplace relationship and orders.",
    sharing: "When information is shared",
    sharingIntro:
      "We may disclose information to the following parties only as reasonably required for marketplace operations.",
    recipients: [
      "The merchant or merchants fulfilling an order, limited to information needed to serve that order.",
      "Payment, hosting, communications, fraud-prevention, analytics and delivery service providers.",
      "TAKATAK systems and authorized personnel for the purposes described above.",
      "Government, regulatory, law-enforcement or legal parties where disclosure is required or permitted by law.",
    ],
    outside: "Processing outside Québec or Canada",
    processing:
      "Some service providers may process or store information outside Québec or Canada. When cross-border processing is used, we assess the service and safeguards appropriate to the sensitivity and purpose of the information and apply contractual or technical protections where appropriate.",
    retention: "Retention and deletion",
    deletion:
      "We keep personal information only as long as reasonably necessary for the purposes described in this policy, including transaction records, fraud prevention, accounting, dispute handling and legal obligations. Retention periods can differ by record type. Information that no longer needs to be retained is deleted, anonymized or otherwise handled according to applicable requirements.",
    rights: "Your privacy rights",
    consent:
      "Subject to applicable law and exceptions, you may ask to access or correct personal information associated with you and may withdraw consent where consent is the legal basis for a use. Some information must still be retained or used to complete transactions, protect the marketplace or meet legal obligations.",
    security: "Security",
    safeguards:
      "We use role-based access, database row-level security, restricted administrative functions, encrypted transport and third-party payment infrastructure to reduce risk. No system can guarantee absolute security. We maintain procedures to investigate and respond to suspected confidentiality or security incidents.",
    contact: "Contact",
    privacyContact: "is our privacy contact.",
    contactIntro: "For questions about privacy or access to your data, write to",
    verification:
      "Requests may require identity verification before account-specific information is released or changed.",
  },
  FR: {
    kicker: "Vie privée",
    title: "Politique de confidentialité",
    effective: "En vigueur depuis le 30 septembre 2026.",
    intro:
      "Cette politique explique comment 1LV.CA traite les renseignements personnels des clients, des marchands et des autres personnes qui utilisent la place de marché. Notre programme de protection de la vie privée tient compte des exigences canadiennes applicables, notamment de celles du Québec pour le secteur privé et, lorsqu’elle s’applique, de la Loi sur la protection des renseignements personnels et les documents électroniques (LPRPDE).",
    collect: "Renseignements que nous recueillons",
    collectIntro:
      "Les renseignements que nous pouvons recueillir dépendent de votre utilisation de 1LV.CA.",
    collected: [
      "Renseignements sur votre compte, comme votre nom, votre adresse courriel, votre numéro de téléphone et votre langue de préférence.",
      "Renseignements sur la livraison, la facturation et les commandes nécessaires pour effectuer les transactions sur la place de marché.",
      "Renseignements sur les marchands et leurs entreprises fournis lors de l’inscription ou de la gestion de leur compte.",
      "Renseignements liés au soutien, aux litiges, aux remboursements et à la prévention de la fraude.",
      "Données techniques et d’utilisation nécessaires pour protéger, exploiter et améliorer la place de marché.",
    ],
    payment:
      "Lorsque les paiements par carte sont activés, des fournisseurs de services de paiement comme Stripe traitent les données de carte. 1LV.CA n’a pas besoin de conserver les numéros de carte en clair dans la base de données de l’application.",
    use: "Utilisation des renseignements",
    uses: [
      "Créer des comptes, authentifier les utilisateurs et offrir des services aux clients et aux marchands.",
      "Traiter les commandes, les paiements, les livraisons, les retours, les litiges et les remboursements.",
      "Prévenir la fraude, les abus et les incidents de sécurité.",
      "Offrir du soutien et assurer les communications liées à la place de marché.",
      "Effectuer des analyses, améliorer le rendement de la place de marché et respecter nos obligations légales et réglementaires.",
    ],
    platform: "Plateforme centrale de TAKATAK pour les clients et les marchands",
    identity:
      "1LV.CA fait partie des entreprises gérées par TAKATAK. Lorsque la loi le permet, nous pouvons transmettre à la plateforme centrale de TAKATAK des données normalisées sur les activités des clients et des marchands, les commandes et les relations commerciales. Elles servent à reconnaître les comptes d’une même personne, à gérer les relations avec la clientèle et les comptes dans plusieurs services, à offrir du soutien, à assurer la sécurité et à produire des rapports.",
    merchantAccess:
      "TAKATAK peut reconnaître qu’une même personne fait affaire avec plusieurs entreprises ou plateformes qu’elle gère. Ce rapprochement ne donne pas à un marchand de 1LV.CA un accès illimité aux activités de cette personne auprès d’autres marchands ou entreprises. Chaque marchand a uniquement accès aux renseignements nécessaires à sa propre relation avec cette personne et à ses commandes sur la place de marché.",
    sharing: "Communication des renseignements",
    sharingIntro:
      "Nous pouvons communiquer des renseignements aux destinataires suivants dans la seule mesure raisonnablement nécessaire au fonctionnement de la place de marché.",
    recipients: [
      "Les marchands qui exécutent une commande, uniquement pour les renseignements nécessaires à cette commande.",
      "Les fournisseurs de services de paiement, d’hébergement, de communication, de prévention de la fraude, d’analyse et de livraison.",
      "Les systèmes et le personnel autorisé de TAKATAK aux fins décrites ci-dessus.",
      "Les autorités publiques, les organismes de réglementation, les forces de l’ordre ou les parties à une procédure judiciaire, lorsque la loi l’exige ou le permet.",
    ],
    outside: "Traitement à l’extérieur du Québec ou du Canada",
    processing:
      "Certains fournisseurs peuvent traiter ou conserver des renseignements à l’extérieur du Québec ou du Canada. Dans ce cas, nous évaluons les services et les mesures de protection en fonction de la sensibilité des renseignements et de l’usage prévu. Nous appliquons des mesures contractuelles ou techniques lorsque cela convient.",
    retention: "Conservation et suppression",
    deletion:
      "Nous conservons les renseignements personnels uniquement pendant la durée raisonnablement nécessaire aux fins décrites dans cette politique, notamment pour tenir les registres de transactions, prévenir la fraude, assurer la comptabilité, régler les litiges et respecter nos obligations légales. La durée de conservation peut varier selon le type de dossier. Lorsque la conservation n’est plus nécessaire, nous supprimons les renseignements, les anonymisons ou les traitons autrement conformément aux exigences applicables.",
    rights: "Vos droits en matière de vie privée",
    consent:
      "Sous réserve des lois et des exceptions applicables, vous pouvez demander l’accès aux renseignements personnels qui vous concernent ou leur rectification. Vous pouvez retirer votre consentement lorsque celui-ci constitue le fondement juridique d’une utilisation. Nous devons tout de même conserver ou utiliser certains renseignements pour effectuer des transactions, protéger la place de marché ou respecter nos obligations légales.",
    security: "Sécurité",
    safeguards:
      "Pour réduire les risques, nous limitons les accès selon les rôles, protégeons les données au niveau des lignes de la base de données, restreignons les fonctions administratives, chiffrons les données en transit et utilisons l’infrastructure de paiement de tiers. Aucun système ne garantit une sécurité absolue. Nous maintenons des procédures pour enquêter sur les incidents présumés de confidentialité ou de sécurité et y réagir.",
    contact: "Nous joindre",
    privacyContact:
      "est la personne à contacter pour toute question sur la protection des renseignements personnels.",
    contactIntro:
      "Pour toute question sur la confidentialité ou l’accès à vos renseignements, écrivez à",
    verification:
      "Nous pourrions devoir vérifier votre identité avant de communiquer ou de modifier des renseignements propres à votre compte.",
  },
  ES: {
    kicker: "Privacidad",
    title: "Política de privacidad",
    effective: "Vigente desde el 30 de septiembre de 2026.",
    intro:
      "Esta política explica cómo trata 1LV.CA la información personal de quienes compran, venden o usan la plataforma de otras maneras. Nuestro programa de privacidad tiene en cuenta los requisitos canadienses aplicables, incluidos los del sector privado de Quebec y, cuando corresponda, la Ley de Protección de la Información Personal y Documentos Electrónicos de Canadá (PIPEDA, por sus siglas en inglés).",
    collect: "Información que recopilamos",
    collectIntro: "La información que podemos recopilar depende de cómo uses 1LV.CA.",
    collected: [
      "Datos de tu cuenta, como nombre, correo electrónico, número de teléfono e idioma preferido.",
      "Datos de envío, facturación y pedidos necesarios para completar las transacciones en la plataforma.",
      "Información sobre los vendedores y sus empresas que se facilita durante el registro y la gestión de sus cuentas.",
      "Información relacionada con la asistencia, las disputas, los reembolsos y la prevención del fraude.",
      "Información técnica y de uso necesaria para proteger, operar y mejorar la plataforma.",
    ],
    payment:
      "Cuando se habilitan los pagos con tarjeta, proveedores de servicios de pago como Stripe procesan los datos de las tarjetas. 1LV.CA no necesita guardar los números de tarjeta sin procesar en la base de datos de la aplicación.",
    use: "Cómo usamos la información",
    uses: [
      "Crear cuentas, autenticar a los usuarios y prestar servicios a clientes y vendedores.",
      "Gestionar pedidos, pagos, envíos, devoluciones, disputas y reembolsos.",
      "Prevenir el fraude, los abusos y los incidentes de seguridad.",
      "Prestar asistencia y gestionar las comunicaciones de la plataforma.",
      "Realizar análisis, mejorar el rendimiento de la plataforma y cumplir las obligaciones legales y reglamentarias.",
    ],
    platform: "Plataforma central de TAKATAK para clientes y vendedores",
    identity:
      "1LV.CA forma parte del grupo de empresas gestionadas por TAKATAK. Cuando lo permita la ley, podremos enviar a la plataforma central de TAKATAK datos normalizados sobre la actividad de clientes y vendedores, pedidos y relaciones comerciales. Estos datos sirven para identificar cuentas de una misma persona, gestionar las relaciones con los clientes y las cuentas en varios servicios, prestar asistencia, proteger los sistemas y elaborar informes.",
    merchantAccess:
      "TAKATAK puede reconocer que una misma persona interactúa con varias empresas o plataformas que gestiona. Esta vinculación de identidades no da a un vendedor de 1LV.CA acceso ilimitado a la actividad de esa persona con otros vendedores o empresas. El acceso de cada vendedor se limita a la información necesaria para su propia relación con esa persona y sus pedidos en la plataforma.",
    sharing: "Cuándo compartimos la información",
    sharingIntro:
      "Podemos compartir información con los siguientes destinatarios solo en la medida razonablemente necesaria para el funcionamiento de la plataforma.",
    recipients: [
      "Los vendedores que preparan un pedido, únicamente en cuanto a la información necesaria para atenderlo.",
      "Los proveedores de servicios de pago, alojamiento, comunicaciones, prevención del fraude, análisis y entrega.",
      "Los sistemas y el personal autorizado de TAKATAK para los fines indicados anteriormente.",
      "Las autoridades gubernamentales, los organismos reguladores, las fuerzas del orden o las partes en un proceso judicial cuando la ley lo exija o permita.",
    ],
    outside: "Tratamiento fuera de Quebec o Canadá",
    processing:
      "Algunos proveedores pueden tratar o almacenar información fuera de Quebec o Canadá. En esos casos, evaluamos el servicio y las medidas de protección en función de la sensibilidad y la finalidad de la información. Cuando corresponde, aplicamos protecciones contractuales o técnicas.",
    retention: "Conservación y eliminación",
    deletion:
      "Conservamos la información personal solo durante el tiempo razonablemente necesario para los fines descritos en esta política, entre ellos el registro de transacciones, la prevención del fraude, la contabilidad, la gestión de disputas y el cumplimiento de obligaciones legales. Los plazos de conservación pueden variar según el tipo de registro. Cuando ya no sea necesario conservar la información, la eliminamos, la anonimizamos o la tratamos de otra forma conforme a los requisitos aplicables.",
    rights: "Tus derechos de privacidad",
    consent:
      "Con sujeción a la legislación y a las excepciones aplicables, puedes solicitar el acceso a tu información personal o su corrección. Puedes retirar tu consentimiento cuando sea el fundamento jurídico del uso de la información. Algunos datos deben seguir conservándose o utilizándose para completar transacciones, proteger la plataforma o cumplir obligaciones legales.",
    security: "Seguridad",
    safeguards:
      "Para reducir los riesgos, usamos controles de acceso según la función de cada usuario, seguridad a nivel de fila en la base de datos, funciones administrativas restringidas, cifrado de los datos en tránsito e infraestructura de pago de terceros. Ningún sistema puede garantizar una seguridad absoluta. Contamos con procedimientos para investigar posibles incidentes de confidencialidad o seguridad y responder a ellos.",
    contact: "Contacto",
    privacyContact: "es la persona de contacto para asuntos de privacidad.",
    contactIntro: "Para consultas sobre la privacidad o el acceso a tus datos, escribe a",
    verification:
      "Es posible que debamos verificar tu identidad antes de facilitar o modificar información específica de tu cuenta.",
  },
};

function Privacy() {
  const language = useOneLvLanguage();
  const copy = policies[language];
  return (
    <ContentPage kicker={copy.kicker} title={copy.title}>
      <PrivacyPreferences />
      <article
        lang={language.toLowerCase()}
        className="space-y-3 leading-7 [&_h2]:mt-7 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-navy [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6"
      >
        <p>
          <strong>{copy.effective}</strong> {copy.intro}
        </p>
        <h2>{copy.collect}</h2>
        <p>{copy.collectIntro}</p>
        <ul>
          {copy.collected.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{copy.payment}</p>

        <h2>{copy.use}</h2>
        <ul>
          {copy.uses.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <h2>{copy.platform}</h2>
        <p>{copy.identity}</p>
        <p>{copy.merchantAccess}</p>

        <h2>{copy.sharing}</h2>
        <p>{copy.sharingIntro}</p>
        <ul>
          {copy.recipients.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <h2>{copy.outside}</h2>
        <p>{copy.processing}</p>

        <h2>{copy.retention}</h2>
        <p>{copy.deletion}</p>

        <h2>{copy.rights}</h2>
        <p>{copy.consent}</p>

        <h2>{copy.security}</h2>
        <p>{copy.safeguards}</p>

        <h2>{copy.contact}</h2>
        <p>
          <strong>Pierre Lévesque</strong> {copy.privacyContact}
        </p>
        <p>
          {copy.contactIntro}{" "}
          <a
            href="mailto:support@1lv.ca"
            className="font-semibold text-navy underline underline-offset-4"
          >
            support@1lv.ca
          </a>
          . {copy.verification}
        </p>
      </article>
    </ContentPage>
  );
}
