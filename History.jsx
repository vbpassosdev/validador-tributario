import React, { useState } from "react";
import {
  History as Clock,
  Download,
  Trash2,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
} from "lucide-react";
import { metrics } from "./historico";
import { productStates, xmlStates, money, signed } from "./indicadores";
import { labels } from "./nfe";
import { excel } from "./produtos";
import "./history.css";

const digits = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const percent = (n) => (n == null ? "—" : digits(n) + "%");
const stamp = (e) => new Date(e.time).toLocaleString("pt-BR");
const ref = (e) => e.reference.split("-").reverse().join("/") || "—";
const keyDate = (e) => new Date(e.time).toLocaleDateString("sv-SE");
const name = (k) => (k === "batch" ? "Produtos" : "NF-e");
function Variation({ now, then }) {
  if (now == null || then == null) return <span>Sem comparação</span>;
  const change = Math.round((now - then) * 100) / 100;
  const Icon =
    change === 0 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={change > 0 ? "rise" : change < 0 ? "fall" : ""}>
      <Icon />
      {change > 0 ? "+" : ""}
      {digits(change)} p.p.
    </span>
  );
}
function Trend({ list, kind }) {
  const [selection, select] = useState(""),
    [base, setBase] = useState("");
  const index = Math.max(
    0,
    list.findIndex((e) => e.id === selection),
  );
  const item = list[index],
    older = list.slice(index + 1);
  const previous = older.find((e) => e.id === base) || older[0];
  const m = metrics(item),
    past = previous && metrics(previous);
  const start = Math.max(0, Math.min(index - 5, list.length - 12));
  const series = list.slice(start, start + 12).reverse();
  function choose(id) {
    select(id);
    setBase("");
  }
  const states = kind === "batch" ? productStates : xmlStates;
  return (
    <section className="trend">
      <div className="row">
        <h2>
          {kind === "batch"
            ? "Produtos com pendência"
            : "NF-e com divergências por item"}
        </h2>
        <em>
          {list.length} {list.length === 1 ? "execução" : "execuções"}
        </em>
      </div>
      <div className="trendNumbers">
        <div>
          <strong>{percent(m.rate)}</strong>
          <Variation now={m.rate} then={past?.rate} />
        </div>
        <div>
          <b>
            {m.problems} de {m.assessed}
          </b>
          <span>{kind === "batch" ? "verificados" : "comparados"}</span>
        </div>
        <div>
          <b>{m.pending}</b>
          <span>{kind === "batch" ? "não verificados" : "sem comparação"}</span>
        </div>
      </div>
      <div className="plot" aria-label="Taxa por execução em ordem cronológica">
        {series.map((e, i) => {
          const v = metrics(e);
          return (
            <button
              key={e.id}
              type="button"
              title={stamp(e) + " · " + percent(v.rate)}
              aria-pressed={item.id === e.id}
              onClick={() => choose(e.id)}
              aria-label={"Selecionar " + stamp(e) + " · " + percent(v.rate)}
            >
              <b>{percent(v.rate)}</b>
              <span>
                <i style={{ height: (v.rate || 0) + "%" }} />
              </span>
              <small>
                {keyDate(e).slice(5).split("-").reverse().join("/")}
              </small>
            </button>
          );
        })}
      </div>
      <p>
        Selecione uma barra para ver a execução.{" "}
        {kind === "batch"
          ? "Taxa de inconsistentes e incompletos entre os produtos verificados."
          : "Taxa de divergentes entre os itens comparados."}{" "}
        O traço indica que nenhum item pôde ser avaliado.
      </p>
      <div className="compareFields">
        <label>
          Execução analisada
          <select value={item.id} onChange={(e) => choose(e.target.value)}>
            {list.map((e) => (
              <option value={e.id} key={e.id}>
                {stamp(e)} · {metrics(e).total} itens ·{" "}
                {percent(metrics(e).rate)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Comparar com
          <select
            disabled={!older.length}
            value={previous?.id || ""}
            onChange={(e) => setBase(e.target.value)}
          >
            {!older.length && <option value="">Sem execução anterior</option>}
            {older.map((e) => (
              <option value={e.id} key={e.id}>
                {stamp(e)} · {metrics(e).total} itens ·{" "}
                {percent(metrics(e).rate)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="compareRows">
        <div>
          <b>Indicador</b>
          <b>Selecionada</b>
          <b>Anterior</b>
        </div>
        {["Referência fiscal", ...states, "Taxa", "Aplicação / base"].map(
          (label, i) => {
            function value(e) {
              if (!e) return "—";
              if (i === 0) return ref(e);
              if (i <= states.length) return e.counts[i - 1];
              if (label === "Taxa") return percent(metrics(e).rate);
              return [e.version, e.base].filter(Boolean).join(" / ") || "—";
            }
            return (
              <div key={label}>
                <span>{label}</span>
                <b>{value(item)}</b>
                <span>{value(previous)}</span>
              </div>
            );
          },
        )}
      </div>
      {kind === "batch" ? (
        <details>
          <summary>Motivos da execução selecionada</summary>
          {!item.reasons.length && <p>Sem pendências.</p>}
          {item.reasons.map(([label, n]) => (
            <p className="row" key={label}>
              {label}
              <b>{n}</b>
            </p>
          ))}
        </details>
      ) : (
        <details>
          <summary>Diferenças da execução selecionada</summary>
          {m.assessed ? (
            <div className="compareRows">
              <div>
                <b>Campo</b>
                <b>Saldo</b>
                <b>Soma absoluta</b>
              </div>
              {item.fields.map((f, i) => (
                <div key={i}>
                  <span>
                    {labels[i]} ({f.count})
                  </span>
                  <b>{signed(f.balance)}</b>
                  <span>{money(f.absolute)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p>Sem valores comparáveis.</p>
          )}
          <p>
            {item.simulated} itens simulados. {item.totals.join(" · ")}
          </p>
        </details>
      )}
      {previous && (
        <p>
          Variação em pontos percentuais. Os arquivos podem conter produtos
          diferentes.
        </p>
      )}
    </section>
  );
}
export default function History({ history }) {
  const { records, invalid, remove, unavailable } = history;
  const [example, examples] = useState(false),
    [kind, source] = useState("all"),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [limit, more] = useState(12),
    [err, fail] = useState("");
  const filtered = records.filter(
    (e) =>
      !!e.example === example &&
      (kind === "all" || e.kind === kind) &&
      (!from || keyDate(e) >= from) &&
      (!to || keyDate(e) <= to),
  );
  async function download() {
    try {
      await excel(
        [
          [
            "Empresa",
            "Origem",
            "Execução",
            "Referência fiscal",
            "Amostra",
            "Total",
            "Avaliados",
            "Com problemas",
            "Taxa",
            "Não avaliados",
            "Compatíveis ou sem diferença",
            "Inconsistentes ou divergentes",
            "Incompletos",
            "Simulados",
            "Versão",
            "Base",
          ],
          ...filtered.map((e) => {
            const m = metrics(e);
            return [
              history.company?.nome || "Local",
              name(e.kind),
              stamp(e),
              ref(e),
              e.example ? "Exemplo" : "Arquivo",
              m.total,
              m.assessed,
              m.problems,
              percent(m.rate),
              m.pending,
              ...e.counts.slice(0, 2),
              e.kind === "batch" ? e.counts[2] : "",
              e.simulated ?? "",
              e.version,
              e.base,
            ];
          }),
        ],
        "historico-validacoes",
      );
    } catch {
      fail("Falha ao gerar a planilha.");
    }
  }
  return (
    <div className="history">
      {history.company ? (
        <div className="cloudActions">
          <p>
            Resumos da empresa <b>{history.company.nome}</b> disponíveis nos
            dispositivos conectados à sua conta. Arquivos originais não são
            enviados ao banco.
          </p>
          <div className="row">
            <button
              className="link"
              disabled={history.syncing}
              onClick={history.refresh}
            >
              Atualizar histórico
            </button>
            <button
              className="link"
              disabled={history.syncing}
              onClick={history.copyLocal}
            >
              Copiar histórico local
            </button>
          </div>
          {history.notice && <p role="status">{history.notice}</p>}
        </div>
      ) : (
        <p>
          Resumos neste navegador e perfil, visíveis a quem usa o mesmo perfil.
          Os arquivos, nomes de produtos e dados cadastrais não são guardados.
          Limpar os dados do site apaga o histórico.
        </p>
      )}
      {invalid > 0 && (
        <p role="alert">
          {invalid} registros locais inválidos foram ignorados.
        </p>
      )}
      {unavailable && (
        <p role="alert">Armazenamento local indisponível neste navegador.</p>
      )}
      <section className="historyFilters">
        <div className="row">
          <h2>
            <Clock />
            Histórico de validações
          </h2>
          <button
            className="link"
            disabled={!filtered.length}
            onClick={download}
          >
            <Download />
            Exportar histórico
          </button>
        </div>
        <div className="compareFields">
          <label>
            Origem
            <select
              aria-label="Origem"
              value={kind}
              onChange={(e) => source(e.target.value)}
            >
              <option value="all">Produtos e NF-e</option>
              <option value="batch">Produtos em lote</option>
              <option value="xml">Auditoria de NF-e</option>
            </select>
          </label>
          <label>
            Dados
            <select
              value={example ? "demo" : "real"}
              onChange={(e) => examples(e.target.value === "demo")}
            >
              <option value="real">Arquivos importados</option>
              <option value="demo">Exemplos</option>
            </select>
          </label>
          <label>
            Data inicial
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Data final
            <input
              type="date"
              min={from}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        {err && <p role="alert">{err}</p>}
        {!filtered.length && (
          <p>
            {from && to && from > to
              ? "A data inicial deve ser anterior ou igual à final."
              : !records.length
                ? "Nenhuma execução salva. Valide uma planilha ou compare uma NF-e para começar."
                : "Nenhuma execução neste filtro."}
          </p>
        )}
        {!example && records.some((e) => e.example) && (
          <button className="link" onClick={() => examples(true)}>
            Ver histórico de exemplos
          </button>
        )}
      </section>
      <div className="panels">
        {["batch", "xml"].map((k) => {
          const list = filtered.filter((e) => e.kind === k);
          return list.length ? (
            <Trend key={k + example} kind={k} list={list} />
          ) : null;
        })}
      </div>
      {!!filtered.length && (
        <section>
          <div className="row">
            <h2>Execuções ({filtered.length})</h2>
            <button className="danger" onClick={() => remove(filtered)}>
              Excluir resultados filtrados
            </button>
          </div>
          {filtered.slice(0, limit).map((e) => (
            <div className="run" key={e.id}>
              <div>
                <b>{name(e.kind)}</b>
                <p>{stamp(e)}</p>
              </div>
              <span>{metrics(e).total} itens</span>
              <b>{percent(metrics(e).rate)}</b>
              <span>Ref. {ref(e)}</span>
              <button
                className="danger"
                aria-label={"Excluir " + name(e.kind) + " " + stamp(e)}
                onClick={() => remove([e])}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {filtered.length > limit && (
            <button className="link" onClick={() => more(limit + 12)}>
              Mostrar mais
            </button>
          )}
        </section>
      )}
    </div>
  );
}
