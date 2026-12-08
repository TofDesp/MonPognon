import React, { useEffect } from "react";
import {
  X, ShoppingCart, Home, Car, HeartPulse, PartyPopper, Landmark, Shapes, Briefcase, PiggyBank, Utensils,
  Fuel, Train, Plane, Shirt, Gift, GraduationCap, Baby, Dog, Phone, Wifi, Zap, Droplets, Flame, Wrench,
  Hammer, Gamepad2, Music, Film, BookOpen, Dumbbell, Stethoscope, Pill, Umbrella, ShieldCheck, Receipt,
  Banknote, Wallet, CreditCard, TrendingUp, HandCoins, Coffee, Wine, Bike, Bus, Tv, Scissors, Sprout, Tag,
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

export function Field({ label, children, full, hint }: { label: string; children: React.ReactNode; full?: boolean; hint?: string }) {
  return (
    <label className={"field" + (full ? " full" : "")}>
      <span>{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

export function Sel({ value, onChange, options, vide = "—", disabled }: {
  value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; vide?: string | false; disabled?: boolean;
}) {
  return (
    <select value={value || ""} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      {vide !== false && <option value="">{vide}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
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

export function Erreur({ msg }: { msg: string }) {
  return msg ? <div className="erreur" role="alert">{msg}</div> : null;
}

export function Vide({ children }: { children: React.ReactNode }) {
  return <div className="vide">{children}</div>;
}
