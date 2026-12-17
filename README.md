# Gestion de prêt

Application web pour gérer des prêts : demande, étude du dossier, contrat signé par code, remise de l'argent, remboursements, garanties, réclamations et rapports.

## Espaces

| Espace | Rôle |
|---|---|
| Client | Simuler, demander, signer, rembourser, écrire au service clientèle |
| Recommandeur | Créer des codes de recommandation |
| Agent | Remettre et encaisser des espèces |
| Administration | Étudier les dossiers, vérifier les paiements, suivre la caisse |
| Super administrateur | Valider, régler les taux, gérer les comptes, confier des pouvoirs à un administrateur |

## Technologies

Next.js, React, TypeScript, Tailwind CSS, PostgreSQL, Prisma. Les codes de vérification partent par e-mail avec Brevo.

## Installer

Il faut Node.js 26 ou plus récent et PostgreSQL 18, avec une base vide.

1. Récupérer le projet et ses dépendances :

   ```
   git clone https://github.com/Ririj/Gestion_de_pret.git
   cd Gestion_de_pret
   npm ci
   ```

2. Copier `.env.example` sous le nom `.env`, puis le remplir.

3. Préparer la base, compiler, créer le propriétaire et démarrer :

   ```
   npm run db:migrate
   npm run build
   npm run db:seed
   npm run creer:proprietaire
   npm run start
   ```

4. Ouvrir http://localhost:3000.

Pour découvrir l'application avec des données fictives, remplacez `db:seed` et `creer:proprietaire` par `npm run db:demo`. Cette commande **efface la base** et écrit les comptes dans `COMPTES_DEMO.txt`.

Sous Windows PowerShell, écrivez `npm.cmd` si `npm` est bloqué.

## Héberger

L'hébergeur doit fournir Node.js, PostgreSQL et HTTPS. Compilation : `npm run build`. Démarrage : `npm run start:serveur`, qui met la base à jour, pose les réglages initiaux et écoute sur le port `PORT` (3000 par défaut).

Renseignez les variables de `.env.example` chez l'hébergeur, avec l'adresse `https://` dans `APP_URL`. `STORAGE_DIR` doit se trouver sur un disque permanent, sinon les documents disparaissent au déploiement suivant. Sans disque permanent, ajoutez `STOCKAGE=base` : les documents chiffrés vont alors dans PostgreSQL, dont ils consomment l'espace. Choisissez-le dès le départ.

### Passer de la démonstration au réel

1. `DEMO=non` et `NOM_BASE=pret_reel` : l'application travaille dans une base neuve du même serveur, créée au démarrage. La base de démonstration n'est pas touchée ; retirez `NOM_BASE` pour y revenir.
2. `STOCKAGE=base` si l'hébergeur n'a pas de disque permanent.
3. `PROPRIETAIRE_TELEPHONE` (international, par exemple `+237…`), `PROPRIETAIRE_EMAIL`, `PROPRIETAIRE_PRENOM` et `PROPRIETAIRE_NOM` : le premier super administrateur est créé au démarrage. Le pays est déduit du numéro.
4. Redémarrer, ouvrir « Mot de passe oublié », entrer ce numéro et choisir le mot de passe avec le code reçu par e-mail. Activer aussitôt la double vérification et garder les codes de secours.
5. Lire le contrôle d'ouverture dans le journal de démarrage : chaque ligne `[ NON ]` est à régler avant le premier vrai client.

Si l'hébergeur sait générer des secrets, créez `CLE_SECRETE` (32 caractères aléatoires au moins) au lieu de `ENCRYPTION_KEY` : la clé en est tirée au démarrage. Gardez-en une copie et ne la changez plus ensuite.

Pour une démonstration, ajoutez `DEMO=oui` et `DEMO_MOT_DE_PASSE` : des données fictives sont créées si la base est vide. Les comptes vont de `690000001` (super administrateur) à `690000013` (client). N'utilisez pas ce mode avec de vrais clients.

## Régler Brevo

1. Valider une adresse d'expéditeur chez Brevo, de préférence sur votre propre domaine.
2. Créer une clé API et la mettre dans `.env`.
3. Autoriser l'adresse IP du serveur chez Brevo, si le blocage des adresses inconnues est actif.
4. Vérifier : `npm run tester:email -- votre@adresse`

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Lance l'application en développement |
| `npm run build`, `npm run start` | Compile, puis lance l'application |
| `npm run db:migrate` | Met la base à jour |
| `npm run db:seed` | Pose les réglages initiaux |
| `npm run creer:proprietaire` | Crée le premier super administrateur |
| `npm run tester:email -- <adresse>` | Envoie un vrai e-mail d'essai |
| `npm run sauvegarder -- <dossier>` | Sauvegarde et vérifie la base et les documents. `pg_dump` et `pg_restore` doivent être accessibles |
| `npm run verifier:ouverture` | Liste ce qui manque avant de recevoir de vrais clients |

## Structure

```
src/app          Pages et routes : public, client, parrain, agent, admin
src/components   Éléments d'interface
src/finance      Échéanciers, pénalités, affectation des paiements
src/modules      Règles métier, un dossier par domaine
src/lib          Outils communs : base, chiffrement, journal
prisma           Schéma, migrations, réglages initiaux
scripts          Installation, sauvegarde, contrôles
public           Icônes et images des tutoriels
DOCUMENTATION    Guides PDF proposés dans l'application
```

## Avant de recevoir de vrais clients

Servez l'application en HTTPS derrière un serveur comme Caddy ou Nginx, avec une base neuve. Vérifiez les règles du pays sur l'octroi de crédit et le taux d'usure, faites relire les contrats par un juriste, puis lancez `npm run verifier:ouverture`.
