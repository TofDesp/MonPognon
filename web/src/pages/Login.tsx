import { useState } from "react";
import { errMsg, pb } from "../pb";
import { Erreur, Field } from "../components/ui";

export default function Login({ onLogged }: { onLogged: () => void }) {
  const [inscription, setInscription] = useState(false);
  const [f, setF] = useState({ name: "", email: "", password: "", passwordConfirm: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      if (inscription) {
        if (f.password !== f.passwordConfirm) throw new Error("Les mots de passe ne correspondent pas.");
        await pb.collection("users").create({ ...f, email: f.email.trim().toLowerCase() });
      }
      await pb.collection("users").authWithPassword(f.email.trim().toLowerCase(), f.password);
      onLogged();
    } catch (e: any) {
      setErr(e?.status === 400 && !inscription ? "E-mail ou mot de passe incorrect." : errMsg(e));
    } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <form className="carte login-box" onSubmit={valider}>
        <img src="/icon.svg" alt="" width={56} height={56} />
        <h1>Mon Pognon</h1>
        <p className="muted">{inscription ? "Créer un compte" : "Connexion"}</p>
        {inscription && <Field label="Prénom / nom" full><input value={f.name} onChange={(e) => set("name", e.target.value)} required /></Field>}
        <Field label="E-mail" full><input type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} required /></Field>
        <Field label="Mot de passe" full hint={inscription ? "8 caractères minimum" : undefined}>
          <input type="password" autoComplete={inscription ? "new-password" : "current-password"} value={f.password} onChange={(e) => set("password", e.target.value)} required minLength={8} />
        </Field>
        {inscription && <Field label="Confirmation" full><input type="password" autoComplete="new-password" value={f.passwordConfirm} onChange={(e) => set("passwordConfirm", e.target.value)} required /></Field>}
        <Erreur msg={err} />
        <button className="btn primary wide" disabled={busy}>{inscription ? "Créer mon compte" : "Se connecter"}</button>
        <button type="button" className="btn ghost wide" onClick={() => { setInscription(!inscription); setErr(""); }}>
          {inscription ? "J'ai déjà un compte" : "Créer un compte"}
        </button>
      </form>
    </div>
  );
}
