import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "Obtenez facilement votre prêt", template: "%s | Obtenez facilement votre prêt" },
  description: "Simulez, demandez et suivez votre prêt depuis votre téléphone. Votre projet mérite une solution.",
  appleWebApp: { capable: true, title: "Votre prêt", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#123d35", width: "device-width", initialScale: 1 };

export default async function Racine({ children }: { children: React.ReactNode }) {
  // Rendu à chaque requête : le jeton de sécurité des scripts change à chaque réponse.
  await connection();
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
