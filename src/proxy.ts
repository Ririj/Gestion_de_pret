import { NextResponse, type NextRequest } from "next/server";

/** Politique de sécurité du contenu : seuls les scripts portant le jeton de la réponse s'exécutent. */
export function proxy(requete: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const https = process.env.APP_URL?.startsWith("https://");
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const entetes = new Headers(requete.headers);
  entetes.set("x-nonce", nonce);
  entetes.set("Content-Security-Policy", csp);
  const reponse = NextResponse.next({ request: { headers: entetes } });
  reponse.headers.set("Content-Security-Policy", csp);
  if (https) reponse.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return reponse;
}

export const config = { matcher: ["/((?!_next/static|_next/image|icon.svg|apple-icon.png|icone-).*)"] };
