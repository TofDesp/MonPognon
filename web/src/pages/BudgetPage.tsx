import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Plus, Repeat, X } from "lucide-react";
import { addMonths, api, Budget, centsToInput, debutDeMois, dFr, errMsg, MOIS, Occurrence, parseEuros, pb, today } from "../pb";
import { useStore } from "../store";
import EcritureForm from "../components/EcritureForm";
import { compareTri, Erreur, Field, Icone, Modal, Montant, Th, Touche, TriCol, Vide } from "../components/ui";

function Realiser({ occ, budget, montantInitial, onClose, onDone }: { occ: Occurrence; budget?: Budget; montantInitial?: string; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(occ.date_prevue.slice(0, 10));
  const [m, setM] = useState(montantInitial || centsToInput(occ.debit || occ.credit));
  const [err, setErr] = useState("");
  async function go() {
    const c = parseEuros(m);
    if (isNaN(c) || c <= 0) return setErr("Montant invalide.");
    try {
      await api(`/occurrences/${occ.id}/realiser`, "POST", { date, debit: occ.debit ? c : 0, credit: occ.credit ? c : 0 });
      onDone(); onClose();
    } catch (e) { setErr(errMsg(e)); }
  }
  return (
    <Modal titre={`Réaliser : ${budget?.libelle || ""}`} onClose={onClose}>
      <p className="muted">Crée l'écriture dans le compte, pré-remplie depuis le budget.</p>
      <div className="grid">
        <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={occ.debit ? "Montant débité (€)" : "Montant crédité (€)"}><input inputMode="decimal" value={m} onChange={(e) => setM(e.target.value)} autoFocus /></Field>
      </div>
      <Erreur msg={err} />
      <div className="actions"><span className="spacer" /><button className="btn ghost" accessKey="a" title="Annuler (Alt+A)" onClick={onClose}>Annuler<Touche lettre="A" /></button><button className="btn primary" accessKey="s" title="Créer l'écriture (Alt+S)" onClick={go}><Check size={16} /> Créer l'écriture<Touche lettre="S" /></button></div>
    </Modal>
  );
}

export default function BudgetPage() {
  const st = useStore();
  const [onglet, setOnglet] = useState<"echeancier" | "liste">("echeancier");
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [occs, setOccs] = useState<Occurrence[]>([]);
  const [nbMois, setNbMois] = useState(6);
  const [voirRealisees, setVoirRealisees] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [real, setReal] = useState<Occurrence | null>(null);
  const [tris, setTris] = useState<TriCol[]>([]);
  const [montants, setMontants] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    const fin = addMonths(debutDeMois(), nbMois);
    const [b, o] = await Promise.all([
      pb.collection("budget").getFullList<Budget>({ sort: "libelle" }),
      pb.collection("budget_occurrences").getFullList<Occurrence>({
        filter: pb.filter("ignoree = false && date_prevue < {:f} && (realisee = false || date_prevue >= {:d})", { f: fin, d: addMonths(debutDeMois(), -1) }),
        sort: "date_prevue",
      }),
    ]);
    setBudgets(b); setOccs(o);
  }, [nbMois]);

  useEffect(() => { charger(); }, [charger]);

  const bud = (id: string) => budgets.find((b) => b.id === id);
  const visibles = occs.filter((o) => voirRealisees || !o.realisee);
  const parMois: Record<string, Occurrence[]> = {};
  visibles.forEach((o) => { (parMois[o.date_prevue.slice(0, 7)] ||= []).push(o); });
  const peutEcrire = (compteId: string) => ["owner", "editeur"].includes(st.droit(compteId) || "");

  const montantCentsPour = (o: Occurrence) => {
    const v = montants[o.id];
    return v === undefined ? o.debit || o.credit : parseEuros(v);
  };
  const toggleSelection = (id: string) => setSelection((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  async function realiserUn(o: Occurrence) {
    const c = montantCentsPour(o);
    if (isNaN(c) || c <= 0) throw new Error(`Montant invalide pour « ${bud(o.budget)?.libelle || "?"} ».`);
    await api(`/occurrences/${o.id}/realiser`, "POST", { date: o.date_prevue.slice(0, 10), debit: o.debit ? c : 0, credit: o.credit ? c : 0 });
  }
  async function ignorerUn(o: Occurrence) {
    await api(`/occurrences/${o.id}/ignorer`, "POST");
  }

  async function executer(ids: string[], action: (o: Occurrence) => Promise<void>) {
    setErreur("");
    try {
      for (const id of ids) {
        const o = occs.find((x) => x.id === id);
        if (o) await action(o);
      }
      setSelection((s) => { const n = new Set(s); ids.forEach((id) => n.delete(id)); return n; });
      await charger(); st.reloadSoldes();
    } catch (e) { setErreur(errMsg(e)); }
  }

  const ajouter = (o: Occurrence) => executer([o.id], realiserUn);
  const ignorer = (o: Occurrence) => { if (confirm("Ignorer définitivement cette échéance ?")) executer([o.id], ignorerUn); };
  const idsSelection = [...selection];
  const ajouterSelection = () => executer(idsSelection, realiserUn);
  const confirmerSelection = () => { if (confirm(`Créer les ${idsSelection.length} écriture(s) sélectionnée(s) ?`)) executer(idsSelection, realiserUn); };
  const ignorerSelection = () => { if (confirm(`Ignorer définitivement les ${idsSelection.length} échéance(s) sélectionnée(s) ?`)) executer(idsSelection, ignorerUn); };

  const recurrenceLib = (b: Budget) => {
    if (b.recurrence === "Aucune") return "Ponctuelle";
    const nbMois = (b.mois || []).length;
    const m = nbMois === 12 ? " (tous les mois)" : nbMois ? ` (${(b.mois || []).map((x) => MOIS[x - 1]).join(", ")})` : "";
    return b.recurrence + m;
  };

  // Nombre d'occurrences par an, pour la projection annuelle (une écriture ponctuelle compte pour 1).
  // Les mois de prélèvement, quand ils sont précisés, remplacent la périodicité (y compris pour une récurrence mensuelle ou trimestrielle).
  const occurrencesParAn = (b: Budget) => {
    if (b.recurrence === "Aucune") return 1;
    if ((b.mois || []).length) return b.mois.length;
    if (b.recurrence === "Mensuelle") return 12;
    if (b.recurrence === "Trimestrielle") return 4;
    return 1;
  };
  const annuel = useMemo(() => budgets.reduce((t, b) => {
    const n = occurrencesParAn(b);
    return { entrees: t.entrees + b.credit * n, sorties: t.sorties + b.debit * n };
  }, { entrees: 0, sorties: 0 }), [budgets]);

  const valeursTri = useMemo(() => ({
    libelle: (b: Budget) => (b.libelle || "").toLowerCase(),
    tiers: (b: Budget) => (st.tiers.find((x) => x.id === b.tiers)?.nom || "").toLowerCase(),
    categorie: (b: Budget) => (st.categories.find((x) => x.id === b.categorie)?.nom_court || "").toLowerCase(),
    compte: (b: Budget) => (st.compte(b.compte)?.nom_court || "").toLowerCase(),
    recurrence: (b: Budget) => recurrenceLib(b).toLowerCase(),
    debut: (b: Budget) => b.date,
    fin: (b: Budget) => b.date_fin || "",
    montant: (b: Budget) => b.credit - b.debit,
    montant_an: (b: Budget) => (b.credit - b.debit) * occurrencesParAn(b),
    montant_mois: (b: Budget) => ((b.credit - b.debit) * occurrencesParAn(b)) / 12,
  }), [st]); // eslint-disable-line react-hooks/exhaustive-deps
  const budgetsTries = useMemo(() => (tris.length ? [...budgets].sort((a, b) => compareTri(a, b, tris, valeursTri)) : budgets), [budgets, tris, valeursTri]);

  return (
    <div className="page page-panes">
      <div className="page-head">
        <h1>Budget</h1>
        <div className="seg">
          <button className={onglet === "echeancier" ? "on" : ""} onClick={() => setOnglet("echeancier")}>Échéancier</button>
          <button className={onglet === "liste" ? "on" : ""} onClick={() => setOnglet("liste")}>Écritures de budget</button>
        </div>
        <div className="tools">
          {onglet === "echeancier" && <>
            <select value={nbMois} onChange={(e) => setNbMois(+e.target.value)}>
              {[3, 6, 12, 24].map((n) => <option key={n} value={n}>{n} mois</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={voirRealisees} onChange={(e) => setVoirRealisees(e.target.checked)} /> Réalisées</label>
          </>}
          <button className="btn primary" accessKey="n" title="Nouvelle écriture de budget (Alt+N)" onClick={() => setEdit({})}><Plus size={16} /> Budget<Touche lettre="N" /></button>
        </div>
      </div>

      <div className="zone-liste">
      {onglet === "echeancier" ? (
        !Object.keys(parMois).length ? <Vide>Aucune échéance sur la période. Ajoutez des écritures de budget récurrentes.</Vide> : (
          <>
          <Erreur msg={erreur} />
          {idsSelection.length > 0 && (
            <div className="barre-selection">
              <span>{idsSelection.length} échéance(s) sélectionnée(s)</span>
              <span className="spacer" />
              <button className="btn small" onClick={confirmerSelection}><Check size={16} /> Confirmer</button>
              <button className="btn small" onClick={ajouterSelection}><Plus size={16} /> Ajouter</button>
              <button className="btn small danger" onClick={ignorerSelection}><X size={16} /> Ignorer</button>
            </div>
          )}
          {Object.entries(parMois).map(([m, l]) => {
            const tot = l.filter((o) => !o.realisee).reduce((s, o) => s + o.credit - o.debit, 0);
            return (
              <section className="carte mois-bloc" key={m}>
                <div className="section-head"><h2>{MOIS[+m.slice(5) - 1]} {m.slice(0, 4)}</h2><span>Reste à passer : <Montant cents={tot} /></span></div>
                <ul className="liste-simple">
                  {l.map((o) => {
                    const b = bud(o.budget);
                    const c = st.categories.find((x) => x.id === b?.categorie);
                    const sc = st.sousCategories.find((x) => x.id === b?.sous_categorie);
                    const t = st.tiers.find((x) => x.id === b?.tiers);
                    const late = !o.realisee && o.date_prevue.slice(0, 10) < today();
                    const peut = !o.realisee && peutEcrire(o.compte);
                    return (
                      <li key={o.id} className={o.realisee ? "realisee" : ""}>
                        {peut
                          ? <input type="checkbox" checked={selection.has(o.id)} onChange={() => toggleSelection(o.id)} />
                          : <span />}
                        <span className={late ? "retard" : "muted"}>{dFr(o.date_prevue)}</span>
                        <span className="grow">
                          {c && <Icone nom={c.icone} couleur={c.couleur} />} {b?.libelle || "—"}
                          <small className="muted">
                            {" · "}{t?.nom ? `${t.nom} · ` : ""}{c?.nom_court || ""}{sc ? ` › ${sc.nom_court}` : ""} · {st.compte(o.compte)?.nom_court}
                          </small>
                        </span>
                        {peut ? (
                          <input className="montant-ligne" inputMode="decimal"
                            value={montants[o.id] ?? centsToInput(o.debit || o.credit)}
                            onChange={(e) => setMontants((mm) => ({ ...mm, [o.id]: e.target.value }))} />
                        ) : <Montant cents={o.credit - o.debit} />}
                        {o.realisee ? <span className="ok" title="Réalisée"><Check size={16} /></span>
                          : peut && <span className="actions-ligne">
                            <button className="btn small" title="Vérifier puis créer l'écriture" onClick={() => setReal(o)}><Check size={14} /> Confirmer</button>
                            <button className="btn small" title="Créer l'écriture directement, sans vérification" onClick={() => ajouter(o)}><Plus size={14} /> Ajouter</button>
                            <button className="btn small danger" title="Ne pas créer d'écriture et ne plus voir cette échéance" onClick={() => ignorer(o)}><X size={14} /> Ignorer</button>
                          </span>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          </>
        )
      ) : (
        !budgets.length ? <Vide>Aucune écriture de budget.</Vide> : (
          <>
          <div className="kpis">
            <div><small>Écritures</small><span className="montant">{budgets.length}</span></div>
            <div><small>Crédit annuel</small><Montant cents={annuel.entrees} sens="c" /></div>
            <div><small>Débit annuel</small><Montant cents={annuel.sorties} sens="d" /></div>
            <div><small>Solde annuel</small><Montant cents={annuel.entrees - annuel.sorties} /></div>
            <div><small>Crédit mensuel</small><Montant cents={Math.round(annuel.entrees / 12)} sens="c" /></div>
            <div><small>Débit mensuel</small><Montant cents={Math.round(annuel.sorties / 12)} sens="d" /></div>
            <div><small>Solde mensuel</small><Montant cents={Math.round((annuel.entrees - annuel.sorties) / 12)} /></div>
          </div>
          <div className="table-wrap">
            <table className="ecritures">
              <thead><tr>
                <Th id="libelle" tris={tris} onTri={setTris}>Libellé</Th>
                <Th id="tiers" tris={tris} onTri={setTris} className="hide-m">Tiers</Th>
                <Th id="categorie" tris={tris} onTri={setTris} className="hide-m">Catégorie</Th>
                <Th id="compte" tris={tris} onTri={setTris} className="hide-m">Compte</Th>
                <Th id="recurrence" tris={tris} onTri={setTris}>Récurrence</Th>
                <Th id="debut" tris={tris} onTri={setTris} className="hide-m">Début</Th>
                <Th id="fin" tris={tris} onTri={setTris} className="hide-m">Fin</Th>
                <Th id="montant" tris={tris} onTri={setTris} className="num">Montant</Th>
                <Th id="montant_an" tris={tris} onTri={setTris} className="num">Montant annuel</Th>
                <Th id="montant_mois" tris={tris} onTri={setTris} className="num">Moyenne mensuelle</Th>
              </tr></thead>
              <tbody>
                {budgetsTries.map((b) => {
                  const t = st.tiers.find((x) => x.id === b.tiers);
                  const c = st.categories.find((x) => x.id === b.categorie);
                  const sc = st.sousCategories.find((x) => x.id === b.sous_categorie);
                  return (
                  <tr key={b.id} className={peutEcrire(b.compte) ? "cliquable" : ""} onClick={() => peutEcrire(b.compte) && setEdit(b)}>
                    <td><b>{b.libelle || "—"}</b>{b.compte_destinataire && <span className="tag">virement</span>}</td>
                    <td className="hide-m">{t?.nom || ""}</td>
                    <td className="hide-m">{c && <span className="cat">{c.nom_court}{sc ? ` › ${sc.nom_court}` : ""}</span>}</td>
                    <td className="hide-m">{st.compte(b.compte)?.nom_court}</td>
                    <td><Repeat size={12} /> {recurrenceLib(b)}</td>
                    <td className="hide-m date">{dFr(b.date)}</td>
                    <td className="hide-m date">{b.date_fin ? dFr(b.date_fin) : b.nb_occurrences ? `${b.nb_occurrences} fois` : "—"}</td>
                    <td className="num"><Montant cents={b.credit - b.debit} /></td>
                    <td className="num"><Montant cents={(b.credit - b.debit) * occurrencesParAn(b)} /></td>
                    <td className="num"><Montant cents={Math.round(((b.credit - b.debit) * occurrencesParAn(b)) / 12)} /></td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )
      )}
      </div>

      {edit && <EcritureForm mode="budget" initial={edit.id ? edit : null} onClose={() => setEdit(null)} onSaved={() => { charger(); st.reloadSoldes(); }} />}
      {real && <Realiser occ={real} budget={bud(real.budget)} montantInitial={montants[real.id]} onClose={() => setReal(null)} onDone={() => { charger(); st.reloadSoldes(); }} />}
    </div>
  );
}
