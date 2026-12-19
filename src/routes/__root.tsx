import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import { AuthProvider } from "@/hooks/use-auth";
import { CartProvider } from "@/hooks/use-cart";
import { WishlistProvider } from "@/hooks/use-wishlist";

function NotFoundComponent() {
  const t = languageText(useOneLvLanguage());
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-electric">404</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-navy">{t("Page not found", "Page introuvable", "Página no encontrada")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("The page you’re looking for doesn’t exist or has moved.", "Cette page n’existe pas ou a été déplacée.", "Esta página no existe o se ha movido.")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-electric px-5 py-2.5 text-sm font-semibold text-electric-foreground hover:opacity-90"
          >
            {t("Go to home", "Retour à l’accueil", "Volver al inicio")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const t = languageText(useOneLvLanguage());
  const message = t("Please try again or return to the home page.", "Réessayez ou revenez à l’accueil.", "Inténtalo de nuevo o vuelve al inicio.");
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-2xl font-bold text-navy">{t("Something went wrong", "Une erreur est survenue", "Se produjo un error")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="rounded-md bg-electric px-4 py-2 text-sm font-semibold text-electric-foreground hover:opacity-90"
          >
            {t("Try again", "Réessayer", "Volver a intentar")}
          </button>
          <a href="/" className="rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-muted">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "1LV.CA — Canada's marketplace for everything" },
      { name: "description", content: "Browse live marketplace products from Canadian and global vendors with secure CAD checkout, buyer protection and returns on eligible items." },
      { name: "author", content: "1LV.CA" },
      { property: "og:title", content: "1LV.CA — Canada's marketplace for everything" },
      { property: "og:description", content: "Browse live marketplace products from Canadian and global vendors with secure CAD checkout, buyer protection and returns on eligible items." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "1LV.CA — Canada's marketplace for everything" },
      { name: "twitter:description", content: "Browse live marketplace products from Canadian and global vendors with secure CAD checkout, buyer protection and returns on eligible items." },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/85fb07e3-1fdf-4e19-9b5f-d46798d6c22f/id-preview-f9af8b71--deec4249-153f-4f4a-8a40-79e457dc6c83.lovable.app-1778728543768.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/85fb07e3-1fdf-4e19-9b5f-d46798d6c22f/id-preview-f9af8b71--deec4249-153f-4f4a-8a40-79e457dc6c83.lovable.app-1778728543768.png" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang={useOneLvLanguage().toLowerCase()}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <WishlistProvider>
          <CartProvider>
            <Outlet />
            <Toaster position="top-right" richColors />
          </CartProvider>
        </WishlistProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
