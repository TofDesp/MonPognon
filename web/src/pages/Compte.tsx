import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Download, Pencil, Plus, Search, Split, Trash2, X } from "lucide-react";
import { api, Categorie, Classeur, dFr, dIso, Ecriture, errMsg, euros, ModePaiement, pb, SousCategorie, telechargerCsv, Tiers } from "../pb";
import { useStore } from "../store";
import EcritureForm from "../components/EcritureForm";
import { Badge, Combo, compareTri, Erreur, Icone, Modal, Montant, Sel, Th, Touche, TriCol, Vide } from "../components/ui";

export const PERIODE_OPTIONS = [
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
  { value: "depuis", label: "Depuis une date…" },
  { value: "depuis-ans", label: "Remonter de N année(s)…" },
  { value: "personnalisee", label: "Période personnalisée (du / au)…" },
  { value: "tout", label: "Tout l'historique" },
];

// Format "YYYY-MM-DD" en heure locale (surtout pas toISOString, qui convertit en UTC et décale la date).
function isoJour(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

// Date par défaut proposée pour "Depuis une date" : le 1er janvier de l'année précédente (n-1).
export function premierJourAnneePrecedente(): string { return `${new Date().getFullYear() - 1}-01-01`; }

// Bornes [du, au] (ISO "YYYY-MM-DD") pour une période de PERIODE_OPTIONS. "Tout l'historique" renvoie
// des bornes larges et fixes plutôt que des bornes vides, pour que la date soit toujours affichée.
// `depuis` : date de départ choisie librement (période "depuis" et "personnalisee"). `ans` : nombre
// d'années à remonter depuis aujourd'hui (période "depuis-ans"). `auPerso` : date de fin choisie
// librement (période "personnalisee" uniquement ; "depuis"/"depuis-ans" n'ont pas de borne de fin propre).
export function bornesPeriode(cle: string, depuis?: string, ans?: number, auPerso?: string): { du: string; au: string } {
  if (cle === "depuis") return { du: depuis || "", au: "" };
  if (cle === "depuis-ans") {
    const d = new Date();
    d.setFullYear(d.getFullYear() - (ans || 1));
    return { du: isoJour(d), au: "" };
  }
  if (cle === "personnalisee") return { du: depuis || "", au: auPerso || "" };
  if (cle === "tout") return { du: "2000-01-01", au: "2999-12-31" };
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

// Plafonne la borne de fin à aujourd'hui quand on ne veut pas voir les écritures futures (case décochée) ;
// sinon la laisse telle quelle (les écritures datées dans le futur restent visibles).
export function plafonnerFutures(au: string, futures: boolean): string {
  if (futures) return au;
  const aujourdhui = isoJour(new Date());
  return !au || au > aujourdhui ? aujourdhui : au;
}

/** Sélecteur de période : une liste de périodes usuelles sert de raccourci pour préremplir les deux dates
 * (début/fin), qui restent toujours saisissables librement ensuite, quelle que soit la période choisie dans
 * la liste. Une case à cocher « Écritures futures » (cochée par défaut) permet d'exclure les écritures datées
 * après aujourd'hui sans avoir à modifier les dates affichées. */
export function SelecteurPeriode({ periode, depuis, ans, au, onPeriode, onDepuis, onAns, onAu, videLabel, futures, onFutures }: {
  periode: string; depuis: string; ans: string; au: string;
  onPeriode: (v: string) => void; onDepuis: (v: string) => void; onAns: (v: string) => void; onAu: (v: string) => void;
  videLabel?: string; futures?: boolean; onFutures?: (v: boolean) => void;
}) {
  function choisirPeriode(v: string) {
    const depuisBase = v === "depuis" || v === "personnalisee" ? depuis || premierJourAnneePrecedente() : depuis;
    const auBase = v === "personnalisee" ? au || isoJour(new Date()) : au;
    const ansBase = parseInt(ans, 10) || 1;
    const bornes = bornesPeriode(v, depuisBase, ansBase, auBase);
    onDepuis(bornes.du);
    onAu(bornes.au);
    if (v === "depuis-ans" && !ans) onAns("1");
    onPeriode(v);
  }
  function choisirAns(v: string) {
    onAns(v);
    const d = new Date();
    d.setFullYear(d.getFullYear() - (parseInt(v, 10) || 1));
    onDepuis(isoJour(d));
  }
  return (
    <>
      <Sel value={periode} onChange={choisirPeriode} vide={videLabel || false} options={PERIODE_OPTIONS} />
      {periode === "depuis-ans" && (
        <label className="ans-depuis">
          <input type="number" min={1} max={99} value={ans} onChange={(e) => choisirAns(e.target.value)} /> an(s)
        </label>
      )}
      <span className="periode-perso">
        <input type="date" className="date-depuis" value={depuis} onChange={(e) => onDepuis(e.target.value)} />
        <span className="muted">au</span>
        <input type="date" className="date-depuis" value={au} onChange={(e) => onAu(e.target.value)} />
      </span>
      {onFutures && (
        <label className="check futures-check">
          <input type="checkbox" checked={futures !== false} onChange={(e) => onFutures(e.target.checked)} /> Écritures futures
        </label>
      )}
    </>
  );
}

/** Modification groupée : seuls les champs cochés sont appliqués à toutes les écritures sélectionnées. */
function ModifierGroupe({ ids, refs, onClose, onSaved }: {
  ids: string[];
  refs: { categories: Categorie[]; sousCategories: SousCategorie[]; classeurs: Classeur[]; tiers: Tiers[]; modes: ModePaiement[] };
  onClose: () => void; onSaved: () => void;
}) {
  const [tiersOn, setTiersOn] = useState(false);
  const [tiers, setTiers] = useState("");
  const [modeOn, setModeOn] = useState(false);
  const [mode, setMode] = useState("");
  const [catOn, setCatOn] = useState(false);
  const [cat, setCat] = useState("");
  const [sousCat, setSousCat] = useState("");
  const [classeurOn, setClasseurOn] = useState(false);
  const [classeur, setClasseur] = useState("");
  const [rapprochementOn, setRapprochementOn] = useState(false);
  const [rapprochement, setRapprochement] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const opt = (l: any[], lab: (x: any) => string) => l.map((x) => ({ value: x.id, label: lab(x) }));
  const sousCats = refs.sousCategories.filter((s) => s.categorie === cat);

  async function enregistrer() {
    const data: any = {};
    if (tiersOn) data.tiers = tiers;
    if (modeOn) data.mode_paiement = mode;
    if (catOn) { data.categorie = cat; data.sous_categorie = sousCat; }
    if (classeurOn) data.classeur = classeur;
    if (rapprochementOn) data.rapprochement = rapprochement;
    if (!Object.keys(data).length) return setErr("Cochez au moins un champ à modifier.");
    setErr(""); setBusy(true);
    const res = await Promise.allSettled(ids.map((i) => pb.collection("ecritures").update(i, data)));
    setBusy(false);
    const echec = res.find((r): r is PromiseRejectedResult => r.status === "rejected");
    onSaved();
    if (echec) setErr(`${res.filter((r) => r.status === "rejected").length} écriture(s) non modifiée(s) : ${errMsg(echec.reason)}`);
    else onClose();
  }

  return (
    <Modal titre={`Modifier ${ids.length} écriture(s)`} onClose={onClose}>
      <p className="muted">Cochez les champs à modifier ; laissez la valeur vide pour l'effacer sur les écritures sélectionnées.</p>
      <div className="grid">
        <div className="champ-groupe">
          <label className="check"><input type="checkbox" checked={tiersOn} onChange={(e) => setTiersOn(e.target.checked)} /> Tiers</label>
          {tiersOn && <Combo value={tiers} onChange={setTiers} options={opt(refs.tiers, (t) => t.nom)} vide="(aucun)" />}
        </div>
        <div className="champ-groupe">
          <label className="check"><input type="checkbox" checked={modeOn} onChange={(e) => setModeOn(e.target.checked)} /> Mode de paiement</label>
          {modeOn && <Sel value={mode} onChange={setMode} options={opt(refs.modes, (m) => `${m.code} — ${m.nom_court}`)} />}
        </div>
        <div className="champ-groupe full">
          <label className="check"><input type="checkbox" checked={catOn} onChange={(e) => setCatOn(e.target.checked)} /> Catégorie / sous-catégorie</label>
          {catOn && (
            <div className="champ-groupe-paire">
              <Combo value={cat} onChange={(v) => { setCat(v); setSousCat(""); }} options={opt(refs.categories, (c) => c.nom_court)} vide="(aucune)" />
              <Combo value={sousCat} onChange={setSousCat} options={opt(sousCats, (s) => s.nom_court)} disabled={!cat} vide="(aucune)" />
            </div>
          )}
        </div>
        <div className="champ-groupe">
          <label className="check"><input type="checkbox" checked={classeurOn} onChange={(e) => setClasseurOn(e.target.checked)} /> Classeur</label>
          {classeurOn && <Combo value={classeur} onChange={setClasseur} options={opt(refs.classeurs, (c) => c.nom_court)} vide="(aucun)" />}
        </div>
        <div className="champ-groupe">
          <label className="check"><input type="checkbox" checked={rapprochementOn} onChange={(e) => setRapprochementOn(e.target.checked)} /> Rapprochement</label>
          {rapprochementOn && <Sel value={rapprochement} onChange={setRapprochement} vide="Non pointée" options={[{ value: "B", label: "B — En banque" }]} />}
        </div>
      </div>
      <Erreur msg={err} />
      <div className="actions">
        <span className="spacer" />
        <button className="btn ghost" accessKey="a" title="Annuler (Alt+A)" onClick={onClose}>Annuler<Touche lettre="A" /></button>
        <button className="btn primary" accessKey="s" title="Appliquer (Alt+S)" disabled={busy} onClick={enregistrer}>Appliquer<Touche lettre="S" /></button>
      </div>
    </Modal>
  );
}

export default function ComptePage({ compteId }: { compteId: string }) {
  const st = useStore();
  const [id, setId] = useState(compteId || st.compteDefaut || "");

  // Ouverture d'un compte depuis le tableau de bord ou un lien externe : impose ce compte.
  useEffect(() => { if (compteId) setId(compteId); }, [compteId]);

  // Premier chargement (ou compte affiché supprimé) : compte par défaut, sinon premier compte visible.
  // Ne doit pas écraser un changement de compte fait via le sélecteur de la liste.
  useEffect(() => {
    if (!st.comptes.length) return;
    setId((cur) => (st.comptes.some((c) => c.id === cur) ? cur : (st.compte(st.compteDefaut) || st.comptes.find((c) => !c.cache) || st.comptes[0])?.id || ""));
  }, [st.comptes, st.compteDefaut]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!st.comptes.length) return <div className="page"><Vide>Aucun compte. Créez-en un dans <b>Référentiels › Comptes</b>.</Vide></div>;

  const ouvrirNouvelOnglet = (cid: string) => { if (cid) window.open(`#/compte/${cid}`, "_blank"); };

  return (
    <div className="page page-panes">
      <div className="page-head">
        <h1>Écritures</h1>
        <div className="tools">
          <div className="ajouter-liste">
            <Plus size={16} />
            <Combo value="" onChange={ouvrirNouvelOnglet} vide={false} placeholder="Ouvrir une liste dans un nouvel onglet…"
              accessKey="l" title="Ouvrir une liste dans un nouvel onglet (Alt+L)"
              options={st.comptes.map((c) => ({ value: c.id, label: c.nom_court }))} />
          </div>
        </div>
      </div>
      <div className="panes solo">
        <ComptePanel compteId={id} choixCompte={st.comptes} onChangerCompte={setId} />
      </div>
    </div>
  );
}

function ComptePanel({ compteId, choixCompte, onChangerCompte }: {
  compteId: string; choixCompte: { id: string; nom_court: string; cache: boolean; owner: string }[];
  onChangerCompte: (id: string) => void;
}) {
  const st = useStore();
  const compte = st.compte(compteId);
  const id = compte?.id || "";
  const [ecritures, setEcritures] = useState<Ecriture[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const [q, setQ] = useState("");
  // Période mémorisée par compte pour la session : chaque compte garde la sienne quand on bascule de
  // l'un à l'autre. Tant qu'on n'a pas changé la période dans cette session, on part de celle définie
  // par défaut sur le compte (Référentiels › Comptes), sinon "Année glissante".
  const [periodes, setPeriodes] = useState<Record<string, string>>({});
  const [depuisDates, setDepuisDates] = useState<Record<string, string>>({});
  const [ansValeurs, setAnsValeurs] = useState<Record<string, string>>({});
  const [auPersoDates, setAuPersoDates] = useState<Record<string, string>>({});
  const [futures, setFutures] = useState(true);
  const periode = periodes[id] || compte?.periode_defaut || "annee-glissant";
  const setPeriode = (v: string) => setPeriodes((p) => ({ ...p, [id]: v }));
  const ans = ansValeurs[id] ?? String(compte?.periode_defaut_ans || 1);
  const setAns = (v: string) => setAnsValeurs((p) => ({ ...p, [id]: v }));
  // Bornes proposées par défaut pour ce compte tant qu'on n'a pas encore choisi/modifié de dates dans cette
  // session : recalculées à chaque affichage pour que les périodes relatives ("Année glissante"…) restent à
  // jour, plutôt que figées à la date d'enregistrement du compte.
  const bornesDefaut = useMemo(
    () => bornesPeriode(periode, dIso(compte?.periode_defaut_date), parseInt(ans, 10), dIso(compte?.periode_defaut_date_fin)),
    [periode, ans, compte?.periode_defaut_date, compte?.periode_defaut_date_fin]
  );
  const du = depuisDates[id] ?? bornesDefaut.du;
  const setDepuisDate = (v: string) => setDepuisDates((p) => ({ ...p, [id]: v }));
  const auBrut = auPersoDates[id] ?? bornesDefaut.au;
  const setAuPerso = (v: string) => setAuPersoDates((p) => ({ ...p, [id]: v }));
  const au = useMemo(() => plafonnerFutures(auBrut, futures), [auBrut, futures]);
  const [soldeDepart, setSoldeDepart] = useState(0);
  const [statut, setStatut] = useState("");
  const [cat, setCat] = useState("");
  const [sousCat, setSousCat] = useState("");
  const [classeur, setClasseur] = useState("");
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [groupe, setGroupe] = useState(false);
  const [tris, setTris] = useState<TriCol[]>([]);
  const toutCocherRef = useRef<HTMLInputElement>(null);
  const droit = st.droit(id);
  const peutEcrire = droit === "owner" || droit === "editeur";

  useEffect(() => setSelection(new Set()), [id]);

  const charger = useCallback(async () => {
    if (!id) return;
    let filtre = pb.filter("compte = {:c}", { c: id });
    if (du) filtre += " && " + pb.filter("date >= {:d}", { d: du });
    if (au) filtre += " && " + pb.filter("date <= {:d}", { d: au + " 23:59:59.999Z" });
    const l = await pb.collection("ecritures").getFullList<Ecriture>({ filter: filtre, sort: "date,created" });
    setEcritures(l);
    setSelection((s) => new Set([...s].filter((sid) => l.some((e) => e.id === sid))));
  }, [id, du, au]);

  // Solde cumulé juste avant le début de la période affichée (évite de charger tout l'historique
  // pour calculer le solde progressif quand on ne voit qu'une fenêtre récente).
  useEffect(() => {
    if (!id) return;
    if (!du || periode === "tout") { setSoldeDepart(compte?.solde_initial || 0); return; }
    let actif = true;
    api<{ solde: number }>(`/comptes/${id}/solde-avant?avant=${du}`)
      .then((r) => { if (actif) setSoldeDepart(r.solde); })
      .catch(() => { if (actif) setSoldeDepart(compte?.solde_initial || 0); });
    return () => { actif = false; };
  }, [id, du, periode, compte?.solde_initial]);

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

  const valeursTri = useMemo(() => ({
    date: (e: any) => e.date,
    tiers: (e: any) => (st.tiers.find((x) => x.id === e.tiers)?.nom || e.libelle || "").toLowerCase(),
    categorie: (e: any) => (st.categories.find((x) => x.id === e.categorie)?.nom_court || "").toLowerCase(),
    mode: (e: any) => (st.modes.find((x) => x.id === e.mode_paiement)?.code || "").toLowerCase(),
    debit: (e: any) => e.debit,
    credit: (e: any) => e.credit,
    solde: (e: any) => e.solde,
  }), [st.tiers, st.categories, st.modes]);

  // Solde progressif : accumulé depuis soldeDepart (solde juste avant Du), pas depuis le début de l'historique
  const lignes = useMemo(() => {
    let s = soldeDepart;
    const avecSolde = ecritures.map((e) => { s += e.credit - e.debit; return { ...e, solde: s }; });
    const nom = (l: any[], i: string, k = "nom_court") => l.find((x) => x.id === i)?.[k] || "";
    const qq = q.trim().toLowerCase();
    const filtrees = avecSolde.filter((e) => {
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
    return tris.length ? [...filtrees].sort((a, b) => compareTri(a, b, tris, valeursTri)) : filtrees;
  }, [ecritures, soldeDepart, q, statut, cat, sousCat, classeur, st.tiers, tris, valeursTri]);

  const totaux = lignes.reduce((t, e) => ({ d: t.d + e.debit, c: t.c + e.credit }), { d: 0, c: 0 });
  const selectionnees = lignes.filter((e) => selection.has(e.id));
  const totauxSelection = selectionnees.reduce((t, e) => ({ d: t.d + e.debit, c: t.c + e.credit }), { d: 0, c: 0 });

  useEffect(() => {
    if (toutCocherRef.current) toutCocherRef.current.indeterminate = selection.size > 0 && selectionnees.length < lignes.length;
  }, [selection, selectionnees.length, lignes.length]);

  function cocherTout(coche: boolean) {
    setSelection(coche ? new Set(lignes.map((e) => e.id)) : new Set());
  }
  function cocherUne(eid: string) {
    setSelection((s) => { const n = new Set(s); n.has(eid) ? n.delete(eid) : n.add(eid); return n; });
  }

  async function supprimerSelection() {
    if (!selection.size || !confirm(`Supprimer ${selection.size} écriture(s) ?`)) return;
    const ids = [...selection];
    const res = await Promise.allSettled(ids.map((i) => pb.collection("ecritures").delete(i)));
    const echecs = res.filter((r) => r.status === "rejected").length;
    setSelection(new Set());
    charger(); st.reloadSoldes();
    if (echecs) alert(`${echecs} écriture(s) n'ont pas pu être supprimées (ex. relevé rapproché).`);
  }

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
        <SelecteurPeriode periode={periode} depuis={du} ans={ans} au={auBrut} onPeriode={setPeriode} onDepuis={setDepuisDate} onAns={setAns} onAu={setAuPerso}
          futures={futures} onFutures={setFutures} />
        <Sel value={statut} onChange={setStatut} vide="Tous statuts" options={[{ value: "n", label: "Non pointées" }, { value: "B", label: "B — En banque" }, { value: "E", label: "E — En cours" }, { value: "R", label: "R — Rapprochées" }]} />
        <Combo value={cat} onChange={setCat} vide="Toutes catégories" options={refs.categories.map((c) => ({ value: c.id, label: c.nom_court }))} />
        <Combo value={sousCat} onChange={setSousCat} vide="Toutes sous-catégories"
          options={refs.sousCategories.map((sc) => ({ value: sc.id, label: `${refs.categories.find((c) => c.id === sc.categorie)?.nom_court || ""} › ${sc.nom_court}` }))} />
        <Combo value={classeur} onChange={setClasseur} vide="Tous classeurs" options={refs.classeurs.map((c) => ({ value: c.id, label: c.nom_court }))} />
      </div>

      {selection.size > 0 && (
        <div className="barre-selection">
          <b>{selection.size}</b> sélectionnée(s)
          <span>Débit <Montant cents={totauxSelection.d} sens="d" /></span>
          <span>Crédit <Montant cents={totauxSelection.c} sens="c" /></span>
          <span>Net <Montant cents={totauxSelection.c - totauxSelection.d} /></span>
          <span className="spacer" />
          {peutEcrire && <button className="btn small" onClick={() => setGroupe(true)}><Pencil size={14} /> Modifier</button>}
          {peutEcrire && <button className="btn small danger" onClick={supprimerSelection}><Trash2 size={14} /> Supprimer</button>}
          <button className="icon-btn" title="Désélectionner" onClick={() => setSelection(new Set())}><X size={16} /></button>
        </div>
      )}

      {!lignes.length ? <Vide>Aucune écriture{ecritures.length ? " pour ces filtres" : ""}.</Vide> : (
        <div className="table-wrap">
          <table className="ecritures">
            <thead>
              <tr>
                <th style={{ width: 28 }}><input type="checkbox" ref={toutCocherRef} checked={lignes.length > 0 && selectionnees.length === lignes.length} onChange={(e) => cocherTout(e.target.checked)} aria-label="Tout sélectionner" /></th>
                <th></th>
                <Th id="date" tris={tris} onTri={setTris}>Date</Th>
                <Th id="tiers" tris={tris} onTri={setTris}>Tiers / libellé</Th>
                <Th id="categorie" tris={tris} onTri={setTris} className="hide-m">Catégorie</Th>
                <Th id="mode" tris={tris} onTri={setTris} className="hide-m">Mode</Th>
                <Th id="debit" tris={tris} onTri={setTris} className="num hide-m">Débit</Th>
                <Th id="credit" tris={tris} onTri={setTris} className="num hide-m">Crédit</Th>
                <th className="num only-m">Montant</th>
                <Th id="solde" tris={tris} onTri={setTris} className="num hide-m">Solde</Th>
              </tr>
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
                    <td onClick={(ev) => ev.stopPropagation()}><input type="checkbox" checked={selection.has(e.id)} onChange={() => cocherUne(e.id)} aria-label="Sélectionner" /></td>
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
              <tr><td colSpan={3}></td><td>{lignes.length} écriture(s)</td><td className="hide-m"></td><td className="hide-m"></td>
                <td className="num hide-m"><Montant cents={totaux.d} sens="d" /></td><td className="num hide-m"><Montant cents={totaux.c} sens="c" /></td><td className="num only-m"><Montant cents={totaux.c - totaux.d} /></td><td className="hide-m"></td></tr>
            </tfoot>
          </table>
        </div>
      )}

      {edit && <EcritureForm mode="ecriture" initial={edit.id ? edit : null} compteDefaut={id} onClose={() => setEdit(null)} onSaved={() => { charger(); st.reloadSoldes(); }} />}
      {groupe && <ModifierGroupe ids={[...selection]} refs={refs} onClose={() => setGroupe(false)} onSaved={() => { charger(); st.reloadSoldes(); setSelection(new Set()); }} />}
    </div>
  );
}
