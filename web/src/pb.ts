import PocketBase from "pocketbase";

export const pb = new PocketBase(window.location.origin);
pb.autoCancellation(false);

// ---------- Indicateur d'activité réseau ----------
// Une requête qui prend un peu de temps ne doit jamais donner l'impression que l'appli est figée :
// on compte les requêtes en cours pour piloter un témoin global (voir BarreActivite dans ui.tsx).
type Ecouteur = () => void;
const ecouteursActivite = new Set<Ecouteur>();
let requetesEnCours = 0;
function notifierActivite() { ecouteursActivite.forEach((e) => e()); }
export function surActivite(ecouteur: Ecouteur): () => void {
  ecouteursActivite.add(ecouteur);
  return () => ecouteursActivite.delete(ecouteur);
}
export function activiteEnCours() { return requetesEnCours > 0; }

const fetchOrigine = window.fetch.bind(window);
window.fetch = ((...args: Parameters<typeof fetch>) => {
  requetesEnCours++; notifierActivite();
  return fetchOrigine(...args).finally(() => { requetesEnCours--; notifierActivite(); });
}) as typeof fetch;

// ---------- Types ----------
export type Id = string;
export interface Compte {
  id: Id; nom_court: string; nom_long: string; banque: string; iban: string;
  type: "Courant" | "Epargne"; propriete: "Perso" | "Joint"; cache: boolean;
  solde_initial: number; date_ouverture: string; ordre: number; owner: Id;
  lecteurs: Id[]; editeurs: Id[];
  periode_defaut: string; periode_defaut_date: string; periode_defaut_date_fin: string; periode_defaut_ans: number;
}
export interface Categorie { id: Id; nom_court: string; nom_long: string; couleur: string; icone: string; type: "Depense" | "Revenu"; owner: Id; }
export interface SousCategorie { id: Id; nom_court: string; nom_long: string; couleur: string; icone: string; categorie: Id; owner: Id; }
export interface Classeur { id: Id; nom_court: string; nom_long: string; owner: Id; }
export interface Tiers { id: Id; nom: string; type: string; categorie_defaut: Id; sous_categorie_defaut: Id; mode_paiement_defaut: Id; owner: Id; }
export interface ModePaiement { id: Id; code: string; nom_court: string; nom_long: string; est_cheque: boolean; owner: Id; }
export interface Ventilation { categorie?: Id; sous_categorie?: Id; classeur?: Id; libelle?: string; debit: number; credit: number; }
export interface Ecriture {
  id: Id; compte: Id; date: string; tiers: Id; mode_paiement: Id; num_cheque: string;
  categorie: Id; sous_categorie: Id; classeur: Id; debit: number; credit: number;
  libelle: string; description: string; num_facture: string; date_facture: string;
  periode_facture_debut: string; periode_facture_fin: string;
  rapprochement: "" | "B" | "E" | "R"; releve: Id; compte_destinataire: Id; ecriture_liee: Id;
  ventilations: Ventilation[] | null; owner: Id; created: string;
}
export interface Budget extends Omit<Ecriture, "rapprochement" | "releve" | "ecriture_liee"> {
  recurrence: "Aucune" | "Mensuelle" | "Trimestrielle" | "Annuelle";
  date_fin: string; nb_occurrences: number; jour_du_mois: number; mois: number[] | null;
}
export interface Occurrence { id: Id; budget: Id; compte: Id; date_prevue: string; debit: number; credit: number; realisee: boolean; ignoree: boolean; ecriture: Id; }
export interface Releve {
  id: Id; compte: Id; numero: string; date_debut: string; date_fin: string;
  solde_precedent: number; total_debit: number; total_credit: number; solde_final: number;
  commentaire: string; rapproche: boolean;
}
export interface Solde { id: Id; reel: number; rapproche: number; pointe: number; projete: number; }

// ---------- Helpers ----------
const fmt = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const euros = (cents: number) => fmt.format((cents || 0) / 100);

/** "12,34" | "12.34" | "1 234,5" -> 1234 centimes (NaN si invalide) */
export function parseEuros(s: string): number {
  const t = String(s ?? "").replace(/\s| |€/g, "").replace(",", ".");
  if (t === "") return 0;
  if (!/^-?\d*(\.\d{0,2})?$/.test(t)) return NaN;
  return Math.round(parseFloat(t) * 100);
}
export const centsToInput = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

export const dIso = (d: string) => (d ? d.slice(0, 10) : "");
export const dFr = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");
export const today = () => new Date().toISOString().slice(0, 10);
export const toPbDate = (iso: string) => (iso ? `${iso} 00:00:00.000Z` : "");
export const finDeMois = (iso = today()) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
export const debutDeMois = (iso = today()) => iso.slice(0, 8) + "01";
export const addMonths = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
};

export function errMsg(e: any): string {
  const d = e?.response?.data;
  if (d && typeof d === "object") {
    const first = Object.entries(d)[0] as any;
    if (first) return `${first[0]} : ${first[1]?.message ?? ""}`;
  }
  return e?.response?.message || e?.message || "Erreur inattendue";
}

export async function api<T = any>(path: string, method = "GET", body?: any): Promise<T> {
  return pb.send(`/api/mp${path}`, { method, body });
}

export const MOIS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];

export function telechargerCsv(nom: string, lignes: (string | number)[][]) {
  const csv = lignes.map((l) => l.map((v) => {
    const s = String(v ?? "");
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(";")).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
