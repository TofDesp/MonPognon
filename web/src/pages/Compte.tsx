import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, Download, Plus, Search, Split, X } from "lucide-react";
import { api, dFr, Ecriture, errMsg, euros, pb, telechargerCsv } from "../pb";
import { useStore } from "../store";
import EcritureForm from "../components/EcritureForm";
import { Badge, Combo, Icone, Montant, Sel, Touche, Vide } from "../components/ui";

const PERIODE_OPTIONS = [
  { value: "mois-cours", label: "Mois en cours" },
  { value: "mois-glissant", label: "Mois glissant" },
  { value: "mois-precedent", label: "Mois précédent" },
  { value: "trimestre-cours", label: "Trimestre en cours" },
  { value: "trimestre-glissant", label: "Trimestre glissant" },
  { value: "trimestre-precedent", label: "Trimestre précédent" },
  { value: "semestre-cours", label: "Semestre en cours" },
  { value: "semestre-glissant", label: "Semestre glissant" },
  { value: "semestre-precedent", label: "Semestre précédent" },
  { value: "annee-cours", label: "Année en cours" },
  { value: "annee-glissant", label: "Année glissante" },
  { value: "annee-precedent", label: "Année précédente" },
  { value: "tout", label: "Tout l'historique" },
];

// Format "YYYY-MM-DD" en heure locale (surtout pas toISOString, qui convertit en UTC et décale la date).
function isoJour(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

// Bornes [du, au] (ISO "YYYY-MM-DD", "" = pas de borne) pour une période de PERIODE_OPTIONS.
function bornesPeriode(cle: string): { du: string; au: string } {
  if (cle === "tout") return { du: "", au: "" };
  const [unite, variante] = cle.split("-");
  const mois = unite === "mois" ? 1 : unite === "trimestre" ? 3 : unite === "semestre" ? 6 : 12;
  const auj = new Date();
  if (variante === "glissant") {
    const d = new Date(auj);
    d.setMonth(d.getMonth() - mois);
    return { du: isoJour(d), au: "" };
  }
  const indexPeriode = Math.floor(auj.getMonth() / mois);
  let debutMoisAbs = auj.getFullYear() * 12 + indexPeriode * mois;
  if (variante === "precedent") debutMoisAbs -= mois;
  const debut = new Date(Math.floor(debutMoisAbs / 12), debutMoisAbs % 12, 1);
  const fin = new Date(debut.getFullYear(), debut.getMonth() + mois, 0);
  return { du: isoJour(debut), au: isoJour(fin) };
}

export default function ComptePage({ compteId }: { compteId: string }) {
  const st = useStore();
  const storageKey = `mp_panes_${st.uid}`;
  const [paneIds, setPaneIds] = useState<string[]>(() => {
    try {
      const l = JSON.parse(localStorage.getItem(storageKey) || "[]");
      return Array.isArray(l) ? l.filter((x) => typeof x === "string") : [];
    } catch { return []; }
  });

  // Premier chargement (ou comptes supprimés) : compte par défaut, sinon premier compte visible.
  useEffect(() => {
    if (!st.comptes.length) return;
    setPaneIds((p) => {
      const valid = p.filter((pid) => st.comptes.some((c) => c.id === pid));
      if (valid.length === p.length) return p;
      if (valid.length) return valid;
      const def = st.compte(st.compteDefaut) || st.comptes.find((c) => !c.cache) || st.comptes[0];
      return def ? [def.id] : [];
    });
  }, [st.comptes, st.compteDefaut]);

  // Ouverture d'un compte depuis le tableau de bord : ajoute sa liste si absente.
  useEffect(() => {
    if (!compteId) return;
    setPaneIds((p) => (p.includes(compteId) ? p : [...p, compteId]));
  }, [compteId]);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(paneIds)); } catch { /* stockage indisponible */ }
  }, [paneIds, storageKey]);

  if (!st.comptes.length) return <div className="page"><Vide>Aucun compte. Créez-en un dans <b>Référentiels › Comptes</b>.</Vide></div>;

  const dispo = st.comptes.filter((c) => !paneIds.includes(c.id));
  const ajouter = (id: string) => { if (id && !paneIds.includes(id)) setPaneIds((p) => [...p, id]); };
  const fermer = (id: string) => setPaneIds((p) => p.filter((x) => x !== id));
  const remplacer = (ancien: string, nouveau: string) => setPaneIds((p) => p.map((x) => (x === ancien ? nouveau : x)));
  const deplacer = (id: string, delta: number) => setPaneIds((p) => {
    const i = p.indexOf(id), j = i + delta;
    if (i < 0 || j < 0 || j >= p.length) return p;
    const copie = [...p];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    return copie;
  });

  return (
    <div className="page page-panes">
      <div className="page-head">
        <h1>Écritures</h1>
        <div className="tools">
          {dispo.length > 0 && (
            <div className="ajouter-liste">
              <Plus size={16} />
              <Combo value="" onChange={ajouter} vide={false} placeholder="Ajouter une liste…"
                accessKey="l" title="Ajouter une liste à côté (Alt+L)"
                options={dispo.map((c) => ({ value: c.id, label: c.nom_court }))} />
            </div>
          )}
        </div>
      </div>
      <div className={"panes" + (paneIds.length <= 1 ? " solo" : "")}>
        {paneIds.map((id, idx) => (
          <ComptePanel
            key={id}
            compteId={id}
            choixCompte={st.comptes.filter((c) => c.id === id || !paneIds.includes(c.id))}
            onChangerCompte={(v) => remplacer(id, v)}
            onFermer={paneIds.length > 1 ? () => fermer(id) : undefined}
            onGauche={idx > 0 ? () => deplacer(id, -1) : undefined}
            onDroite={idx < paneIds.length - 1 ? () => deplacer(id, 1) : undefined}
          />
        ))}
      </div>
    </div>
  );
}

function ComptePanel({ compteId, choixCompte, onChangerCompte, onFermer, onGauche, onDroite }: {
  compteId: string; choixCompte: { id: string; nom_court: string; cache: boolean; owner: string }[];
  onChangerCompte: (id: string) => void; onFermer?: () => void; onGauche?: () => void; onDroite?: () => void;
}) {
  const st = useStore();
  const compte = st.compte(compteId);
  const id = compte?.id || "";
  const [ecritures, setEcritures] = useState<Ecriture[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const [q, setQ] = useState("");
  const [periode, setPeriode] = useState("annee-glissant");
  const { du, au } = useMemo(() => bornesPeriode(periode), [periode]);
  const [soldeDepart, setSoldeDepart] = useState(0);
  const [statut, setStatut] = useState("");
  const [cat, setCat] = useState("");
  const [sousCat, setSousCat] = useState("");
  const [classeur, setClasseur] = useState("");
  const droit = st.droit(id);
  const peutEcrire = droit === "owner" || droit === "editeur";

  const charger = useCallback(async () => {
    if (!id) return;
    let filtre = pb.filter("compte = {:c}", { c: id });
    if (du) filtre += " && " + pb.filter("date >= {:d}", { d: du });
    if (au) filtre += " && " + pb.filter("date <= {:d}", { d: au + " 23:59:59.999Z" });
    const l = await pb.collection("ecritures").getFullList<Ecriture>({ filter: filtre, sort: "date,created" });
    setEcritures(l);
  }, [id, du, au]);

  // Solde cumulé juste avant le début de la période affichée (évite de charger tout l'historique
  // pour calculer le solde progressif quand on ne voit qu'une fenêtre récente).
  useEffect(() => {
    if (!id) return;
    if (!du) { setSoldeDepart(compte?.solde_initial || 0); return; }
    let actif = true;
    api<{ solde: number }>(`/comptes/${id}/solde-avant?avant=${du}`)
      .then((r) => { if (actif) setSoldeDepart(r.solde); })
      .catch(() => { if (actif) setSoldeDepart(compte?.solde_initial || 0); });
    return () => { actif = false; };
  }, [id, du, compte?.solde_initial]);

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

  // Solde progressif : accumulé depuis soldeDepart (solde juste avant Du), pas depuis le début de l'historique
  const lignes = useMemo(() => {
    let s = soldeDepart;
    const avecSolde = ecritures.map((e) => { s += e.credit - e.debit; return { ...e, solde: s }; });
    const nom = (l: any[], i: string, k = "nom_court") => l.find((x) => x.id === i)?.[k] || "";
    const qq = q.trim().toLowerCase();
    return avecSolde.filter((e) => {
      if (statut === "n" ? e.rapprochement : statut && e.rapprochement !== statut) return false;
      if (cat && e.categorie !== cat && !(e.ventilations || []).some((v) => v.categorie === cat)) return false;
      if (sousCat && e.sous_categorie !== sousCat && !(e.ventilations || []).some((v) => v.sous_categorie === sousCat)) return false;
      if (classeur && e.classeur !== classeur && !(e.ventilations || []).some((v) => v.classeur === classeur)) return false;
      if (qq) {
        const txt = [e.libelle, e.description, e.num_cheque, e.num_facture, nom(st.tiers, e.tiers, "nom"), euros(e.debit || e.credit)].join(" ").toLowerCase();
        if (!txt.includes(qq)) return false;
      }
      return true;
    }).reverse();
  }, [ecritures, soldeDepart, q, statut, cat, sousCat, classeur, st.tiers]);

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

  if (!compte) return null;
  const refs = st.refsDe(id);
  const s = st.soldes[id];

  return (
    <div className="pane">
      <div className="pane-head">
        <div className="titre-select">
          <Combo value={id} onChange={onChangerCompte} vide={false}
            options={choixCompte.map((c) => ({ value: c.id, label: c.nom_court + (c.cache ? " (caché)" : "") + (c.owner !== st.uid ? " (partagé)" : "") }))} />
        </div>
        <div className="tools">
          <button className="icon-btn" accessKey="x" title="Exporter en CSV (Alt+X)" onClick={exporter}><Download size={18} /></button>
          {peutEcrire && <button className="btn primary" accessKey="n" title="Nouvelle écriture (Alt+N)" onClick={() => setEdit({ compte: id })}><Plus size={16} /> Écriture<Touche lettre="N" /></button>}
          {(onGauche || onDroite) && (
            <span className="pane-reordonner">
              <button className="icon-btn" title="Déplacer vers la gauche" disabled={!onGauche} onClick={onGauche}><ChevronLeft size={18} /></button>
              <button className="icon-btn" title="Déplacer vers la droite" disabled={!onDroite} onClick={onDroite}><ChevronRight size={18} /></button>
            </span>
          )}
          {onFermer && <button className="icon-btn" accessKey="f" title="Fermer cette liste (Alt+F)" onClick={onFermer}><X size={18} /></button>}
        </div>
      </div>
      <div className="soldes-entete">
        <span>Solde <Montant cents={s?.reel || 0} /></span>
        <span>Pointé <Montant cents={s?.pointe || 0} /></span>
        <span>Rapproché <Montant cents={s?.rapproche || 0} /></span>
      </div>
      {droit === "lecteur" && <div className="info">Compte partagé en lecture seule.</div>}

      <div className="filtres">
        <label className="recherche"><Search size={16} /><input placeholder="Rechercher (libellé, tiers, montant…)" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <Sel value={periode} onChange={setPeriode} vide={false} options={PERIODE_OPTIONS} />
        <Sel value={statut} onChange={setStatut} vide="Tous statuts" options={[{ value: "n", label: "Non pointées" }, { value: "B", label: "B — En banque" }, { value: "E", label: "E — En cours" }, { value: "R", label: "R — Rapprochées" }]} />
        <Combo value={cat} onChange={setCat} vide="Toutes catégories" options={refs.categories.map((c) => ({ value: c.id, label: c.nom_court }))} />
        <Combo value={sousCat} onChange={setSousCat} vide="Toutes sous-catégories"
          options={refs.sousCategories.map((sc) => ({ value: sc.id, label: `${refs.categories.find((c) => c.id === sc.categorie)?.nom_court || ""} › ${sc.nom_court}` }))} />
        <Combo value={classeur} onChange={setClasseur} vide="Tous classeurs" options={refs.classeurs.map((c) => ({ value: c.id, label: c.nom_court }))} />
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
                const cl = refs.classeurs.find((x) => x.id === e.classeur);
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
                        {cl && <span className="tag">{cl.nom_court}</span>}
                        {e.num_facture && <span className="tag">Fact. {e.num_facture}</span>}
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
