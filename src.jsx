import React, { useState as state, useEffect as effect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers3,
  Calculator,
  BookOpen,
  Braces,
  ArrowUpRight,
  Plus,
  Trash2,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ClipboardList,
  Boxes,
  Download,
  FileCode2,
  Database,
  FileCheck2,
  LayoutDashboard,
} from "lucide-react";
import Explorer from "./Explorer";
import Audit from "./Audit";
import { Analytics } from "@vercel/analytics/react";
import Batch from "./Batch";
import Dashboard from "./Dashboard";
import { useHistory } from "./useHistory";
import Account from "./Account";
import "./style.css";

const pages = [
  ["Simulação", Calculator],
  ["Classificação fiscal", BookOpen],
  ["Explorador da API", Braces],
  ["Conferência de NF-e", FileCheck2],
  ["Produtos em lote", Layers3],
  ["Dashboard", LayoutDashboard],
];
const paths = [
  "/",
  "/classificacao",
  "/api-explorer",
  "/nfe",
  "/produtos",
  "/dashboard",
];
const money = (n) =>
  Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const product = {
  ncm: "24021000",
  cst: "000",
  cClassTrib: "000001",
  quantidade: "1",
  unidade: "VN",
  baseCalculo: "200.00",
};
const nominalFields = [
  ["cbs", "CBS nominal (%)"],
  ["ibsEstadual", "IBS estadual nominal (%)"],
  ["ibsMunicipal", "IBS municipal nominal (%)"],
];
const needsNominalRates = (date) => Number(date.slice(0, 4)) >= 2027;
const isCalculated = (row) =>
  row?.estadoItem === "CALCULADO" || row?.estadoItem === "CALCULO_SIMULADO";
const initial = {
  date: "2026-01-01",
  uf: "RS",
  city: "4314902",
  items: [product, { ...product, baseCalculo: "100.00" }],
};
export const pretty = (x) => JSON.stringify(x, null, 2);
export async function request(path, opts = {}) {
  const res = await fetch("/api" + path, {
    ...opts,
    signal: AbortSignal.timeout(60000),
  });
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {}
  if (!res.ok)
    throw Error(
      "HTTP " +
        res.status +
        " " +
        (pretty(data) || "Verifique o Docker na porta 18080"),
    );
  return data;
}
export function Json({ value }) {
  return (
    <div>
      <a
        className="link"
        download="teste-rtc.json"
        href={
          "data:application/json;charset=utf-8," +
          encodeURIComponent(pretty(value))
        }
      >
        <Download />
        Salvar JSON
      </a>
      <pre>{pretty(value)}</pre>
    </div>
  );
}
function App({ company, control }) {
  const history = useHistory(company);
  const [past, togglePast] = state(window.location.hash === "#historico");
  function showPast(value) {
    togglePast(value);
    window.history.replaceState(null, "", value ? "#historico" : "#dashboard");
    window.scrollTo(0, 0);
  }
  const [batch, setBatch] = state(null),
    [audit, setAudit] = state(null);
  function navigate(i) {
    togglePast(false);
    nav(i);
    if (i === 0) start(true);
    window.history.replaceState(
      null,
      "",
      i ? "#" + paths[i].slice(1) : window.location.pathname,
    );
    window.scrollTo(0, 0);
  }
  const [page, nav] = state(() =>
      window.location.hash === "#historico"
        ? 5
        : Math.max(0, paths.indexOf("/" + window.location.hash.slice(1))),
    ),
    [started, start] = state(page === 0),
    [version, setV] = state(null),
    [spec, setSpec] = state(null);
  effect(() => {
    function load() {
      request("/calculadora/dados-abertos/versao")
        .then(setV)
        .catch(() => setV(false));
      request("/api-docs")
        .then(setSpec)
        .catch(() => setSpec(false));
    }
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, []);
  return (
    <>
      {import.meta.env.PROD && (
        <Analytics
          route={past ? "/historico" : paths[page]}
          path={past ? "/historico" : paths[page]}
        />
      )}
      <aside>
        <div className="brand">
          <i>
            <Layers3 />
          </i>
          <b>
            Validador
            <br />
            Tributário
          </b>
        </div>
        <small>FERRAMENTAS</small>
        <nav>
          {pages.map(([name, Icon], i) => (
            <button
              key={i}
              aria-current={page === i ? "page" : undefined}
              aria-label={name}
              className={page === i ? "on" : ""}
              onClick={() => navigate(i)}
            >
              <Icon />
              <span className="wide">{name}</span>
              <span className="compact">
                {["Simulação", "CST", "API", "NF-e", "Lote", "Painel"][i]}
              </span>
            </button>
          ))}
        </nav>
        <footer>
          <Database /> Regime regular
          <br />
          {version && "Base " + version.versaoDb}
        </footer>
      </aside>
      <main>
        <header>
          <span>
            Validador Tributário <ChevronRight /> <b>{pages[page][0]}</b>
          </span>
          <div className="row">
            <span className={"pill " + (version ? "" : "warn")}>
              {version
                ? "●  API conectada"
                : version === false
                  ? "API indisponível"
                  : "Conectando…"}
            </span>
            <a href="/api/swagger-ui.html" target="_blank">
              Swagger <ArrowUpRight />
            </a>
            {control}
          </div>
        </header>
        <article>
          {company && (
            <div className="row cloudInfo">
              <b>{company.nome}</b>
              <span>
                {history.syncing
                  ? "Sincronizando…"
                  : history.error
                    ? "Sincronização pendente"
                    : "Histórico na nuvem"}
              </span>
            </div>
          )}
          {history.error && (
            <p role="alert" className="warn">
              {history.error}
            </p>
          )}
          <div hidden={page !== 0}>{started && <Simulation />}</div>
          <div hidden={page !== 3}>
            <Audit
              request={request}
              onResult={(v) => {
                setAudit(v);
                history.record("xml", v, version);
              }}
              dashboard={() => navigate(5)}
            />
          </div>
          <div hidden={page !== 4}>
            <Batch
              onResult={(v) => {
                setBatch(v);
                history.record("batch", v, version);
              }}
              dashboard={() => navigate(5)}
            />
          </div>
          {page === 5 && (
            <Dashboard
              history={history}
              past={past}
              showPast={showPast}
              batch={batch}
              audit={audit}
              navigate={navigate}
              request={request}
            />
          )}
          {(page === 1 || page === 2) && (
            <Explorer key={page} simple={page === 1} spec={spec} />
          )}
        </article>
      </main>
    </>
  );
}
function Simulation() {
  const jump = React.useRef(null);
  const results = React.useRef(null);
  effect(() => {
    if (!jump.current) return;
    const target =
      jump.current === "results"
        ? results.current
        : document.querySelector(".scroll tbody tr:last-child");
    if (target && window.matchMedia("(max-width: 800px)").matches) {
      target.scrollIntoView({ block: "start" });
    }
    if (target) jump.current = null;
  });
  const [form, set] = state(initial),
    [result, save] = state(null),
    [busy, wait] = state(false),
    [err, fail] = state("");
  function change(p) {
    set((f) => ({ ...f, ...p }));
    save(null);
    fail("");
  }
  function update(i, k, v) {
    change({
      items: form.items.map((x, j) => (j === i ? { ...x, [k]: v } : x)),
    });
  }
  const nominalRequired = needsNominalRates(form.date);
  async function calculate(e, f = form) {
    e?.preventDefault();
    jump.current = e ? "results" : null;
    wait(true);
    fail("");
    save(null);
    try {
      const sendRates = needsNominalRates(f.date);
      const input = {
        id: crypto.randomUUID().replaceAll("-", ""),
        versao: "0.0.1",
        dhFatoGerador: f.date + "T12:00:00-03:00",
        uf: f.uf,
        municipio: +f.city,
        itens: f.items.map(({ aliquotasNominais, ...x }, i) => {
          const item = {
            ...x,
            numero: i + 1,
            quantidade: +x.quantidade,
            baseCalculo: +x.baseCalculo,
          };
          if (sendRates) {
            item.aliquotasNominais = Object.fromEntries(
              nominalFields.map(([key, label]) => {
                const value = aliquotasNominais?.[key];
                const rate = Number(value);
                if (
                  value == null ||
                  String(value).trim() === "" ||
                  !Number.isFinite(rate) ||
                  rate < 0 ||
                  rate > 100
                ) {
                  throw Error(`Item ${i + 1}: informe ${label} entre 0 e 100.`);
                }
                return [key, rate];
              }),
            );
          }
          return item;
        }),
      };
      const output = await request(
        "/calculadora/observabilidade/regime-geral",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        },
      );
      if (!Array.isArray(output.objetos)) throw Error(pretty(output));
      save({ input, output });
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  effect(() => {
    calculate(null, initial);
  }, []);
  const rows = result?.output.objetos || [];
  const rowsByItem = new Map(rows.map((row) => [Number(row.nObj), row]));
  const itemResults = form.items.map((_, i) => rowsByItem.get(i + 1));
  const good = itemResults.filter(isCalculated).length;
  const bad = itemResults.length - good;
  const simulated = itemResults.some(
    (row) => row?.estadoItem === "CALCULO_SIMULADO",
  );
  const summary = bad
    ? `${bad} pendência(s) • ${good === 0 ? "Nenhum item calculado" : "Total parcial"}`
    : simulated
      ? "Simulação completa"
      : "Todos os itens calculados";
  const total = result?.output.total?.tribCalc?.IBSCBSTot;
  const cbs = Number(total?.gCBS?.vCBS || 0),
    ibs = Number(total?.gIBS?.vIBS || 0);
  return (
    <form onSubmit={calculate}>
      <div className="title">
        <div>
          <h1>Simulação de cálculo</h1>
          <p>Confira o IBS e a CBS de cada item da operação.</p>
        </div>
        <button
          disabled={busy}
          type="button"
          onClick={() => {
            change(initial);
            calculate(null, initial);
          }}
        >
          <RotateCcw />
          Restaurar exemplo
        </button>
      </div>
      <fieldset disabled={busy}>
        <section>
          <h2>
            <ClipboardList />
            Dados da operação
          </h2>
          <div className="fields">
            {[
              ["date", "Data do fato gerador", "date"],
              ["uf", "UF"],
              ["city", "Município (IBGE)"],
            ].map(([k, n, t]) => (
              <label key={k}>
                {n}
                <input
                  required
                  type={t || "text"}
                  inputMode={k === "city" ? "numeric" : undefined}
                  maxLength={k === "uf" ? 2 : k === "city" ? 7 : undefined}
                  pattern={
                    k === "uf"
                      ? "[A-Z]{2}"
                      : k === "city"
                        ? "[0-9]{7}"
                        : undefined
                  }
                  value={form[k]}
                  onChange={(e) =>
                    change({ [k]: e.target.value.toUpperCase() })
                  }
                />
              </label>
            ))}
          </div>
        </section>
        <section>
          <div className="row">
            <h2>
              <Boxes />
              Itens <em>{form.items.length}</em>
            </h2>
            <button
              type="button"
              className="link"
              onClick={() => {
                jump.current = "item";
                change({
                  items: [
                    ...form.items,
                    { ...product, ncm: "", baseCalculo: "" },
                  ],
                });
              }}
            >
              <Plus />
              Adicionar item
            </button>
          </div>
          {nominalRequired && (
            <p>
              A partir de 2027, informe as alíquotas nominais de cada item em
              percentual (ex.: 0,05 para 0,05%). O resultado é uma simulação.
            </p>
          )}
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "#",
                    "NCM",
                    "CST",
                    "cClassTrib",
                    "Qtd.",
                    "Un.",
                    "Base (R$)",
                    ...(nominalRequired
                      ? nominalFields.map(([, label]) => label)
                      : []),
                    "",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {form.items.map((x, i) => (
                  <tr key={i}>
                    <td>
                      <span className="compact">Item </span>
                      {i + 1}
                    </td>
                    {Object.keys(product).map((k, j) => (
                      <td key={k}>
                        <label className="compact" htmlFor={k + i}>
                          {
                            [
                              "NCM",
                              "CST",
                              "cClassTrib",
                              "Quantidade",
                              "Unidade",
                              "Base (R$)",
                            ][j]
                          }
                        </label>
                        <input
                          id={k + i}
                          inputMode={
                            j < 3 ? "numeric" : j === 4 ? "text" : "decimal"
                          }
                          maxLength={[8, 3, 6][j]}
                          aria-label={k + " " + (i + 1)}
                          required
                          value={x[k]}
                          pattern={["[0-9]{8}", "[0-9]{3}", "[0-9]{6}"][j]}
                          type={j === 3 || j === 5 ? "number" : "text"}
                          min={j === 3 ? "0.0001" : "0"}
                          step={j === 5 ? "0.01" : "any"}
                          onChange={(e) => update(i, k, e.target.value)}
                        />
                      </td>
                    ))}
                    {nominalRequired &&
                      nominalFields.map(([key, label]) => (
                        <td key={key}>
                          <label className="compact" htmlFor={key + i}>
                            {label}
                          </label>
                          <input
                            id={key + i}
                            aria-label={label + " — item " + (i + 1)}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="100"
                            step="any"
                            required
                            value={x.aliquotasNominais?.[key] ?? ""}
                            onChange={(e) =>
                              update(i, "aliquotasNominais", {
                                ...x.aliquotasNominais,
                                [key]: e.target.value,
                              })
                            }
                          />
                        </td>
                      ))}
                    <td>
                      <button
                        type="button"
                        title="Excluir item"
                        aria-label={"Excluir item " + (i + 1)}
                        disabled={form.items.length === 1}
                        onClick={() =>
                          change({
                            items: form.items.filter((_, j) => j !== i),
                          })
                        }
                      >
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <span>
              Base informada{" "}
              <strong>
                {money(
                  form.items.reduce((s, x) => s + Number(x.baseCalculo), 0),
                )}
              </strong>
            </span>
            <button className="primary">
              <Play />
              {busy ? "Calculando…" : "Validar e calcular"}
            </button>
          </div>
        </section>
      </fieldset>
      {err && (
        <pre ref={results} role="alert" className="error">
          {err}
        </pre>
      )}
      {result && (
        <>
          <div className="row heading" ref={results} role="status">
            <h2>
              {nominalRequired || simulated
                ? "Resultado da simulação"
                : "Resultado da validação"}
            </h2>
            <span className={"pill " + (bad ? "warn" : "")}>
              {bad ? <AlertCircle /> : <CheckCircle2 />}
              {summary}
            </span>
          </div>
          <div className="cards">
            {[
              ["IBS + CBS", ibs + cbs],
              ["CBS federal", cbs],
              ["IBS estadual", total?.gIBS?.gIBSUF?.vIBSUF],
              ["IBS municipal", total?.gIBS?.gIBSMun?.vIBSMun],
            ].map(([k, v]) => (
              <div key={k}>
                {k}
                <b>{total ? money(v || 0) : "—"}</b>
              </div>
            ))}
          </div>
          <section>
            {form.items.map((x, i) => {
              const r = itemResults[i],
                g = r?.tribCalc?.IBSCBS?.gIBSCBS,
                ok = isCalculated(r);
              return (
                <details key={i} open={!ok}>
                  <summary>
                    <b>
                      Item {i + 1} · {x.ncm}
                    </b>
                    {ok ? (
                      <span>
                        {r.estadoItem === "CALCULO_SIMULADO" && "Simulado · "}
                        CBS {money(g?.gCBS?.vCBS || 0)}　 IBS{" "}
                        {money(g?.vIBS || 0)}
                      </span>
                    ) : (
                      <strong>{r?.estadoItem || "Sem retorno"}</strong>
                    )}
                  </summary>
                  <pre>
                    {pretty(
                      ok ? r.tribCalc?.IBSCBS?.memoriaCalculo || r : r || x,
                    )}
                  </pre>
                </details>
              );
            })}
            <details>
              <summary>
                <FileCode2 />
                Requisição e resposta da API
              </summary>
              <Json value={result} />
            </details>
          </section>
        </>
      )}
    </form>
  );
}
createRoot(document.getElementById("root")).render(
  <Account>
    {(company, control) => (
      <App key={company?.id || "guest"} company={company} control={control} />
    )}
  </Account>,
);
