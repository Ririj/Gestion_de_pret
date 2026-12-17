/**
 * Textes des tutoriels. Les captures et la position des repères sont produites par `npm run tutoriels`,
 * sur les vraies pages et avec des comptes fictifs (voir scripts/captures-tutoriels.ts).
 */
export type EtapeTutoriel = { texte: string };
export type Tutoriel = { slug: string; titre: string; resume: string; essayer?: [string, string]; public?: true; etapes: string[] };

export const TUTORIELS: Tutoriel[] = [
  { slug: "bienvenue", titre: "Découvrir mon espace", resume: "Les quatre endroits à connaître dès la première visite.", essayer: ["/client", "Aller à mon espace"], etapes: [
    "Votre prochaine échéance est toujours en haut : le montant et la date.", "Ce bouton ouvre une demande de prêt. Vous pouvez vous arrêter et reprendre plus tard.", "La cloche vous prévient d'une réponse ou d'une échéance proche.", "« Plus » ouvre toutes les rubriques : documents, garanties, aide et profil."] },
  { slug: "creer-son-compte", titre: "Créer son compte", resume: "Votre nom, votre numéro, une adresse e-mail et un mot de passe suffisent.", public: true, etapes: [
    "Écrivez votre nom et votre prénom, comme sur votre carte d'identité.", "Donnez votre numéro et une adresse e-mail que vous pouvez ouvrir : nous y envoyons un code.", "Choisissez un mot de passe que vous seul connaissez.", "Acceptez les conditions, puis touchez « Créer mon compte »."] },
  { slug: "se-connecter", titre: "Se connecter", resume: "Retrouver son espace, même après un oubli de mot de passe.", public: true, etapes: [
    "Écrivez le numéro de téléphone de votre compte.", "Écrivez votre mot de passe, puis touchez « Me connecter ».", "Mot de passe oublié ? Ce lien vous permet d'en choisir un nouveau avec un code reçu par e-mail."] },
  { slug: "faire-une-demande-de-pret", titre: "Faire une demande de prêt", resume: "Dix étapes simples, enregistrées au fur et à mesure.", essayer: ["/client/demande", "Faire une demande"], etapes: [
    "Commencez ici. Votre demande reste enregistrée si vous vous arrêtez.", "Cette barre montre où vous en êtes parmi les dix étapes.", "Remplissez chaque page, puis touchez « Continuer ».", "Indiquez le montant dont vous avez vraiment besoin. Les conditions dépendent du montant."] },
  { slug: "utiliser-le-simulateur", titre: "Utiliser le simulateur", resume: "Connaître le coût total avant de demander.", essayer: ["/client/simuler", "Ouvrir le simulateur"], etapes: [
    "Déplacez ce curseur pour choisir le montant.", "Choisissez ensuite la durée du remboursement.", "Lisez les intérêts et le total : c'est ce que vous rembourserez si la demande est acceptée à ces conditions."] },
  { slug: "envoyer-ses-documents", titre: "Envoyer ses documents", resume: "Photographier sa carte d'identité et son visage, puis suivre la vérification.", essayer: ["/client/documents", "Voir mes documents"], etapes: [
    "Touchez ce cadre pour prendre une photo nette, sans reflet, avec les quatre coins visibles.", "Touchez « Envoyer ». Faites de même pour le verso, puis prenez la photo de votre visage.", "Cette étiquette indique si le document est vérifié ou s'il faut le refaire."] },
  { slug: "consulter-son-pret", titre: "Consulter son prêt", resume: "Ce qui reste à payer, et quand.", essayer: ["/client/prets", "Voir mes prêts"], etapes: [
    "Chaque prêt a sa fiche. Touchez-la pour l'ouvrir.", "Voici tout ce qu'il vous reste à payer aujourd'hui.", "L'échéancier montre chaque date, son montant et son état."] },
  { slug: "recevoir-son-argent", titre: "Recevoir son argent", resume: "Choisir Orange Money ou les espèces, puis signer.", essayer: ["/client/demande", "Suivre ma demande"], etapes: [
    "Quand votre demande est acceptée, votre offre apparaît. Vérifiez le montant et les intérêts.", "Pour Orange Money, indiquez le titulaire et confirmez deux fois le numéro.", "Vous préférez des espèces ? Ouvrez cette partie et choisissez le lieu. Vous signerez ensuite votre contrat avec un code reçu par e-mail."] },
  { slug: "effectuer-un-remboursement", titre: "Effectuer un remboursement", resume: "Payer une échéance ou tout solder.", essayer: ["/client/remboursements", "Rembourser"], etapes: [
    "Voici la somme attendue et sa date.", "Pour payer par Orange Money, ouvrez cette partie.", "Envoyez l'argent au numéro affiché ici, dans votre espace. Ne prenez pas celui de cette image : c'est un exemple.", "Pour payer en espèces, demandez un rendez-vous ici. Vous recevez un reçu aussitôt."] },
  { slug: "envoyer-une-preuve-de-paiement", titre: "Envoyer une preuve de paiement", resume: "Déclarer un paiement Orange Money pour qu'il soit vérifié.", essayer: ["/client/remboursements", "Déclarer un paiement"], etapes: [
    "Recopiez la référence qui figure dans le SMS d'Orange Money.", "Ajoutez une capture si vous en avez une. Elle aide, mais ne suffit jamais à confirmer.", "Touchez ce bouton. Votre solde change seulement quand nous avons vu l'argent arriver."] },
  { slug: "consulter-ses-garanties", titre: "Consulter ses garanties", resume: "Suivre un bien confié et retrouver son reçu.", essayer: ["/client/garanties", "Voir mes garanties"], etapes: [
    "Chaque bien confié est décrit ici, avec sa référence.", "Cette étiquette indique si le bien est conservé ou déjà rendu."] },
  { slug: "telecharger-un-recu", titre: "Télécharger un reçu", resume: "Garder un reçu en PDF sur son téléphone.", essayer: ["/client/operations", "Voir mes opérations"], etapes: [
    "Dans « Mes opérations », chaque paiement confirmé a un lien « Reçu ».", "Touchez « Télécharger le PDF ». Le fichier reste sur votre téléphone, même sans connexion."] },
  { slug: "utiliser-la-messagerie", titre: "Utiliser la messagerie", resume: "Poser une question et lire la réponse.", essayer: ["/client/messages", "Écrire un message"], etapes: [
    "Touchez ce bouton pour poser une nouvelle question.", "Choisissez le sujet, pour que la bonne personne vous réponde.", "Dans une conversation, écrivez ici.", "Ajoutez une capture ou un document avec « Joindre », puis touchez « Envoyer »."] },
  { slug: "deposer-une-reclamation", titre: "Déposer une réclamation", resume: "Contester un montant ou une décision et suivre la réponse.", essayer: ["/client/reclamations", "Déposer une réclamation"], etapes: [
    "Touchez ce bouton pour commencer.", "Indiquez ce que vous contestez.", "Expliquez avec vos mots ce qui s'est passé. Vous pouvez joindre un reçu.", "Chaque réclamation reçoit une référence. Suivez la réponse ici."] },
];
export const trouverTutoriel = (slug: string) => TUTORIELS.find((t) => t.slug === slug);
