/** Envoie un vrai e-mail d'essai par Brevo : `npm run tester:email -- votre@adresse`. */
import "dotenv/config";
import { envoyerEmail, reglageManquant } from "@/modules/email/email";

const a = process.argv[2] ?? "", manque = reglageManquant();
if (manque) { console.error(`Réglage à compléter dans .env : ${manque}`); process.exit(1); }
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) { console.error("Indiquez une adresse : npm run tester:email -- votre@adresse"); process.exit(1); }
try {
  await envoyerEmail({ a, sujet: "Essai d'envoi", texte: "Essai d'envoi réussi.", html: "<p>Essai d'envoi réussi : votre application peut envoyer des codes.</p>" });
  console.log("Brevo a accepté le message. Vérifiez sa réception, y compris dans les courriers indésirables.");
} catch (e) { console.error((e as Error).message); process.exitCode = 1; }
