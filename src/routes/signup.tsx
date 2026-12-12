import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { AuthShell, authErrorText } from "@/components/AuthShell";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  requestTakatakPhoneLoginCode,
  verifyTakatakPhoneLoginCode,
} from "@/lib/takatak-auth.functions";
import { formatCanadianPhone } from "./login";

export const Route = createFileRoute("/signup")({
  component: Signup,
  head: () => ({ meta: [{ title: "Create your account — 1LV.CA" }] }),
});

function Signup() {
  const t = languageText(useOneLvLanguage());
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [stage, setStage] = useState<"details" | "code">("details");
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();

  const formatted = formatCanadianPhone(phone);

  const sendCode = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;

    const cleanName = name.trim();

    if (!cleanName) {
      toast.error(
        t("Enter your full name.", "Entrez votre nom complet.", "Ingresa tu nombre completo."),
      );
      return;
    }
    if (!formatted) {
      toast.error(
        t(
          "Enter a valid Canadian mobile number.",
          "Entrez un numéro de cellulaire canadien valide.",
          "Ingresa un número de celular canadiense válido.",
        ),
      );
      return;
    }
    if (!terms) {
      toast.error(
        t(
          "Please accept the terms and privacy policy.",
          "Veuillez accepter les conditions et la politique de confidentialité.",
          "Acepta los términos y la política de privacidad.",
        ),
      );
      return;
    }

    setLoading(true);
    const result = await requestTakatakPhoneLoginCode({
      data: {
        phone: formatted,
        intent: "signup",
        fullName: cleanName,
      },
    });
    setLoading(false);

    if (!result.ok) {
      toast.error(
        result.setupRequired
          ? t(
              "Secure account verification is temporarily unavailable.",
              "La vérification du compte est temporairement indisponible.",
              "La verificación de la cuenta no está disponible temporalmente.",
            )
          : authErrorText(result.error, t),
      );
      return;
    }

    setStage("code");
    toast.success(
      t(
        "Verification code sent.",
        "Code de vérification envoyé.",
        "Código de verificación enviado.",
      ),
    );
  };

  const verifyCode = async (event: FormEvent) => {
    event.preventDefault();
    if (loading || !formatted || code.length !== 6) return;

    setLoading(true);
    const result = await verifyTakatakPhoneLoginCode({
      data: {
        phone: formatted,
        code,
        intent: "signup",
        termsAccepted: terms,
        marketingOptIn: marketing,
      },
    });

    if (!result.ok) {
      setLoading(false);
      toast.error(
        result.setupRequired
          ? t(
              "Secure account verification is temporarily unavailable.",
              "La vérification du compte est temporairement indisponible.",
              "La verificación de la cuenta no está disponible temporalmente.",
            )
          : authErrorText(result.error, t),
      );
      return;
    }

    const { error } = await supabase.auth.setSession({
      access_token: result.accessToken,
      refresh_token: result.refreshToken,
    });
    setLoading(false);

    if (error) {
      toast.error(
        t(
          "Your identity was verified, but the local 1LV session could not start.",
          "Votre identité a été vérifiée, mais la session 1LV n’a pas pu démarrer.",
          "Se verificó tu identidad, pero no se pudo iniciar la sesión de 1LV.",
        ),
      );
      return;
    }

    toast.success(
      t(
        "Account verified securely",
        "Compte vérifié en toute sécurité",
        "Cuenta verificada de forma segura",
      ),
    );
    nav({ to: "/role-select" });
  };

  return (
    <AuthShell
      title={t(
        "Create your 1LV.CA account",
        "Créez votre compte 1LV.CA",
        "Crea tu cuenta de 1LV.CA",
      )}
      subtitle={t(
        "One verified GROUPE TAKATAK identity, one private 1LV marketplace profile.",
        "Une identité vérifiée par GROUPE TAKATAK et un profil privé sur 1LV.",
        "Una identidad verificada por GROUPE TAKATAK y un perfil privado en 1LV.",
      )}
      footer={
        <>
          {t("Already a member?", "Déjà membre ?", "¿Ya tienes cuenta?")}{" "}
          <Link to="/login" className="font-semibold text-electric hover:underline">
            {t("Sign in", "Se connecter", "Iniciar sesión")}
          </Link>
        </>
      }
    >
      {stage === "details" ? (
        <form onSubmit={sendCode} className="space-y-3">
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            {t(
              "GROUPE TAKATAK verifies your master identity. 1LV receives only the identity information authorized for this marketplace and keeps its business data separate from every other company.",
              "GROUPE TAKATAK vérifie votre identité principale. 1LV reçoit uniquement les renseignements d’identité autorisés pour ce marché et conserve ses données commerciales séparément de celles des autres entreprises.",
              "GROUPE TAKATAK verifica tu identidad principal. 1LV solo recibe los datos de identidad autorizados para este mercado y mantiene sus datos comerciales separados de los de otras empresas.",
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-navy">
              {t("Full name", "Nom complet", "Nombre completo")}
            </span>
            <input
              required
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-md border border-border px-3 py-2 text-sm outline-none focus:border-electric"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-navy">
              {t("Mobile number", "Numéro de cellulaire", "Número de celular")}
            </span>
            <input
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              aria-invalid={Boolean(phone && !formatted)}
              aria-describedby={phone && !formatted ? "phone-error" : undefined}
              placeholder="(555) 123-4567"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="w-full rounded-md border border-border px-3 py-2 text-sm outline-none focus:border-electric"
            />
            {phone && !formatted && (
              <span id="phone-error" role="status" className="mt-1 block text-xs text-destructive">
                {t(
                  "Enter a valid Canadian number (10 digits, or starting with +1).",
                  "Entrez un numéro canadien valide de 10 chiffres, avec ou sans l’indicatif +1.",
                  "Ingresa un número canadiense válido de 10 dígitos, con o sin el prefijo +1.",
                )}
              </span>
            )}
          </label>

          <label className="flex items-start gap-2 text-xs">
            <input
              type="checkbox"
              required
              checked={terms}
              onChange={(event) => setTerms(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-electric"
            />
            <span className="text-muted-foreground">
              {t("I agree to the", "J’accepte les", "Acepto los")}{" "}
              <Link to="/terms" className="font-semibold text-electric hover:underline">
                {t("Terms", "conditions d’utilisation", "términos de uso")}
              </Link>{" "}
              {t("and", "et la", "y la")}{" "}
              <Link to="/privacy" className="font-semibold text-electric hover:underline">
                {t("Privacy Policy", "politique de confidentialité", "política de privacidad")}
              </Link>
              .
            </span>
          </label>

          <label className="flex items-start gap-2 text-xs">
            <input
              type="checkbox"
              checked={marketing}
              onChange={(event) => setMarketing(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-electric"
            />
            <span className="text-muted-foreground">
              {t(
                "I agree to receive promotional emails or texts from 1LV.CA about deals, coupons, and new arrivals. I can unsubscribe at any time. For questions, contact support@1lv.ca.",
                "J’accepte de recevoir des courriels ou des textos promotionnels de 1LV.CA sur les offres, les coupons et les nouveautés. Je peux me désabonner en tout temps. Pour toute question, écrivez à support@1lv.ca.",
                "Acepto recibir correos electrónicos o mensajes de texto promocionales de 1LV.CA sobre ofertas, cupones y novedades. Puedo cancelar mi suscripción en cualquier momento. Si tengo preguntas, puedo escribir a support@1lv.ca.",
              )}
            </span>
          </label>

          <button
            disabled={loading || !formatted || !terms}
            className="w-full rounded-md bg-electric px-4 py-2.5 text-sm font-bold text-electric-foreground hover:opacity-90 disabled:opacity-60"
          >
            {loading
              ? t("Sending…", "Envoi en cours…", "Enviando…")
              : t(
                  "Verify phone and create account",
                  "Vérifier le numéro et créer un compte",
                  "Verificar el número y crear una cuenta",
                )}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="space-y-3">
          <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
            {t(
              "A GROUPE TAKATAK verification code was sent to",
              "Un code de vérification de GROUPE TAKATAK a été envoyé au",
              "Se envió un código de verificación de GROUPE TAKATAK al número",
            )}{" "}
            <strong>{formatted}</strong>.
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-navy">
              {t("6-digit code", "Code à 6 chiffres", "Código de 6 dígitos")}
            </span>
            <input
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              className="w-full rounded-md border border-border px-3 py-2 text-center text-lg font-bold tracking-[0.4em] outline-none focus:border-electric"
            />
          </label>

          <button
            disabled={loading || code.length !== 6}
            className="w-full rounded-md bg-electric px-4 py-2.5 text-sm font-bold text-electric-foreground hover:opacity-90 disabled:opacity-60"
          >
            {loading
              ? t("Verifying…", "Vérification en cours…", "Verificando…")
              : t("Verify and continue", "Vérifier et continuer", "Verificar y continuar")}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setStage("details");
              setCode("");
            }}
            className="w-full text-xs font-semibold text-muted-foreground hover:text-navy"
          >
            ←{" "}
            {t(
              "Change account details",
              "Modifier les renseignements du compte",
              "Modificar los datos de la cuenta",
            )}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
