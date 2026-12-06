import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Bookmark, Check, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatCAD } from "@/lib/data";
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

function filterDescription(filters: SavedSearchFilters, language: "EN" | "FR") {
  const parts: string[] = [];
  if (filters.category_slug) parts.push(filters.category_slug);
  if (typeof filters.min_price === "number") parts.push(language === "FR" ? `min. ${formatCAD(filters.min_price)}` : `from ${formatCAD(filters.min_price)}`);
  if (typeof filters.max_price === "number") parts.push(language === "FR" ? `max. ${formatCAD(filters.max_price)}` : `up to ${formatCAD(filters.max_price)}`);
  if (filters.canadian_only) parts.push(language === "FR" ? "vendeurs canadiens" : "Canadian sellers");
  if (filters.sale_only) parts.push(language === "FR" ? "en promotion" : "on sale");
  if (filters.min_rating) parts.push(language === "FR" ? `${filters.min_rating}+ étoiles` : `${filters.min_rating}+ stars`);
  return parts.join(" · ");
}

export function SavedSearchesPanel() {
  const { user } = useAuth();
  const language = useOneLvLanguage();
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
        toast.error(language === "FR" ? "Recherche introuvable." : "Saved search not found.");
        return;
      }
      refresh();
      toast.success(language === "FR" ? "Recherche supprimée." : "Saved search deleted.");
    },
    onError: () => toast.error(language === "FR" ? "Impossible de supprimer cette recherche." : "Could not delete this search."),
  });

  const toggleAlerts = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      setMySavedSearchAlertsEnabled(id, enabled),
    onSuccess: (saved) => {
      if (!saved) toast.error(language === "FR" ? "Recherche introuvable." : "Saved search not found.");
      else refresh();
    },
    onError: () => toast.error(language === "FR" ? "Impossible de modifier les alertes." : "Could not update alerts."),
  });

  const markRead = useMutation({
    mutationFn: markMySavedSearchAlertsRead,
    onSuccess: refresh,
    onError: () => toast.error(language === "FR" ? "Impossible de marquer les alertes comme lues." : "Could not mark alerts as read."),
  });

  if (!user) {
    return (
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Bookmark size={18} className="text-electric" />
          <h2 className="font-display text-xl font-bold text-navy">{language === "FR" ? "Recherches enregistrées" : "Saved searches"}</h2>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {language === "FR" ? "Connectez-vous pour enregistrer vos recherches et recevoir des alertes sur les nouveaux produits." : "Sign in to save searches and receive alerts when matching products are published."}
        </p>
        <Link to="/login" className="mt-4 inline-flex rounded-md bg-electric px-4 py-2 text-sm font-semibold text-electric-foreground">
          {language === "FR" ? "Se connecter" : "Sign in"}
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
            <h2 className="font-display text-xl font-bold text-navy">{language === "FR" ? "Recherches enregistrées" : "Saved searches"}</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {language === "FR" ? "Vos filtres sont conservés. Les nouveaux produits correspondants apparaissent ici." : "Your filters are saved. New matching products appear here."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-electric/10 px-2.5 py-1 text-xs font-semibold text-electric">
            {searchRows.length} {language === "FR" ? "recherches" : "searches"}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-navy">
            {unread} {language === "FR" ? "nouvelles" : "new"}
          </span>
        </div>
      </div>

      {searches.isPending || alerts.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">{language === "FR" ? "Chargement…" : "Loading…"}</p>
      ) : searches.isError || alerts.isError ? (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="font-semibold text-navy">{language === "FR" ? "Les recherches ou alertes n'ont pas pu être chargées." : "Saved searches or alerts could not be loaded."}</p>
          <button type="button" onClick={() => { void searches.refetch(); void alerts.refetch(); }} className="mt-3 rounded-md bg-navy px-3 py-2 text-xs font-semibold text-white">
            {language === "FR" ? "Réessayer" : "Retry"}
          </button>
        </div>
      ) : (
        <>
          {searchRows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-5 text-center">
              <Search size={20} className="mx-auto text-muted-foreground" />
              <p className="mt-2 text-sm font-semibold text-navy">{language === "FR" ? "Aucune recherche enregistrée" : "No saved searches yet"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{language === "FR" ? "Lancez une recherche dans la marketplace et choisissez Enregistrer." : "Run a marketplace search and choose Save search to start receiving new-match alerts."}</p>
              <Link to="/search" className="mt-3 inline-flex rounded-md border border-electric px-3 py-2 text-xs font-semibold text-electric">
                {language === "FR" ? "Explorer les produits" : "Browse products"}
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {searchRows.map((saved: SavedSearchSummary) => (
                <article key={saved.id} className="rounded-lg border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy">{saved.query || (language === "FR" ? "Recherche par filtres" : "Filtered search")}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{filterDescription(saved.filters, language) || (language === "FR" ? "Tous les produits correspondants" : "All matching products")}</p>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {Number(saved.unread_count)} {language === "FR" ? "nouveaux résultats" : "new matches"}
                      </p>
                    </div>
                    <button type="button" aria-label={language === "FR" ? "Supprimer la recherche" : "Delete search"} onClick={() => removeSearch.mutate(saved.id)} disabled={removeSearch.isPending} className="rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50">
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Link to="/search" search={searchLocation(saved.query, saved.filters)} className="inline-flex items-center gap-1 text-xs font-semibold text-electric hover:underline">
                      <Search size={13} /> {language === "FR" ? "Voir les produits" : "View matching products"}
                    </Link>
                    <button type="button" onClick={() => toggleAlerts.mutate({ id: saved.id, enabled: !saved.alerts_enabled })} disabled={toggleAlerts.isPending} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold text-navy disabled:opacity-50">
                      <Bell size={13} />
                      {saved.alerts_enabled ? (language === "FR" ? "Alertes activées" : "Alerts on") : (language === "FR" ? "Alertes désactivées" : "Alerts off")}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-navy">{language === "FR" ? "Nouveaux produits correspondants" : "New matching products"}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{language === "FR" ? "Alertes internes à votre compte 1LV." : "In-account alerts for your 1LV account."}</p>
              </div>
              <button type="button" onClick={() => markRead.mutate()} disabled={unread === 0 || markRead.isPending} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-xs font-semibold text-navy disabled:opacity-50">
                <Check size={14} /> {language === "FR" ? "Tout marquer comme lu" : "Mark all read"}
              </button>
            </div>
            {alertRows.length === 0 ? (
              <p className="mt-3 rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">{language === "FR" ? "Aucun nouveau produit correspondant pour le moment." : "No new matching products yet."}</p>
            ) : (
              <div className="mt-3 divide-y divide-border">
                {alertRows.map((alert) => {
                  const image = Array.isArray(alert.product_images) ? alert.product_images.find((value) => typeof value === "string" && value.length > 0) as string | undefined : undefined;
                  return (
                    <div key={alert.alert_id} className="flex items-center gap-3 py-3">
                      {image ? <img src={image} alt="" loading="lazy" className="h-14 w-14 rounded-md bg-muted object-cover" /> : <div className="grid h-14 w-14 place-items-center rounded-md bg-muted"><Search size={16} className="text-muted-foreground" /></div>}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-navy">{alert.product_title}</p>
                          {!alert.read_at && <span className="rounded-full bg-electric/10 px-2 py-0.5 text-[10px] font-bold text-electric">{language === "FR" ? "Nouveau" : "New"}</span>}
                          {!alert.product_available && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">{language === "FR" ? "Indisponible" : "Unavailable"}</span>}
                        </div>
                        <p className="text-xs text-muted-foreground">{alert.vendor_name} · {formatCAD(Number(alert.product_price))}</p>
                        <p className="text-[10px] text-muted-foreground">{new Date(alert.created_at).toLocaleDateString(language === "FR" ? "fr-CA" : "en-CA")}</p>
                      </div>
                      {alert.product_available && (
                        <Link to="/product/$slug" params={{ slug: alert.product_slug }} className="shrink-0 text-xs font-semibold text-electric hover:underline">
                          {language === "FR" ? "Voir" : "View"}
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {language === "FR" ? "Les alertes apparaissent ici. Les notifications courriel et SMS seront activées après configuration du fournisseur de courriel transactionnel." : "Alerts appear here. Email and SMS delivery will be enabled after the transactional email provider is configured."}
          </p>
        </>
      )}
    </section>
  );
}
