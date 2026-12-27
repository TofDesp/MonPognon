import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Plus, Repeat } from "lucide-react";
import { addMonths, api, Budget, centsToInput, debutDeMois, dFr, errMsg, MOIS, Occurrence, parseEuros, pb, today } from "../pb";
import { useStore } from "../store";
import EcritureForm from "../components/EcritureForm";
import { compareTri, Erreur, Field, Icone, Modal, Montant, Th, Touche, TriCol, Vide } from "../components/ui";

function Realiser({ occ, budget, onClose, onDone }: { occ: Occurrence; budget?: Budget; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(occ.date_prevue.slice(0, 10));
  const [m, setM] = useState(centsToInput(occ.debit || occ.credit));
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

  const charger = useCallback(async () => {
    const fin = addMonths(debutDeMois(), nbMois);
    const [b, o] = await Promise.all([
      pb.collection("budget").getFullList<Budget>({ sort: "libelle" }),
      pb.collection("budget_occurrences").getFullList<Occurrence>({
        filter: pb.filter("date_prevue < {:f} && (realisee = false || date_prevue >= {:d})", { f: fin, d: addMonths(debutDeMois(), -1) }),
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

  const recurrenceLib = (b: Budget) => {
    if (b.recurrence === "Aucune") return "Ponctuelle";
    const m = (b.mois || []).length ? ` (${(b.mois || []).map((x) => MOIS[x - 1]).join(", ")})` : "";
    return b.recurrence + m;
  };

  // Nombre d'occurrences par an, pour la projection annuelle (une écriture ponctuelle compte pour 1).
  const occurrencesParAn = (b: Budget) => {
    if (b.recurrence === "Mensuelle") return 12;
    if (b.recurrence === "Trimestrielle") return 4;
    if (b.recurrence === "Annuelle") return (b.mois || []).length || 1;
    return 1;
  };
  const annuel = useMemo(() => budgets.reduce((t, b) => {
    const n = occurrencesParAn(b);
    return { entrees: t.entrees + b.credit * n, sorties: t.sorties + b.debit * n };
  }, { entrees: 0, sorties: 0 }), [budgets]);

  const valeursTri = useMemo(() => ({
    libelle: (b: Budget) => (b.libelle || "").toLowerCase(),
    compte: (b: Budget) => (st.compte(b.compte)?.nom_court || "").toLowerCase(),
    recurrence: (b: Budget) => recurrenceLib(b).toLowerCase(),
    debut: (b: Budget) => b.date,
    fin: (b: Budget) => b.date_fin || "",
    montant: (b: Budget) => b.credit - b.debit,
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
          Object.entries(parMois).map(([m, l]) => {
            const tot = l.filter((o) => !o.realisee).reduce((s, o) => s + o.credit - o.debit, 0);
            return (
              <section className="carte mois-bloc" key={m}>
                <div className="section-head"><h2>{MOIS[+m.slice(5) - 1]} {m.slice(0, 4)}</h2><span>Reste à passer : <Montant cents={tot} /></span></div>
                <ul className="liste-simple">
                  {l.map((o) => {
                    const b = bud(o.budget);
                    const c = st.categories.find((x) => x.id === b?.categorie);
                    const late = !o.realisee && o.date_prevue.slice(0, 10) < today();
                    return (
                      <li key={o.id} className={o.realisee ? "realisee" : ""}>
                        <span className={late ? "retard" : "muted"}>{dFr(o.date_prevue)}</span>
                        <span className="grow">
                          {c && <Icone nom={c.icone} couleur={c.couleur} />} {b?.libelle || "—"}
                          <small className="muted"> · {st.compte(o.compte)?.nom_court}</small>
                        </span>
                        <Montant cents={o.credit - o.debit} />
                        {o.realisee ? <span className="ok" title="Réalisée"><Check size={16} /></span>
                          : peutEcrire(o.compte) && <button className="btn small" accessKey="r" title="Réaliser (Alt+R)" onClick={() => setReal(o)}>Réaliser<Touche lettre="R" /></button>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )
      ) : (
        !budgets.length ? <Vide>Aucune écriture de budget.</Vide> : (
          <>
          <div className="kpis">
            <div><small>Entrées / an</small><Montant cents={annuel.entrees} sens="c" /></div>
            <div><small>Sorties / an</small><Montant cents={annuel.sorties} sens="d" /></div>
            <div><small>Solde / an</small><Montant cents={annuel.entrees - annuel.sorties} /></div>
            <div><small>Moyenne / mois</small><Montant cents={(annuel.entrees - annuel.sorties) / 12} /></div>
          </div>
          <div className="table-wrap">
            <table className="ecritures">
              <thead><tr>
                <Th id="libelle" tris={tris} onTri={setTris}>Libellé</Th>
                <Th id="compte" tris={tris} onTri={setTris} className="hide-m">Compte</Th>
                <Th id="recurrence" tris={tris} onTri={setTris}>Récurrence</Th>
                <Th id="debut" tris={tris} onTri={setTris} className="hide-m">Début</Th>
                <Th id="fin" tris={tris} onTri={setTris} className="hide-m">Fin</Th>
                <Th id="montant" tris={tris} onTri={setTris} className="num">Montant</Th>
              </tr></thead>
              <tbody>
                {budgetsTries.map((b) => (
                  <tr key={b.id} className={peutEcrire(b.compte) ? "cliquable" : ""} onClick={() => peutEcrire(b.compte) && setEdit(b)}>
                    <td><b>{b.libelle || "—"}</b>{b.compte_destinataire && <span className="tag">virement</span>}</td>
                    <td className="hide-m">{st.compte(b.compte)?.nom_court}</td>
                    <td><Repeat size={12} /> {recurrenceLib(b)}</td>
                    <td className="hide-m date">{dFr(b.date)}</td>
                    <td className="hide-m date">{b.date_fin ? dFr(b.date_fin) : b.nb_occurrences ? `${b.nb_occurrences} fois` : "—"}</td>
                    <td className="num"><Montant cents={b.credit - b.debit} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )
      )}
      </div>

      {edit && <EcritureForm mode="budget" initial={edit.id ? edit : null} onClose={() => setEdit(null)} onSaved={() => { charger(); st.reloadSoldes(); }} />}
      {real && <Realiser occ={real} budget={bud(real.budget)} onClose={() => setReal(null)} onDone={() => { charger(); st.reloadSoldes(); }} />}
    </div>
  );
}
