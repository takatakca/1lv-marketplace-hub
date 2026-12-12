import { useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import {
  preferenceEnabled,
  setPreference,
  showSignupInvitation,
  subscribePrivacy,
} from "@/lib/privacy-preferences";

const off = () => false;

export function SignupInvitation({ pathname }: { pathname: string }) {
  const { loading, user } = useAuth();
  const t = languageText(useOneLvLanguage());
  const visible = useSyncExternalStore(
    subscribePrivacy,
    () => showSignupInvitation(pathname, loading, Boolean(user)),
    off,
  );
  if (!visible) return null;

  return (
    <aside
      aria-label={t(
        "Account invitation",
        "Invitation à créer un compte",
        "Invitación a crear una cuenta",
      )}
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b bg-muted px-4 py-2 text-sm text-navy"
    >
      <span>
        {t("New to 1LV.CA?", "Vous découvrez 1LV.CA?", "¿Es tu primera visita a 1LV.CA?")}
      </span>
      <Link
        to="/signup"
        className="inline-flex min-h-11 items-center rounded-lg bg-navy px-4 font-semibold text-white hover:underline"
      >
        {t("Create an account", "Créer un compte", "Crear una cuenta")}
      </Link>
      <button
        type="button"
        onClick={() => setPreference("invitation", false)}
        className="min-h-11 px-2 underline underline-offset-4"
      >
        {t("Don’t show again", "Ne plus afficher", "No volver a mostrar")}
      </button>
    </aside>
  );
}

export function PrivacyPreferences() {
  const t = languageText(useOneLvLanguage());
  const history = useSyncExternalStore(subscribePrivacy, () => preferenceEnabled("history"), off);
  const invitation = useSyncExternalStore(
    subscribePrivacy,
    () => preferenceEnabled("invitation"),
    off,
  );
  const [saved, setSaved] = useState<boolean | null>(null);

  return (
    <section
      id="preferences"
      aria-labelledby="preferences-heading"
      className="mb-8 space-y-3 rounded-xl border bg-muted p-4 text-sm leading-6 text-navy"
    >
      <h2 id="preferences-heading" className="text-lg font-bold">
        {t(
          "This browser’s preferences",
          "Préférences de ce navigateur",
          "Preferencias de este navegador",
        )}
      </h2>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input
          type="checkbox"
          checked={history}
          onChange={(e) => setSaved(setPreference("history", e.target.checked))}
          className="size-5 shrink-0 accent-navy"
        />
        {t(
          "Save recent searches and viewed products",
          "Conserver les recherches récentes et les produits consultés",
          "Guardar búsquedas recientes y productos vistos",
        )}
      </label>
      <p>
        {t(
          "History is off by default. Turning it off clears both lists. Your cart, sign-in and payments are separate.",
          "L’historique est désactivé par défaut. Le désactiver efface les deux listes. Votre panier, votre connexion et vos paiements restent indépendants.",
          "El historial está desactivado de forma predeterminada. Desactivarlo borra ambas listas. El carrito, el inicio de sesión y los pagos funcionan por separado.",
        )}
      </p>
      <button
        type="button"
        className="min-h-11 underline underline-offset-4"
        onClick={() => setSaved(setPreference("history", false))}
      >
        {t(
          "Clear and disable history",
          "Effacer et désactiver l’historique",
          "Borrar y desactivar el historial",
        )}
      </button>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input
          type="checkbox"
          checked={invitation}
          onChange={(e) => setSaved(setPreference("invitation", e.target.checked))}
          className="size-5 shrink-0 accent-navy"
        />
        {t(
          "Show the signup invitation to guests",
          "Afficher l’invitation à créer un compte aux visiteurs non connectés",
          "Mostrar la invitación de registro a quienes no hayan iniciado sesión",
        )}
      </label>
      <p role="status">
        {saved === null
          ? null
          : saved
            ? t(
                "Preferences saved in this browser.",
                "Préférences enregistrées dans ce navigateur.",
                "Preferencias guardadas en este navegador.",
              )
            : t(
                "This browser could not save all changes. Check its site data settings.",
                "Le navigateur n’a pas pu enregistrer tous les changements. Vérifiez ses paramètres de données de site.",
                "El navegador no pudo guardar todos los cambios. Revisa sus ajustes de datos del sitio.",
              )}
      </p>
      <p>
        {t(
          "These choices do not change marketing consent. To withdraw consent for promotional emails or texts, contact",
          "Ces choix ne modifient pas votre consentement aux promotions. Pour retirer votre consentement aux courriels ou textos promotionnels, écrivez à",
          "Estas opciones no cambian tu consentimiento para promociones. Para retirarlo en el caso de correos o mensajes de texto promocionales, escribe a",
        )}{" "}
        <a href="mailto:support@1lv.ca" className="font-semibold underline underline-offset-4">
          support@1lv.ca
        </a>
        .
      </p>
    </section>
  );
}
