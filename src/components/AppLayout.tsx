import type { ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { MessageCircleQuestion } from "lucide-react";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { MobileBottomNav } from "./MobileBottomNav";
import { SignupInvitation } from "./PrivacyPreferences";

const helpLabels = { EN: "Help center", FR: "Centre d’aide", ES: "Centro de ayuda" };

function HelpBubble() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const label = helpLabels[useOneLvLanguage()];
  if (pathname === "/help" || pathname === "/cart" || pathname === "/checkout") return null;

  // Product pages have a second fixed bar above the mobile navigation.
  const offset = pathname.startsWith("/product/") ? "bottom-36" : "bottom-20";
  return (
    <Link
      to="/help"
      aria-label={label}
      title={label}
      className={`fixed right-4 z-20 grid size-11 place-items-center rounded-full border-2 border-white bg-electric text-electric-foreground shadow-elevated hover:bg-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy md:bottom-6 md:right-6 ${offset}`}
    >
      <MessageCircleQuestion size={22} aria-hidden="true" />
    </Link>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      {pathname === "/" && <SignupInvitation pathname={pathname} />}
      <main className="flex-1 pb-20 md:pb-0">{children}</main>
      <Footer />
      <MobileBottomNav />
      <HelpBubble />
    </div>
  );
}
