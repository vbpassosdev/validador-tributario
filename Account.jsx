import React, { useState, useEffect } from "react";
import {
  Building2,
  LogIn,
  LogOut,
  Mail,
  UserRound,
  Plus,
  X,
} from "lucide-react";
import { db, listCompanies, createCompany } from "./cloud";
import "./account.css";

function Login({ close }) {
  const [email, mail] = useState(""),
    [password, pass] = useState(""),
    [mode, choose] = useState("login"),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  async function submit(e) {
    e.preventDefault();
    wait(true);
    say("");
    try {
      const redirect = location.origin + "/";
      const input = { email: email.trim(), password };
      const { error } =
        mode === "signup"
          ? await db.auth.signUp({
              ...input,
              options: { emailRedirectTo: redirect },
            })
          : mode === "link"
            ? await db.auth.signInWithOtp({
                email: input.email,
                options: { emailRedirectTo: redirect, shouldCreateUser: false },
              })
            : await db.auth.signInWithPassword(input);
      if (error) throw error;
      if (mode !== "login")
        say(
          "Confira seu e-mail e abra o link neste navegador. Se a conta já existe, use Entrar.",
        );
    } catch (e) {
      say(
        e.status === 429
          ? "Limite temporário de tentativas. Aguarde e tente novamente."
          : e.code === "email_not_confirmed"
            ? "Confirme o e-mail antes de entrar."
            : mode === "login"
              ? "Não foi possível entrar. Confira e-mail e senha."
              : "Não foi possível concluir. Confira o e-mail e tente novamente.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <div className="row">
        <h2>
          <UserRound />
          {mode === "signup"
            ? "Criar conta"
            : mode === "link"
              ? "Acesso por e-mail"
              : "Entrar na conta"}
        </h2>
        <button type="button" aria-label="Fechar" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        Use a mesma conta em outros dispositivos para consultar o histórico de
        cada empresa.
      </p>
      <fieldset disabled={busy}>
        <label>
          E-mail
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => mail(e.target.value)}
          />
        </label>
        {mode !== "link" && (
          <label>
            Senha
            <input
              required
              minLength={mode === "signup" ? 8 : 1}
              placeholder={mode === "signup" ? "Pelo menos 8 caracteres" : ""}
              type="password"
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => pass(e.target.value)}
            />
          </label>
        )}
        <button className="primary">
          {mode === "signup"
            ? "Cadastrar"
            : mode === "link"
              ? "Enviar link"
              : "Acessar"}
        </button>
        {message && <p role="status">{message}</p>}
        <div className="row">
          {Object.entries({
            login: "Entrar com senha",
            signup: "Criar conta",
            link: "Entrar por e-mail",
          }).map(
            ([k, v]) =>
              mode !== k && (
                <button
                  className="link"
                  type="button"
                  key={k}
                  onClick={() => {
                    choose(k);
                    say("");
                    pass("");
                  }}
                >
                  {v}
                </button>
              ),
          )}
        </div>
      </fieldset>
    </form>
  );
}

function Companies({
  user,
  choose,
  companies,
  reload,
  loading,
  warning,
  active,
  close,
}) {
  const [name, setName] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  async function add(e) {
    e.preventDefault();
    wait(true);
    say("");
    try {
      const c = await createCompany(name);
      setName("");
      await reload(c.id);
    } catch (e) {
      say(
        e.code === "23505"
          ? "Já existe uma empresa com esse nome nesta conta."
          : "Não foi possível criar a empresa. Verifique a conexão.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="row">
        <h2>
          <Building2 />
          Minhas empresas
        </h2>
        {active && (
          <button aria-label="Fechar" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <p>{user.email}</p>
      {warning ? (
        <button className="link" onClick={() => reload()}>
          Falha ao consultar empresas. Tentar novamente
        </button>
      ) : loading ? (
        <p>Carregando empresas…</p>
      ) : (
        <>
          {companies.length ? (
            <label>
              Empresa ativa
              <select
                value={active?.id || ""}
                onChange={(e) => choose(e.target.value)}
              >
                {companies.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>
              Cadastre a primeira empresa para iniciar o histórico sincronizado.
            </p>
          )}
          <form onSubmit={add}>
            <label>
              Nova empresa
              <input
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome da empresa"
              />
            </label>
            <button className="primary" disabled={busy || !name.trim()}>
              <Plus />
              Cadastrar empresa
            </button>
          </form>
          <p>
            Trocar de empresa ou sair encerra a visualização dos arquivos
            abertos. Só os resumos ficam na nuvem.
          </p>
        </>
      )}
      {message && <p role="alert">{message}</p>}
      <button
        className="link"
        onClick={async () => {
          const { error } = await db.auth.signOut({ scope: "local" });
          if (error) say("Falha ao encerrar a sessão. Tente novamente.");
        }}
      >
        <LogOut />
        Sair neste dispositivo
      </button>
    </>
  );
}
function Workspace({ user, children }) {
  const [companies, setCompanies] = useState([]),
    [selected, select] = useState(null),
    [busy, wait] = useState(!!user),
    [warning, warn] = useState(false),
    [open, toggle] = useState(false);
  const storageKey = "rtc.active." + user?.id;
  const active = companies.find((c) => c.id === selected);
  function choose(id) {
    select(id);
    toggle(false);
    try {
      localStorage.setItem(storageKey, id);
    } catch {}
  }
  async function reload(preferred) {
    wait(true);
    warn(false);
    try {
      const data = await listCompanies();
      let last = preferred;
      if (!last)
        try {
          last = localStorage.getItem(storageKey);
        } catch {}
      setCompanies(data);
      choose(data.find((c) => c.id === last)?.id || data[0]?.id);
    } catch {
      warn(true);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (user) reload();
  }, []);
  const close = () => toggle(false);
  const control = db && (
    <button
      className="accountButton"
      onClick={() => toggle(true)}
      title={active?.nome || "Entrar"}
    >
      {active ? <Building2 /> : <LogIn />}
      <span>{active?.nome || "Entrar"}</span>
    </button>
  );
  return (
    <>
      {(!user || active) && children(active, control)}
      {(open || (user && !active)) && (
        <Dialog close={!user || active ? close : null}>
          {user ? (
            <Companies
              user={user}
              companies={companies}
              active={active}
              loading={busy}
              warning={warning}
              reload={reload}
              choose={choose}
              close={close}
            />
          ) : (
            <Login close={close} />
          )}
        </Dialog>
      )}
    </>
  );
}
function Dialog({ close, children }) {
  const ref = React.useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="account"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
    >
      {children}
    </dialog>
  );
}
export default function Account({ children }) {
  const [user, set] = useState(db ? undefined : null);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, session) =>
      set(session?.user || null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  if (user === undefined) return <p>Verificando sessão…</p>;
  return (
    <Workspace key={user?.id || "guest"} user={user}>
      {children}
    </Workspace>
  );
}
