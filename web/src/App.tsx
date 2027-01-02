import { useEffect, useState } from "react";
import { BookOpen, CalendarClock, LayoutDashboard, ListChecks, Search, Settings } from "lucide-react";
import { pb } from "./pb";
import { StoreProvider } from "./store";
import { BarreActivite, Touche } from "./components/ui";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ComptePage from "./pages/Compte";
import EcrituresRecherchePage from "./pages/EcrituresRecherche";
import Rapprochement from "./pages/Rapprochement";
import BudgetPage from "./pages/BudgetPage";
import Referentiels from "./pages/Referentiels";
import Parametres from "./pages/Parametres";

type Page = "accueil" | "compte" | "rapprochement" | "budget" | "referentiels" | "parametres" | "ecritures-recherche";
const NAV: { id: Page; label: string; icon: any }[] = [
  { id: "accueil", label: "Accueil", icon: LayoutDashboard },
  { id: "ecritures-recherche", label: "Recherche", icon: Search },
  { id: "budget", label: "Budget", icon: CalendarClock },
  { id: "rapprochement", label: "Rapprocher", icon: ListChecks },
  { id: "referentiels", label: "Référentiels", icon: BookOpen },
  { id: "parametres", label: "Paramètres", icon: Settings },
];
// Page satellite, sans entrée dans la navigation principale : on y arrive via un lien depuis une
// autre page (tableau de bord, référentiels…), y compris dans un nouvel onglet (Ctrl/Cmd+clic).
const PAGES_SATELLITES: Page[] = ["compte"];
// Pages qui conservent dans leur lien de menu le compte actuellement affiché (ex. rester sur le même
// compte en allant sur Rapprocher). Recherche ignore ce segment : il y sert de texte prérempli, pas
// d'identifiant de compte, donc un lien de menu ne doit pas lui en injecter un par erreur.
const CONSERVE_COMPTE: Page[] = ["rapprochement"];

function lireHash(): { page: Page; compte: string } {
  const [p, c] = window.location.hash.replace(/^#\/?/, "").split("/");
  const valide = NAV.some((n) => n.id === p) || PAGES_SATELLITES.includes(p as Page);
  return { page: (valide ? p : "accueil") as Page, compte: c ? decodeURIComponent(c) : "" };
}

export default function App() {
  const [logged, setLogged] = useState(pb.authStore.isValid);
  const [route, setRoute] = useState(lireHash());

  useEffect(() => {
    const h = () => setRoute(lireHash());
    window.addEventListener("hashchange", h);
    const off = pb.authStore.onChange(() => setLogged(pb.authStore.isValid));
    if (pb.authStore.isValid) pb.collection("users").authRefresh().catch(() => pb.authStore.clear());
    return () => { window.removeEventListener("hashchange", h); off(); };
  }, []);

  const go = (page: Page, compte = route.compte) => { window.location.hash = `/${page}${compte ? "/" + compte : ""}`; };

  if (!logged) return <><BarreActivite /><Login onLogged={() => setLogged(true)} /></>;

  const user: any = pb.authStore.record;
  return (
    <StoreProvider key={user?.id}>
      <div className="app">
        <BarreActivite />
        <nav className="nav">
          <div className="marque"><img src="/icon.svg" alt="" width={28} height={28} /> <span>Mon Pognon</span></div>
          {NAV.map((n, idx) => (
            // <a href="#/..."> plutôt qu'un bouton : Ctrl/Cmd+clic (ou clic molette) ouvre la page
            // dans un nouvel onglet, comme pour tout lien — un onClick + window.location.hash ne le permet pas.
            <a key={n.id} href={`#/${n.id}${route.compte && CONSERVE_COMPTE.includes(n.id) ? "/" + route.compte : ""}`}
              accessKey={String(idx + 1)} title={`${n.label} (Alt+${idx + 1})`}
              className={route.page === n.id ? "on" : ""}>
              <n.icon size={20} /><span>{n.label}</span><Touche lettre={String(idx + 1)} />
            </a>
          ))}
          <div className="nav-user">{user?.name || user?.email}</div>
        </nav>
        <main>
          {route.page === "accueil" && <Dashboard />}
          {route.page === "compte" && <ComptePage compteId={route.compte} />}
          {route.page === "ecritures-recherche" && <EcrituresRecherchePage q={route.compte} />}
          {route.page === "rapprochement" && <Rapprochement compteId={route.compte} setCompteId={(id) => go("rapprochement", id)} />}
          {route.page === "budget" && <BudgetPage />}
          {route.page === "referentiels" && <Referentiels />}
          {route.page === "parametres" && <Parametres onLogout={() => { pb.authStore.clear(); window.location.hash = ""; }} />}
        </main>
      </div>
    </StoreProvider>
  );
}
