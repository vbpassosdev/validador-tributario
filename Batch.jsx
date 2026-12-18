import React, { useMemo, useState, useRef, useEffect } from "react";
import { FileSpreadsheet, Play, Download, RotateCcw } from "lucide-react";
import {
  fields,
  guess,
  importFile,
  sample,
  prepare,
  checkBatch,
  excel,
} from "./produtos";
import "./batch.css";

export default function Batch({ onResult, dashboard }) {
  const [book, store] = useState([]),
    [sheet, choose] = useState(0),
    [mapping, map] = useState([]),
    [pad, padding] = useState(false);
  const [date, setDate] = useState(
    new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }),
  );
  const [loading, busy] = useState(false),
    [message, say] = useState(""),
    [error, fail] = useState(""),
    [output, save] = useState(null);
  const [filter, select] = useState("Todos"),
    [page, go] = useState(0);
  const active = useRef();
  useEffect(() => () => active.current?.abort(), []);
  const data = book[sheet]?.data || [],
    headers = data[0] || [];
  const rows = useMemo(() => prepare(data, mapping, pad), [data, mapping, pad]);
  const used = mapping.filter((i) => i >= 0);
  const problem = !headers.length
    ? "A primeira linha deve conter os cabeçalhos."
    : !rows.length
      ? "Não há produtos nesta aba."
      : mapping.slice(2).includes(-1)
        ? "Selecione as três colunas fiscais."
        : new Set(used).size !== used.length
          ? "Use uma coluna diferente para cada campo."
          : "";
  function reset() {
    onResult(null);
    fail("");
    save(null);
    go(0);
    select("Todos");
    say("");
  }
  function open(sheets, i) {
    reset();
    store(sheets);
    choose(i);
    map(guess(sheets[i]?.data[0] || []));
    padding(false);
  }
  async function load(file) {
    if (!file || loading) return;
    busy(true);
    reset();
    try {
      open(await importFile(file), 0);
    } catch (e) {
      fail(e.message || "Arquivo inválido.");
    } finally {
      busy(false);
    }
  }
  async function validate(e) {
    e.preventDefault();
    if (problem || loading) return;
    reset();
    busy(true);
    say("Consultando tabelas vigentes…");
    const controller = new AbortController();
    active.current = controller;
    try {
      const result = await checkBatch(rows, date, controller.signal, (i, n) =>
        say(i + " de " + n + " combinações consultadas"),
      );
      save(result);
      onResult({ rows: result, date, example: data === sample });
    } catch (e) {
      fail(
        controller.signal.aborted
          ? "Validação cancelada."
          : "Consulta não concluída. " + e.message,
      );
    } finally {
      active.current = null;
      busy(false);
      say("");
    }
  }
  const counts = {
    Todos: rows.length,
    Compatível: 0,
    Inconsistente: 0,
    Incompleto: 0,
    "Não verificado": 0,
  };
  output?.forEach((r) => counts[r.status]++);
  const visible =
    filter === "Todos"
      ? output || rows
      : output.filter((r) => r.status === filter);
  const pages = Math.max(1, Math.ceil(visible.length / 25));
  const values = (r) => [r.line, r.id, r.name, r.ncm, r.cst, r.trib];
  async function download(report) {
    busy(true);
    try {
      await excel(
        report
          ? [
              ["Linha", ...fields, "Resultado", "Motivo", "Data de referência"],
              ...output.map((r) => [...values(r), r.status, r.reason, date]),
            ]
          : sample,
        report ? "validacao-" + date : "modelo-produtos",
      );
    } catch (e) {
      fail("Erro ao criar Excel. " + e.message);
    } finally {
      busy(false);
    }
  }
  return (
    <div className="audit batch">
      <h1>Validação de produtos</h1>
      <p>Confira NCM, CST de IBS/CBS e cClassTrib em lote.</p>
      {!book.length ? (
        <section>
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              load(e.dataTransfer.files[0]);
            }}
          >
            <FileSpreadsheet />
            <b>Selecione ou arraste a planilha</b>
            <span>Excel (.xlsx) ou CSV · Até 10 MB</span>
            <input
              type="file"
              disabled={loading}
              accept=".csv,.xlsx"
              onChange={(e) => {
                load(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </label>
          <div className="row">
            <button
              className="link"
              disabled={loading}
              onClick={() => {
                open([{ sheet: "Exemplo", data: sample }], 0);
                setDate("2026-01-01");
              }}
            >
              <Play />
              Testar exemplo
            </button>
            <button
              className="link"
              disabled={loading}
              onClick={() => download(false)}
            >
              <Download />
              Baixar modelo Excel
            </button>
          </div>
          <p>
            Use a primeira linha como cabeçalho. Código e nome do produto são
            opcionais. O arquivo é lido neste navegador. A API recebe a data e
            as combinações de NCM e cClassTrib para consulta.
          </p>
        </section>
      ) : (
        <>
          <section>
            <div className="row">
              <h2>
                <FileSpreadsheet />
                {rows.length} produtos
              </h2>
              <button disabled={loading} onClick={() => open([], 0)}>
                <RotateCcw />
                Trocar arquivo
              </button>
            </div>
            <form onSubmit={validate}>
              <fieldset disabled={loading}>
                <div className="mapping">
                  {book.length > 1 && (
                    <label>
                      Aba
                      <select
                        value={sheet}
                        onChange={(e) => open(book, +e.target.value)}
                      >
                        {book.map((x, i) => (
                          <option value={i} key={i}>
                            {x.sheet}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Data de referência
                    <input
                      required
                      type="date"
                      value={date}
                      onChange={(e) => {
                        reset();
                        setDate(e.target.value);
                      }}
                    />
                  </label>
                  {fields.map((f, i) => (
                    <label key={i}>
                      {f}
                      {i >= 2 ? " *" : ""}
                      <select
                        value={mapping[i]}
                        onChange={(e) => {
                          reset();
                          map(
                            mapping.map((v, j) =>
                              i === j ? +e.target.value : v,
                            ),
                          );
                        }}
                      >
                        <option value={-1}>
                          {i >= 2 ? "Selecionar" : "Ignorar"}
                        </option>
                        {Array.from(headers, (h, j) => (
                          <option key={j} value={j}>
                            {j + 1} · {String(h || "Sem título")}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <label className="pad">
                  <input
                    type="checkbox"
                    checked={pad}
                    onChange={(e) => {
                      reset();
                      padding(e.target.checked);
                    }}
                  />
                  Completar códigos numéricos curtos com zeros à esquerda (8, 3
                  e 6 dígitos)
                </label>
                {problem && <p className="warn">{problem}</p>}
                <button className="primary" disabled={!!problem}>
                  <Play />
                  {output ? "Validar novamente" : "Validar lote"}
                </button>
              </fieldset>
            </form>
            {message && (
              <div className="row">
                <p role="status">{message}</p>
                <button onClick={() => active.current?.abort()}>
                  Cancelar
                </button>
              </div>
            )}
          </section>
          <section>
            <div className="row">
              <h2>
                {output ? "Resultado por produto" : "Prévia da importação"}
              </h2>
              {output && (
                <button className="link" onClick={dashboard}>
                  Ver dashboard →
                </button>
              )}
              {output && (
                <button
                  disabled={loading}
                  className="link"
                  onClick={() => download(true)}
                >
                  <Download />
                  Exportar lote completo
                </button>
              )}
            </div>
            {output && (
              <>
                <p>
                  Validação de códigos e compatibilidade na data selecionada. O
                  enquadramento fiscal da operação ainda precisa de revisão.
                </p>
                <div className="filters">
                  {Object.entries(counts).map(([k, n]) => (
                    <button
                      key={k}
                      aria-pressed={filter === k}
                      onClick={() => {
                        select(k);
                        go(0);
                      }}
                    >
                      {k} · {n}
                    </button>
                  ))}
                </div>
              </>
            )}
            {visible.slice(page * 25, page * 25 + 25).map((r) => (
              <div key={r.line} className="product">
                <div>
                  <b>{r.name || r.id || "Produto"}</b>
                  <p>
                    Linha {r.line}
                    {r.id && " · " + r.id}
                  </p>
                </div>
                <div className="codes">
                  {[r.ncm, r.cst, r.trib].map((v, i) => (
                    <div key={i}>
                      <small>{fields[i + 2]}</small>
                      <b>{v || "—"}</b>
                    </div>
                  ))}
                </div>
                {output && (
                  <div>
                    <span
                      className={
                        "pill " + (r.status === "Compatível" ? "" : "warn")
                      }
                    >
                      {r.status}
                    </span>
                    <p>{r.reason}</p>
                  </div>
                )}
              </div>
            ))}
            {!visible.length && <p>Nenhum produto nesta seleção.</p>}
            {pages > 1 && (
              <div className="row">
                <button disabled={!page} onClick={() => go(page - 1)}>
                  Anterior
                </button>
                {page + 1} / {pages}
                <button
                  disabled={page + 1 === pages}
                  onClick={() => go(page + 1)}
                >
                  Próxima
                </button>
              </div>
            )}
          </section>
        </>
      )}
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
