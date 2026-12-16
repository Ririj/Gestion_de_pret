import { FormulaireSensible } from "@/components/formulaire-sensible";
import { EnTete } from "@/components/ui/page";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Créer un compte" };

export default async function Page() {
  await exiger("configuration.gerer");
  return (
    <div className="max-w-2xl">
      <EnTete titre="Créer un compte" intro="Pour l'équipe et les recommandeurs. La personne choisit elle-même son mot de passe avec « Mot de passe oublié » : le code arrive à son adresse e-mail." retour={["/admin/utilisateurs", "Utilisateurs"]} />
      <section className="carte"><FormulaireSensible operation="compte_creer" bouton="Créer le compte" champs={[{ nom: "role", libelle: "Rôle", type: "choix", options: [["AGENT", "Agent financier"], ["ADMIN", "Administrateur"], ["PARRAIN", "Recommandeur"], ["SUPER_ADMIN", "Super administrateur"]] }, { nom: "prenom", libelle: "Prénom", type: "texte" }, { nom: "nom", libelle: "Nom", type: "texte" }, { nom: "telephone", libelle: "Téléphone", type: "texte" }, { nom: "email", libelle: "Adresse e-mail", type: "texte" }, { nom: "ville", libelle: "Ville", type: "texte" }, { nom: "quartier", libelle: "Quartier", type: "texte" }]} valeurs={{ role: "AGENT" }} /></section>
    </div>
  );
}
