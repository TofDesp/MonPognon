import { useState } from "react";
import { Download, LogOut, Save } from "lucide-react";
import { dFr, Ecriture, errMsg, pb, telechargerCsv } from "../pb";
import { useStore } from "../store";
import { Erreur, Field, Sel, Touche } from "../components/ui";

export default function Parametres({ onLogout }: { onLogout: () => void }) {
  const st = useStore();
  const user: any = pb.authStore.record;
  const [name, setName] = useState(user?.name || "");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function saveName() {
    setErr(""); setMsg("");
    try { await pb.collection("users").update(user.id, { name }); await pb.collection("users").authRefresh(); setMsg("Enregistré."); }
    catch (e) { setErr(errMsg(e)); }
  }

  async function changerCompteDefaut(id: string) {
    setErr(""); setMsg("");
    try { await st.setCompteDefaut(id); setMsg("Enregistré."); }
    catch (e) { setErr(errMsg(e)); }
  }

  async function exportTout() {
    const l = await pb.collection("ecritures").getFullList<Ecriture>({ sort: "compte,date,created" });
    const n = (arr: any[], i: string, k = "nom_court") => arr.find((x) => x.id === i)?.[k] || "";
    const lignes: (string | number)[][] = [["Compte", "Date", "Tiers", "Mode", "N° chèque", "Catégorie", "Sous-catégorie", "Classeur", "Libellé", "Débit", "Crédit", "Rapprochement", "Virement vers/depuis", "N° facture", "Date facture", "Description"]];
    const eur = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    for (const e of l) {
      const base = [n(st.comptes, e.compte), dFr(e.date), n(st.tiers, e.tiers, "nom"), n(st.modes, e.mode_paiement, "code"), e.num_cheque];
      const fin = [e.rapprochement, n(st.comptes, e.compte_destinataire), e.num_facture, dFr(e.date_facture), e.description];
      if (e.ventilations?.length) {
        for (const v of e.ventilations) lignes.push([...base, n(st.categories, v.categorie), n(st.sousCategories, v.sous_categorie), n(st.classeurs, v.classeur), v.libelle || e.libelle, eur(v.debit), eur(v.credit), ...fin]);
      } else {
        lignes.push([...base, n(st.categories, e.categorie), n(st.sousCategories, e.sous_categorie), n(st.classeurs, e.classeur), e.libelle, eur(e.debit), eur(e.credit), ...fin]);
      }
    }
    telechargerCsv(`mon-pognon-ecritures-${new Date().toISOString().slice(0, 10)}.csv`, lignes);
  }

  return (
    <div className="page etroite">
      <div className="page-head"><h1>Paramètres</h1></div>
      <section className="carte">
        <h2>Mon profil</h2>
        <div className="grid">
          <Field label="E-mail"><input value={user?.email || ""} disabled /></Field>
          <Field label="Nom affiché"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Compte par défaut" hint="Liste affichée à l'ouverture de l'écran Écritures, et compte utilisé à la création d'une écriture hors d'un compte.">
            <Sel value={st.compteDefaut} onChange={changerCompteDefaut} vide="(aucun)" options={st.comptes.map((c) => ({ value: c.id, label: c.nom_court }))} />
          </Field>
        </div>
        <Erreur msg={err} />{msg && <p className="ok">{msg}</p>}
        <div className="actions"><span className="spacer" /><button className="btn" accessKey="s" title="Enregistrer (Alt+S)" onClick={saveName}><Save size={16} /> Enregistrer<Touche lettre="S" /></button></div>
      </section>
      <section className="carte">
        <h2>Export</h2>
        <p className="muted">Toutes les écritures des comptes accessibles, au format CSV (séparateur « ; », compatible Excel). Les écritures ventilées sont éclatées en lignes.</p>
        <button className="btn" accessKey="x" title="Exporter les écritures (Alt+X)" onClick={exportTout}><Download size={16} /> Exporter les écritures<Touche lettre="X" /></button>
      </section>
      <section className="carte">
        <h2>Sauvegardes</h2>
        <p className="muted">
          Toutes les données sont dans le dossier <code>pb_data</code> à côté du programme. Pour sauvegarder : copiez ce dossier, ou
          utilisez la console d'administration (<a href="/_/" target="_blank">/_/</a> › Settings › Backups) pour des sauvegardes
          manuelles ou planifiées, avec restauration en un clic.
        </p>
      </section>
      <button className="btn danger" accessKey="q" title="Se déconnecter (Alt+Q)" onClick={onLogout}><LogOut size={16} /> Se déconnecter<Touche lettre="Q" /></button>
    </div>
  );
}
