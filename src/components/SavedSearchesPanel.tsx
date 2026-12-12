import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Bookmark, Check, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  formatLocalizedCAD,
  languageText,
  localeFor,
  type OneLvLanguage,
} from "@/lib/marketplace-language";
import { useAuth } from "@/hooks/use-auth";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import {
  deleteMySavedSearch,
  listMySavedSearchAlerts,
  listMySavedSearches,
  markMySavedSearchAlertsRead,
  setMySavedSearchAlertsEnabled,
  type SavedSearchFilters,
  type SavedSearchSummary,
} from "@/services/saved-searches";

const searchesKey = (userId: string) => ["saved-searches", userId] as const;
const alertsKey = (userId: string) => ["saved-search-alerts", userId] as const;

function searchLocation(query: string, filters: SavedSearchFilters) {
  return {
    q: query,
    category: filters.category_slug ?? "",
    minPrice: filters.min_price,
    maxPrice: filters.max_price,
    freeShipping: false,
    canadian: Boolean(filters.canadian_only),
    sale: Boolean(filters.sale_only),
    rating: filters.min_rating ?? 0,
    sort: "relevance" as const,
  };
}

function filterDescription(filters: SavedSearchFilters, language: OneLvLanguage) {
  const t = languageText(language);
  const parts: string[] = [];
  if (filters.category_slug) parts.push(filters.category_slug);
  if (typeof filters.min_price === "number")
    parts.push(t("from ", "dès ", "desde ") + formatLocalizedCAD(filters.min_price, language));
  if (typeof filters.max_price === "number")
    parts.push(t("up to ", "jusqu’à ", "hasta ") + formatLocalizedCAD(filters.max_price, language));
  if (filters.canadian_only)
    parts.push(t("Canadian sellers", "vendeurs canadiens", "vendedores de Canadá"));
  if (filters.sale_only) parts.push(t("on sale", "en promotion", "en oferta"));
  if (filters.min_rating)
    parts.push(
      filters.min_rating.toLocaleString(localeFor(language)) +
        t("+ stars", "+ étoiles", "+ estrellas"),
    );
  return parts.join(" · ");
}

export function SavedSearchesPanel() {
  const { user } = useAuth();
  const language = useOneLvLanguage();
  const t = languageText(language);
  const queryClient = useQueryClient();

  const searches = useQuery({
    queryKey: searchesKey(user?.id ?? "guest"),
    queryFn: listMySavedSearches,
    enabled: Boolean(user),
    staleTime: 30_000,
    retry: 1,
  });

  const alerts = useQuery({
    queryKey: alertsKey(user?.id ?? "guest"),
    queryFn: () => listMySavedSearchAlerts(50),
    enabled: Boolean(user),
    staleTime: 15_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const refresh = () => {
    if (!user) return;
    void queryClient.invalidateQueries({ queryKey: searchesKey(user.id) });
    void queryClient.invalidateQueries({ queryKey: alertsKey(user.id) });
  };

  const removeSearch = useMutation({
    mutationFn: deleteMySavedSearch,
    onSuccess: (removed) => {
      if (!removed) {
        toast.error(
          t(
            "Saved search not found.",
            "Recherche introuvable.",
            "No se encontró la búsqueda guardada.",
          ),
        );
        return;
      }
      refresh();
      toast.success(t("Saved search deleted.", "Recherche supprimée.", "Búsqueda eliminada."));
    },
    onError: () =>
      toast.error(
        t(
          "Could not delete this search.",
          "Impossible de supprimer cette recherche.",
          "No se pudo eliminar la búsqueda.",
        ),
      ),
  });

  const toggleAlerts = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      setMySavedSearchAlertsEnabled(id, enabled),
    onSuccess: (saved) => {
      if (!saved)
        toast.error(
          t(
            "Saved search not found.",
            "Recherche introuvable.",
            "No se encontró la búsqueda guardada.",
          ),
        );
      else refresh();
    },
    onError: () =>
      toast.error(
        t(
          "Could not update alerts.",
          "Impossible de modifier les alertes.",
          "No se pudieron actualizar las alertas.",
        ),
      ),
  });

  const markRead = useMutation({
    mutationFn: markMySavedSearchAlertsRead,
    onSuccess: refresh,
    onError: () =>
      toast.error(
        t(
          "Could not mark alerts as read.",
          "Impossible de marquer les alertes comme lues.",
          "No se pudieron marcar las alertas como leídas.",
        ),
      ),
  });

  if (!user) {
    return (
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Bookmark size={18} className="text-electric" />
          <h2 className="font-display text-xl font-bold text-navy">
            {t("Saved searches", "Recherches enregistrées", "Búsquedas guardadas")}
          </h2>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {t(
            "Sign in to save searches and receive alerts when matching products are published.",
            "Connectez-vous pour enregistrer vos recherches et recevoir des alertes sur les nouveaux produits.",
            "Inicia sesión para guardar búsquedas y recibir alertas cuando se publiquen productos que coincidan.",
          )}
        </p>
        <Link
          to="/login"
          className="mt-4 inline-flex rounded-md bg-electric px-4 py-2 text-sm font-semibold text-electric-foreground"
        >
          {t("Sign in", "Se connecter", "Iniciar sesión")}
        </Link>
      </section>
    );
  }

  const searchRows = searches.data ?? [];
  const alertRows = alerts.data ?? [];
  const unread = alertRows.filter((alert) => !alert.read_at).length;

  return (
    <section className="space-y-5 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bookmark size={18} className="text-electric" />
            <h2 className="font-display text-xl font-bold text-navy">
              {t("Saved searches", "Recherches enregistrées", "Búsquedas guardadas")}
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "Your filters are saved. New matching products appear here.",
              "Vos filtres sont conservés. Les nouveaux produits correspondants apparaissent ici.",
              "Tus filtros se guardan. Los nuevos productos que coincidan aparecerán aquí.",
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-electric/10 px-2.5 py-1 text-xs font-semibold text-electric">
            {searchRows.length}{" "}
            {searchRows.length === 1
              ? t("search", "recherche", "búsqueda")
              : t("searches", "recherches", "búsquedas")}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-navy">
            {unread}{" "}
            {unread === 1
              ? t("new alert", "nouvelle alerte", "alerta nueva")
              : t("new alerts", "nouvelles alertes", "alertas nuevas")}
          </span>
        </div>
      </div>

      {searches.isPending || alerts.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("Loading…", "Chargement…", "Cargando…")}
        </p>
      ) : searches.isError || alerts.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"
        >
          <p className="font-semibold text-navy">
            {t(
              "Saved searches or alerts could not be loaded.",
              "Les recherches ou alertes n'ont pas pu être chargées.",
              "No se pudieron cargar las búsquedas o las alertas.",
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              void searches.refetch();
              void alerts.refetch();
            }}
            className="mt-3 rounded-md bg-navy px-3 py-2 text-xs font-semibold text-white"
          >
            {t("Retry", "Réessayer", "Reintentar")}
          </button>
        </div>
      ) : (
        <>
          {searchRows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-5 text-center">
              <Search size={20} className="mx-auto text-muted-foreground" />
              <p className="mt-2 text-sm font-semibold text-navy">
                {t(
                  "No saved searches yet",
                  "Aucune recherche enregistrée",
                  "Todavía no tienes búsquedas guardadas",
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  "Run a marketplace search and choose Save search to start receiving new-match alerts.",
                  "Faites une recherche et choisissez Enregistrer pour recevoir des alertes.",
                  "Haz una búsqueda y selecciona Guardar búsqueda para recibir alertas de nuevos productos.",
                )}
              </p>
              <Link
                to="/search"
                className="mt-3 inline-flex rounded-md border border-electric px-3 py-2 text-xs font-semibold text-electric"
              >
                {t("Browse products", "Explorer les produits", "Explorar productos")}
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {searchRows.map((saved: SavedSearchSummary) => (
                <article key={saved.id} className="rounded-lg border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        id={"search-name-" + saved.id}
                        className="truncate font-semibold text-navy"
                      >
                        {saved.query ||
                          t("Filtered search", "Recherche par filtres", "Búsqueda con filtros")}
                      </p>
                      <p
                        id={"search-filters-" + saved.id}
                        className="mt-1 text-xs text-muted-foreground"
                      >
                        {filterDescription(saved.filters, language) ||
                          t(
                            "All matching products",
                            "Tous les produits correspondants",
                            "Todos los productos que coinciden",
                          )}
                      </p>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {Number(saved.unread_count)}{" "}
                        {Number(saved.unread_count) === 1
                          ? t("new match", "nouveau résultat", "resultado nuevo")
                          : t("new matches", "nouveaux résultats", "resultados nuevos")}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-describedby={[
                        "search-name-" + saved.id,
                        "search-filters-" + saved.id,
                      ].join(" ")}
                      aria-label={t("Delete search", "Supprimer la recherche", "Eliminar búsqueda")}
                      onClick={() => removeSearch.mutate(saved.id)}
                      disabled={removeSearch.isPending}
                      className="rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to="/search"
                      aria-describedby={[
                        "search-name-" + saved.id,
                        "search-filters-" + saved.id,
                      ].join(" ")}
                      search={searchLocation(saved.query, saved.filters)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-electric hover:underline"
                    >
                      <Search size={13} />{" "}
                      {t(
                        "View matching products",
                        "Voir les produits",
                        "Ver productos que coinciden",
                      )}
                    </Link>
                    <button
                      type="button"
                      aria-describedby={[
                        "search-name-" + saved.id,
                        "search-filters-" + saved.id,
                      ].join(" ")}
                      aria-pressed={saved.alerts_enabled}
                      aria-label={t("Search alerts", "Alertes de recherche", "Alertas de búsqueda")}
                      onClick={() =>
                        toggleAlerts.mutate({ id: saved.id, enabled: !saved.alerts_enabled })
                      }
                      disabled={toggleAlerts.isPending}
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold text-navy disabled:opacity-50"
                    >
                      <Bell size={13} />
                      {saved.alerts_enabled
                        ? t("Alerts on", "Alertes activées", "Alertas activadas")
                        : t("Alerts off", "Alertes désactivées", "Alertas desactivadas")}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-navy">
                  {t(
                    "New matching products",
                    "Nouveaux produits correspondants",
                    "Nuevos productos que coinciden",
                  )}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => markRead.mutate()}
                disabled={unread === 0 || markRead.isPending}
                className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-xs font-semibold text-navy disabled:opacity-50"
              >
                <Check size={14} />{" "}
                {t("Mark all read", "Tout marquer comme lu", "Marcar todo como leído")}
              </button>
            </div>
            {alertRows.length === 0 ? (
              <p className="mt-3 rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">
                {t(
                  "No new matching products yet.",
                  "Aucun nouveau produit correspondant pour le moment.",
                  "Aún no hay productos nuevos que coincidan.",
                )}
              </p>
            ) : (
              <div className="mt-3 divide-y divide-border">
                {alertRows.map((alert) => {
                  const image = Array.isArray(alert.product_images)
                    ? (alert.product_images.find(
                        (value) => typeof value === "string" && value.length > 0,
                      ) as string | undefined)
                    : undefined;
                  return (
                    <div key={alert.alert_id} className="flex items-center gap-3 py-3">
                      {image ? (
                        <img
                          src={image}
                          alt=""
                          loading="lazy"
                          className="h-14 w-14 rounded-md bg-muted object-cover"
                        />
                      ) : (
                        <div className="grid h-14 w-14 place-items-center rounded-md bg-muted">
                          <Search size={16} className="text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-navy">
                            {alert.product_title}
                          </p>
                          {!alert.read_at && (
                            <span className="rounded-full bg-electric/10 px-2 py-0.5 text-[10px] font-bold text-electric">
                              {t("New", "Nouveau", "Nuevo")}
                            </span>
                          )}
                          {!alert.product_available && (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                              {t("Unavailable", "Indisponible", "No disponible")}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {alert.vendor_name} ·{" "}
                          {formatLocalizedCAD(Number(alert.product_price), language)}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {new Date(alert.created_at).toLocaleDateString(localeFor(language))}
                        </p>
                      </div>
                      {alert.product_available && (
                        <Link
                          to="/product/$slug"
                          aria-label={t("View ", "Voir ", "Ver ") + alert.product_title}
                          params={{ slug: alert.product_slug }}
                          className="shrink-0 text-xs font-semibold text-electric hover:underline"
                        >
                          {t("View", "Voir", "Ver")}
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {t(
              "Alerts are shown in your account only.",
              "Les alertes s’affichent uniquement dans votre compte.",
              "Las alertas solo se muestran en tu cuenta.",
            )}
          </p>
        </>
      )}
    </section>
  );
}
