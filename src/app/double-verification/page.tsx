import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { GardeSession } from "@/components/garde-session";
import { Logo } from "@/components/marque/logo";
import { deconnecter } from "@/modules/auth/actions";
import { secretAActiver } from "@/modules/auth/second-facteur";
import { accueilPour, exigerConnexion } from "@/modules/auth/session";
import { lireParametres } from "@/modules/parametres/parametres";
import { DoubleVerification } from "./formulaire";

export const metadata = { title: "Double vérification", robots: { index: false } };

export default async function Page() {
  const s = await exigerConnexion();
  if (!s.equipe) redirect(accueilPour(s));
  const secret = s.mfaOk ? null : await secretAActiver(s.user.id);
  const uri = secret && `otpauth://totp/${encodeURIComponent(`Votre prêt:${s.user.phone}`)}?secret=${secret}&issuer=${encodeURIComponent("Votre prêt")}`;
  const p = await lireParametres();
  return (
    <main className="mx-auto max-w-lg px-5 py-8 sm:py-14">
      <div className="mb-10 flex items-center justify-between gap-4"><Logo /><form action={deconnecter}><button type="submit" className="min-h-12 px-2 font-bold text-emeraude-fonce underline underline-offset-4">Me déconnecter</button></form></div>
      <DoubleVerification mode={s.mfaOk ? "termine" : secret ? "activer" : "saisir"} secret={secret ?? undefined} qr={uri ? await QRCode.toString(uri, { type: "svg", margin: 1 }) : undefined} />
      <GardeSession resteMs={s.resteMs} avertissementMs={p["session.avertissement_minutes"] * 60_000} />
    </main>
  );
}
