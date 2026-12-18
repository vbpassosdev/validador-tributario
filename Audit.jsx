import React, { useState } from "react";
import {
  UploadCloud,
  FileCheck2,
  Play,
  RotateCcw,
  Download,
} from "lucide-react";
import { parseNfe, compare, labels } from "./nfe";
import demo from "./exemplo-nfe.xml?raw";
import "./audit.css";

const cash = (n) =>
  n == null
    ? "—"
    : (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const sum = (rows, key) =>
  labels.map((_, i) => rows.reduce((s, r) => s + r[key][i], 0));
function Grid({ erp, rtc, first = "ERP", second = "Receita" }) {
  return (
    <div className="matrix">
      <div>
        <b>Valores</b>
        <b>{first}</b>
        <b>{second}</b>
        <b>Diferença</b>
      </div>
      {labels.map((label, i) => {
        const d = erp?.[i] == null || rtc?.[i] == null ? null : erp[i] - rtc[i];
        return (
          <div key={i} className={d ? "mismatch" : ""}>
            <span>{label}</span>
            <span>{cash(erp?.[i])}</span>
            <span>{cash(rtc?.[i])}</span>
            <b>
              {d > 0 ? "+" : ""}
              {cash(d)}
            </b>
          </div>
        );
      })}
    </div>
  );
}
export default function Audit({ request, onResult, dashboard }) {
  const [example, setExample] = useState(false);
  const [note, set] = useState(null),
    [rows, save] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [filter, pick] = useState("Todos");
  async function load(file) {
    if (busy || !file) return;
    set(null);
    onResult(null);
    setExample(file === demo);
    save(null);
    fail("");
    wait(true);
    pick("Todos");
    try {
      if (file.size > 10485760) throw Error("Selecione um XML de até 10 MB.");
      set(parseNfe(file === demo ? demo : await file.text()));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const nominal = Number(note?.date.slice(0, 4)) >= 2027;
  const prepared = (note?.rows || []).map((r) => {
    if (!nominal || !r.input) return r;
    if (Object.values(r.rates).some((v) => v === null || v > 100))
      return {
        ...r,
        input: null,
        issue:
          "Faltam alíquotas nominais válidas de CBS, IBS estadual ou municipal no XML.",
      };
    return { ...r, input: { ...r.input, aliquotasNominais: r.rates } };
  });
  const inputs = prepared.flatMap((r) => (r.input ? [r.input] : []));
  function edit(key, v) {
    onResult(null);
    save(null);
    fail("");
    set({ ...note, [key]: v });
  }
  async function run(e) {
    e.preventDefault();
    onResult(null);
    fail("");
    save(null);
    pick("Todos");
    wait(true);
    try {
      if (!inputs.length) {
        save(prepared);
        onResult({
          rows: prepared,
          date: note.date,
          declared: note.declared,
          example,
        });
        return;
      }
      const data = {
        id: crypto.randomUUID().replaceAll("-", ""),
        versao: "0.0.1",
        dhFatoGerador: note.date,
        municipio: Number(note.city),
        uf: note.uf,
        tpDoc: 55,
        itens: inputs,
      };
      const result = await request(
        "/calculadora/observabilidade/regime-geral",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      if (!Array.isArray(result.objetos))
        throw Error("A API não retornou os itens esperados.");
      const compared = compare(prepared, result);
      save(compared);
      onResult({
        rows: compared,
        date: note.date,
        declared: note.declared,
        example,
      });
    } catch (e) {
      fail("Não foi possível comparar. " + e.message);
    } finally {
      wait(false);
    }
  }
  const items = rows || prepared,
    ok = items.filter((r) => r.rtc),
    dif = ok.filter((r) => r.diff);
  const pending = items.filter((r) => r.issue);
  const groups = { Todos: items, Divergentes: dif, "Sem comparação": pending };
  const full = rows && ok.length === items.length;
  return (
    <div className="audit">
      <h1>Conferência de NF-e</h1>
      <p>
        Compare os valores do ERP com o recálculo de IBS e CBS do regime
        regular.
      </p>
      {!note ? (
        <section>
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              load(e.dataTransfer.files[0]);
            }}
          >
            <UploadCloud />
            <b>Selecione ou arraste o XML da NF-e</b>
            <span>Modelo 55 • NFe ou nfeProc • Até 10 MB</span>
            <input
              type="file"
              accept=".xml,application/xml,text/xml"
              disabled={busy}
              onChange={(e) => {
                load(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </label>
          <div className="row">
            <button className="link" disabled={busy} onClick={() => load(demo)}>
              <Play />
              Testar exemplo
            </button>
            <a
              className="link"
              href={
                "data:application/xml;charset=utf-8," + encodeURIComponent(demo)
              }
              download="exemplo-nfe.xml"
            >
              <Download />
              Baixar XML fictício
            </a>
          </div>
          <p>
            O navegador lê o XML localmente. Só ao comparar, a API recebe data,
            UF, município e dados fiscais dos itens. Nome, CNPJ, endereço,
            descrição dos produtos, chave e XML completo ficam no dispositivo.
            Use dados fictícios na versão pública.
          </p>
        </section>
      ) : (
        <>
          <section>
            <div className="row">
              <h2>
                <FileCheck2 />
                NF-e {note.number ? "nº " + note.number : ""} · {items.length}{" "}
                {items.length === 1 ? "item" : "itens"}
              </h2>
              <button
                disabled={busy}
                onClick={() => {
                  set(null);
                  save(null);
                  onResult(null);
                  fail("");
                }}
              >
                <RotateCcw />
                Trocar XML
              </button>
            </div>
            <form onSubmit={run}>
              <fieldset disabled={busy}>
                <div className="fields">
                  {[
                    ["date", "Fato gerador (com fuso)"],
                    ["uf", "UF"],
                    ["city", "Município (IBGE)"],
                  ].map(([k, label]) => (
                    <label key={k}>
                      {label}
                      <input
                        required
                        value={note[k]}
                        pattern={
                          k === "city"
                            ? "[0-9]{7}"
                            : k === "uf"
                              ? "[A-Z]{2}"
                              : undefined
                        }
                        placeholder={
                          k === "date" ? "2026-01-01T12:00:00-03:00" : ""
                        }
                        onChange={(e) => edit(k, e.target.value.toUpperCase())}
                      />
                    </label>
                  ))}
                </div>
                <p>
                  Confira a data de emissão e o local sugerido pelo XML (
                  {note.source}). Ajuste se o fato gerador for diferente.
                </p>
                {nominal && (
                  <p className="warn">
                    Simulação com as alíquotas nominais do XML. A comparação
                    verifica os valores calculados, sem validar as alíquotas.
                  </p>
                )}
                <p>
                  A API receberá os componentes da base, NCM, CST, cClassTrib,
                  unidade, quantidade e número do item. O XML completo não será
                  enviado.
                </p>
                <div className="actions">
                  <span>
                    {inputs.length} de {items.length} itens preparados
                  </span>
                  <button
                    className="primary"
                    type={inputs.length ? "submit" : "button"}
                    onClick={inputs.length ? undefined : run}
                  >
                    <Play />
                    {busy
                      ? "Calculando…"
                      : inputs.length
                        ? "Comparar valores"
                        : "Listar pendências"}
                  </button>
                </div>
              </fieldset>
            </form>
          </section>
          {rows && (
            <section role="status">
              <button className="link" onClick={dashboard}>
                Ver dashboard →
              </button>
              <h2>
                {full ? "Comparativo dos itens" : "Comparativo parcial"} ·{" "}
                {ok.length} de {items.length}
              </h2>
              <p>
                {dif.length} com divergência, {ok.length - dif.length} sem
                diferença e {pending.length} sem comparação. Diferença = ERP
                menos Receita.
              </p>
              {!!ok.length && (
                <Grid erp={sum(ok, "erp")} rtc={sum(ok, "rtc")} />
              )}
              {full && (
                <details
                  open={note.declared.some((v, i) => v !== sum(ok, "erp")[i])}
                >
                  <summary>
                    Totais declarados no XML × soma dos itens do ERP
                  </summary>
                  <Grid
                    erp={note.declared}
                    rtc={sum(ok, "erp")}
                    first="XML"
                    second="Itens"
                  />
                  <p>O traço indica total não informado ou inválido.</p>
                </details>
              )}
            </section>
          )}
          <section>
            <div className="row">
              <h2>Itens da nota</h2>
              {rows && (
                <select
                  aria-label="Filtrar itens"
                  value={filter}
                  onChange={(e) => pick(e.target.value)}
                >
                  {Object.entries(groups).map(([k, v]) => (
                    <option key={k} value={k}>
                      {k} ({v.length})
                    </option>
                  ))}
                </select>
              )}
            </div>
            {!groups[filter].length && <p>Nenhum item nesta categoria.</p>}
            {groups[filter].map((r) => (
              <details key={r.numero} open={Boolean(r.issue || r.diff)}>
                <summary>
                  <b>
                    {r.numero} · {r.name}
                  </b>
                  <span className={"pill " + (r.issue || r.diff ? "warn" : "")}>
                    {r.issue
                      ? "Sem comparação"
                      : r.diff
                        ? "Divergência"
                        : r.rtc
                          ? "Sem diferença"
                          : "Preparado"}
                  </span>
                </summary>
                {r.issue && <p className="warn">{r.issue}</p>}
                <p>
                  NCM {r.ncm || "—"}{" "}
                  {r.input &&
                    " · CST " +
                      r.input.cst +
                      " · cClassTrib " +
                      r.input.cClassTrib}
                </p>
                {r.simulated && <p>Cálculo simulado pela API</p>}
                {r.erp && <Grid erp={r.erp} rtc={r.rtc} />}
                {r.input && (
                  <details>
                    <summary>Dados do item para a API</summary>
                    <pre>{JSON.stringify(r.input, null, 2)}</pre>
                  </details>
                )}
              </details>
            ))}
          </section>
          <p>
            Conferência dos valores de IBS e CBS por item. Não verifica
            assinatura, autorização, enquadramento fiscal ou a correção dos
            componentes da base.
          </p>
        </>
      )}
      {error && (
        <pre className="error" role="alert">
          {error}
        </pre>
      )}
    </div>
  );
}
