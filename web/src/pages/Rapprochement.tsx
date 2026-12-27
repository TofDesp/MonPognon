import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Lock, Pencil, Plus, Unlock } from "lucide-react";
import { api, centsToInput, dFr, dIso, Ecriture, errMsg, euros, parseEuros, pb, Releve, toPbDate } from "../pb";
import { useStore } from "../store";
import { compareTri, Erreur, Field, Modal, Montant, Sel, Th, Touche, TriCol, Vide } from "../components/ui";

const lendemain = (iso: string) => new Date(Date.parse(iso + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);

function ReleveForm({ compteId, initial, precedent, onClose, onSaved }: {
  compteId: string; initial?: Releve | null; precedent?: Releve; onClose: () => void; onSaved: (r: Releve) => void;
}) {
  const st = useStore();
  const i: any = initial || {};
  const soldeInit = precedent ? precedent.solde_final : st.compte(compteId)?.solde_initial || 0;
  const [f, setF] = useState({
    numero: i.numero || (precedent ? String((parseInt(precedent.numero) || 0) + 1) : ""),
    date_debut: dIso(i.date_debut) || (precedent ? lendemain(dIso(precedent.date_fin)) : ""),
    date_fin: dIso(i.date_fin),
    solde_precedent: centsToInput(i.id ? i.solde_precedent : soldeInit) || "0",
    total_debit: centsToInput(i.total_debit), total_credit: centsToInput(i.total_credit),
    commentaire: i.commentaire || "",
  });
  const [err, setErr] = useState("");
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  const sp = parseEuros(f.solde_precedent), td = parseEuros(f.total_debit), tc = parseEuros(f.total_credit);
  const sf = sp - td + tc;

  async function save() {
    if ([sp, td, tc].some(isNaN)) return setErr("Montants invalides.");
    const data = { compte: compteId, numero: f.numero, date_debut: toPbDate(f.date_debut), date_fin: toPbDate(f.date_fin),
      solde_precedent: sp, total_debit: td, total_credit: tc, solde_final: sf, commentaire: f.commentaire };
    try {
      const r = i.id ? await pb.collection("releves").update<Releve>(i.id, data) : await pb.collection("releves").create<Releve>(data);
      onSaved(r); onClose();
    } catch (e) { setErr(errMsg(e)); }
  }

  return (
    <Modal titre={i.id ? "Modifier le relevé" : "Nouveau relevé"} onClose={onClose}>
      <div className="grid">
        <Field label="N° de relevé"><input value={f.numero} onChange={(e) => set("numero", e.target.value)} /></Field>
        <span />
        <Field label="Du"><input type="date" value={f.date_debut} onChange={(e) => set("date_debut", e.target.value)} /></Field>
        <Field label="Au"><input type="date" value={f.date_fin} onChange={(e) => set("date_fin", e.target.value)} autoFocus /></Field>
        <Field label="Solde précédent"><input inputMode="decimal" value={f.solde_precedent} onChange={(e) => set("solde_precedent", e.target.value)} /></Field>
        <Field label="Solde final (calculé)"><input value={isNaN(sf) ? "—" : euros(sf)} disabled /></Field>
        <Field label="Total débit"><input inputMode="decimal" value={f.total_debit} onChange={(e) => set("total_debit", e.target.value)} placeholder="0,00" /></Field>
        <Field label="Total crédit"><input inputMode="decimal" value={f.total_credit} onChange={(e) => set("total_credit", e.target.value)} placeholder="0,00" /></Field>
        <Field label="Commentaire" full><input value={f.commentaire} onChange={(e) => set("commentaire", e.target.value)} /></Field>
      </div>
      <Erreur msg={err} />
      <div className="actions">
        {i.id && <button className="btn danger" onClick={async () => {
          if (!confirm("Supprimer ce relevé ? Les écritures pointées seront dépointées.")) return;
          try {
            const ecs = await pb.collection("ecritures").getFullList({ filter: pb.filter("releve = {:r}", { r: i.id }) });
            for (const e of ecs) await pb.collection("ecritures").update(e.id, { releve: "", rapprochement: "" });
            await pb.collection("releves").delete(i.id); onSaved(null as any); onClose();
          } catch (e) { setErr(errMsg(e)); }
        }}>Supprimer</button>}
        <span className="spacer" />
        <button className="btn ghost" accessKey="a" title="Annuler (Alt+A)" onClick={onClose}>Annuler<Touche lettre="A" /></button>
        <button className="btn primary" accessKey="s" title="Enregistrer (Alt+S)" onClick={save}>Enregistrer<Touche lettre="S" /></button>
      </div>
    </Modal>
  );
}

export default function Rapprochement({ compteId, setCompteId }: { compteId: string; setCompteId: (id: string) => void }) {
  const st = useStore();
  const comptes = st.comptes.filter((c) => st.droit(c.id) !== "lecteur");
  const id = comptes.find((c) => c.id === compteId)?.id || comptes[0]?.id || "";
  const [releves, setReleves] = useState<Releve[]>([]);
  const [relId, setRelId] = useState("");
  const [ecritures, setEcritures] = useState<Ecriture[]>([]);
  const [form, setForm] = useState<"new" | "edit" | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [tris, setTris] = useState<TriCol[]>([]);

  const chargerReleves = useCallback(async (selectId?: string) => {
    if (!id) return;
    const l = await pb.collection("releves").getFullList<Releve>({ filter: pb.filter("compte = {:c}", { c: id }), sort: "-date_fin" });
    setReleves(l);
    setRelId((cur) => selectId ?? (l.find((r) => r.id === cur) ? cur : (l.find((r) => !r.rapproche) || l[0])?.id || ""));
  }, [id]);

  useEffect(() => { setRelId(""); chargerReleves(); }, [chargerReleves]);

  const rel = releves.find((r) => r.id === relId);

  const chargerEcritures = useCallback(async () => {
    if (!rel) { setEcritures([]); return; }
    const filtre = rel.rapproche
      ? pb.filter("releve = {:r}", { r: rel.id })
      : pb.filter("compte = {:c} && (releve = {:r} || (releve = '' && rapprochement != 'R'))", { c: id, r: rel.id });
    setEcritures(await pb.collection("ecritures").getFullList<Ecriture>({ filter: filtre, sort: "date,created" }));
  }, [rel?.id, rel?.rapproche, id]);

  useEffect(() => { chargerEcritures(); }, [chargerEcritures]);

  const pointees = ecritures.filter((e) => e.releve === relId);
  const calc = useMemo(() => {
    const d = pointees.reduce((s, e) => s + e.debit, 0), c = pointees.reduce((s, e) => s + e.credit, 0);
    return { d, c, solde: (rel?.solde_precedent || 0) - d + c };
  }, [pointees, rel]);
  const ecart = rel ? calc.solde - rel.solde_final : 0;

  const valeursTri = useMemo(() => ({
    date: (e: Ecriture) => e.date,
    libelle: (e: Ecriture) => ((st.tiers.find((x) => x.id === e.tiers)?.nom || "") + " " + e.libelle).toLowerCase(),
    debit: (e: Ecriture) => e.debit,
    credit: (e: Ecriture) => e.credit,
  }), [st.tiers]);
  const lignes = useMemo(() => (tris.length ? [...ecritures].sort((a, b) => compareTri(a, b, tris, valeursTri)) : ecritures), [ecritures, tris, valeursTri]);

  async function pointer(e: Ecriture) {
    if (!rel || rel.rapproche) return;
    const on = e.releve !== rel.id;
    setEcritures((l) => l.map((x) => (x.id === e.id ? { ...x, releve: on ? rel.id : "", rapprochement: on ? "E" : "" } : x)));
    try { await pb.collection("ecritures").update(e.id, { releve: on ? rel.id : "", rapprochement: on ? "E" : "" }); }
    catch (er) { setErr(errMsg(er)); chargerEcritures(); }
  }

  async function action(quoi: "valider" | "annuler") {
    if (!rel) return;
    setErr(""); setBusy(true);
    try { await api(`/releves/${rel.id}/${quoi}`, "POST"); await chargerReleves(rel.id); st.reloadSoldes(); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }

  if (!id) return <div className="page"><Vide>Aucun compte modifiable.</Vide></div>;

  return (
    <div className="page page-panes">
      <div className="page-head">
        <h1>Rapprochement</h1>
        <select value={id} onChange={(e) => setCompteId(e.target.value)}>
          {comptes.map((c) => <option key={c.id} value={c.id}>{c.nom_court}</option>)}
        </select>
        <Sel value={relId} onChange={setRelId} vide={releves.length ? false : "Aucun relevé"}
          options={releves.map((r) => ({ value: r.id, label: `N° ${r.numero} — ${dFr(r.date_debut)} au ${dFr(r.date_fin)}${r.rapproche ? " ✓" : ""}` }))} />
        <div className="tools">
          {rel && !rel.rapproche && <button className="icon-btn" accessKey="m" title="Modifier le relevé (Alt+M)" onClick={() => setForm("edit")}><Pencil size={18} /></button>}
          <button className="btn" accessKey="n" title="Nouveau relevé (Alt+N)" onClick={() => setForm("new")}><Plus size={16} /> Relevé<Touche lettre="N" /></button>
        </div>
      </div>

      {rel && (
        <div className="carte bandeau-releve">
          <div><small>Solde précédent</small><Montant cents={rel.solde_precedent} /></div>
          <div><small>Débit relevé / pointé</small><span><Montant cents={rel.total_debit} sens="d" /> / <Montant cents={calc.d} sens="d" /></span></div>
          <div><small>Crédit relevé / pointé</small><span><Montant cents={rel.total_credit} sens="c" /> / <Montant cents={calc.c} sens="c" /></span></div>
          <div><small>Solde final relevé</small><Montant cents={rel.solde_final} /></div>
          <div><small>Solde pointé</small><Montant cents={calc.solde} /></div>
          <div className={"ecart " + (ecart === 0 ? "ok" : "ko")}><small>Écart</small><b>{euros(ecart)}</b></div>
          <div className="actions-releve">
            {rel.rapproche
              ? <><span className="ok"><Lock size={16} /> Rapproché</span><button className="btn" disabled={busy} onClick={() => action("annuler")}><Unlock size={16} /> Annuler</button></>
              : <button className="btn primary" accessKey="v" title="Valider le rapprochement (Alt+V)" disabled={busy || ecart !== 0} onClick={() => action("valider")}><CheckCircle2 size={16} /> Valider le rapprochement<Touche lettre="V" /></button>}
          </div>
          {rel.commentaire && <p className="muted full">{rel.commentaire}</p>}
        </div>
      )}
      <Erreur msg={err} />

      <div className="zone-liste">
        {!rel ? <Vide>Créez un relevé pour commencer à pointer les écritures.</Vide> : !ecritures.length ? <Vide>Aucune écriture à pointer.</Vide> : (
          <div className="table-wrap">
            <table className="ecritures">
              <thead><tr>
                <th>Pointée</th>
                <Th id="date" tris={tris} onTri={setTris}>Date</Th>
                <Th id="libelle" tris={tris} onTri={setTris}>Libellé</Th>
                <Th id="debit" tris={tris} onTri={setTris} className="num">Débit</Th>
                <Th id="credit" tris={tris} onTri={setTris} className="num">Crédit</Th>
              </tr></thead>
              <tbody>
                {lignes.map((e) => {
                  const t = st.tiers.find((x) => x.id === e.tiers);
                  const on = e.releve === relId;
                  const hors = rel && (e.date.slice(0, 10) > rel.date_fin.slice(0, 10));
                  return (
                    <tr key={e.id} className={(on ? "pointee " : "") + (hors ? "hors " : "") + (rel.rapproche ? "" : "cliquable")} onClick={() => pointer(e)}>
                      <td><input type="checkbox" checked={on} readOnly disabled={rel.rapproche} aria-label="Pointer" /></td>
                      <td className="date">{dFr(e.date)}</td>
                      <td><b>{t?.nom}</b> {e.libelle !== t?.nom && e.libelle} {e.num_cheque && <span className="tag">Chq {e.num_cheque}</span>}</td>
                      <td className="num">{e.debit ? <Montant cents={e.debit} sens="d" /> : ""}</td>
                      <td className="num">{e.credit ? <Montant cents={e.credit} sens="c" /> : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && <ReleveForm compteId={id} initial={form === "edit" ? rel : null}
        precedent={form === "new" ? releves[0] : undefined}
        onClose={() => setForm(null)} onSaved={(r) => chargerReleves(r?.id ?? "")} />}
    </div>
  );
}
