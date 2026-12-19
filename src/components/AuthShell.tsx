import type { ReactNode } from "react";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import { LanguageToggle } from "./LanguageToggle";
import { ShieldCheck, Truck, Store, BadgeCheck } from "lucide-react";
import { Logo } from "./Logo";

// Only map known responses from the 1LV bridge. Keep provider-specific
// instructions (for example, the exact retry delay) intact.
export function authErrorText(message: string, t: ReturnType<typeof languageText>) {
  switch (message) {
    case "Enter a valid Canadian phone number.":
      return t(
        message,
        "Entrez un numéro de téléphone canadien valide.",
        "Ingresa un número de teléfono canadiense válido.",
      );
    case "Enter the 6-digit verification code.":
      return t(
        message,
        "Entrez le code de vérification à six chiffres.",
        "Ingresa el código de verificación de seis dígitos.",
      );
    case "No 1LV account is linked to this verified identity. Create your 1LV account first.":
      return t(
        message,
        "Aucun compte 1LV n’est lié à cette identité vérifiée. Créez d’abord votre compte 1LV.",
        "No hay ninguna cuenta 1LV vinculada a esta identidad verificada. Primero crea tu cuenta 1LV.",
      );
    case "Your verified identity is linked to 1LV, but account setup is incomplete. Use Create an account to accept the current terms and finish setup.":
      return t(
        message,
        "Votre identité vérifiée est liée à 1LV. Sélectionnez « Créer un compte » pour accepter les conditions en vigueur et terminer l’inscription.",
        "Tu identidad verificada está vinculada a 1LV. Selecciona «Crear una cuenta» para aceptar los términos actuales y finalizar el registro.",
      );
    case "Accept the 1LV terms and privacy policy to create an account.":
      return t(
        message,
        "Acceptez les conditions et la politique de confidentialité de 1LV pour créer un compte.",
        "Acepta los términos y la política de privacidad de 1LV para crear una cuenta.",
      );
    case "Verified identity does not match this phone number.":
      return t(
        message,
        "L’identité vérifiée ne correspond pas à ce numéro de téléphone.",
        "La identidad verificada no coincide con este número de teléfono.",
      );
    default:
      return message;
  }
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = languageText(useOneLvLanguage());
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 lg:grid-cols-2">
        {/* Left — marketing / trust panel */}
        <aside className="relative hidden flex-col justify-between bg-navy p-10 text-white lg:flex">
          <div>
            <Logo variant="light" />
            <h2 className="mt-10 font-display text-3xl font-extrabold leading-tight">
              {t(
                "Canada’s marketplace for everything.",
                "Le marché canadien pour tous vos achats.",
                "El mercado canadiense para todas tus compras.",
              )}
            </h2>
            <p className="mt-3 max-w-sm text-sm text-white/70">
              {t(
                "Shop from Canadian and international sellers. Pay securely in CAD, with buyer protection and returns on eligible items.",
                "Magasinez auprès de vendeurs canadiens et internationaux. Profitez du paiement sécurisé en CAD, de la protection des acheteurs et des retours sur les articles admissibles.",
                "Compra a vendedores de Canadá y del extranjero. Paga de forma segura en CAD, con protección al comprador y devoluciones para artículos elegibles.",
              )}
            </p>
          </div>

          <ul className="grid gap-4">
            <Benefit
              icon={<ShieldCheck size={18} />}
              title={t("Secure account", "Compte sécurisé", "Cuenta segura")}
              desc={t(
                "Your account and payments are protected.",
                "Votre compte et vos paiements sont protégés.",
                "Tu cuenta y tus pagos están protegidos.",
              )}
            />
            <Benefit
              icon={<BadgeCheck size={18} />}
              title={t("Buyer protection", "Protection des acheteurs", "Protección al comprador")}
              desc={t(
                "Manage disputes and refunds from your orders.",
                "Gérez les litiges et les remboursements à partir de vos commandes.",
                "Gestiona disputas y reembolsos desde tus pedidos.",
              )}
            />
            <Benefit
              icon={<Truck size={18} />}
              title={t(
                "Canada-wide shipping",
                "Livraison partout au Canada",
                "Envíos a todo Canadá",
              )}
              desc={t(
                "Shipping rates and eligibility are confirmed at checkout.",
                "Les frais et les conditions de livraison sont confirmés à la caisse.",
                "Las tarifas y condiciones de envío se confirman al finalizar la compra.",
              )}
            />
            <Benefit
              icon={<Store size={18} />}
              title={t(
                "Tools for sellers",
                "Outils pour les vendeurs",
                "Herramientas para vendedores",
              )}
              desc={t(
                "Set up your store, submit products for approval and manage orders.",
                "Créez votre boutique, soumettez vos produits à l’approbation et gérez vos commandes.",
                "Abre tu tienda, envía productos para su aprobación y gestiona tus pedidos.",
              )}
            />
          </ul>

          <p className="text-xs text-white/50">
            © {new Date().getFullYear()} 1LV.CA —{" "}
            {t("Canadian marketplace", "Marché canadien", "Mercado canadiense")}
          </p>
        </aside>

        {/* Right — auth card */}
        <main className="flex items-center justify-center px-4 py-10">
          <div className="w-full max-w-md">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 lg:justify-end">
              <Logo className="lg:hidden" />
              <LanguageToggle />
            </div>
            <div className="rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
              <h1 className="font-display text-2xl font-extrabold text-navy">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
              <div className="mt-6">{children}</div>
            </div>
            {footer && (
              <div className="mt-4 text-center text-xs text-muted-foreground">{footer}</div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function Benefit({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-electric">
        {icon}
      </span>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-white/60">{desc}</p>
      </div>
    </li>
  );
}
