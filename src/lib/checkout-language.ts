import type { OneLvLanguage } from "@/hooks/use-1lv-language";
import type { CanadianProvince } from "@/lib/canada-commerce";
import { formatLocalizedCAD, languageText } from "@/lib/marketplace-language";

export function checkoutText(language: OneLvLanguage) {
  const t = languageText(language);
  return {
    amount: (value: number) => formatLocalizedCAD(value, language),
    cart: t("Your cart", "Votre panier", "Tu carrito"),
    itemCount: (count: number) =>
      count === 1
        ? t("1 item", "1 article", "1 artículo")
        : t(`${count} items`, `${count} articles`, `${count} artículos`),
    syncing: t(
      "Synchronizing your cart…",
      "Synchronisation du panier…",
      "Sincronizando tu carrito…",
    ),
    syncError: t(
      "We couldn’t sync your saved cart. Your changes are still here. Try again before checkout.",
      "La synchronisation du panier a échoué. Vos modifications sont conservées ici. Réessayez avant de passer la commande.",
      "No se pudo sincronizar tu carrito. Tus cambios siguen aquí. Inténtalo de nuevo antes de hacer el pedido.",
    ),
    retrySync: t(
      "Retry cart sync",
      "Réessayer la synchronisation",
      "Volver a sincronizar el carrito",
    ),
    empty: t("Your cart is empty", "Votre panier est vide", "Tu carrito está vacío"),
    browse: t(
      "Browse our categories to get started.",
      "Explorez nos catégories pour commencer.",
      "Explora nuestras categorías para empezar.",
    ),
    startShopping: t("Start shopping", "Commencer à magasiner", "Empezar a comprar"),
    soldBy: t("Sold by", "Vendu par", "Vendido por"),
    unavailable: t(
      "Currently unavailable. Remove this item to continue.",
      "Article indisponible. Retirez-le pour continuer.",
      "Artículo no disponible. Elimínalo para continuar.",
    ),
    stock: (max: number) =>
      t(
        `Only ${max} left in stock. Adjust the quantity.`,
        `Stock restant de ${max}. Ajustez la quantité.`,
        `Quedan ${max} en stock. Ajusta la cantidad.`,
      ),
    quantityFor: (title: string) =>
      t(`Quantity for ${title}`, `Quantité pour ${title}`, `Cantidad de ${title}`),
    remove: (title: string) => t(`Remove ${title}`, `Retirer ${title}`, `Eliminar ${title}`),
    promotions: t(
      "Promotions are verified before payment",
      "Vérification des promotions avant le paiement",
      "Verificamos las promociones antes del pago",
    ),
    validPromotions: t(
      "Only verified promotions reduce your order total.",
      "Seules les promotions validées réduisent le total de votre commande.",
      "Solo las promociones verificadas reducen el total de tu pedido.",
    ),
    canadaShipping: t("Shipping (Canada)", "Livraison (Canada)", "Envío (Canadá)"),
    tax: t("Sales tax", "Taxes de vente", "Impuestos sobre las ventas"),
    taxByProvince: t(
      "Based on the delivery province",
      "Selon la province de livraison",
      "Según la provincia de entrega",
    ),
    beforeTax: t("Before tax", "Avant taxes", "Antes de impuestos"),
    syncFirst: t(
      "Sync cart before checkout",
      "Synchronisez le panier avant de commander",
      "Sincroniza el carrito antes de hacer el pedido",
    ),
    updateItems: t(
      "Update unavailable items",
      "Modifier les articles indisponibles",
      "Revisar artículos no disponibles",
    ),
    proceed: t("Proceed to checkout", "Passer à la caisse", "Finalizar compra"),
    protection: t("Buyer protection", "Protection des acheteurs", "Protección al comprador"),
    verifiedTotal: t("Verified totals", "Totaux vérifiés", "Totales verificados"),
    returns: t(
      "Return terms apply",
      "Retours sous conditions",
      "Devoluciones sujetas a condiciones",
    ),
    secure: t("Secure checkout", "Paiement sécurisé", "Pago seguro"),

    summary: t("Order summary", "Sommaire de la commande", "Resumen del pedido"),
    quantity: t("Quantity", "Quantité", "Cantidad"),
    subtotal: t("Subtotal", "Sous-total", "Subtotal"),
    checkingRates: t(
      "Checking delivery rates…",
      "Vérification des frais de livraison…",
      "Consultando las tarifas de envío…",
    ),
    ratesUnavailable: t(
      "Delivery rates are unavailable. Try again before placing your order.",
      "Les frais de livraison sont indisponibles. Réessayez avant de passer la commande.",
      "No se pudieron consultar las tarifas de envío. Inténtalo de nuevo antes de hacer el pedido.",
    ),
    retryRates: t(
      "Check delivery rates again",
      "Revérifier les frais de livraison",
      "Volver a consultar las tarifas",
    ),
    shipping: t("Shipping", "Livraison", "Envío"),
    free: t("Free", "Gratuite", "Gratis"),
    confirmed: t(
      "Confirmed at checkout",
      "Confirmation à la caisse",
      "Se confirma al finalizar la compra",
    ),
    promotion: t("Promotion", "Promotion", "Promoción"),
    estimatedTax: t("Estimated tax", "Taxes estimées", "Impuestos estimados"),
    currencyNote: t(
      "All amounts are in Canadian dollars. Shipping and estimated tax are confirmed before payment.",
      "Tous les montants sont en dollars canadiens. Les frais de livraison et les taxes estimées sont confirmés avant le paiement.",
      "Todos los importes están en dólares canadienses. El envío y los impuestos estimados se confirman antes del pago.",
    ),

    checkout: t("Checkout", "Caisse", "Finalizar compra"),
    protected: t(
      "Protected Canadian checkout",
      "Paiement protégé au Canada",
      "Pago protegido en Canadá",
    ),
    completePayment: t("Complete your payment", "Finalisez votre paiement", "Completa el pago"),
    order: t("Order", "Commande", "Pedido"),
    contact: t("Contact", "Coordonnées", "Datos de contacto"),
    receipt: t(
      "Receipt and delivery updates",
      "Reçu et suivi de livraison",
      "Recibo y avisos de entrega",
    ),
    email: t("Email", "Courriel", "Correo electrónico"),
    emailExample: t("you@example.com", "vous@example.com", "tu@example.com"),
    phone: t("Phone", "Téléphone", "Teléfono"),
    linked: t(
      "This order will be linked to your account.",
      "Cette commande sera liée à votre compte.",
      "Este pedido se vinculará a tu cuenta.",
    ),
    signInRequired: t(
      "Please sign in before checkout.",
      "Connectez-vous avant de passer votre commande.",
      "Inicia sesión antes de hacer el pedido.",
    ),
    guest: t(
      "You can check out as a guest or sign in to save this order in your account.",
      "Vous pouvez commander sans compte ou vous connecter pour enregistrer cette commande dans votre compte.",
      "Puedes comprar como invitado o iniciar sesión para guardar el pedido en tu cuenta.",
    ),
    shippingAddress: t("Shipping address", "Adresse de livraison", "Dirección de envío"),
    firstName: t("First name", "Prénom", "Nombre"),
    lastName: t("Last name", "Nom de famille", "Apellidos"),
    street: t("Street address", "Numéro et rue", "Calle y número"),
    city: t("City", "Ville", "Ciudad"),
    province: t("Province or territory", "Province ou territoire", "Provincia o territorio"),
    postalCode: t("Postal code", "Code postal", "Código postal"),
    postalHint: t("Example", "Exemple", "Ejemplo"),
    country: t("Country", "Pays", "País"),
    canada: t("Canada", "Canada", "Canadá"),
    taxNote: t(
      "Estimated taxes update with your delivery province or territory. Final taxes may vary by product and applicable rules.",
      "Les taxes estimées varient selon la province ou le territoire de livraison. Les taxes finales dépendent des produits et des règles applicables.",
      "Los impuestos estimados cambian según la provincia o el territorio de entrega. Los impuestos finales dependen del producto y de las normas aplicables.",
    ),
    promoPayment: t("Promotion and payment", "Promotion et paiement", "Promoción y pago"),
    promoCode: t(
      "Promotion code (optional)",
      "Code promotionnel (facultatif)",
      "Código promocional (opcional)",
    ),
    promoPlaceholder: t("Enter a code", "Entrez un code", "Ingresa un código"),
    promoNote: t(
      "We check dates, minimum spend, usage limits and eligible products. You’ll see your savings before paying by card.",
      "Nous vérifions les dates, le montant minimum, les limites d’utilisation et les produits admissibles. Vos économies s’afficheront avant le paiement par carte.",
      "Verificamos las fechas, el importe mínimo, los límites de uso y los productos elegibles. Verás el descuento antes de pagar con tarjeta.",
    ),
    nextStep: t(
      "Enter your payment details securely in the next step.",
      "Vous pourrez saisir vos renseignements de paiement en toute sécurité à la prochaine étape.",
      "En el siguiente paso podrás ingresar tus datos de pago de forma segura.",
    ),
    pendingOnly: t(
      "Card payments are unavailable. Your order will be saved with payment pending.",
      "Le paiement par carte est indisponible. Votre commande sera enregistrée en attente de paiement.",
      "El pago con tarjeta no está disponible. Tu pedido se guardará con el pago pendiente.",
    ),
    signIn: t("Sign in to checkout", "Se connecter pour commander", "Iniciar sesión para comprar"),
    syncFailed: t(
      "Cart sync failed. No order has been placed.",
      "La synchronisation du panier a échoué. Aucune commande n’a été passée.",
      "No se pudo sincronizar el carrito. No se ha realizado ningún pedido.",
    ),
    stockError: t(
      "Some items are unavailable or exceed remaining stock.",
      "Certains articles sont indisponibles ou dépassent le stock restant.",
      "Hay artículos no disponibles o con existencias insuficientes.",
    ),
    review: t("Review your cart", "Vérifier votre panier", "Revisar el carrito"),
    continue: t("Continue to payment", "Passer au paiement", "Continuar al pago"),
    place: t("Place order", "Passer la commande", "Hacer el pedido"),
    demo: t("Demo checkout only", "Commande de démonstration", "Pedido de demostración"),
    demoNote: t(
      "No charge was made. Live products require configured payments.",
      "Aucun montant n’a été débité. Les achats réels nécessitent un service de paiement configuré.",
      "No se realizó ningún cargo. Las compras reales requieren un servicio de pago configurado.",
    ),
    pending: t(
      "Order saved with payment pending",
      "Commande enregistrée en attente de paiement",
      "Pedido guardado con pago pendiente",
    ),
    unpaid: t("Payment not completed", "Paiement non effectué", "Pago sin completar"),
    retryPayment: t(
      "Payment is pending. Open the order to retry when available.",
      "Le paiement est en attente. Ouvrez la commande pour réessayer dès que possible.",
      "El pago está pendiente. Abre el pedido para volver a intentarlo cuando esté disponible.",
    ),
    processing: t("Processing…", "Traitement en cours…", "Procesando…"),
  };
}

export function provinceName({ code, name }: CanadianProvince, language: OneLvLanguage) {
  const t = languageText(language);
  switch (code) {
    case "BC":
      return t(name, "Colombie-Britannique", "Columbia Británica");
    case "NB":
      return t(name, "Nouveau-Brunswick", "Nuevo Brunswick");
    case "NL":
      return t(name, "Terre-Neuve-et-Labrador", "Terranova y Labrador");
    case "NT":
      return t(name, "Territoires du Nord-Ouest", "Territorios del Noroeste");
    case "NS":
      return t(name, "Nouvelle-Écosse", "Nueva Escocia");
    case "PE":
      return t(name, "Île-du-Prince-Édouard", "Isla del Príncipe Eduardo");
    default:
      return name;
  }
}

export function checkoutError(message: string, language: OneLvLanguage) {
  const t = languageText(language);
  if (/checkout session expired/i.test(message)) {
    return t(
      "Checkout expired. Please submit again.",
      "La session a expiré. Veuillez soumettre de nouveau la commande.",
      "La sesión caducó. Vuelve a enviar el pedido.",
    );
  }
  if (/guest checkout is disabled/i.test(message)) return checkoutText(language).signInRequired;
  if (/customer email/i.test(message))
    return t(
      "Enter a valid email address.",
      "Entrez une adresse courriel valide.",
      "Ingresa un correo electrónico válido.",
    );
  if (/customer phone/i.test(message))
    return t(
      "Check your phone number.",
      "Vérifiez votre numéro de téléphone.",
      "Revisa tu número de teléfono.",
    );
  if (/postal code/i.test(message))
    return t(
      "Enter a Canadian postal code, like H2X 1Y4.",
      "Entrez un code postal canadien, par exemple H2X 1Y4.",
      "Ingresa un código postal canadiense, por ejemplo H2X 1Y4.",
    );
  if (/shipping (first name|last name|street address|address|city|province|country)/i.test(message))
    return t(
      "Check your shipping address.",
      "Vérifiez votre adresse de livraison.",
      "Revisa tu dirección de envío.",
    );
  if (/promotion code/i.test(message))
    return t(
      "Check your promotion code.",
      "Vérifiez votre code promotionnel.",
      "Revisa tu código promocional.",
    );
  if (/inventory|no longer available|quantity/i.test(message))
    return checkoutText(language).stockError;
  if (/mix of demo and live/i.test(message))
    return t(
      "Remove the demo items before checkout.",
      "Retirez les articles de démonstration avant de commander.",
      "Elimina los artículos de demostración antes de comprar.",
    );
  return t(
    "We couldn’t complete checkout. Check your order status before trying again.",
    "La commande n’a pas pu être finalisée. Vérifiez son état avant de réessayer.",
    "No se pudo completar la compra. Revisa el estado del pedido antes de volver a intentarlo.",
  );
}
