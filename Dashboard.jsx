import React, { useState, useEffect, useMemo } from "react";
import History from "./History";
import {
  FileSpreadsheet,
  FileCheck2,
  ArrowUpRight,
  Download,
  Play,
  Search,
  ChartNoAxesColumn,
} from "lucide-react";
import { sample, prepare, guess, checkBatch, excel } from "./produtos";
import { parseNfe, compare, labels } from "./nfe";
import xml from "./exemplo-nfe.xml?raw";
import {
  productStates,
  xmlStates,
  productSummary,
  xmlSummary,
  signed,
  money,
} from "./indicadores";
import "./dashboard.css";

const palette = ["#008578", "#ce474d", "#e3a029", "#8293aa"];
const pct = (v, n) =>
  n
    ? (v / n).toLocaleString("pt-BR", {
        style: "percent",
        maximumFractionDigits: 1,
      })
    : "—";
function Distribution({ counts, names }) {
  const total = counts.reduce((a, b) => a + b, 0);
  let start = 0;
  const stops = counts.map((v, i) => {
    const end = start + (v / total) * 100;
    const segment = palette[i] + " " + start + "% " + end + "%";
    start = end;
    return segment;
  });
  return (
    <div className="distribution">
      <div
        className="ring"
        style={{ background: "conic-gradient(" + stops.join(",") + ")" }}
      >
        <div>
          <b>{pct(counts[0], total)}</b>
          <span>{names[0]}</span>
        </div>
      </div>
      <div className="legend">
        {counts.map((n, i) => (
          <div key={i}>
            <i style={{ background: palette[i] }} />
            {names[i]}
            <b>{n}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
function Bars({ list, total }) {
  return list.map(([label, n]) => (
    <div className="barline" key={label}>
      <div>
        <span>{label}</span>
        <b>{n}</b>
      </div>
      <div className="track">
        <i style={{ width: (100 * n) / total + "%" }} />
      </div>
    </div>
  ));
}
function Issues({ issues }) {
  const [status, choose] = useState(""),
    [q, search] = useState(""),
    [page, go] = useState(0),
    [err, fail] = useState("");
  const filtered = issues.filter(
    (r) =>
      (!status || r.status === status) &&
      Object.values(r).join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  );
  const limit = 15;
  async function exportRows() {
    try {
      await excel(
        [
          ["Origem", "Referência", "Produto", "Situação", "Detalhe"],
          ...filtered.map((r) => [
            r.source,
            r.ref,
            r.name || "",
            r.status,
            r.detail,
          ]),
        ],
        "pendencias-fiscais",
      );
    } catch {
      fail("Não foi possível exportar a planilha.");
    }
  }
  return (
    <section className="issues">
      <div className="row">
        <h2>
          Pendências <em>{filtered.length}</em>
        </h2>
        <button
          className="link"
          disabled={!filtered.length}
          onClick={exportRows}
        >
          <Download />
          Exportar seleção
        </button>
      </div>
      {issues.length > 0 && (
        <div className="searches">
          <label>
            <Search />
            <input
              aria-label="Buscar pendências"
              placeholder="Buscar produto, linha ou motivo"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
          </label>
          <select
            aria-label="Situação"
            value={status}
            onChange={(e) => {
              choose(e.target.value);
              go(0);
            }}
          >
            <option value="">Todas as situações</option>
            {[...new Set(issues.map((r) => r.status))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      )}
      {err && <p role="alert">{err}</p>}
      {!filtered.length && (
        <p>
          {issues.length
            ? "Nenhuma pendência com esses filtros."
            : "Nenhuma pendência encontrada nos resultados exibidos."}
        </p>
      )}
      {filtered.slice(page * limit, (page + 1) * limit).map((r, i) => (
        <div className="issue" key={i}>
          <div>
            <b>
              {r.source} · {r.ref}
            </b>
            <p>{r.name}</p>
          </div>
          <span className="pill warn">{r.status}</span>
          <span>{r.detail}</span>
        </div>
      ))}
      {filtered.length > limit && (
        <div className="row">
          <button disabled={!page} onClick={() => go(page - 1)}>
            Anterior
          </button>
          {page + 1} / {Math.ceil(filtered.length / limit)}
          <button
            disabled={(page + 1) * limit >= filtered.length}
            onClick={() => go(page + 1)}
          >
            Próxima
          </button>
        </div>
      )}
    </section>
  );
}
function sourceText(result) {
  if (!result) return "Aguardando resultado";
  return (
    (result.example ? "Exemplo · " : "") +
    (result.date?.slice(0, 10).split("-").reverse().join("/") || "Sem data")
  );
}
export default function Dashboard({
  batch,
  audit,
  request,
  navigate,
  history,
  past,
  showPast,
}) {
  const [example, setExample] = useState(null),
    [loading, setLoading] = useState(false),
    [error, fail] = useState(""),
    [scope, setScope] = useState("Tudo");
  const abort = React.useRef(null);
  useEffect(() => () => abort.current?.abort(), []);
  async function demo() {
    setLoading(true);
    fail("");
    try {
      const note = parseNfe(xml),
        date = note.date.slice(0, 10);
      abort.current = new AbortController();
      const [products, output] = await Promise.all([
        checkBatch(
          prepare(sample, guess(sample[0]), false),
          date,
          abort.current.signal,
          () => {},
        ),
        request("/calculadora/observabilidade/regime-geral", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: crypto.randomUUID().replaceAll("-", ""),
            versao: "0.0.1",
            dhFatoGerador: note.date,
            municipio: +note.city,
            uf: note.uf,
            tpDoc: 55,
            itens: note.rows.map((r) => r.input),
          }),
        }),
      ]);
      setExample({
        batch: { rows: products, date, example: true },
        audit: {
          rows: compare(note.rows, output),
          declared: note.declared,
          date,
          example: true,
        },
      });
    } catch {
      fail("Não foi possível consultar a calculadora. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }
  const b = example?.batch || batch,
    a = example?.audit || audit;
  const prod = useMemo(() => b && productSummary(b.rows), [b]);
  const note = useMemo(() => a && xmlSummary(a.rows, a.declared, labels), [a]);
  const showB = scope !== "NF-e",
    showA = scope !== "Produtos";
  const issues = [
    ...(showB && prod ? prod.issues : []),
    ...(showA && note ? note.issues : []),
  ];
  return (
    <div className="dash">
      <div className="title">
        <h1>Dashboard de inconsistências</h1>
        <div className="switch">
          <button aria-pressed={!past} onClick={() => showPast(false)}>
            Visão atual
          </button>
          <button aria-pressed={past} onClick={() => showPast(true)}>
            Histórico
          </button>
        </div>
      </div>
      {past ? (
        <History history={history} />
      ) : (
        <>
          <div className="row historyLine">
            <p>
              Último lote e última NF-e desta aba.{" "}
              {history.company
                ? "Os resumos ficam no histórico da empresa ativa."
                : "O histórico mantém apenas resumos neste navegador."}
            </p>
            {(b || a) && (
              <div className="switch">
                {["Tudo", "Produtos", "NF-e"].map((s) => (
                  <button
                    key={s}
                    aria-pressed={scope === s}
                    onClick={() => setScope(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
          {example && (
            <div className="example">
              <b>Demonstração com dados fictícios</b>
              <button
                onClick={() => {
                  setExample(null);
                  setScope("Tudo");
                }}
              >
                Sair da demonstração
              </button>
            </div>
          )}
          {!b && !a && (
            <section className="intro">
              <ChartNoAxesColumn />
              <h2>Comece com uma validação</h2>
              <p>
                Importe um arquivo abaixo ou explore o painel com os dois
                exemplos do projeto.
              </p>
              <button className="primary" disabled={loading} onClick={demo}>
                <Play />
                {loading ? "Consultando a calculadora…" : "Ver demonstração"}
              </button>
              {error && <p role="alert">{error}</p>}
            </section>
          )}
          <div className="panels">
            {showB && (
              <section>
                <div className="row">
                  <h2>
                    <FileSpreadsheet />
                    Produtos em lote
                  </h2>
                  <button className="link" onClick={() => navigate(4)}>
                    {batch ? "Ver lote" : "Importar"}
                    <ArrowUpRight />
                  </button>
                </div>
                <p>
                  {sourceText(b)}
                  {b && " · " + b.rows.length + " produtos"}
                </p>
                {!prod ? (
                  <p>
                    Valide um Excel ou CSV para identificar problemas de NCM,
                    CST e cClassTrib.
                  </p>
                ) : (
                  <>
                    <Distribution counts={prod.counts} names={productStates} />
                    <h3>Motivos das pendências</h3>
                    {!prod.reasons.length ? (
                      <p>Todos os produtos são compatíveis.</p>
                    ) : (
                      <>
                        <Bars
                          list={prod.reasons.slice(0, 6)}
                          total={b.rows.length}
                        />
                        <p>
                          Até seis motivos mais frequentes. Um produto pode ter
                          mais de um motivo.
                        </p>
                      </>
                    )}
                  </>
                )}
              </section>
            )}
            {showA && (
              <section>
                <div className="row">
                  <h2>
                    <FileCheck2 />
                    Auditoria de NF-e
                  </h2>
                  <button className="link" onClick={() => navigate(3)}>
                    {audit ? "Ver nota" : "Importar"}
                    <ArrowUpRight />
                  </button>
                </div>
                <p>
                  {sourceText(a)}
                  {a && " · " + a.rows.length + " itens"}
                </p>
                {!note ? (
                  <p>
                    Compare um XML de NF-e com a calculadora para conferir a
                    base, o IBS e a CBS.
                  </p>
                ) : (
                  <>
                    <Distribution counts={note.counts} names={xmlStates} />
                    <h3>Itens com diferença por campo</h3>
                    {note.compared ? (
                      <>
                        <Bars
                          list={note.stats.map((s) => [s.label, s.count])}
                          total={note.compared}
                        />
                        <p>
                          Somente os {note.compared} itens comparados. Um item
                          pode divergir em vários campos.
                        </p>
                      </>
                    ) : (
                      <p>Sem itens comparáveis.</p>
                    )}
                    {note.simulated > 0 && (
                      <p className="warn">
                        {note.simulated} item(ns) com cálculo simulado.
                      </p>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
          {showA && note?.compared > 0 && (
            <section>
              <h2>Diferenças em reais</h2>
              <p>
                Saldo = ERP menos calculadora. A soma absoluta mantém as
                diferenças de sinais opostos. O IBS total já inclui as parcelas
                estadual e municipal.
              </p>
              <div className="ledger">
                <div>
                  <b>Campo</b>
                  <b>ERP</b>
                  <b>Calculadora</b>
                  <b>Saldo</b>
                  <b>Soma absoluta</b>
                </div>
                {note.stats.map((s) => (
                  <div key={s.label} className={s.count ? "flagged" : ""}>
                    <b>{s.label}</b>
                    {[
                      money(s.erp),
                      money(s.rtc),
                      signed(s.erp - s.rtc),
                      money(s.absolute),
                    ].map((v, i) => (
                      <span
                        key={i}
                        data-label={
                          ["ERP", "Calculadora", "Saldo", "Soma absoluta"][i]
                        }
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )}
          {((showA && a) || (showB && b)) && (
            <Issues
              key={scope + Boolean(example) + Boolean(a) + Boolean(b)}
              issues={issues}
            />
          )}
        </>
      )}
    </div>
  );
}
