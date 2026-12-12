import { useEffect, useState } from "react";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { CANADIAN_PROVINCES, type CanadianProvinceCode } from "@/lib/canada-commerce";
import { checkoutText, provinceName } from "@/lib/checkout-language";
import { languageText } from "@/lib/marketplace-language";
import {
  listShippingAddresses,
  removeShippingAddress,
  saveShippingAddress,
  type ShippingAddressRow,
} from "@/services/shipping-addresses";

const addressFields = ["first_name", "last_name", "address", "city", "postal_code"] as const;
const action =
  "rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold text-navy hover:bg-muted focus-visible:ring-2 focus-visible:ring-electric disabled:opacity-50";
const input =
  "mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-electric";

type Props = {
  userId: string;
  onProvinceChange?: (province: CanadianProvinceCode) => void;
  disabled?: boolean;
};

// Mounted with a user-specific key in both routes. No saved address is persisted
// in browser storage, preselected for checkout or sent to a shared query cache.
export function SavedShippingAddresses({ userId, onProvinceChange, disabled }: Props) {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const labels = checkoutText(language);
  const [rows, setRows] = useState<ShippingAddressRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState<
    "saved" | "removed" | "applied" | "invalid" | "error" | "full" | null
  >(null);

  useEffect(() => {
    let active = true;
    void listShippingAddresses(userId).then(
      (result) => {
        if (active) setRows(result);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  function reload() {
    setRows(null);
    setFailed(false);
    setRemoving(null);
    setAttempt((n) => n + 1);
  }

  async function save(form: HTMLFormElement | null) {
    if (!form || busy || disabled || !rows) return;
    const data = new FormData(form);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    for (const name of addressFields) {
      const field = form.elements.namedItem(name);
      if (!(field instanceof HTMLInputElement) || !field.reportValidity() || !read(name)) {
        setMessage("invalid");
        return;
      }
    }
    setBusy(true);
    try {
      await saveShippingAddress(userId, {
        first_name: read("first_name"),
        last_name: read("last_name"),
        address: read("address"),
        city: read("city"),
        province: read("province"),
        postal_code: read("postal_code"),
        country: "Canada",
      });
      setMessage("saved");
      reload();
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      setMessage(code === "22023" ? "invalid" : code === "54000" ? "full" : "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy || disabled) return;
    setBusy(true);
    try {
      await removeShippingAddress(userId, id);
      setMessage("removed");
    } catch {
      setMessage("error");
    } finally {
      reload();
      setBusy(false);
    }
  }

  function apply(form: HTMLFormElement | null, row: ShippingAddressRow) {
    if (!form || !onProvinceChange || disabled) return;
    for (const name of addressFields) {
      const field = form.elements.namedItem(name);
      if (!(field instanceof HTMLInputElement)) {
        setMessage("error");
        return;
      }
      field.value = row.shipping_address[name];
    }
    onProvinceChange(row.shipping_address.province);
    setMessage("applied");
  }

  const messages = {
    saved: t(
      "Address saved to your account.",
      "Adresse enregistrée dans votre compte.",
      "Dirección guardada en tu cuenta.",
    ),
    removed: t(
      "Saved address removed.",
      "Adresse retirée de votre compte.",
      "Dirección eliminada de tu cuenta.",
    ),
    applied: t(
      "Address filled in. Review it before ordering.",
      "Adresse remplie. Vérifiez-la avant de commander.",
      "Dirección completada. Revísala antes del pedido.",
    ),
    invalid: t(
      "Check the address and Canadian postal code.",
      "Vérifiez l’adresse et le code postal canadien.",
      "Revisa la dirección y el código postal canadiense.",
    ),
    full: t(
      "You can save 10 addresses. Remove one from your account first.",
      "Vous pouvez conserver 10 adresses. Retirez-en une de votre compte.",
      "Puedes guardar 10 direcciones. Elimina una de tu cuenta primero.",
    ),
    error: t(
      "Change unconfirmed. Check your addresses and try again.",
      "Modification non confirmée. Vérifiez vos adresses et réessayez.",
      "Cambio sin confirmar. Revisa tus direcciones e inténtalo de nuevo.",
    ),
  };
  const saveLabel = t(
    "Save this address to my account",
    "Enregistrer cette adresse dans mon compte",
    "Guardar esta dirección en mi cuenta",
  );
  const heading = t(
    "Saved shipping addresses",
    "Adresses de livraison enregistrées",
    "Direcciones de envío guardadas",
  );

  return (
    <section
      aria-label={heading}
      className={
        onProvinceChange
          ? "mt-4 space-y-3 border-t pt-4"
          : "mt-6 space-y-3 rounded-xl border border-border bg-card p-5"
      }
    >
      <h3 className="font-bold text-navy">{heading}</h3>
      <p role="status" className="text-sm text-navy empty:hidden">
        {message && messages[message]}
      </p>
      {failed ? (
        <div role="alert" className="space-y-2 text-sm">
          <p>
            {t(
              "Saved addresses are unavailable.",
              "Adresses enregistrées indisponibles.",
              "Direcciones guardadas no disponibles.",
            )}
          </p>
          <button type="button" onClick={reload} className={action}>
            {t("Retry", "Réessayer", "Reintentar")}
          </button>
        </div>
      ) : !rows ? (
        <p role="status" className="text-sm">
          {t("Loading addresses…", "Chargement des adresses…", "Cargando direcciones…")}
        </p>
      ) : (
        <>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t(
                "No saved addresses yet.",
                "Aucune adresse enregistrée.",
                "No tienes direcciones guardadas.",
              )}
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {rows.map((row) => {
                const a = row.shipping_address;
                return (
                  <li
                    key={row.id}
                    className="space-y-2 break-words rounded-md border border-border p-3 text-sm"
                  >
                    <p>
                      {a.first_name} {a.last_name}
                      <br />
                      {a.address}
                      <br />
                      {a.city}, {a.province} {a.postal_code}
                    </p>
                    {onProvinceChange ? (
                      <button
                        type="button"
                        className={action}
                        disabled={busy || disabled}
                        onClick={(e) => apply(e.currentTarget.form, row)}
                      >
                        {t("Use this address", "Utiliser cette adresse", "Usar esta dirección")}
                      </button>
                    ) : removing === row.id ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={action}
                          disabled={busy}
                          onClick={() => void remove(row.id)}
                        >
                          {t("Confirm removal", "Confirmer le retrait", "Confirmar eliminación")}
                        </button>
                        <button
                          type="button"
                          className={action}
                          disabled={busy}
                          onClick={() => setRemoving(null)}
                        >
                          {t("Cancel", "Annuler", "Cancelar")}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={action}
                        disabled={busy}
                        onClick={() => setRemoving(row.id)}
                      >
                        {t("Remove", "Retirer", "Eliminar")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {onProvinceChange ? (
            <button
              type="button"
              className={action}
              disabled={busy || disabled}
              onClick={(e) => void save(e.currentTarget.form)}
            >
              {saveLabel}
            </button>
          ) : (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-electric">
                {t(
                  "Add a Canadian address",
                  "Ajouter une adresse canadienne",
                  "Añadir una dirección canadiense",
                )}
              </summary>
              <form
                className="mt-3 grid gap-3 text-sm sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save(e.currentTarget);
                }}
              >
                <label>
                  {labels.firstName}
                  <input
                    name="first_name"
                    autoComplete="given-name"
                    required
                    maxLength={100}
                    className={input}
                  />
                </label>
                <label>
                  {labels.lastName}
                  <input
                    name="last_name"
                    autoComplete="family-name"
                    required
                    maxLength={100}
                    className={input}
                  />
                </label>
                <label>
                  {labels.street}
                  <input
                    name="address"
                    autoComplete="street-address"
                    required
                    maxLength={200}
                    className={input}
                  />
                </label>
                <label>
                  {labels.city}
                  <input
                    name="city"
                    autoComplete="address-level2"
                    required
                    maxLength={100}
                    className={input}
                  />
                </label>
                <label>
                  {labels.province}
                  <select
                    name="province"
                    required
                    autoComplete="address-level1"
                    defaultValue=""
                    className={input}
                  >
                    <option disabled value="">
                      —
                    </option>
                    {CANADIAN_PROVINCES.map((p) => (
                      <option key={p.code} value={p.code}>
                        {provinceName(p, language)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {labels.postalCode}
                  <input
                    name="postal_code"
                    autoComplete="postal-code"
                    required
                    maxLength={7}
                    placeholder="H2X 1Y4"
                    className={input}
                  />
                </label>
                <button type="submit" className={action} disabled={busy}>
                  {saveLabel}
                </button>
              </form>
            </details>
          )}
        </>
      )}
    </section>
  );
}
