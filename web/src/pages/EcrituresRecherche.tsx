import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Search, Split } from "lucide-react";
import { dFr, Ecriture, euros, pb } from "../pb";
import { useStore } from "../store";
import EcritureForm from "../components/EcritureForm";
import { Badge, Combo, compareTri, Icone, Montant, Sel, Th, Touche, TriCol, Vide } from "../components/ui";
import { bornesPeriode, plafonnerFutures, SelecteurPeriode } from "./Compte";

/** Recherche d'écritures sur un ou plusieurs comptes (tous par défaut), déclenchée explicitement par
 * l'utilisateur (bouton « Rechercher ») plutôt qu'à chaque changement de filtre. */
export default function EcrituresRecherchePage({ q: qInitial }: { q: string }) {
  const st = useStore();
  const [ecritures, setEcritures] = useState<Ecriture[]>([]);
  const [aLance, setALance] = useState(false);
  const [edit, setEdit] = useState<Ecriture | null>(null);
  const [q, setQ] = useState(qInitial);
  const [periode, setPeriode] = useState("tout");
  const [du, setDu] = useState(() => bornesPeriode("tout").du);
  const [ans, setAns] = useState("1");
  const [auBrut, setAuBrut] = useState(() => bornesPeriode("tout").au);
  const [futures, setFutures] = useState(true);
  const au = useMemo(() => plafonnerFutures(auBrut, futures), [auBrut, futures]);
  const [comptesSel, setComptesSel] = useState<string[]>([]);
  const [statut, setStatut] = useState("");
  const [tiers, setTiers] = useState("");
  const [cat, setCat] = useState("");
  const [sousCat, setSousCat] = useState("");
  const [classeur, setClasseur] = useState("");
  const [tris, setTris] = useState<TriCol[]>([]);

  useEffect(() => setQ(qInitial), [qInitial]);
  const toggleCompte = (id: string) => setComptesSel((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const peutEcrire = (compteId: string) => { const d = st.droit(compteId); return d === "owner" || d === "editeur"; };

  const rechercher = useCallback(async () => {
    let filtre = "";
    if (du) filtre += (filtre ? " && " : "") + pb.filter("date >= {:d}", { d: du });
    if (au) filtre += (filtre ? " && " : "") + pb.filter("date <= {:d}", { d: au + " 23:59:59.999Z" });
    if (comptesSel.length) {
      const clause = comptesSel.map((cid, idx) => pb.filter(`compte = {:c${idx}}`, { [`c${idx}`]: cid })).join(" || ");
      filtre += (filtre ? " && " : "") + `(${clause})`;
    }
    // batch plus large que la valeur par défaut (1000) : moins d'allers-retours réseau quand la
    // recherche porte sur beaucoup d'écritures (tous comptes, période large...).
    setEcritures(await pb.collection("ecritures").getFullList<Ecriture>({ filter: filtre, sort: "-date,-created", batch: 5000 }));
    setALance(true);
  }, [du, au, comptesSel]);

  // Recherche pré-remplie depuis un lien externe (ex. Référentiels) : lancée automatiquement une fois.
  useEffect(() => { if (qInitial) rechercher(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Une fois une recherche lancée, on la rafraîchit sur les changements en temps réel (sans relancer
  // automatiquement juste parce qu'un filtre a été modifié : il faut recliquer sur « Rechercher »).
  useEffect(() => {
    if (!aLance) return;
    let t: any;
    let unsub: (() => void) | null = null;
    let fini = false;
    pb.collection("ecritures").subscribe("*", () => { clearTimeout(t); t = setTimeout(rechercher, 250); })
      .then((u) => { if (fini) u(); else unsub = u; }).catch(() => {});
    return () => { fini = true; clearTimeout(t); unsub?.(); };
  }, [aLance, rechercher]);

  const valeursTri = useMemo(() => ({
    date: (e: any) => e.date,
    compte: (e: any) => (st.compte(e.compte)?.nom_court || "").toLowerCase(),
    tiers: (e: any) => (st.tiers.find((x) => x.id === e.tiers)?.nom || e.libelle || "").toLowerCase(),
    categorie: (e: any) => (st.categories.find((x) => x.id === e.categorie)?.nom_court || "").toLowerCase(),
    mode: (e: any) => (st.modes.find((x) => x.id === e.mode_paiement)?.code || "").toLowerCase(),
    debit: (e: any) => e.debit,
    credit: (e: any) => e.credit,
  }), [st]);

  const lignes = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const filtrees = ecritures.filter((e) => {
      if (statut === "n" ? e.rapprochement : statut && e.rapprochement !== statut) return false;
      if (tiers && e.tiers !== tiers) return false;
      if (cat && e.categorie !== cat && !(e.ventilations || []).some((v) => v.categorie === cat)) return false;
      if (sousCat && e.sous_categorie !== sousCat && !(e.ventilations || []).some((v) => v.sous_categorie === sousCat)) return false;
      if (classeur && e.classeur !== classeur && !(e.ventilations || []).some((v) => v.classeur === classeur)) return false;
      if (qq) {
        const t = st.tiers.find((x) => x.id === e.tiers)?.nom || "";
        const c = st.categories.find((x) => x.id === e.categorie)?.nom_court || "";
        const sc = st.sousCategories.find((x) => x.id === e.sous_categorie)?.nom_court || "";
        const cl = st.classeurs.find((x) => x.id === e.classeur)?.nom_court || "";
        const m = st.modes.find((x) => x.id === e.mode_paiement)?.code || "";
        const vTxt = (e.ventilations || []).map((v) => {
          const vc = st.categories.find((x) => x.id === v.categorie)?.nom_court || "";
          const vsc = st.sousCategories.find((x) => x.id === v.sous_categorie)?.nom_court || "";
          const vcl = st.classeurs.find((x) => x.id === v.classeur)?.nom_court || "";
          return [v.libelle, vc, vsc, vcl, euros(v.debit || v.credit)].join(" ");
        }).join(" ");
        const txt = [e.libelle, e.description, e.num_cheque, e.num_facture, t, c, sc, cl, m, euros(e.debit || e.credit), vTxt].join(" ").toLowerCase();
        if (!txt.includes(qq)) return false;
      }
      return true;
    });
    return tris.length ? [...filtrees].sort((a, b) => compareTri(a, b, tris, valeursTri)) : filtrees;
  }, [ecritures, q, statut, tiers, cat, sousCat, classeur, tris, valeursTri, st]);

  const totaux = lignes.reduce((t, e) => ({ d: t.d + e.debit, c: t.c + e.credit }), { d: 0, c: 0 });
  // Solde des écritures « en banque » parmi les lignes affichées (respecte tous les filtres actifs, y compris
  // le choix des comptes) : utile pour suivre ce qui est déjà passé en banque sans être encore rapproché.
  const soldeBanque = lignes.filter((e) => e.rapprochement === "B").reduce((t, e) => t + e.credit - e.debit, 0);

  return (
    <div className="page page-panes">
      <div className="page-head"><h1>Recherche d'écritures{q ? ` — ${q}` : ""}</h1></div>
      <div className="panes solo">
        <div className="pane">
          {aLance && (
            <div className="soldes-entete">
              <span>Solde en banque <Montant cents={soldeBanque} /></span>
            </div>
          )}
          <div className="filtres">
            <label className="recherche">
              <Search size={16} />
              <input placeholder="Rechercher (libellé, tiers, catégorie, montant…)" value={q} onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") rechercher(); }} autoFocus />
            </label>
            <SelecteurPeriode periode={periode} depuis={du} ans={ans} au={auBrut} onPeriode={setPeriode} onDepuis={setDu} onAns={setAns} onAu={setAuBrut}
              futures={futures} onFutures={setFutures} />
            <Sel value={statut} onChange={setStatut} vide="Tous statuts" options={[{ value: "n", label: "Non pointées" }, { value: "B", label: "B — En banque" }, { value: "E", label: "E — En cours" }, { value: "R", label: "R — Rapprochées" }]} />
            <Combo value={tiers} onChange={setTiers} vide="Tous tiers" options={st.tiers.map((t) => ({ value: t.id, label: t.nom }))} />
            <Combo value={cat} onChange={setCat} vide="Toutes catégories" options={st.categories.map((c) => ({ value: c.id, label: c.nom_court }))} />
            <Combo value={sousCat} onChange={setSousCat} vide="Toutes sous-catégories"
              options={st.sousCategories.map((sc) => ({ value: sc.id, label: `${st.categories.find((c) => c.id === sc.categorie)?.nom_court || ""} › ${sc.nom_court}` }))} />
            <Combo value={classeur} onChange={setClasseur} vide="Tous classeurs" options={st.classeurs.map((c) => ({ value: c.id, label: c.nom_court }))} />
          </div>
          <div className="comptes-select">
            <span className="muted">Comptes (aucun coché = tous) :</span>
            {st.comptes.map((c) => (
              <label key={c.id} className="check compte-chip">
                <input type="checkbox" checked={comptesSel.includes(c.id)} onChange={() => toggleCompte(c.id)} /> {c.nom_court}
              </label>
            ))}
          </div>
          <div className="actions">
            <span className="spacer" />
            <button className="btn primary" accessKey="r" title="Rechercher (Alt+R)" onClick={rechercher}><Search size={16} /> Rechercher<Touche lettre="R" /></button>
          </div>

          {!aLance ? (
            <Vide>Renseignez vos critères puis cliquez sur « Rechercher ».</Vide>
          ) : !lignes.length ? (
            <Vide>Aucune écriture{ecritures.length ? " pour ces filtres" : ""}.</Vide>
          ) : (
            <div className="table-wrap">
              <table className="ecritures">
                <thead><tr>
                  <th></th>
                  <Th id="date" tris={tris} onTri={setTris}>Date</Th>
                  <Th id="compte" tris={tris} onTri={setTris}>Compte</Th>
                  <Th id="tiers" tris={tris} onTri={setTris}>Tiers / libellé</Th>
                  <Th id="categorie" tris={tris} onTri={setTris} className="hide-m">Catégorie</Th>
                  <Th id="mode" tris={tris} onTri={setTris} className="hide-m">Mode</Th>
                  <Th id="debit" tris={tris} onTri={setTris} className="num">Débit</Th>
                  <Th id="credit" tris={tris} onTri={setTris} className="num">Crédit</Th>
                </tr></thead>
                <tbody>
                  {lignes.map((e) => {
                    const c = st.categories.find((x) => x.id === e.categorie);
                    const sc = st.sousCategories.find((x) => x.id === e.sous_categorie);
                    const t = st.tiers.find((x) => x.id === e.tiers);
                    const m = st.modes.find((x) => x.id === e.mode_paiement);
                    const cl = st.classeurs.find((x) => x.id === e.classeur);
                    const dest = e.compte_destinataire ? st.compte(e.compte_destinataire)?.nom_court || "autre compte" : "";
                    const modifiable = peutEcrire(e.compte);
                    return (
                      <tr key={e.id} onClick={() => modifiable && setEdit(e)} className={modifiable ? "cliquable" : ""}>
                        <td><Badge statut={e.rapprochement} /></td>
                        <td className="date">{dFr(e.date)}</td>
                        <td>{st.compte(e.compte)?.nom_court || ""}</td>
                        <td>
                          <div className="lib">{t?.nom && <b>{t.nom}</b>} {e.libelle !== t?.nom && e.libelle}</div>
                          <div className="sous">
                            {dest && <span className="tag"><ArrowLeftRight size={11} /> {e.debit ? "vers" : "depuis"} {dest}</span>}
                            {e.ventilations?.length ? <span className="tag"><Split size={11} /> ventilée ({e.ventilations.length})</span> : null}
                            {e.num_cheque && <span className="tag">Chq {e.num_cheque}</span>}
                            {cl && <span className="tag">{cl.nom_court}</span>}
                            {e.num_facture && <span className="tag">Fact. {e.num_facture}</span>}
                          </div>
                        </td>
                        <td className="hide-m">{c && <span className="cat"><Icone nom={c.icone} couleur={c.couleur} /> {c.nom_court}{sc ? ` › ${sc.nom_court}` : ""}</span>}</td>
                        <td className="hide-m muted">{m?.code}</td>
                        <td className="num">{e.debit ? <Montant cents={e.debit} sens="d" /> : ""}</td>
                        <td className="num">{e.credit ? <Montant cents={e.credit} sens="c" /> : ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr><td colSpan={3}></td><td>{lignes.length} écriture(s)</td><td className="hide-m"></td><td className="hide-m"></td>
                    <td className="num"><Montant cents={totaux.d} sens="d" /></td><td className="num"><Montant cents={totaux.c} sens="c" /></td></tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
      {edit && <EcritureForm mode="ecriture" initial={edit} compteDefaut={edit.compte} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); rechercher(); st.reloadSoldes(); }} />}
    </div>
  );
}
