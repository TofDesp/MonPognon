import { useEffect, useState } from "react";
import { ExternalLink, EyeOff, GripVertical, Plus, Share2, Trash2 } from "lucide-react";
import { api, centsToInput, dFr, dIso, errMsg, parseEuros, pb, toPbDate } from "../pb";
import { useStore } from "../store";
import { compareTri, Erreur, Field, Icone, ICONES, Modal, Montant, Sel, Th, Touche, TriCol, Vide } from "../components/ui";
import { bornesPeriode, SelecteurPeriode } from "./Compte";

type FType = "text" | "select" | "bool" | "color" | "icone" | "money" | "date" | "rel" | "int" | "code" | "periode";
interface Champ { name: string; label: string; type: FType; options?: () => { value: string; label: string }[]; liste?: boolean; requis?: boolean; hint?: string; }
interface Conf { col: string; titre: string; libelle: (r: any) => string; champs: Champ[]; defaut?: () => any; sansOwner?: boolean; }

function useConfs(): Conf[] {
  const st = useStore();
  const mesComptes = () => st.comptes.filter((c) => c.owner === st.uid).map((c) => ({ value: c.id, label: c.nom_court }));
  const mien = <T extends { owner: string }>(l: T[]) => l.filter((x) => x.owner === st.uid);
  return [
    {
      col: "comptes", titre: "Comptes", libelle: (r) => r.nom_court,
      defaut: () => ({ type: "Courant", propriete: "Perso", solde_initial: 0 }),
      champs: [
        { name: "nom_court", label: "Nom court", type: "text", liste: true, requis: true },
        { name: "nom_long", label: "Nom long", type: "text", liste: true },
        { name: "banque", label: "Banque", type: "text", liste: true },
        { name: "iban", label: "IBAN", type: "text" },
        { name: "type", label: "Type", type: "select", liste: true, options: () => [{ value: "Courant", label: "Courant" }, { value: "Epargne", label: "Épargne" }] },
        { name: "propriete", label: "Perso / joint", type: "select", liste: true, options: () => [{ value: "Perso", label: "Perso" }, { value: "Joint", label: "Joint" }] },
        { name: "solde_initial", label: "Solde initial (€)", type: "money", liste: true },
        { name: "date_ouverture", label: "Date d'ouverture", type: "date" },
        { name: "ordre", label: "Ordre d'affichage", type: "int" },
        { name: "cache", label: "Caché", type: "bool", liste: true, hint: "Masqué des listes et des totaux par défaut" },
        { name: "periode_defaut", label: "Période d'affichage par défaut", type: "periode", hint: "Proposée à l'ouverture de ce compte dans Écritures" },
      ],
    },
    {
      col: "categories", titre: "Catégories", libelle: (r) => r.nom_court,
      defaut: () => ({ type: "Depense", couleur: "#2980b9", icone: "tag" }),
      champs: [
        { name: "icone", label: "Icône", type: "icone", liste: true },
        { name: "nom_court", label: "Nom court", type: "text", liste: true, requis: true },
        { name: "nom_long", label: "Nom long", type: "text", liste: true },
        { name: "type", label: "Type", type: "select", liste: true, options: () => [{ value: "Depense", label: "Dépense" }, { value: "Revenu", label: "Revenu" }] },
        { name: "couleur", label: "Couleur", type: "color", liste: true },
      ],
    },
    {
      col: "sous_categories", titre: "Sous-catégories", libelle: (r) => r.nom_court,
      defaut: () => ({ couleur: "#7f8c8d", icone: "tag" }),
      champs: [
        { name: "icone", label: "Icône", type: "icone", liste: true },
        { name: "categorie", label: "Catégorie", type: "rel", liste: true, requis: true, options: () => mien(st.categories).map((c) => ({ value: c.id, label: c.nom_court })) },
        { name: "nom_court", label: "Nom court", type: "text", liste: true, requis: true },
        { name: "nom_long", label: "Nom long", type: "text", liste: true },
        { name: "couleur", label: "Couleur", type: "color", liste: true },
      ],
    },
    {
      col: "classeurs", titre: "Classeurs", libelle: (r) => r.nom_court,
      champs: [
        { name: "nom_court", label: "Nom court", type: "text", liste: true, requis: true },
        { name: "nom_long", label: "Nom long", type: "text", liste: true },
      ],
    },
    {
      col: "tiers", titre: "Tiers", libelle: (r) => r.nom,
      defaut: () => ({ type: "Entreprise" }),
      champs: [
        { name: "nom", label: "Nom", type: "text", liste: true, requis: true },
        { name: "type", label: "Type", type: "select", liste: true, options: () => [{ value: "Personne", label: "Personne" }, { value: "Entreprise", label: "Entreprise" }] },
        { name: "categorie_defaut", label: "Catégorie par défaut", type: "rel", liste: true, options: () => mien(st.categories).map((c) => ({ value: c.id, label: c.nom_court })) },
        { name: "sous_categorie_defaut", label: "Sous-catégorie par défaut", type: "rel", options: () => mien(st.sousCategories).map((c) => ({ value: c.id, label: `${st.categories.find((k) => k.id === c.categorie)?.nom_court || ""} › ${c.nom_court}` })) },
        { name: "mode_paiement_defaut", label: "Mode de paiement par défaut", type: "rel", liste: true, options: () => mien(st.modes).map((m) => ({ value: m.id, label: `${m.code} — ${m.nom_court}` })) },
      ],
    },
    {
      col: "modes_paiement", titre: "Modes de paiement", libelle: (r) => r.code,
      champs: [
        { name: "code", label: "Code (3 car.)", type: "code", liste: true, requis: true, hint: "Ex. CBT, CBV, CHT, CHV, VIR, PRL" },
        { name: "nom_court", label: "Nom court", type: "text", liste: true, requis: true },
        { name: "nom_long", label: "Nom long", type: "text", liste: true },
        { name: "est_cheque", label: "Chèque", type: "bool", liste: true, hint: "Numérotation automatique (voir Chéquiers)" },
      ],
    },
    {
      col: "chequiers", titre: "Chéquiers", libelle: () => "chéquier", sansOwner: true,
      champs: [
        { name: "compte", label: "Compte", type: "rel", liste: true, requis: true, options: mesComptes },
        { name: "mode_paiement", label: "Mode de paiement", type: "rel", liste: true, requis: true, options: () => mien(st.modes).filter((m) => m.est_cheque).map((m) => ({ value: m.id, label: `${m.code} — ${m.nom_court}` })) },
        { name: "dernier_numero", label: "Dernier n° utilisé", type: "int", liste: true, hint: "Le prochain chèque prendra ce n° + 1" },
      ],
    },
  ];
}

function Partage({ compteId, onClose }: { compteId: string; onClose: () => void }) {
  const st = useStore();
  const [liste, setListe] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [droit, setDroit] = useState("lecture");
  const [err, setErr] = useState("");
  const charger = () => api(`/comptes/${compteId}/partage`).then(setListe).catch((e) => setErr(errMsg(e)));
  useEffect(() => { charger(); }, []);
  const maj = async (em: string, d: string) => {
    setErr("");
    try { await api(`/comptes/${compteId}/partage`, "POST", { email: em, droit: d }); setEmail(""); charger(); st.reload(); }
    catch (e) { setErr(errMsg(e)); }
  };
  return (
    <Modal titre={`Partager « ${st.compte(compteId)?.nom_court} »`} onClose={onClose}>
      <p className="muted">La personne doit avoir créé son compte Mon Pognon. Elle verra ce compte, ses écritures et vos référentiels (catégories, tiers…).</p>
      {liste.length ? (
        <ul className="liste-simple">
          {liste.map((p) => (
            <li key={p.id}>
              <span className="grow"><b>{p.name || p.email}</b> <small className="muted">{p.email}</small></span>
              <select value={p.droit} onChange={(e) => maj(p.email, e.target.value)}>
                <option value="lecture">Lecture</option><option value="ecriture">Lecture / écriture</option>
              </select>
              <button className="icon-btn" title="Retirer" onClick={() => maj(p.email, "aucun")}><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      ) : <Vide>Ce compte n'est partagé avec personne.</Vide>}
      <div className="grid">
        <Field label="E-mail"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></Field>
        <Field label="Droit"><Sel value={droit} onChange={setDroit} vide={false} options={[{ value: "lecture", label: "Lecture" }, { value: "ecriture", label: "Lecture / écriture" }]} /></Field>
      </div>
      <Erreur msg={err} />
      <div className="actions"><span className="spacer" /><button className="btn primary" accessKey="s" title="Partager (Alt+S)" disabled={!email} onClick={() => maj(email.trim(), droit)}><Share2 size={16} /> Partager<Touche lettre="S" /></button></div>
    </Modal>
  );
}

function Formulaire({ conf, initial, onClose }: { conf: Conf; initial: any; onClose: () => void }) {
  const st = useStore();
  const [f, setF] = useState<any>(() => {
    const o: any = { ...initial };
    conf.champs.forEach((c) => {
      if (c.type === "money") o[c.name] = centsToInput(initial[c.name] || 0);
      if (c.type === "date") o[c.name] = dIso(initial[c.name]);
      if (c.type === "periode") {
        const ansVal = parseInt(initial[`${c.name}_ans`], 10) || 1;
        const bornes = bornesPeriode(initial[c.name] || "annee-glissant", dIso(initial[`${c.name}_date`]), ansVal, dIso(initial[`${c.name}_date_fin`]));
        o[`${c.name}_date`] = bornes.du;
        o[`${c.name}_date_fin`] = bornes.au;
        o[`${c.name}_ans`] = String(ansVal);
      }
    });
    return o;
  });
  const [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }));
  // Le premier champ vraiment saisissable (on saute icône/couleur/case à cocher) reçoit le focus à l'ouverture.
  const premierChamp = conf.champs.findIndex((c) => !["icone", "color", "bool"].includes(c.type));

  async function save() {
    setErr("");
    const data: any = {};
    for (const c of conf.champs) {
      let v = f[c.name];
      if (c.requis && (v === undefined || v === "")) return setErr(`« ${c.label} » est obligatoire.`);
      if (c.type === "money") { v = parseEuros(v); if (isNaN(v)) return setErr(`« ${c.label} » invalide.`); }
      if (c.type === "int") v = parseInt(v) || 0;
      if (c.type === "date") v = toPbDate(v);
      if (c.type === "code") v = String(v || "").toUpperCase();
      if (c.type === "bool") v = !!v;
      data[c.name] = v ?? "";
      if (c.type === "periode") {
        data[`${c.name}_date`] = v === "depuis" || v === "personnalisee" ? toPbDate(f[`${c.name}_date`] || "") : "";
        data[`${c.name}_date_fin`] = v === "personnalisee" ? toPbDate(f[`${c.name}_date_fin`] || "") : "";
        data[`${c.name}_ans`] = v === "depuis-ans" ? parseInt(f[`${c.name}_ans`]) || 1 : 0;
      }
    }
    if (!conf.sansOwner && !initial.id) data.owner = st.uid;
    try {
      if (initial.id) await pb.collection(conf.col).update(initial.id, data);
      else await pb.collection(conf.col).create(data);
      await st.reload(); onClose();
    } catch (e) { setErr(errMsg(e)); }
  }

  async function supprimer() {
    const msg = conf.col === "comptes" ? "Supprimer ce compte ET toutes ses écritures, relevés et budgets ?" : "Supprimer cet élément ?";
    if (!confirm(msg)) return;
    try { await pb.collection(conf.col).delete(initial.id); await st.reload(); onClose(); } catch (e) { setErr(errMsg(e)); }
  }

  return (
    <Modal titre={(initial.id ? "Modifier — " : "Nouveau — ") + conf.titre} onClose={onClose}>
      <div className="grid">
        {conf.champs.map((c, idx) => {
          const autoFocus = idx === premierChamp;
          return (
          <Field key={c.name} label={c.label} hint={c.hint} full={c.type === "icone" || c.type === "periode"}>
            {c.type === "select" || c.type === "rel" ? (
              <Sel value={f[c.name]} onChange={(v) => set(c.name, v)} options={c.options!()} vide={c.type === "rel" && !c.requis ? "—" : c.type === "rel" ? "Choisir…" : false} autoFocus={autoFocus} />
            ) : c.type === "bool" ? (
              <label className="check"><input type="checkbox" checked={!!f[c.name]} onChange={(e) => set(c.name, e.target.checked)} /> Oui</label>
            ) : c.type === "color" ? (
              <input type="color" value={f[c.name] || "#2980b9"} onChange={(e) => set(c.name, e.target.value)} />
            ) : c.type === "icone" ? (
              <div className="icones">
                {Object.keys(ICONES).map((k) => (
                  <button type="button" key={k} title={k} className={f[c.name] === k ? "on" : ""} onClick={() => set(c.name, k)}>
                    <Icone nom={k} couleur={f.couleur} size={18} />
                  </button>
                ))}
              </div>
            ) : c.type === "date" ? (
              <input type="date" value={f[c.name] || ""} onChange={(e) => set(c.name, e.target.value)} autoFocus={autoFocus} />
            ) : c.type === "periode" ? (
              <div className="periode-champ">
                <SelecteurPeriode periode={f[c.name] || ""} depuis={f[`${c.name}_date`] || ""} ans={f[`${c.name}_ans`] || "1"} au={f[`${c.name}_date_fin`] || ""}
                  onPeriode={(v) => set(c.name, v)} onDepuis={(v) => set(`${c.name}_date`, v)} onAns={(v) => set(`${c.name}_ans`, v)} onAu={(v) => set(`${c.name}_date_fin`, v)}
                  videLabel="(Par défaut de l'application : Année glissante)" />
              </div>
            ) : c.type === "int" ? (
              <input type="number" value={f[c.name] ?? ""} onChange={(e) => set(c.name, e.target.value)} autoFocus={autoFocus} />
            ) : (
              <input value={f[c.name] ?? ""} inputMode={c.type === "money" ? "decimal" : undefined} maxLength={c.type === "code" ? 3 : undefined}
                style={c.type === "code" ? { textTransform: "uppercase" } : undefined} onChange={(e) => set(c.name, e.target.value)} autoFocus={autoFocus} />
            )}
          </Field>
          );
        })}
      </div>
      <Erreur msg={err} />
      <div className="actions">
        {initial.id && <button className="btn danger" onClick={supprimer}><Trash2 size={16} /> Supprimer</button>}
        <span className="spacer" />
        <button className="btn ghost" accessKey="a" title="Annuler (Alt+A)" onClick={onClose}>Annuler<Touche lettre="A" /></button>
        <button className="btn primary" accessKey="s" title="Enregistrer (Alt+S)" onClick={save}>Enregistrer<Touche lettre="S" /></button>
      </div>
    </Modal>
  );
}

export default function Referentiels() {
  const st = useStore();
  const confs = useConfs();
  const [onglet, setOnglet] = useState("comptes");
  const [edit, setEdit] = useState<any>(null);
  const [partage, setPartage] = useState("");
  const [chequiers, setChequiers] = useState<any[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [survole, setSurvole] = useState<string | null>(null);
  const [comptagesTiers, setComptagesTiers] = useState<Record<string, number>>({});
  const [comptagesCategories, setComptagesCategories] = useState<Record<string, number>>({});
  const [comptagesSousCategories, setComptagesSousCategories] = useState<Record<string, number>>({});
  const [comptagesComptes, setComptagesComptes] = useState<Record<string, number>>({});
  const [comptagesClasseurs, setComptagesClasseurs] = useState<Record<string, number>>({});
  const [comptagesModes, setComptagesModes] = useState<Record<string, number>>({});
  const [tris, setTris] = useState<TriCol[]>([]);
  const conf = confs.find((c) => c.col === onglet)!;

  useEffect(() => setTris([]), [onglet]);

  useEffect(() => {
    if (onglet !== "tiers") return;
    api<Record<string, number>>("/tiers/comptages").then(setComptagesTiers).catch(() => setComptagesTiers({}));
  }, [onglet, st.tiers]);

  useEffect(() => {
    if (onglet !== "categories") return;
    api<Record<string, number>>("/comptages/categorie").then(setComptagesCategories).catch(() => setComptagesCategories({}));
  }, [onglet, st.categories]);

  useEffect(() => {
    if (onglet !== "sous_categories") return;
    api<Record<string, number>>("/comptages/sous_categorie").then(setComptagesSousCategories).catch(() => setComptagesSousCategories({}));
  }, [onglet, st.sousCategories]);

  useEffect(() => {
    if (onglet !== "comptes") return;
    api<Record<string, number>>("/comptages/compte").then(setComptagesComptes).catch(() => setComptagesComptes({}));
  }, [onglet, st.comptes]);

  useEffect(() => {
    if (onglet !== "classeurs") return;
    api<Record<string, number>>("/comptages/classeur").then(setComptagesClasseurs).catch(() => setComptagesClasseurs({}));
  }, [onglet, st.classeurs]);

  useEffect(() => {
    if (onglet !== "modes_paiement") return;
    api<Record<string, number>>("/comptages/mode_paiement").then(setComptagesModes).catch(() => setComptagesModes({}));
  }, [onglet, st.modes]);

  // Colonne "Écritures" : comptage (quand disponible) + lien vers la liste d'écritures correspondante.
  const comptage = (r: any): number | null =>
    onglet === "tiers" ? comptagesTiers[r.id] || 0
      : onglet === "categories" ? comptagesCategories[r.id] || 0
      : onglet === "sous_categories" ? comptagesSousCategories[r.id] || 0
      : onglet === "comptes" ? comptagesComptes[r.id] || 0
      : onglet === "classeurs" ? comptagesClasseurs[r.id] || 0
      : onglet === "modes_paiement" ? comptagesModes[r.id] || 0
      : null;
  const valeurRecherche = (r: any): string =>
    onglet === "tiers" ? r.nom
      : onglet === "modes_paiement" ? r.code
      : r.nom_court;
  const lienEcritures = (r: any): string =>
    onglet === "comptes" ? `#/compte/${r.id}` : `#/ecritures-recherche/${encodeURIComponent(valeurRecherche(r))}`;
  const avecComptage = ["tiers", "categories", "sous_categories", "comptes", "classeurs", "modes_paiement"].includes(onglet);
  const avecLien = onglet !== "chequiers";
  const avecNbSousCat = onglet === "categories";
  const nbSousCategories = (r: any): number => st.sousCategories.filter((sc) => sc.categorie === r.id).length;

  async function deplacerCompte(cibleId: string) {
    if (!dragId || dragId === cibleId) return;
    const liste = [...st.comptes];
    const from = liste.findIndex((c) => c.id === dragId);
    const to = liste.findIndex((c) => c.id === cibleId);
    if (from === -1 || to === -1) return;
    const [item] = liste.splice(from, 1);
    liste.splice(to, 0, item);
    await Promise.all(
      liste.filter((c) => c.owner === st.uid).map((c, i) => pb.collection("comptes").update(c.id, { ordre: (i + 1) * 10 }))
    );
    await st.reload();
  }

  useEffect(() => {
    if (onglet === "chequiers") pb.collection("chequiers").getFullList().then((l) => setChequiers(l.filter((c: any) => st.compte(c.compte)?.owner === st.uid)));
  }, [onglet, edit, st.comptes]);

  const donnees: any[] =
    onglet === "comptes" ? st.comptes
      : onglet === "categories" ? st.categories.filter((x) => x.owner === st.uid)
      : onglet === "sous_categories" ? st.sousCategories.filter((x) => x.owner === st.uid)
      : onglet === "classeurs" ? st.classeurs.filter((x) => x.owner === st.uid)
      : onglet === "tiers" ? st.tiers.filter((x) => x.owner === st.uid)
      : onglet === "modes_paiement" ? st.modes.filter((x) => x.owner === st.uid)
      : chequiers;

  const affiche = (c: Champ, r: any) => {
    const v = r[c.name];
    switch (c.type) {
      case "bool": return v ? "Oui" : "";
      case "color": return <span className="pastille" style={{ background: v }} />;
      case "icone": return <Icone nom={v} couleur={r.couleur} />;
      case "money": return <Montant cents={v} />;
      case "date": return dFr(v);
      case "rel": case "select": return c.options!().find((o) => o.value === v)?.label || "";
      default: return v;
    }
  };

  // Valeur comparable d'un champ pour le tri (pas de tri sur les comptes : ordre géré par glisser-déposer).
  const valeurTri = (c: Champ, r: any): string | number => {
    const v = r[c.name];
    switch (c.type) {
      case "bool": return v ? 1 : 0;
      case "rel": case "select": return (c.options!().find((o) => o.value === v)?.label || "").toLowerCase();
      case "money": case "int": return v || 0;
      case "date": return v || "";
      default: return String(v ?? "").toLowerCase();
    }
  };
  // Ordre par défaut (avant tri manuel) : les sous-catégories se présentent groupées par catégorie.
  const donneesDefaut = onglet === "sous_categories"
    ? [...donnees].sort((a, b) => {
        const ca = (st.categories.find((c) => c.id === a.categorie)?.nom_court || "").toLowerCase();
        const cb = (st.categories.find((c) => c.id === b.categorie)?.nom_court || "").toLowerCase();
        return ca.localeCompare(cb, "fr") || String(a.nom_court || "").toLowerCase().localeCompare(String(b.nom_court || "").toLowerCase(), "fr");
      })
    : donnees;
  const donneesTriees = onglet !== "comptes" && tris.length
    ? [...donneesDefaut].sort((a, b) => compareTri(a, b, tris, {
        ...Object.fromEntries(conf.champs.filter((c) => c.liste).map((c) => [c.name, (r: any) => valeurTri(c, r)])),
        __comptage: (r: any) => comptage(r) || 0,
        __nbSousCat: (r: any) => nbSousCategories(r),
      }))
    : donneesDefaut;

  return (
    <div className="page page-panes">
      <div className="page-head"><h1>Référentiels</h1></div>
      <div className="onglets">
        {confs.map((c) => <button key={c.col} className={onglet === c.col ? "on" : ""} onClick={() => setOnglet(c.col)}>{c.titre}</button>)}
      </div>
      <div className="carte zone-liste">
        <div className="section-head">
          <h2>{conf.titre}</h2>
          <button className="btn primary" accessKey="n" title="Ajouter (Alt+N)" onClick={() => setEdit(conf.defaut ? conf.defaut() : {})}><Plus size={16} /> Ajouter<Touche lettre="N" /></button>
        </div>
        {!donnees.length ? <Vide>Aucun élément.</Vide> : (
          <div className="table-wrap">
            <table className="ref">
              <thead><tr>{onglet === "comptes" && <th style={{ width: 28 }}></th>}
                {conf.champs.filter((c) => c.liste).map((c) => (
                  onglet === "comptes"
                    ? <th key={c.name}>{c.label}</th>
                    : <Th key={c.name} id={c.name} tris={tris} onTri={setTris}>{c.label}</Th>
                ))}
                {avecNbSousCat && <Th id="__nbSousCat" tris={tris} onTri={setTris} className="num">Sous-catégories</Th>}
                {avecComptage && (onglet === "comptes" ? <th className="num">Écritures</th> : <Th id="__comptage" tris={tris} onTri={setTris} className="num">Écritures</Th>)}
                {avecLien && <th></th>}{onglet === "comptes" && <th></th>}</tr></thead>
              <tbody>
                {donneesTriees.map((r) => {
                  const mien = conf.col !== "comptes" || r.owner === st.uid;
                  return (
                    <tr
                      key={r.id}
                      className={[mien ? "cliquable" : "muted", survole === r.id ? "survole-drag" : ""].filter(Boolean).join(" ")}
                      onClick={() => mien && setEdit(r)}
                      draggable={onglet === "comptes" && mien}
                      onDragStart={() => setDragId(r.id)}
                      onDragOver={(e) => { if (onglet === "comptes" && dragId) { e.preventDefault(); setSurvole(r.id); } }}
                      onDragLeave={() => setSurvole((s) => (s === r.id ? null : s))}
                      onDrop={(e) => { e.preventDefault(); deplacerCompte(r.id); setDragId(null); setSurvole(null); }}
                      onDragEnd={() => { setDragId(null); setSurvole(null); }}
                    >
                      {onglet === "comptes" && (
                        <td className="num" onClick={(e) => e.stopPropagation()}>
                          {mien && <GripVertical size={16} className="drag-handle" />}
                        </td>
                      )}
                      {conf.champs.filter((c) => c.liste).map((c) => <td key={c.name}>{affiche(c, r)}</td>)}
                      {avecNbSousCat && <td className="num">{nbSousCategories(r)}</td>}
                      {avecComptage && <td className="num">{comptage(r) ?? 0}</td>}
                      {avecLien && (
                        <td onClick={(e) => e.stopPropagation()}>
                          <a className="btn small" href={lienEcritures(r)} title="Voir les écritures (clic : cet onglet · Ctrl/Cmd+clic : nouvel onglet)">
                            <ExternalLink size={14} /> Écritures
                          </a>
                        </td>
                      )}
                      {onglet === "comptes" && (
                        <td onClick={(e) => e.stopPropagation()} className="num">
                          {r.cache && <EyeOff size={14} className="muted" />}
                          {mien ? (
                            <button className="btn small" accessKey="p" title="Partager (Alt+P)" onClick={() => setPartage(r.id)}>
                              <Share2 size={14} /> Partager{(r.lecteurs?.length || 0) + (r.editeurs?.length || 0) ? ` (${(r.lecteurs?.length || 0) + (r.editeurs?.length || 0)})` : ""}<Touche lettre="P" />
                            </button>
                          ) : <span className="tag">partagé avec vous ({st.droit(r.id) === "editeur" ? "écriture" : "lecture"})</span>}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {edit && <Formulaire conf={conf} initial={edit} onClose={() => setEdit(null)} />}
      {partage && <Partage compteId={partage} onClose={() => setPartage("")} />}
    </div>
  );
}
