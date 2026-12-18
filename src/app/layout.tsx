import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = { title: "Roblox Viral Studio" };

const NAV = [
  ["/dashboard", "Dashboard"], ["/ideas", "Idées"], ["/production", "Productions"],
  ["/library", "Bibliothèque"], ["/analytics", "Analytics"], ["/settings", "Paramètres"],
] as const;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <nav className="side">
          <div className="brand">RVS<span>studio</span></div>
          {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
