import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleCheck, CircleX } from "lucide-react";
import { DocumentsEquipe, Fichier } from "@/components/documents-equipe";
import { Formulaire } from "@/components/formulaire";
import { FormulaireSensible } from "@/components/formulaire-sensible";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, enDateHeure, fcfa, pourcent, telephone } from "@/lib/format";
import { categorieDe } from "@/modules/fidelite/calcul";
import { exiger } from "@/modules/auth/session";
import { annulerDossier, deciderDemande, demanderComplement, prendreEnCharge } from "@/modules/demandes/actions-equipe";
import { etudier } from "@/modules/demandes/etude";
import { reponses } from "@/modules/demandes/etapes";
import { ANCIENNETES, GARANTIES, MODES, SITUATIONS } from "@/modules/demandes/libelles";

export const metadata = { title: "Étude d'une demande" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("dossiers.consulter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await db.loanApplication.findFirst({ where: { id, status: { not: "BROUILLON" } }, include: { history: { orderBy: { createdAt: "desc" }, include: { changedBy: true } }, guarantees: { include: { documents: true } }, loan: { include: { disbursements: { where: { status: { not: "ANNULEE" } } }, contracts: true, debtAcks: true } }, borrower: { include: { user: true, documents: { orderBy: { createdAt: "desc" } } } } } });
  if (!d) notFound();
  const e = await etudier(db, id);
  const a = reponses(d.answers), u = d.borrower.user, sien = u.id === s.user.id;
  const peut = s.permissions.has("prets.approuver") && !sien, chef = s.permissions.has("prets.approuver_superieur");
  const n = (v?: string) => Number((v ?? "").replace(/\D/g, "")) || 0;
  const revenu = n(a.e3?.revenu) || Number(d.borrower.monthlyIncome ?? 0), charges = n(a.e3?.charges), autres = n(a.e3?.autresCredits);
  const mensualite = e.echeancier?.echeances[0]?.total.toNumber() ?? 0, reste = revenu - charges - autres;
  const etude = d.status === "EN_EXAMEN" || (d.status === "EN_ATTENTE_VALIDATION" && chef);
  const derniers = [...e.documents.values()].map((x) => ({ ...x }));
  const ligne = (ok: boolean, titre: string, detail: string) => <li key={titre} className="flex gap-3 py-3">{ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-emeraude-fonce" aria-hidden /> : <CircleX className="mt-0.5 size-5 shrink-0 text-alerte" aria-hidden />}<div><p className="font-bold">{titre}<span className="sr-only">{ok ? " : rempli" : " : manquant"}</span></p><p className={ok ? "text-sourdine" : "text-alerte"}>{detail}</p></div></li>;

  return (
    <>
      <EnTete titre={`${u.firstName} ${u.lastName}`} intro={`${d.reference}, reçue le ${enDate(d.submittedAt)}`} retour={["/admin/demandes", "Demandes"]} action={<Statut code={d.status} />} />
      {sien && <div className="mb-6"><Bandeau>C&apos;est votre propre dossier : une autre personne doit le traiter.</Bandeau></div>}
      <div className="grid items-start gap-6 xl:grid-cols-[1.25fr_1fr]">
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Le prêt demandé</h2><Donnees lignes={[["Montant", d.requestedAmount ? fcfa(d.requestedAmount) : "—"], ["Durée", `${d.durationMonths} mois`], ["Remboursement", d.repaymentMode ? MODES[d.repaymentMode] : "—"], ["Objet", d.purpose ?? "—"], ["Dette actuelle (capital)", fcfa(e.dette)], ["Tranche appliquée", e.tranche?.label ?? "Aucune"]]} />{a.e5?.description && <p className="mt-3 rounded-lg bg-brume p-4">{a.e5.description}</p>}</section>
          <section className="carte"><h2 className="text-xl">Conditions de la tranche</h2><ul className="mt-2 divide-y divide-trait">{e.conditions.map((c) => ligne(c.ok, c.libelle, c.detail))}{e.tranche?.requiresDebtAcknowledgment && <li className="py-3 text-sourdine">La reconnaissance de dette sera créée avec le contrat.</li>}{e.tranche?.requiresSuperAdmin && <li className="py-3 text-sourdine">La décision finale revient au super administrateur.</li>}</ul>
            {chef && peut && etude && e.conditions.some((c) => c.code === "recommandation" && !c.ok) && <details className="mt-2"><summary className="lien min-h-11 content-center">Accorder une dérogation de recommandation</summary><div className="mt-3"><FormulaireSensible operation="derogation_parrainage" fixe={{ demande: id }} bouton="Accorder la dérogation" /></div></details>}</section>
          <section className="carte"><h2 className="text-xl">Capacité de remboursement</h2><Donnees lignes={[["Revenu du mois", fcfa(revenu)], ["Dépenses du mois", a.e3 ? fcfa(charges) : "Non renseignées"], ["Autres crédits", a.e3 ? fcfa(autres) : "Non renseignés"], ["Reste avant ce prêt", a.e3 ? <span key="r" className={reste < mensualite ? "text-alerte" : ""}>{fcfa(reste)}</span> : "—"], ["Mensualité prévue", `${fcfa(mensualite)}${revenu ? `, soit ${pourcent(mensualite / revenu)} du revenu` : ""}`], ["Capacité annoncée", d.repaymentCapacity ? fcfa(d.repaymentCapacity) : "—"]]} />{a.e3 && reste < mensualite && <p className="mt-3 font-semibold text-alerte">La mensualité dépasse ce qui reste au client chaque mois.</p>}</section>
          <section className="carte"><h2 className="text-xl">Documents</h2><DocumentsEquipe documents={derniers} modifiable={peut && ["EN_EXAMEN", "DOCUMENTS_A_COMPLETER", "EN_ATTENTE_VALIDATION"].includes(d.status)} /></section>
          <section className="carte"><h2 className="text-xl">Garanties</h2>{d.guarantees.length === 0 ? <p className="mt-2 text-sourdine">Aucune garantie proposée.</p> : <ul className="mt-2 divide-y divide-trait">{d.guarantees.map((g) => <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><Link href={`/admin/garanties/${g.id}`} className="lien">{g.description}</Link><p className="text-sm text-sourdine">{GARANTIES[g.type]}, déclarée {fcfa(g.declaredValue)}{g.estimatedValue ? `, estimée ${fcfa(g.estimatedValue)}` : ""}. {g.documents.map((x) => <Fichier key={x.id} id={x.fileId}>Photo</Fichier>)}</p></div><Statut code={g.status} /></li>)}</ul>}{e.valeurGaranties.gt(0) && <p className="mt-2">Les garanties acceptées couvrent {pourcent(e.valeurGaranties.div(e.montant))} du montant.</p>}</section>
        </div>
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Décision</h2><div className="mt-4 space-y-5">
            {d.status === "SOUMIS" && peut && <><p>Prenez ce dossier pour commencer l&apos;étude.</p><Formulaire action={prendreEnCharge} fixe={{ id }} bouton="Étudier ce dossier" /></>}
            {d.status === "DOCUMENTS_A_COMPLETER" && <p>En attente du client : {d.history[0]?.note}</p>}
            {d.status === "EN_ATTENTE_VALIDATION" && <p className="rounded-lg bg-or-pale p-4"><strong>Avis transmis :</strong> {fcfa(d.approvedAmount ?? 0)} sur {d.approvedMonths} mois. {d.history[0]?.note}</p>}
            {etude && peut && <Formulaire key={d.status} action={deciderDemande} fixe={{ id }} code valeurs={{ montant: String(Number(d.approvedAmount ?? d.requestedAmount)), mois: String(d.approvedMonths ?? d.durationMonths) }} champs={[{ nom: "montant", libelle: "Montant accordé", suffixe: "F", type: "nombre", aide: "Égal ou inférieur au montant demandé." }, { nom: "mois", libelle: "Durée accordée", suffixe: "mois", type: "nombre" }, { nom: "note", libelle: "Conclusion de l'étude", type: "zone" }]}
              boutons={[{ nom: "decision", valeur: "approuver", texte: e.tranche?.requiresSuperAdmin && !chef ? "Transmettre avec avis favorable" : "Accorder le prêt" }, { nom: "decision", valeur: "refuser", texte: "Refuser", secondaire: true }, ...(d.status === "EN_ATTENTE_VALIDATION" ? [{ nom: "decision", valeur: "renvoyer", texte: "Renvoyer à l'étude", secondaire: true }] : [])]} />}
            {d.status === "EN_EXAMEN" && peut && <details><summary className="lien min-h-11 content-center">Demander un complément au client</summary><div className="mt-3"><Formulaire action={demanderComplement} fixe={{ id }} champs={[{ nom: "message", libelle: "Ce que le client doit fournir", type: "zone" }]} bouton="Envoyer la demande" /></div></details>}
            {d.status === "REFUSE" && <p>{d.decisionNote}</p>}
            {d.loan && <Link href={`/admin/prets/${d.loan.id}`} className="btn-secondaire w-full">Ouvrir le prêt {d.loan.reference}</Link>}
            {d.status === "EN_ATTENTE_DECAISSEMENT" && (d.loan?.disbursements[0] ? <Link href={`/admin/decaissements/${d.loan.disbursements[0].id}`} className="btn-principal w-full">Préparer la remise de l&apos;argent</Link> : <p>Le client doit choisir de nouveau comment recevoir son argent.</p>)}
            {d.status === "APPROUVE" && <p>Le client doit choisir comment recevoir son argent.</p>}{d.status === "CONTRAT_A_SIGNER" && <p>Le client doit signer son contrat.</p>}
            {peut && !["REFUSE", "DECAISSE", "ANNULE"].includes(d.status) && d.status !== "SOUMIS" && <details><summary className="min-h-11 content-center font-bold text-alerte">Annuler ce dossier</summary><div className="mt-3"><Formulaire action={annulerDossier} fixe={{ id }} motif="Raison de l'annulation" code bouton="Annuler le dossier" /></div></details>}
          </div></section>
          <section className="carte"><h2 className="text-xl">Le client</h2><Donnees lignes={[["Fiche", <Link key="f" href={`/admin/emprunteurs/${d.borrowerId}`} className="lien">{d.borrower.reference}</Link>], ["Téléphone", telephone(u.phone)], ["Client depuis", enDate(d.borrower.createdAt)], ["Score de fiabilité", e.fidelite.score ? `${e.fidelite.score.total} / 100, ${categorieDe(e.fidelite.score.total).toLowerCase()}` : "Nouveau client, sans score"], ["Rabais", e.fidelite.tauxRemise.gt(0) ? `${pourcent(e.fidelite.tauxRemise)} des intérêts (${e.fidelite.motifRemise})` : "Aucune"], ["Prêts en cours", e.actifs], ["Prêts soldés", e.soldes], ["Échéances payées en retard", e.retards], ["Activité", `${d.borrower.profession ?? "—"}${a.e2?.situation ? `, ${SITUATIONS[a.e2.situation as keyof typeof SITUATIONS]}` : ""}`], ["Depuis", a.e2?.anciennete ? ANCIENNETES[a.e2.anciennete as keyof typeof ANCIENNETES] : "—"], ["Né(e) le", a.e1?.naissance ? enDate(new Date(a.e1.naissance)) : "—"], ["Adresse", [d.borrower.address, u.district, u.city].filter(Boolean).join(", ")], ["Personne à joindre", a.e1?.contactNom ? `${a.e1.contactNom} (${a.e1.contactLien}), ${a.e1.contactTel}` : "—"]]} /></section>
          <section className="carte"><h2 className="text-xl">Fonds disponibles</h2><p className="montant mt-2 text-2xl font-extrabold text-foret">{fcfa(e.disponible)}</p><p className="text-sourdine">Caisse et Orange Money, moins les prêts déjà accordés.</p>{e.montant.gt(e.disponible) && !d.loan && <p className="mt-2 font-semibold text-alerte">Insuffisant pour ce prêt aujourd&apos;hui.</p>}</section>
          <section className="carte"><h2 className="text-xl">Historique</h2><ol className="mt-3 space-y-4">{d.history.map((h) => <li key={h.id}><div className="flex flex-wrap items-center justify-between gap-2"><Statut code={h.toStatus} /><span className="text-sm text-sourdine">{enDateHeure(h.createdAt)}</span></div><p className="mt-1 text-sm">{h.changedBy ? `${h.changedBy.firstName} ${h.changedBy.lastName}` : ""}{h.note && ` : ${h.note}`}</p></li>)}</ol></section>
        </div>
      </div>
    </>
  );
}
