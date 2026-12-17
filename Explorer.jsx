import React, { useState } from "react";
import { request, Json, pretty } from "./src";
import { Search, Play } from "lucide-react";
export default function Explorer({ simple, spec }) {
  const [filter, search] = useState(""),
    [chosen, pick] = useState("");
  const ops = Object.entries(spec?.paths || {})
    .flatMap(([path, o]) =>
      Object.entries(o)
        .filter(([m]) => ["get", "post"].includes(m))
        .map(([m, d]) => ({ path, m, d, key: m.toUpperCase() + " " + path })),
    )
    .filter(
      (o) =>
        !simple ||
        /classificacoes-tributarias|situacoes-tributarias/.test(o.path),
    );
  const list = ops.filter((o) =>
    (o.key + " " + o.d.summary).toLowerCase().includes(filter.toLowerCase()),
  );
  const op =
    list.find((x) => x.key === chosen) ||
    list.find((x) => x.path.endsWith(simple ? "/ncm-aplicavel" : "/ufs")) ||
    list[0];
  return (
    <>
      <h1>{simple ? "Classificação fiscal" : "Explorador da API"}</h1>
      <p>
        {simple
          ? "Consulte CST, cClassTrib e a compatibilidade com NCM e NBS."
          : ops.length + " operações disponíveis na calculadora."}
      </p>
      <section>
        <label>
          Filtrar operações
          <input
            value={filter}
            onChange={(e) => search(e.target.value)}
            placeholder="Buscar por nome ou caminho"
          />
        </label>
        {op ? (
          <>
            <label>
              Operação
              <select value={op.key} onChange={(e) => pick(e.target.value)}>
                {list.map((x) => (
                  <option value={x.key} key={x.key}>
                    {x.m.toUpperCase()} · {x.d.summary || x.path}
                  </option>
                ))}
              </select>
            </label>
            <code className="endpoint">{op.key}</code>
            <Operation key={op.key} op={op} />
          </>
        ) : spec === false ? (
          "API indisponível"
        ) : spec ? (
          "Nenhuma operação encontrada"
        ) : (
          "Carregando…"
        )}
      </section>
    </>
  );
}
function Operation({ op: { d, path, m } }) {
  const params = d.parameters || [],
    content = d.requestBody?.content || {},
    types = Object.keys(content);
  const [type, choose] = useState(types[0] || "application/json"),
    [res, save] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  const example =
    content[type]?.example ??
    Object.values(content[type]?.examples || {})[0]?.value ??
    content[type]?.schema?.example;
  const defaults = {
    ncm: "24021000",
    cClassTrib: "000001",
    cst: "000",
    data: "2026-01-01",
    dataOcorrenciaFatoGerador: "2026-01-01",
  };
  async function run(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget),
      query = new URLSearchParams();
    let url = path;
    save(null);
    fail("");
    wait(true);
    try {
      for (const p of params) {
        const v = fd.get(p.name);
        if (!v) continue;
        if (p.in === "path")
          url = url.replace("{" + p.name + "}", encodeURIComponent(v));
        else query.append(p.name, v);
      }
      const opts = { method: m.toUpperCase() };
      if (m === "post") {
        opts.body = fd.get("_body");
        if (type.includes("json")) JSON.parse(opts.body);
        opts.headers = { "Content-Type": type };
      }
      save(await request(url + (query.size ? "?" + query : ""), opts));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form
      onSubmit={run}
      onChange={() => {
        save(null);
        fail("");
      }}
    >
      <h2>{d.summary}</h2>
      <fieldset disabled={busy}>
        <div className="params">
          {params.map((p) => (
            <label key={p.name} title={p.description}>
              {p.name}
              {p.required ? " *" : ""}
              <input
                name={p.name}
                required={p.required}
                defaultValue={
                  defaults[p.name] ?? p.example ?? p.schema?.default ?? ""
                }
                placeholder={p.schema?.format || p.schema?.type}
              />
            </label>
          ))}
        </div>
        {m === "post" && (
          <>
            <select value={type} onChange={(e) => choose(e.target.value)}>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <textarea
              name="_body"
              key={type}
              required
              rows="12"
              defaultValue={
                typeof example === "string" ? example : pretty(example) || ""
              }
              placeholder="Cole o corpo da requisição conforme o Swagger"
            />
          </>
        )}
        <button className="primary">
          <Play />
          {busy ? "Executando…" : "Executar consulta"}
        </button>
      </fieldset>
      {err && <pre className="error">{err}</pre>}
      {res !== null && <Json value={res} />}
    </form>
  );
}
