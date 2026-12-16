import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Obtenez facilement votre prêt",
    short_name: "Votre prêt",
    description: "Votre projet mérite une solution.",
    lang: "fr",
    start_url: "/client",
    scope: "/",
    display: "standalone",
    background_color: "#fafbf8",
    theme_color: "#123d35",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
