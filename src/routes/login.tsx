import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { AuthShell, authErrorText } from "@/components/AuthShell";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import {
  requestTakatakPhoneLoginCode,
  verifyTakatakPhoneLoginCode,
} from "@/lib/takatak-auth.functions";

export const Route = createFileRoute("/login")({
  component: Login,
  head: () => ({ meta: [{ title: "Sign in — 1LV.CA" }] }),
});

function Login() {
  const t = languageText(useOneLvLanguage());
  const nav = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (user) nav({ to: "/account" });
  }, [user, nav]);

  return (
    <AuthShell
      title={t("Sign in to 1LV.CA", "Connexion à 1LV.CA", "Inicia sesión en 1LV.CA")}
      subtitle={t(
        "Secure sign-in is verified by GROUPE TAKATAK.",
        "GROUPE TAKATAK vérifie votre identité à la connexion.",
        "GROUPE TAKATAK verifica tu identidad al iniciar sesión.",
      )}
      footer={
        <>
          {t("New here?", "Première visite ?", "¿Primera visita?")}{" "}
          <Link to="/signup" className="font-semibold text-electric hover:underline">
            {t("Create an account", "Créer un compte", "Crear una cuenta")}
          </Link>
        </>
      }
    >
      <div className="mb-4 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        {t(
          "GROUPE TAKATAK verifies your mobile number. 1LV then opens a session for this marketplace only. You don’t need a separate 1LV password or social login.",
          "GROUPE TAKATAK vérifie votre numéro de cellulaire. 1LV ouvre ensuite une session réservée à ce marché. Aucun mot de passe 1LV ni compte de réseau social n’est nécessaire.",
          "GROUPE TAKATAK verifica tu número de celular. 1LV abre una sesión exclusiva para este mercado. No necesitas una contraseña de 1LV ni una cuenta de redes sociales.",
        )}
      </div>
      <PhoneLogin />
    </AuthShell>
  );
}

function PhoneLogin() {
  const t = languageText(useOneLvLanguage());
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"phone" | "code">("phone");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const nav = useNavigate();

  const formatted = formatCanadianPhone(phone);

  const startCooldown = () => {
    setCooldown(30);
    const timer = window.setInterval(() => {
      setCooldown((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
  };

  const sendCode = async () => {
    if (loading || !formatted) return;
    setLoading(true);
    const result = await requestTakatakPhoneLoginCode({
      data: { phone: formatted, intent: "login" },
    });
    setLoading(false);

    if (!result.ok) {
      toast.error(
        result.setupRequired
          ? t(
              "Secure phone verification is temporarily unavailable.",
              "La vérification par téléphone est temporairement indisponible.",
              "La verificación por teléfono no está disponible temporalmente.",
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
    startCooldown();
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (loading || !formatted) return;

    setLoading(true);
    const result = await verifyTakatakPhoneLoginCode({
      data: { phone: formatted, code, intent: "login" },
    });

    if (!result.ok) {
      setLoading(false);
      toast.error(
        result.setupRequired
          ? t(
              "Secure phone verification is temporarily unavailable.",
              "La vérification par téléphone est temporairement indisponible.",
              "La verificación por teléfono no está disponible temporalmente.",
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
      t("Signed in securely", "Connexion sécurisée réussie", "Sesión iniciada de forma segura"),
    );
    nav({ to: "/account" });
  };

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-navy">
          {t(
            "Mobile number (Canada)",
            "Numéro de cellulaire (Canada)",
            "Número de celular (Canadá)",
          )}
        </span>
        <input
          type="tel"
          inputMode="tel"
          placeholder="(555) 123-4567"
          autoComplete="tel"
          aria-invalid={Boolean(phone && !formatted)}
          aria-describedby={phone && !formatted ? "phone-error" : undefined}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          disabled={stage === "code"}
          className="w-full rounded-md border border-border px-3 py-2 text-sm outline-none focus:border-electric disabled:bg-muted"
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
        {formatted && (
          <span className="mt-1 block text-xs text-muted-foreground">
            {t(
              "GROUPE TAKATAK will verify",
              "GROUPE TAKATAK vérifiera le numéro",
              "GROUPE TAKATAK verificará el número",
            )}{" "}
            {formatted}.
          </span>
        )}
      </label>

      {stage === "phone" ? (
        <button
          type="button"
          onClick={sendCode}
          disabled={!formatted || loading}
          className="w-full rounded-md bg-electric px-4 py-2.5 text-sm font-bold text-electric-foreground hover:opacity-90 disabled:opacity-60"
        >
          {loading
            ? t("Sending…", "Envoi en cours…", "Enviando…")
            : t("Send secure code", "Envoyer le code sécurisé", "Enviar código seguro")}
        </button>
      ) : (
        <form onSubmit={verify} className="space-y-3">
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
              : t("Verify and sign in", "Vérifier et se connecter", "Verificar e iniciar sesión")}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => {
                setStage("phone");
                setCode("");
              }}
              className="text-muted-foreground hover:text-navy"
            >
              ← {t("Change number", "Changer de numéro", "Cambiar número")}
            </button>
            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={sendCode}
              className="font-semibold text-electric hover:underline disabled:text-muted-foreground disabled:no-underline"
            >
              {cooldown > 0
                ? t(
                    `Resend in ${cooldown}s`,
                    `Renvoyer dans ${cooldown} s`,
                    `Reenviar en ${cooldown} s`,
                  )
                : t("Resend code", "Renvoyer le code", "Reenviar el código")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function formatCanadianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  return null;
}
