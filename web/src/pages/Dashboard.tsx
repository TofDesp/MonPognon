import { useEffect, useState } from "react";
import { Eye, EyeOff, Users } from "lucide-react";
import { addMonths, api, debutDeMois, dFr, finDeMois, MOIS, Occurrence, pb, Solde, today } from "../pb";
import { useStore } from "../store";
import { Icone, Montant, Vide } from "../components/ui";

export default function Dashboard() {
  const st = useStore();
  const [horizon, setHorizon] = useState(finDeMois());
  const [projetes, setProjetes] = useState<Record<string, Solde>>({});
  const [mois, setMois] = useState(today().slice(0, 7));
  const [stats, setStats] = useState<{ categorie: string; debit: number; credit: number }[]>([]);
  const [echeances, setEcheances] = useState<(Occurrence & { expand?: any })[]>([]);
  const [caches, setCaches] = useState(false);

  useEffect(() => {
    api<Solde[]>(`/soldes?date=${horizon}`).then((l) => setProjetes(Object.fromEntries(l.map((x) => [x.id, x]))));
  }, [horizon, st.soldes]);

  useEffect(() => {
    const du = `${mois}-01`;
    api(`/stats?du=${du}&au=${finDeMois(du)}`).then(setStats);
  }, [mois, st.soldes]);

  useEffect(() => {
    pb.collection("budget_occurrences").getFullList<Occurrence>({
      filter: pb.filter("realisee = false && date_prevue <= {:f}", { f: addMonths(today(), 1) + " 23:59:59" }),
      sort: "date_prevue", expand: "budget",
    }).then(setEcheances);
  }, [st.soldes]);

  const comptes = st.comptes.filter((c) => caches || !c.cache);
  const total = (k: keyof Solde) => comptes.reduce((s, c) => s + ((k === "projete" ? projetes[c.id]?.projete : st.soldes[c.id]?.[k]) as number || 0), 0);

  const depenses = stats
    .map((s) => ({ ...s, net: s.debit - s.credit, cat: st.categories.find((c) => c.id === s.categorie) }))
    .filter((s) => s.net > 0 && (!s.cat || s.cat.type === "Depense"))
    .sort((a, b) => b.net - a.net);
  const totDep = depenses.reduce((s, d) => s + d.net, 0);
  const totRev = stats.reduce((s, x) => {
    const c = st.categories.find((k) => k.id === x.categorie);
    return c?.type === "Revenu" ? s + x.credit - x.debit : s;
  }, 0);
  const max = Math.max(1, ...depenses.map((d) => d.net));

  const moisOptions = Array.from({ length: 12 }, (_, k) => addMonths(debutDeMois(), -k).slice(0, 7));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Tableau de bord</h1>
        <div className="tools">
          <label className="inline">Projection au
            <input type="date" value={horizon} onChange={(e) => setHorizon(e.target.value || finDeMois())} />
          </label>
          <button className="icon-btn" title={caches ? "Masquer les comptes cachés" : "Afficher les comptes cachés"} onClick={() => setCaches(!caches)}>
            {caches ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {!st.comptes.length ? (
        <Vide>Aucun compte pour l'instant. Commencez par créer un compte dans <b>Référentiels</b>.</Vide>
      ) : (
        <div className="cartes-comptes">
          {comptes.map((c) => {
            const s = st.soldes[c.id];
            return (
              // <a href="#/..."> plutôt qu'un bouton : Ctrl/Cmd+clic (ou clic molette) ouvre la liste
              // des écritures de ce compte dans un nouvel onglet, comme pour tout lien.
              <a key={c.id} href={`#/compte/${c.id}`} className={"carte compte" + (c.cache ? " cache" : "")}>
                <div className="compte-titre">
                  <b>{c.nom_court}</b>
                  {c.owner !== st.uid && <span className="tag" title="Compte partagé avec vous"><Users size={12} /> partagé</span>}
                  <span className="tag">{c.type === "Epargne" ? "Épargne" : "Courant"}{c.propriete === "Joint" ? " · joint" : ""}</span>
                </div>
                <div className="solde-principal"><Montant cents={s?.reel || 0} /></div>
                <div className="soldes-sec">
                  <span>Pointé <Montant cents={s?.pointe || 0} /></span>
                  <span>Projeté <Montant cents={projetes[c.id]?.projete || 0} /></span>
                </div>
              </a>
            );
          })}
          <div className="carte total">
            <div className="compte-titre"><b>Total</b></div>
            <div className="solde-principal"><Montant cents={total("reel")} /></div>
            <div className="soldes-sec">
              <span>Pointé <Montant cents={total("pointe")} /></span>
              <span>Projeté au {dFr(horizon)} <Montant cents={total("projete")} /></span>
            </div>
          </div>
        </div>
      )}

      <div className="deux-col">
        <section className="carte">
          <div className="section-head">
            <h2>Dépenses par catégorie</h2>
            <select value={mois} onChange={(e) => setMois(e.target.value)}>
              {moisOptions.map((m) => <option key={m} value={m}>{MOIS[+m.slice(5) - 1]} {m.slice(0, 4)}</option>)}
            </select>
          </div>
          <div className="kpis">
            <div><small>Dépenses</small><Montant cents={-totDep} /></div>
            <div><small>Revenus</small><Montant cents={totRev} /></div>
            <div><small>Solde du mois</small><Montant cents={totRev - totDep} /></div>
          </div>
          {!depenses.length ? <Vide>Aucune dépense sur ce mois (hors virements).</Vide> : (
            <ul className="barres">
              {depenses.map((d) => (
                <li key={d.categorie}>
                  <span className="barre-lib"><Icone nom={d.cat?.icone} couleur={d.cat?.couleur} /> {d.cat?.nom_court || "Sans catégorie"}</span>
                  <span className="barre-piste"><span className="barre" style={{ width: `${(d.net / max) * 100}%`, background: d.cat?.couleur || "#9aa5a0" }} /></span>
                  <span className="barre-val"><Montant cents={-d.net} /> <small>{Math.round((d.net / totDep) * 100)} %</small></span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="carte">
          <div className="section-head"><h2>Échéances à venir (30 jours)</h2></div>
          {!echeances.length ? <Vide>Aucune échéance prévue.</Vide> : (
            <ul className="liste-simple">
              {echeances.map((o) => {
                const late = o.date_prevue.slice(0, 10) < today();
                return (
                  <li key={o.id}>
                    <span className={late ? "retard" : "muted"}>{dFr(o.date_prevue)}</span>
                    <span className="grow">{o.expand?.budget?.libelle || "—"} <small className="muted">{st.compte(o.compte)?.nom_court}</small></span>
                    <Montant cents={o.credit - o.debit} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
