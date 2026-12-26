import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, Categorie, Classeur, Compte, ModePaiement, pb, Solde, SousCategorie, Tiers } from "./pb";

interface Store {
  uid: string;
  compteDefaut: string;
  setCompteDefaut: (id: string) => Promise<void>;
  comptes: Compte[];
  categories: Categorie[];
  sousCategories: SousCategorie[];
  classeurs: Classeur[];
  tiers: Tiers[];
  modes: ModePaiement[];
  soldes: Record<string, Solde>;
  reload: () => Promise<void>;
  reloadSoldes: () => Promise<void>;
  /** Référentiels du propriétaire d'un compte (utile pour les comptes partagés) */
  refsDe: (compteId: string) => { categories: Categorie[]; sousCategories: SousCategorie[]; classeurs: Classeur[]; tiers: Tiers[]; modes: ModePaiement[] };
  droit: (compteId: string) => "owner" | "editeur" | "lecteur" | null;
  compte: (id: string) => Compte | undefined;
}

const Ctx = createContext<Store>(null as any);
export const useStore = () => useContext(Ctx);

const byName = (k: string) => (a: any, b: any) => String(a[k]).localeCompare(String(b[k]), "fr");

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const uid = pb.authStore.record?.id || "";
  const [s, setS] = useState({
    comptes: [] as Compte[], categories: [] as Categorie[], sousCategories: [] as SousCategorie[],
    classeurs: [] as Classeur[], tiers: [] as Tiers[], modes: [] as ModePaiement[],
  });
  const [soldes, setSoldes] = useState<Record<string, Solde>>({});
  const [compteDefaut, setCompteDefautState] = useState<string>((pb.authStore.record as any)?.compte_defaut || "");

  useEffect(() => pb.authStore.onChange(() => setCompteDefautState((pb.authStore.record as any)?.compte_defaut || "")), []);

  const reloadSoldes = useCallback(async () => {
    const l = await api<Solde[]>("/soldes");
    setSoldes(Object.fromEntries(l.map((x) => [x.id, x])));
  }, []);

  const reload = useCallback(async () => {
    const [comptes, categories, sousCategories, classeurs, tiers, modes] = await Promise.all([
      pb.collection("comptes").getFullList<Compte>({ sort: "ordre,nom_court" }),
      pb.collection("categories").getFullList<Categorie>(),
      pb.collection("sous_categories").getFullList<SousCategorie>(),
      pb.collection("classeurs").getFullList<Classeur>(),
      pb.collection("tiers").getFullList<Tiers>(),
      pb.collection("modes_paiement").getFullList<ModePaiement>(),
    ]);
    setS({
      comptes,
      categories: categories.sort(byName("nom_court")),
      sousCategories: sousCategories.sort(byName("nom_court")),
      classeurs: classeurs.sort(byName("nom_court")),
      tiers: tiers.sort(byName("nom")),
      modes: modes.sort(byName("code")),
    });
    await reloadSoldes();
  }, [reloadSoldes]);

  useEffect(() => {
    reload();
    const cols = ["comptes", "categories", "sous_categories", "classeurs", "tiers", "modes_paiement"];
    let t: any;
    const deb = () => { clearTimeout(t); t = setTimeout(reload, 300); };
    let ts: any;
    const debS = () => { clearTimeout(ts); ts = setTimeout(reloadSoldes, 400); };
    const unsubs: (() => void)[] = [];
    let fini = false;
    const sub = (c: string, cb: () => void) =>
      pb.collection(c).subscribe("*", cb).then((u) => { if (fini) u(); else unsubs.push(u); }).catch(() => {});
    cols.forEach((c) => sub(c, deb));
    sub("ecritures", debS);
    sub("budget_occurrences", debS);
    return () => { fini = true; clearTimeout(t); clearTimeout(ts); unsubs.forEach((u) => u()); };
  }, [reload, reloadSoldes]);

  const value = useMemo<Store>(() => {
    const compte = (id: string) => s.comptes.find((c) => c.id === id);
    return {
      uid, compteDefaut, ...s, soldes, reload, reloadSoldes, compte,
      setCompteDefaut: async (id: string) => {
        await pb.collection("users").update(uid, { compte_defaut: id });
        await pb.collection("users").authRefresh();
      },
      refsDe: (compteId: string) => {
        const o = compte(compteId)?.owner || uid;
        const f = <T extends { owner: string }>(l: T[]) => l.filter((x) => x.owner === o);
        return { categories: f(s.categories), sousCategories: f(s.sousCategories), classeurs: f(s.classeurs), tiers: f(s.tiers), modes: f(s.modes) };
      },
      droit: (compteId: string) => {
        const c = compte(compteId);
        if (!c) return null;
        if (c.owner === uid) return "owner";
        if (c.editeurs?.includes(uid)) return "editeur";
        if (c.lecteurs?.includes(uid)) return "lecteur";
        return null;
      },
    };
  }, [s, soldes, uid, reload, reloadSoldes, compteDefaut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
