import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { centsToInput, dFr, dIso, errMsg, euros, MOIS, parseEuros, pb, Releve, toPbDate, today } from "../pb";
import { useStore } from "../store";
import { Combo, Erreur, Field, Modal, Sel, Touche } from "./ui";

type Mode = "ecriture" | "budget";
interface Ligne { categorie: string; sous_categorie: string; classeur: string; libelle: string; sens: "d" | "c"; montant: string; }

export default function EcritureForm({ mode, initial, compteDefaut, onClose, onSaved }: {
  mode: Mode; initial?: any; compteDefaut?: string; onClose: () => void; onSaved?: () => void;
}) {
  const st = useStore();
  const col = mode === "budget" ? "budget" : "ecritures";
  const i = initial || {};
  const comptesEcriture = st.comptes.filter((c) => st.droit(c.id) === "owner" || st.droit(c.id) === "editeur");

  const defautEcrivable = comptesEcriture.find((c) => c.id === st.compteDefaut)?.id;
  const [f, setF] = useState({
    compte: i.compte || compteDefaut || defautEcrivable || comptesEcriture[0]?.id || "",
    date: dIso(i.date) || today(),
    sens: (i.credit > 0 ? "c" : "d") as "d" | "c",
    montant: centsToInput(i.debit || i.credit || 0),
    tiers: i.tiers || "", mode_paiement: i.mode_paiement || "", num_cheque: i.num_cheque || "",
    categorie: i.categorie || "", sous_categorie: i.sous_categorie || "", classeur: i.classeur || "",
    libelle: i.libelle || "", description: i.description || "",
    num_facture: i.num_facture || "", date_facture: dIso(i.date_facture),
    periode_facture_debut: dIso(i.periode_facture_debut), periode_facture_fin: dIso(i.periode_facture_fin),
    compte_destinataire: i.compte_destinataire || "",
    rapprochement: i.rapprochement || "", releve: i.releve || "",
    recurrence: i.recurrence || "Mensuelle", date_fin: dIso(i.date_fin), nb_occurrences: i.nb_occurrences || "",
    jour_du_mois: i.jour_du_mois || "", mois: (i.mois || []) as number[],
  });
  const [ventiler, setVentiler] = useState(!!(i.ventilations && i.ventilations.length));
  const [lignes, setLignes] = useState<Ligne[]>(
    (i.ventilations || []).map((v: any) => ({
      categorie: v.categorie || "", sous_categorie: v.sous_categorie || "", classeur: v.classeur || "",
      libelle: v.libelle || "", sens: v.credit > 0 ? "c" : "d", montant: centsToInput(v.debit || v.credit),
    }))
  );
  const [facture, setFacture] = useState(!!(i.num_facture || i.date_facture));
  const [tiersNouveau, setTiersNouveau] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [prochainCheque, setProchainCheque] = useState("");
  // Une écriture reste modifiable même une fois rapprochée (correction d'un tiers, d'une catégorie...).
  // Seule sa suppression reste bloquée tant que le relevé lié n'a pas été annulé (même règle que côté
  // serveur). Tant qu'on ne l'a pas encore vérifié, on suppose verrouillé par prudence (pas de bouton
  // Supprimer qui apparaît puis disparaît juste après).
  const [releveVerrou, setReleveVerrou] = useState(!!i.releve);

  const refs = st.refsDe(f.compte);
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));
  const releveRapproche = mode === "ecriture" && releveVerrou;
  const modeChoisi = refs.modes.find((m) => m.id === f.mode_paiement);
  const estVirement = modeChoisi?.code === "VIR";
  const nomLongCompte = (cid: string) => { const c = st.comptes.find((x) => x.id === cid); return c?.nom_long || c?.nom_court || ""; };
  const libelleVirement = (depart: string, arrivee: string) => (depart && arrivee ? `${nomLongCompte(depart)} vers ${nomLongCompte(arrivee)}` : "");

  // Pré-remplissage par tiers
  const choisirTiers = (id: string) => {
    setTiersNouveau("");
    const t = refs.tiers.find((x) => x.id === id);
    setF((p) => ({
      ...p, tiers: id,
      categorie: p.categorie || t?.categorie_defaut || "",
      sous_categorie: p.sous_categorie || t?.sous_categorie_defaut || "",
      mode_paiement: p.mode_paiement || t?.mode_paiement_defaut || "",
      libelle: p.libelle || t?.nom || "",
    }));
  };

  // N° de chèque proposé
  useEffect(() => {
    setProchainCheque("");
    if (mode !== "ecriture" || !modeChoisi?.est_cheque || !f.compte) return;
    pb.collection("chequiers").getFirstListItem(pb.filter("compte = {:c} && mode_paiement = {:m}", { c: f.compte, m: modeChoisi.id }))
      .then((c: any) => setProchainCheque(String((c.dernier_numero || 0) + 1)))
      .catch(() => setProchainCheque("1"));
  }, [f.compte, modeChoisi?.id, mode]);

  // Verrou réel de l'écriture : rapproché uniquement si le relevé lié est lui-même rapproché.
  useEffect(() => {
    if (mode !== "ecriture" || !i.releve) { setReleveVerrou(false); return; }
    let actif = true;
    pb.collection("releves").getOne<Releve>(i.releve)
      .then((r) => { if (actif) setReleveVerrou(!!r.rapproche); })
      .catch(() => { if (actif) setReleveVerrou(false); });
    return () => { actif = false; };
  }, [mode, i.releve]);

  // Relevés du compte pouvant être associés à l'écriture (hors ceux déjà rapprochés, sauf celui déjà lié).
  const [releves, setReleves] = useState<Releve[]>([]);
  useEffect(() => {
    if (mode !== "ecriture" || !f.compte) { setReleves([]); return; }
    let actif = true;
    pb.collection("releves").getFullList<Releve>({ filter: pb.filter("compte = {:c}", { c: f.compte }), sort: "-date_fin" })
      .then((l) => { if (actif) setReleves(l); }).catch(() => { if (actif) setReleves([]); });
    return () => { actif = false; };
  }, [mode, f.compte]);
  const releveOptions = releves.filter((r) => !r.rapproche || r.id === f.releve)
    .map((r) => ({ value: r.id, label: `N° ${r.numero} — ${dFr(r.date_debut)} au ${dFr(r.date_fin)}` }));

  const montantCents = parseEuros(f.montant);
  const totalLignes = useMemo(() => lignes.reduce((s, l) => {
    const m = parseEuros(l.montant) || 0;
    return s + (l.sens === "c" ? m : -m);
  }, 0), [lignes]);
  const cible = f.sens === "c" ? montantCents : -montantCents;
  const reste = cible - totalLignes;

  const sousCats = (cat: string) => refs.sousCategories.filter((s) => s.categorie === cat);
  const catsFiltrees = refs.categories.filter((c) => (f.sens === "c" ? c.type === "Revenu" : c.type === "Depense") || c.id === f.categorie);

  async function enregistrer() {
    setErr("");
    if (!f.compte) return setErr("Choisissez un compte.");
    if (isNaN(montantCents) || montantCents < 0) return setErr("Montant invalide.");
    if (ventiler && reste !== 0) return setErr(`Ventilation : il reste ${euros(reste)} à répartir.`);
    setBusy(true);
    let tiersId = f.tiers;
    if (!tiersId && tiersNouveau.trim()) {
      try {
        const t = await pb.collection("tiers").create({ nom: tiersNouveau.trim(), owner: st.uid });
        tiersId = t.id;
      } catch (e) { setErr(errMsg(e)); setBusy(false); return; }
    }
    const data: any = {
      compte: f.compte, date: toPbDate(f.date),
      debit: f.sens === "d" ? montantCents : 0, credit: f.sens === "c" ? montantCents : 0,
      tiers: tiersId, mode_paiement: f.mode_paiement, categorie: f.categorie, sous_categorie: f.sous_categorie,
      classeur: f.classeur, libelle: f.libelle.trim(), description: f.description,
      num_facture: f.num_facture, date_facture: toPbDate(f.date_facture),
      periode_facture_debut: toPbDate(f.periode_facture_debut), periode_facture_fin: toPbDate(f.periode_facture_fin),
      compte_destinataire: f.compte_destinataire,
      ventilations: ventiler ? lignes.map((l) => ({
        categorie: l.categorie, sous_categorie: l.sous_categorie, classeur: l.classeur, libelle: l.libelle,
        debit: l.sens === "d" ? parseEuros(l.montant) : 0, credit: l.sens === "c" ? parseEuros(l.montant) : 0,
      })) : null,
    };
    if (mode === "ecriture") {
      data.num_cheque = f.num_cheque;
      // "En cours" (E) est un état transitoire du module Rapprochement : on ne le touche pas depuis ce formulaire.
      if (i.rapprochement !== "E") { data.rapprochement = f.rapprochement; data.releve = f.releve || ""; }
    } else {
      Object.assign(data, {
        recurrence: f.recurrence, date_fin: toPbDate(f.date_fin),
        nb_occurrences: parseInt(String(f.nb_occurrences)) || 0, jour_du_mois: parseInt(String(f.jour_du_mois)) || 0,
        mois: f.recurrence === "Aucune" ? [] : f.mois,
      });
    }
    try {
      if (i.id) await pb.collection(col).update(i.id, data);
      else await pb.collection(col).create(data);
      onSaved?.();
      onClose();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }

  async function supprimer() {
    if (!i.id || !confirm(mode === "budget" ? "Supprimer cette écriture de budget et ses occurrences non réalisées ?" : "Supprimer cette écriture ?")) return;
    try { await pb.collection(col).delete(i.id); onSaved?.(); onClose(); } catch (e) { setErr(errMsg(e)); }
  }

  const opt = (l: any[], lab: (x: any) => string) => l.map((x) => ({ value: x.id, label: lab(x) }));
  const titre = (i.id ? "Modifier" : "Nouvelle") + (mode === "budget" ? " écriture de budget" : " écriture");

  return (
    <Modal titre={titre} onClose={onClose} large>
      {releveRapproche && <div className="info">Écriture rapprochée : modifiable, mais sa suppression nécessite d'annuler le rapprochement du relevé.</div>}
      <fieldset disabled={busy} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); enregistrer(); } }}>
        <div className="grid">
          <Field label="Compte">
            <Sel value={f.compte} onChange={(v) => setF((p) => ({
              ...p, compte: v,
              libelle: estVirement && p.compte_destinataire ? libelleVirement(v, p.compte_destinataire) : p.libelle,
            }))} vide={false}
              options={opt(comptesEcriture, (c) => c.nom_court + (c.owner !== st.uid ? " (partagé)" : ""))} />
          </Field>
          <Field label={mode === "budget" ? "Date de début" : "Date"}>
            <input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} required autoFocus />
          </Field>
          <Field label="Sens">
            <div className="seg">
              <button type="button" className={f.sens === "d" ? "on neg" : ""} onClick={() => set("sens", "d")}>Débit</button>
              <button type="button" className={f.sens === "c" ? "on pos" : ""} onClick={() => set("sens", "c")}>Crédit</button>
            </div>
          </Field>
          <Field label="Montant (€)">
            <input inputMode="decimal" value={f.montant} onChange={(e) => set("montant", e.target.value)} placeholder="0,00" />
          </Field>
          <Field label="Tiers" warn={!!tiersNouveau} hint={tiersNouveau ? `« ${tiersNouveau} » n'existe pas : il sera créé à l'enregistrement.` : undefined}>
            <Combo value={f.tiers} onChange={choisirTiers} options={opt(refs.tiers, (t) => t.nom)} vide="(aucun)"
              libre={tiersNouveau} onCreerLibre={(texte) => { set("tiers", ""); setTiersNouveau(texte); }} />
          </Field>
          <Field label="Mode de paiement">
            <Sel value={f.mode_paiement} onChange={(v) => {
              const m = refs.modes.find((x) => x.id === v);
              setF((p) => ({
                ...p, mode_paiement: v,
                libelle: m?.code === "VIR" && p.compte_destinataire ? libelleVirement(p.compte, p.compte_destinataire) : p.libelle,
              }));
            }} options={opt(refs.modes, (m) => `${m.code} — ${m.nom_court}`)} />
          </Field>
          <Field label="Virement vers le compte" hint="Crée automatiquement l'écriture inverse sur le compte destinataire">
            <Sel value={f.compte_destinataire} onChange={(v) => setF((p) => ({
              ...p, compte_destinataire: v,
              libelle: estVirement && v ? libelleVirement(p.compte, v) : p.libelle,
            }))} disabled={!estVirement} vide="(pas un virement)"
              options={opt(comptesEcriture.filter((c) => c.id !== f.compte), (c) => c.nom_court)} />
          </Field>
          {mode === "ecriture" && modeChoisi?.est_cheque && (
            <Field label="N° de chèque" hint={!f.num_cheque && prochainCheque ? `Vide = n° ${prochainCheque} attribué automatiquement` : undefined}>
              <input value={f.num_cheque} onChange={(e) => set("num_cheque", e.target.value)} placeholder={prochainCheque ? `auto (${prochainCheque})` : ""} />
            </Field>
          )}
          <Field label="Libellé" full>
            <input value={f.libelle} onChange={(e) => set("libelle", e.target.value)} />
          </Field>
          {!ventiler && <>
            <Field label="Catégorie" full>
              <Combo value={f.categorie} onChange={(v) => setF((p) => ({ ...p, categorie: v, sous_categorie: "" }))} options={opt(catsFiltrees, (c) => c.nom_court)} vide="(aucune)" />
            </Field>
            <Field label="Sous-catégorie" full>
              <Combo value={f.sous_categorie} onChange={(v) => set("sous_categorie", v)} options={opt(sousCats(f.categorie), (s) => s.nom_court)} disabled={!f.categorie} vide="(aucune)" />
            </Field>
            <Field label="Classeur" full>
              <Combo value={f.classeur} onChange={(v) => set("classeur", v)} options={opt(refs.classeurs, (c) => c.nom_court)} vide="(aucun)" />
            </Field>
          </>}
          {mode === "ecriture" && (
            <>
              <Field label="Rapprochement" hint={i.rapprochement !== "E" ? "« Rapprochée » peut être choisi directement ici, sans passer par le module Rapprochement" : undefined}>
                {i.rapprochement === "E"
                  ? <input value="E — En cours" disabled />
                  : <Sel value={f.rapprochement} onChange={(v) => set("rapprochement", v)} vide="Non pointée"
                      options={[{ value: "B", label: "B — En banque" }, { value: "R", label: "R — Rapprochée" }]} />}
              </Field>
              <Field label="Relevé (optionnel)">
                <Combo value={f.releve} onChange={(v) => set("releve", v)} disabled={i.rapprochement === "E"} vide="(aucun)" options={releveOptions} />
              </Field>
            </>
          )}
          <Field label="Description" full>
            <textarea rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
        </div>

        {mode === "budget" && (
          <div className="bloc">
            <h3>Récurrence</h3>
            <div className="grid">
              <Field label="Périodicité">
                <Sel value={f.recurrence} onChange={(v) => set("recurrence", v)} vide={false}
                  options={["Aucune", "Mensuelle", "Trimestrielle", "Annuelle"].map((x) => ({ value: x, label: x }))} />
              </Field>
              {f.recurrence !== "Aucune" && <>
                <Field label="Jour du mois" hint="Vide = jour de la date de début">
                  <input type="number" min={1} max={31} value={f.jour_du_mois} onChange={(e) => set("jour_du_mois", e.target.value)} />
                </Field>
                <Field label="Date de fin" hint="Vide = 24 mois">
                  <input type="date" value={f.date_fin} onChange={(e) => set("date_fin", e.target.value)} />
                </Field>
                <Field label="Nb d'occurrences max">
                  <input type="number" min={0} value={f.nb_occurrences} onChange={(e) => set("nb_occurrences", e.target.value)} />
                </Field>
                <Field label="Mois de prélèvement (facultatif : remplace la périodicité)" full>
                  <div className="mois">
                    {MOIS.map((m, k) => (
                      <label key={k} className={f.mois.includes(k + 1) ? "on" : ""}>
                        <input type="checkbox" checked={f.mois.includes(k + 1)}
                          onChange={(e) => set("mois", e.target.checked ? [...f.mois, k + 1].sort((a, b) => a - b) : f.mois.filter((x) => x !== k + 1))} />
                        {m}
                      </label>
                    ))}
                  </div>
                </Field>
              </>}
            </div>
          </div>
        )}

        <div className="bloc">
          <label className="check"><input type="checkbox" checked={facture} onChange={(e) => setFacture(e.target.checked)} /> Facture</label>
          {facture && (
            <div className="grid">
              <Field label="N° de facture"><input value={f.num_facture} onChange={(e) => set("num_facture", e.target.value)} /></Field>
              <Field label="Date de facture"><input type="date" value={f.date_facture} onChange={(e) => set("date_facture", e.target.value)} /></Field>
              <Field label="Période couverte : du"><input type="date" value={f.periode_facture_debut} onChange={(e) => set("periode_facture_debut", e.target.value)} /></Field>
              <Field label="au"><input type="date" value={f.periode_facture_fin} onChange={(e) => set("periode_facture_fin", e.target.value)} /></Field>
            </div>
          )}
        </div>

        <div className="bloc">
          <label className="check">
            <input type="checkbox" checked={ventiler} onChange={(e) => {
              setVentiler(e.target.checked);
              if (e.target.checked && !lignes.length) setLignes([{ categorie: f.categorie, sous_categorie: f.sous_categorie, classeur: f.classeur, libelle: f.libelle, sens: f.sens, montant: f.montant }]);
            }} /> Ventiler l'écriture
          </label>
          {ventiler && (
            <>
              <div className="ventil">
                {lignes.map((l, k) => {
                  const up = (p: Partial<Ligne>) => setLignes((ls) => ls.map((x, j) => (j === k ? { ...x, ...p } : x)));
                  return (
                    <div className="ventil-l" key={k}>
                      <Combo value={l.categorie} onChange={(v) => up({ categorie: v, sous_categorie: "" })} vide="Catégorie" options={opt(refs.categories, (c) => c.nom_court)} />
                      <Combo value={l.sous_categorie} onChange={(v) => up({ sous_categorie: v })} vide="Sous-cat." options={opt(sousCats(l.categorie), (s) => s.nom_court)} />
                      <Combo value={l.classeur} onChange={(v) => up({ classeur: v })} vide="Classeur" options={opt(refs.classeurs, (c) => c.nom_court)} />
                      <input placeholder="Libellé" value={l.libelle} onChange={(e) => up({ libelle: e.target.value })} />
                      <select value={l.sens} onChange={(e) => up({ sens: e.target.value as any })}><option value="d">Débit</option><option value="c">Crédit</option></select>
                      <input inputMode="decimal" placeholder="0,00" value={l.montant} onChange={(e) => up({ montant: e.target.value })} />
                      <button type="button" className="icon-btn" onClick={() => setLignes((ls) => ls.filter((_, j) => j !== k))} aria-label="Supprimer la ligne"><Trash2 size={16} /></button>
                    </div>
                  );
                })}
              </div>
              <div className="ventil-pied">
                <button type="button" className="btn ghost" onClick={() => setLignes((ls) => [...ls, { categorie: "", sous_categorie: "", classeur: "", libelle: "", sens: f.sens, montant: reste ? centsToInput(Math.abs(reste)) : "" }])}>
                  <Plus size={16} /> Ligne
                </button>
                <span className={reste === 0 ? "ok" : "ko"}>{reste === 0 ? "Ventilation équilibrée" : `Reste à répartir : ${euros(reste)}`}</span>
              </div>
            </>
          )}
        </div>
      </fieldset>
      <Erreur msg={err} />
      <div className="actions">
        {i.id && !releveRapproche && <button className="btn danger" onClick={supprimer}><Trash2 size={16} /> Supprimer</button>}
        <span className="spacer" />
        <button className="btn ghost" accessKey="a" title="Annuler (Alt+A)" onClick={onClose}>Annuler<Touche lettre="A" /></button>
        <button className="btn primary" accessKey="s" title="Enregistrer (Alt+S)" onClick={enregistrer} disabled={busy}>Enregistrer<Touche lettre="S" /></button>
      </div>
    </Modal>
  );
}
