import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { activiteEnCours, surActivite } from "../pb";
import {
  X, ShoppingCart, Home, Car, HeartPulse, PartyPopper, Landmark, Shapes, Briefcase, PiggyBank, Utensils,
  Fuel, Train, Plane, Shirt, Gift, GraduationCap, Baby, Dog, Phone, Wifi, Zap, Droplets, Flame, Wrench,
  Hammer, Gamepad2, Music, Film, BookOpen, Dumbbell, Stethoscope, Pill, Umbrella, ShieldCheck, Receipt,
  Banknote, Wallet, CreditCard, TrendingUp, HandCoins, Coffee, Wine, Bike, Bus, Tv, Scissors, Sprout, Tag,
  ChevronUp, ChevronDown,
} from "lucide-react";

export const ICONES: Record<string, React.ComponentType<any>> = {
  "shopping-cart": ShoppingCart, home: Home, car: Car, "heart-pulse": HeartPulse, "party-popper": PartyPopper,
  landmark: Landmark, shapes: Shapes, briefcase: Briefcase, "piggy-bank": PiggyBank, utensils: Utensils,
  fuel: Fuel, train: Train, plane: Plane, shirt: Shirt, gift: Gift, "graduation-cap": GraduationCap,
  baby: Baby, dog: Dog, phone: Phone, wifi: Wifi, zap: Zap, droplets: Droplets, flame: Flame, wrench: Wrench,
  hammer: Hammer, gamepad: Gamepad2, music: Music, film: Film, "book-open": BookOpen, dumbbell: Dumbbell,
  stethoscope: Stethoscope, pill: Pill, umbrella: Umbrella, "shield-check": ShieldCheck, receipt: Receipt,
  banknote: Banknote, wallet: Wallet, "credit-card": CreditCard, "trending-up": TrendingUp,
  "hand-coins": HandCoins, coffee: Coffee, wine: Wine, bike: Bike, bus: Bus, tv: Tv, scissors: Scissors,
  sprout: Sprout, tag: Tag,
};

export function Icone({ nom, couleur, size = 16 }: { nom?: string; couleur?: string; size?: number }) {
  const C = ICONES[nom || ""] || Tag;
  return <C size={size} color={couleur || "currentColor"} aria-hidden />;
}

/** Fine barre de progression en haut de l'écran, affichée dès qu'une requête met plus de 300ms
 *  (un léger délai évite qu'elle clignote sur les requêtes rapides). */
export function BarreActivite() {
  const [actif, setActif] = useState(false);
  useEffect(() => {
    let attente: any = null;
    return surActivite(() => {
      if (activiteEnCours()) {
        if (!attente) attente = setTimeout(() => setActif(true), 300);
      } else {
        clearTimeout(attente); attente = null;
        setActif(false);
      }
    });
  }, []);
  if (!actif) return null;
  return <div className="barre-activite" aria-hidden />;
}

export function Modal({ titre, onClose, children, large }: { titre: string; onClose: () => void; children: React.ReactNode; large?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"modal" + (large ? " large" : "")} role="dialog" aria-label={titre}>
        <div className="modal-head">
          <h2>{titre}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children, full, hint, warn }: { label: string; children: React.ReactNode; full?: boolean; hint?: string; warn?: boolean }) {
  return (
    <label className={"field" + (full ? " full" : "")}>
      <span>{label}</span>
      {children}
      {hint && <small className={"hint" + (warn ? " warn" : "")}>{hint}</small>}
    </label>
  );
}

/** Badge visuel indiquant le raccourci clavier (Alt+<lettre>) d'un bouton. */
export function Touche({ lettre }: { lettre: string }) {
  return <kbd className="touche" aria-hidden>{lettre}</kbd>;
}

export function Sel({ value, onChange, options, vide = "—", disabled, autoFocus }: {
  value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; vide?: string | false; disabled?: boolean; autoFocus?: boolean;
}) {
  return (
    <select value={value || ""} onChange={(e) => onChange(e.target.value)} disabled={disabled} autoFocus={autoFocus}>
      {vide !== false && <option value="">{vide}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

type Item = { type: "vide" } | { type: "opt"; o: { value: string; label: string } } | { type: "creer" };

/**
 * Champ de sélection avec recherche « contient » dès la première frappe,
 * entièrement pilotable au clavier (↑ ↓ pour naviguer, Entrée pour choisir, Échap pour annuler).
 * Si `onCreerLibre` est fourni, un texte saisi qui ne correspond à aucune option
 * propose une création à la volée (ex. tiers) plutôt que d'être rejeté.
 */
export function Combo({ value, onChange, options, vide = "—", placeholder, onCreerLibre, libre, disabled, accessKey, title }: {
  value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
  vide?: string | false; placeholder?: string; onCreerLibre?: (texte: string) => void; libre?: string; disabled?: boolean;
  accessKey?: string; title?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState("");
  const [modifie, setModifie] = useState(false);
  const [survol, setSurvol] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listeRef = useRef<HTMLUListElement>(null);
  const idBase = useId();
  const selectionne = options.find((o) => o.value === value);
  const affiche = selectionne?.label ?? libre ?? "";

  const q = texte.trim();
  const filtres = useMemo(() => {
    if (!modifie || !q) return options;
    const qq = q.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(qq));
  }, [options, modifie, q]);
  const creerVisible = !!onCreerLibre && modifie && !!q && !options.some((o) => o.label.toLowerCase() === q.toLowerCase());

  const items = useMemo<Item[]>(() => {
    const l: Item[] = [];
    if (vide !== false) l.push({ type: "vide" });
    filtres.forEach((o) => l.push({ type: "opt", o }));
    if (creerVisible) l.push({ type: "creer" });
    return l;
  }, [vide, filtres, creerVisible]);

  // Surligne la sélection courante à l'ouverture, le 1er résultat dès qu'on tape.
  useEffect(() => {
    if (!ouvert) return;
    if (modifie) { setSurvol(items.length ? 0 : -1); return; }
    const idx = items.findIndex((it) => it.type === "opt" && it.o.value === value);
    setSurvol(idx >= 0 ? idx : (items.length ? 0 : -1));
  }, [items, ouvert]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ouvert || survol < 0) return;
    (listeRef.current?.children[survol] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
  }, [survol, ouvert]);

  function ouvrir() {
    setOuvert(true);
    setModifie(false);
    setTexte(affiche);
    requestAnimationFrame(() => inputRef.current?.select());
  }

  function appliquer(it: Item) {
    if (it.type === "vide") onChange("");
    else if (it.type === "opt") onChange(it.o.value);
    else onCreerLibre!(q);
    setOuvert(false);
    setModifie(false);
  }

  function fermer() {
    setOuvert(false);
    if (!modifie) return;
    const exact = options.find((o) => o.label.toLowerCase() === q.toLowerCase());
    if (exact) onChange(exact.value);
    else if (q && onCreerLibre) onCreerLibre(q);
    else if (!q) onChange("");
    setModifie(false);
  }

  return (
    <div className="combo">
      <input
        ref={inputRef}
        role="combobox"
        aria-expanded={ouvert}
        aria-controls={idBase}
        aria-autocomplete="list"
        aria-activedescendant={ouvert && survol >= 0 ? `${idBase}-${survol}` : undefined}
        value={ouvert ? texte : affiche}
        placeholder={placeholder || (vide || undefined)}
        disabled={disabled}
        accessKey={accessKey}
        title={title}
        onFocus={ouvrir}
        onChange={(e) => { setTexte(e.target.value); setModifie(true); if (!ouvert) setOuvert(true); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.stopPropagation(); setTexte(affiche); setModifie(false); setOuvert(false); (e.target as HTMLInputElement).blur(); return; }
          if (e.key === "ArrowDown") { e.preventDefault(); if (!ouvert) ouvrir(); else setSurvol((h) => Math.min(items.length - 1, h + 1)); return; }
          if (e.key === "ArrowUp") { e.preventDefault(); if (ouvert) setSurvol((h) => Math.max(0, h - 1)); return; }
          if (e.key === "Home" && ouvert) { e.preventDefault(); setSurvol(0); return; }
          if (e.key === "End" && ouvert) { e.preventDefault(); setSurvol(items.length - 1); return; }
          if (e.key === "Enter") {
            e.preventDefault();
            if (ouvert && survol >= 0 && items[survol]) appliquer(items[survol]);
            else (e.target as HTMLInputElement).blur();
          }
        }}
        onBlur={fermer}
      />
      {ouvert && !disabled && (
        <ul className="combo-liste" id={idBase} ref={listeRef} role="listbox">
          {items.map((it, idx) => {
            const cls = "combo-opt" + (idx === survol ? " hl" : "");
            if (it.type === "vide") return (
              <li key="__vide" id={`${idBase}-${idx}`} role="option" aria-selected={!value}
                className={cls + " vide" + (!value ? " on" : "")}
                onMouseEnter={() => setSurvol(idx)} onMouseDown={(e) => { e.preventDefault(); appliquer(it); }}>{vide}</li>
            );
            if (it.type === "creer") return (
              <li key="__creer" id={`${idBase}-${idx}`} role="option" aria-selected={false}
                className={cls + " creer"}
                onMouseEnter={() => setSurvol(idx)} onMouseDown={(e) => { e.preventDefault(); appliquer(it); }}>Créer « {q} »</li>
            );
            return (
              <li key={it.o.value} id={`${idBase}-${idx}`} role="option" aria-selected={it.o.value === value}
                className={cls + (it.o.value === value ? " on" : "")}
                onMouseEnter={() => setSurvol(idx)} onMouseDown={(e) => { e.preventDefault(); appliquer(it); }}>{it.o.label}</li>
            );
          })}
          {modifie && q && !filtres.length && !creerVisible && <li className="combo-opt muted">Aucun résultat</li>}
        </ul>
      )}
    </div>
  );
}

export function Montant({ cents, sens }: { cents: number; sens?: "d" | "c" }) {
  const neg = cents !== 0 && (sens === "d" || cents < 0);
  const v = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Math.abs(cents || 0) / 100);
  return <span className={"montant " + (neg ? "neg" : cents ? "pos" : "zero")}>{neg ? "−" : ""}{v}</span>;
}

export function Badge({ statut, onClick }: { statut: string; onClick?: () => void }) {
  const lib: Record<string, string> = { "": "·", B: "B", E: "E", R: "R" };
  const titre: Record<string, string> = { "": "Non pointée", B: "En banque", E: "En cours de rapprochement", R: "Rapprochée" };
  return (
    <button type="button" className={"badge st-" + (statut || "n")} title={titre[statut || ""]} onClick={onClick} disabled={!onClick}>
      {lib[statut || ""]}
    </button>
  );
}

// ---------- Tri de tableaux (une ou plusieurs colonnes) ----------
export type TriCol = { col: string; sens: 1 | -1 };

/** Clic = trier sur cette seule colonne (bascule asc/desc/aucun). Maj+clic = ajouter/retirer
 * cette colonne à un tri sur plusieurs colonnes, sans toucher aux autres. */
export function alternerTri(tris: TriCol[], id: string, multi: boolean): TriCol[] {
  const sansCette = tris.filter((t) => t.col !== id);
  const actif = tris.find((t) => t.col === id);
  const base = multi ? sansCette : [];
  if (!actif) return [...base, { col: id, sens: 1 }];
  if (actif.sens === 1) return [...base, { col: id, sens: -1 }];
  return base;
}

export function compareTri<T>(a: T, b: T, tris: TriCol[], valeurs: Record<string, (x: T) => string | number | null | undefined>): number {
  for (const t of tris) {
    const get = valeurs[t.col];
    if (!get) continue;
    const va = get(a), vb = get(b);
    if (va == null && vb == null) continue;
    if (va == null) return 1;
    if (vb == null) return -1;
    const c = typeof va === "string" ? va.localeCompare(vb as string, "fr") : va < (vb as number) ? -1 : va > (vb as number) ? 1 : 0;
    if (c) return c * t.sens;
  }
  return 0;
}

/** En-tête de colonne triable (clic / Maj+clic : voir `alternerTri`). */
export function Th({ id, tris, onTri, children, className }: {
  id: string; tris: TriCol[]; onTri: (t: TriCol[]) => void; children?: React.ReactNode; className?: string;
}) {
  const idx = tris.findIndex((t) => t.col === id);
  const actif = idx >= 0 ? tris[idx] : undefined;
  return (
    <th className={"tri" + (className ? " " + className : "")} title="Trier (Maj+clic : trier sur plusieurs colonnes)"
      onClick={(e) => onTri(alternerTri(tris, id, e.shiftKey))}>
      <span>{children}</span>
      {actif && <span className="tri-ind">{actif.sens === 1 ? <ChevronUp size={12} /> : <ChevronDown size={12} />}{tris.length > 1 && <sup>{idx + 1}</sup>}</span>}
    </th>
  );
}

export function Erreur({ msg }: { msg: string }) {
  return msg ? <div className="erreur" role="alert">{msg}</div> : null;
}

export function Vide({ children }: { children: React.ReactNode }) {
  return <div className="vide">{children}</div>;
}
