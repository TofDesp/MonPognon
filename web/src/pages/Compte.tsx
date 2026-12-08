import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Download, Plus, Search, Split } from "lucide-react";
import { dFr, Ecriture, errMsg, euros, pb, telechargerCsv } from "../pb";
import { useStore } from "../store";
import EcritureForm from "../components/EcritureForm";
import { Badge, Icone, Montant, Sel, Vide } from "../components/ui";

export default function ComptePage({ compteId, setCompteId }: { compteId: string; setCompteId: (id: string) => void }) {
  const st = useStore();
  const compte = st.compte(compteId) || st.comptes.find((c) => !c.cache) || st.comptes[0];
  const id = compte?.id || "";
  const [ecritures, setEcritures] = useState<Ecriture[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const [q, setQ] = useState("");
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [statut, setStatut] = useState("");
  const [cat, setCat] = useState("");
  const [classeur, setClasseur] = useState("");
  const droit = st.droit(id);
  const peutEcrire = droit === "owner" || droit === "editeur";

  const charger = useCallback(async () => {
    if (!id) return;
    const l = await pb.collection("ecritures").getFullList<Ecriture>({ filter: pb.filter("compte = {:c}", { c: id }), sort: "date,created" });
    setEcritures(l);
  }, [id]);

  useEffect(() => {
    charger();
    let t: any;
    let unsub: (() => void) | null = null;
    let fini = false;
    pb.collection("ecritures").subscribe("*", (e: any) => {
      if (e.record.compte === id || e.action === "delete") { clearTimeout(t); t = setTimeout(charger, 250); }
    }).then((u) => { if (fini) u(); else unsub = u; }).catch(() => {});
    return () => { fini = true; clearTimeout(t); unsub?.(); };
  }, [charger, id]);

  // Solde progressif (calculé sur toutes les écritures, avant filtrage)
  const lignes = useMemo(() => {
    let s = compte?.solde_initial || 0;
    const avecSolde = ecritures.map((e) => { s += e.credit - e.debit; return { ...e, solde: s }; });
    const nom = (l: any[], i: string, k = "nom_court") => l.find((x) => x.id === i)?.[k] || "";
    const qq = q.trim().toLowerCase();
    return avecSolde.filter((e) => {
      if (du && e.date.slice(0, 10) < du) return false;
      if (au && e.date.slice(0, 10) > au) return false;
      if (statut === "n" ? e.rapprochement : statut && e.rapprochement !== statut) return false;
      if (cat && e.categorie !== cat && !(e.ventilations || []).some((v) => v.categorie === cat)) return false;
      if (classeur && e.classeur !== classeur && !(e.ventilations || []).some((v) => v.classeur === classeur)) return false;
      if (qq) {
        const txt = [e.libelle, e.description, e.num_cheque, e.num_facture, nom(st.tiers, e.tiers, "nom"), euros(e.debit || e.credit)].join(" ").toLowerCase();
        if (!txt.includes(qq)) return false;
      }
      return true;
    }).reverse();
  }, [ecritures, compte, q, du, au, statut, cat, classeur, st.tiers]);

  const totaux = lignes.reduce((t, e) => ({ d: t.d + e.debit, c: t.c + e.credit }), { d: 0, c: 0 });

  async function basculerB(e: Ecriture) {
    if (!peutEcrire || e.rapprochement === "E" || e.rapprochement === "R") return;
    try { await pb.collection("ecritures").update(e.id, { rapprochement: e.rapprochement === "B" ? "" : "B" }); }
    catch (er) { alert(errMsg(er)); }
  }

  function exporter() {
    const n = (l: any[], i: string, k = "nom_court") => l.find((x) => x.id === i)?.[k] || "";
    telechargerCsv(`${compte?.nom_court || "compte"}.csv`, [
      ["Date", "Tiers", "Mode", "N° chèque", "Catégorie", "Sous-catégorie", "Classeur", "Libellé", "Débit", "Crédit", "Solde", "Rapprochement", "N° facture", "Description"],
      ...[...lignes].reverse().map((e) => [dFr(e.date), n(st.tiers, e.tiers, "nom"), n(st.modes, e.mode_paiement, "code"), e.num_cheque,
        e.ventilations?.length ? "(ventilée)" : n(st.categories, e.categorie), n(st.sousCategories, e.sous_categorie), n(st.classeurs, e.classeur),
        e.libelle, (e.debit / 100).toFixed(2).replace(".", ","), (e.credit / 100).toFixed(2).replace(".", ","),
        (e.solde / 100).toFixed(2).replace(".", ","), e.rapprochement, e.num_facture, e.description]),
    ]);
  }

  if (!compte) return <div className="page"><Vide>Aucun compte. Créez-en un dans <b>Référentiels › Comptes</b>.</Vide></div>;
  const refs = st.refsDe(id);
  const s = st.soldes[id];

  return (
    <div className="page">
      <div className="page-head">
        <select className="titre-select" value={id} onChange={(e) => setCompteId(e.target.value)}>
          {st.comptes.map((c) => <option key={c.id} value={c.id}>{c.nom_court}{c.cache ? " (caché)" : ""}{c.owner !== st.uid ? " (partagé)" : ""}</option>)}
        </select>
        <div className="soldes-entete">
          <span>Solde <Montant cents={s?.reel || 0} /></span>
          <span>Pointé <Montant cents={s?.pointe || 0} /></span>
          <span>Rapproché <Montant cents={s?.rapproche || 0} /></span>
        </div>
        <div className="tools">
          <button className="icon-btn" title="Exporter en CSV" onClick={exporter}><Download size={18} /></button>
          {peutEcrire && <button className="btn primary" onClick={() => setEdit({ compte: id })}><Plus size={16} /> Écriture</button>}
        </div>
      </div>
      {droit === "lecteur" && <div className="info">Compte partagé en lecture seule.</div>}

      <div className="filtres">
        <label className="recherche"><Search size={16} /><input placeholder="Rechercher (libellé, tiers, montant…)" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <input type="date" value={du} onChange={(e) => setDu(e.target.value)} title="Du" />
        <input type="date" value={au} onChange={(e) => setAu(e.target.value)} title="Au" />
        <Sel value={statut} onChange={setStatut} vide="Tous statuts" options={[{ value: "n", label: "Non pointées" }, { value: "B", label: "B — En banque" }, { value: "E", label: "E — En cours" }, { value: "R", label: "R — Rapprochées" }]} />
        <Sel value={cat} onChange={setCat} vide="Toutes catégories" options={refs.categories.map((c) => ({ value: c.id, label: c.nom_court }))} />
        <Sel value={classeur} onChange={setClasseur} vide="Tous classeurs" options={refs.classeurs.map((c) => ({ value: c.id, label: c.nom_court }))} />
      </div>

      {!lignes.length ? <Vide>Aucune écriture{ecritures.length ? " pour ces filtres" : ""}.</Vide> : (
        <div className="table-wrap">
          <table className="ecritures">
            <thead>
              <tr><th></th><th>Date</th><th>Tiers / libellé</th><th className="hide-m">Catégorie</th><th className="hide-m">Mode</th><th className="num hide-m">Débit</th><th className="num hide-m">Crédit</th><th className="num only-m">Montant</th><th className="num hide-m">Solde</th></tr>
            </thead>
            <tbody>
              {lignes.map((e) => {
                const c = refs.categories.find((x) => x.id === e.categorie);
                const sc = refs.sousCategories.find((x) => x.id === e.sous_categorie);
                const t = refs.tiers.find((x) => x.id === e.tiers);
                const m = refs.modes.find((x) => x.id === e.mode_paiement);
                const dest = e.compte_destinataire ? st.compte(e.compte_destinataire)?.nom_court || "autre compte" : "";
                return (
                  <tr key={e.id} onClick={() => peutEcrire && setEdit(e)} className={peutEcrire ? "cliquable" : ""}>
                    <td onClick={(ev) => ev.stopPropagation()}><Badge statut={e.rapprochement} onClick={peutEcrire && !["E", "R"].includes(e.rapprochement) ? () => basculerB(e) : undefined} /></td>
                    <td className="date">{dFr(e.date)}</td>
                    <td>
                      <div className="lib">{t?.nom && <b>{t.nom}</b>} {e.libelle !== t?.nom && e.libelle}</div>
                      <div className="sous">
                        {dest && <span className="tag"><ArrowLeftRight size={11} /> {e.debit ? "vers" : "depuis"} {dest}</span>}
                        {e.ventilations?.length ? <span className="tag"><Split size={11} /> ventilée ({e.ventilations.length})</span> : null}
                        {e.num_cheque && <span className="tag">Chq {e.num_cheque}</span>}
                        <span className="show-m">{c?.nom_court}</span>
                      </div>
                    </td>
                    <td className="hide-m">{c && <span className="cat"><Icone nom={c.icone} couleur={c.couleur} /> {c.nom_court}{sc ? ` › ${sc.nom_court}` : ""}</span>}</td>
                    <td className="hide-m muted">{m?.code}</td>
                    <td className="num hide-m">{e.debit ? <Montant cents={e.debit} sens="d" /> : ""}</td>
                    <td className="num hide-m">{e.credit ? <Montant cents={e.credit} sens="c" /> : ""}</td>
                    <td className="num only-m"><Montant cents={e.credit - e.debit} /><div className="sous"><Montant cents={e.solde} /></div></td>
                    <td className="num hide-m"><Montant cents={e.solde} /></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><td colSpan={2}></td><td>{lignes.length} écriture(s)</td><td className="hide-m"></td><td className="hide-m"></td>
                <td className="num hide-m"><Montant cents={totaux.d} sens="d" /></td><td className="num hide-m"><Montant cents={totaux.c} sens="c" /></td><td className="num only-m"><Montant cents={totaux.c - totaux.d} /></td><td className="hide-m"></td></tr>
            </tfoot>
          </table>
        </div>
      )}

      {edit && <EcritureForm mode="ecriture" initial={edit.id ? edit : null} compteDefaut={id} onClose={() => setEdit(null)} onSaved={() => { charger(); st.reloadSoldes(); }} />}
    </div>
  );
}
