import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { dFr, Ecriture, euros, pb } from "../pb";
import { useStore } from "../store";
import { Badge, Combo, compareTri, Montant, Sel, Th, TriCol, Vide } from "../components/ui";
import { bornesPeriode, plafonnerFutures, SelecteurPeriode } from "./Compte";

/** Recherche d'écritures sur tous les comptes accessibles, filtrée par texte libre (tiers, catégorie, sous-catégorie, classeur, mode…). */
export default function EcrituresRecherchePage({ q: qInitial }: { q: string }) {
  const st = useStore();
  const [ecritures, setEcritures] = useState<Ecriture[]>([]);
  const [q, setQ] = useState(qInitial);
  const [periode, setPeriode] = useState("tout");
  const [du, setDu] = useState(() => bornesPeriode("tout").du);
  const [ans, setAns] = useState("1");
  const [auBrut, setAuBrut] = useState(() => bornesPeriode("tout").au);
  const [futures, setFutures] = useState(true);
  const au = useMemo(() => plafonnerFutures(auBrut, futures), [auBrut, futures]);
  const [compte, setCompte] = useState("");
  const [statut, setStatut] = useState("");
  const [tiers, setTiers] = useState("");
  const [cat, setCat] = useState("");
  const [sousCat, setSousCat] = useState("");
  const [classeur, setClasseur] = useState("");
  const [tris, setTris] = useState<TriCol[]>([]);

  useEffect(() => setQ(qInitial), [qInitial]);

  const charger = useCallback(async () => {
    let filtre = "";
    if (du) filtre += (filtre ? " && " : "") + pb.filter("date >= {:d}", { d: du });
    if (au) filtre += (filtre ? " && " : "") + pb.filter("date <= {:d}", { d: au + " 23:59:59.999Z" });
    if (compte) filtre += (filtre ? " && " : "") + pb.filter("compte = {:c}", { c: compte });
    setEcritures(await pb.collection("ecritures").getFullList<Ecriture>({ filter: filtre, sort: "-date,-created" }));
  }, [du, au, compte]);

  useEffect(() => {
    charger();
    let t: any;
    let unsub: (() => void) | null = null;
    let fini = false;
    pb.collection("ecritures").subscribe("*", () => { clearTimeout(t); t = setTimeout(charger, 250); })
      .then((u) => { if (fini) u(); else unsub = u; }).catch(() => {});
    return () => { fini = true; clearTimeout(t); unsub?.(); };
  }, [charger]);

  const valeursTri = useMemo(() => ({
    date: (e: any) => e.date,
    compte: (e: any) => (st.compte(e.compte)?.nom_court || "").toLowerCase(),
    libelle: (e: any) => (e.libelle || "").toLowerCase(),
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
  // « Tous les comptes ») : utile pour suivre ce qui est déjà passé en banque sans être encore rapproché.
  const soldeBanque = lignes.filter((e) => e.rapprochement === "B").reduce((t, e) => t + e.credit - e.debit, 0);

  return (
    <div className="page page-panes">
      <div className="page-head"><h1>Écritures{q ? ` — ${q}` : ""}</h1></div>
      <div className="panes solo">
        <div className="pane">
          <div className="soldes-entete">
            <span>Solde en banque <Montant cents={soldeBanque} /></span>
          </div>
          <div className="filtres">
            <label className="recherche"><Search size={16} /><input placeholder="Rechercher (libellé, tiers, catégorie, montant…)" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></label>
            <SelecteurPeriode periode={periode} depuis={du} ans={ans} au={auBrut} onPeriode={setPeriode} onDepuis={setDu} onAns={setAns} onAu={setAuBrut}
              futures={futures} onFutures={setFutures} />
            <Combo value={compte} onChange={setCompte} vide="Tous les comptes" options={st.comptes.map((c) => ({ value: c.id, label: c.nom_court }))} />
            <Sel value={statut} onChange={setStatut} vide="Tous statuts" options={[{ value: "n", label: "Non pointées" }, { value: "B", label: "B — En banque" }, { value: "E", label: "E — En cours" }, { value: "R", label: "R — Rapprochées" }]} />
            <Combo value={tiers} onChange={setTiers} vide="Tous tiers" options={st.tiers.map((t) => ({ value: t.id, label: t.nom }))} />
            <Combo value={cat} onChange={setCat} vide="Toutes catégories" options={st.categories.map((c) => ({ value: c.id, label: c.nom_court }))} />
            <Combo value={sousCat} onChange={setSousCat} vide="Toutes sous-catégories"
              options={st.sousCategories.map((sc) => ({ value: sc.id, label: `${st.categories.find((c) => c.id === sc.categorie)?.nom_court || ""} › ${sc.nom_court}` }))} />
            <Combo value={classeur} onChange={setClasseur} vide="Tous classeurs" options={st.classeurs.map((c) => ({ value: c.id, label: c.nom_court }))} />
          </div>

          {!lignes.length ? <Vide>Aucune écriture{ecritures.length ? " pour ces filtres" : ""}.</Vide> : (
            <div className="table-wrap">
              <table className="ecritures">
                <thead><tr>
                  <th></th>
                  <Th id="date" tris={tris} onTri={setTris}>Date</Th>
                  <Th id="compte" tris={tris} onTri={setTris}>Compte</Th>
                  <Th id="libelle" tris={tris} onTri={setTris}>Libellé</Th>
                  <Th id="categorie" tris={tris} onTri={setTris} className="hide-m">Catégorie</Th>
                  <Th id="mode" tris={tris} onTri={setTris} className="hide-m">Mode</Th>
                  <Th id="debit" tris={tris} onTri={setTris} className="num">Débit</Th>
                  <Th id="credit" tris={tris} onTri={setTris} className="num">Crédit</Th>
                </tr></thead>
                <tbody>
                  {lignes.map((e) => {
                    const c = st.categories.find((x) => x.id === e.categorie);
                    const sc = st.sousCategories.find((x) => x.id === e.sous_categorie);
                    const m = st.modes.find((x) => x.id === e.mode_paiement);
                    return (
                      <tr key={e.id}>
                        <td><Badge statut={e.rapprochement} /></td>
                        <td className="date">{dFr(e.date)}</td>
                        <td>{st.compte(e.compte)?.nom_court || ""}</td>
                        <td>
                          <div className="lib">{e.libelle}</div>
                          <div className="sous">{e.num_cheque && <span className="tag">Chq {e.num_cheque}</span>}{e.num_facture && <span className="tag">Fact. {e.num_facture}</span>}</div>
                        </td>
                        <td className="hide-m">{c && <span className="cat">{c.nom_court}{sc ? ` › ${sc.nom_court}` : ""}</span>}</td>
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
    </div>
  );
}
