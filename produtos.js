import Papa from "papaparse";
export const fields = ["Código", "Produto", "NCM", "CST", "cClassTrib"];
export const sample = [
  fields,
  ["P001", "Produto A", "24021000", "000", "000001"],
  ["P002", "Produto B", "01012100", "000", "000001"],
  ["P003", "Produto C", "24021000", "200", "000001"],
  ["P004", "Produto D", "99999999", "000", "000001"],
  ["P005", "Produto E", "", "000", "000001"],
  ["P006", "Produto F", "24021000", "200", "200003"],
];
const aliases = [
  [
    "codigo",
    "cod",
    "sku",
    "ref",
    "referencia",
    "codprod",
    "cprod",
    "codigoproduto",
    "codproduto",
    "id",
  ],
  [
    "produto",
    "nome",
    "descricao",
    "descricaoproduto",
    "nomedoproduto",
    "xprod",
  ],
  ["ncm", "codigoncm", "codncm", "ncmsh"],
  ["cstibs cbs", "cstcbsibs", "cstibs", "cstcbs", "cst"],
  ["cclasstrib", "classtrib", "classificacaotributaria", "cclasstribibs cbs"],
];
const key = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export function guess(headers) {
  return aliases.map(
    (names) =>
      names
        .map((n) => headers.findIndex((h) => key(h) === key(n)))
        .find((i) => i >= 0) ?? -1,
  );
}
const str = (v) => String(v ?? "").trim();
export async function importFile(file) {
  if (!file || file.size > 10 * 1024 * 1024)
    throw Error("Escolha um arquivo de até 10 MB.");
  if (/\.xlsx$/i.test(file.name)) {
    const read = (await import("read-excel-file/browser")).default;
    const sheets = await read(file);
    if (!sheets.length) throw Error("Pasta de trabalho vazia.");
    return sheets;
  }
  if (!/\.csv$/i.test(file.name))
    throw Error("Formato não suportado. Salve como .xlsx ou .csv.");
  const bytes = await file.arrayBuffer();
  let csv;
  try {
    csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    csv = new TextDecoder("windows-1252").decode(bytes);
  }
  const parsed = Papa.parse(csv.replace(/^sep=[;,]\r?\n/i, ""), {
    delimitersToGuess: [";", ",", "\t", "|"],
  });
  if (parsed.errors.length)
    throw Error(
      "Revise aspas e separadores do CSV. Use ponto e vírgula, vírgula, tabulação ou barra vertical.",
    );
  return [{ sheet: "CSV", data: parsed.data }];
}
export function prepare(data, map, pad) {
  function code(v, len) {
    let value = str(v);
    if (len === 8 && /^\d{4}\.\d{2}\.\d{2}$/.test(value))
      value = value.replaceAll(".", "");
    return pad && /^\d+$/.test(value) ? value.padStart(len, "0") : value;
  }
  const rows = [];
  data.forEach((line, i) => {
    if (!i || !line?.some((v) => str(v))) return;
    const [id, name, n, c, t] = map.map((j) => line[j]);
    rows.push({
      line: i + 1,
      id: str(id),
      name: str(name),
      ncm: code(n, 8),
      cst: code(c, 3),
      trib: code(t, 6),
    });
  });
  return rows;
}
export async function checkBatch(rows, date, signal, progress) {
  const api = "/api/calculadora/dados-abertos/";
  async function get(path) {
    const res = await fetch(api + path, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
    });
    if (!res.ok) throw Error("HTTP " + res.status);
    return res.json();
  }
  const [codes, situations] = await Promise.all([
    get("ncm/vigentes?data=" + date),
    get("situacoes-tributarias/cbs-ibs?data=" + date),
  ]);
  if (!codes?.length || !situations?.length)
    throw Error("Cadastros de referência indisponíveis para essa data.");
  const ncms = new Set(codes.map((x) => x.ncm)),
    csts = new Map(situations.map((s) => [s.codigo, s.descricao]));
  const classes = new Map(
    situations.flatMap((s) =>
      (s.classificacoesTributarias || []).map((t) => [t.codigo, s.codigo]),
    ),
  );
  if (!classes.size) throw Error("Tabela de classificações vazia.");
  const pending = new Map();
  const result = rows.map((row) => {
    const { ncm, cst, trib } = row;
    const problems = [];
    for (const [label, value, len] of [
      ["NCM", ncm, 8],
      ["CST", cst, 3],
      ["cClassTrib", trib, 6],
    ]) {
      if (!value) problems.push(label + " ausente");
      else if (!/^\d+$/.test(value) || value.length !== len)
        problems.push(label + " exige " + len + " dígitos");
    }
    if (/^\d{8}$/.test(ncm) && !ncms.has(ncm))
      problems.push("NCM fora da lista vigente");
    if (/^\d{3}$/.test(cst) && !csts.has(cst)) problems.push("CST não vigente");
    if (/^\d{6}$/.test(trib) && !classes.has(trib))
      problems.push("cClassTrib não vigente");
    if (classes.has(trib) && csts.has(cst) && classes.get(trib) !== cst)
      problems.push("cClassTrib vinculado ao CST " + classes.get(trib));
    if (problems.length)
      return {
        ...row,
        status: !ncm || !cst || !trib ? "Incompleto" : "Inconsistente",
        reason: problems.join(" · "),
      };
    const k = ncm + "-" + trib;
    if (!pending.has(k)) pending.set(k, { ncm, trib });
    return { ...row, check: pending.get(k) };
  });
  const queue = Array.from(pending.values());
  let next = 0,
    done = 0;
  progress(0, queue.length);
  async function worker() {
    while (next < queue.length && !signal.aborted) {
      const q = queue[next++];
      try {
        const data = await get(
          "classificacoes-tributarias/ncm-aplicavel?cClassTrib=" +
            q.trib +
            "&ncm=" +
            q.ncm +
            "&dataOcorrenciaFatoGerador=" +
            date,
        );
        if (
          typeof data.valido !== "boolean" ||
          data.ncm !== q.ncm ||
          data.cClassTrib !== q.trib
        )
          throw Error();
        q.status = data.valido ? "Compatível" : "Inconsistente";
        q.reason = data.valido
          ? "Códigos vigentes e combinação aceita"
          : "NCM incompatível com cClassTrib";
      } catch {
        if (signal.aborted) return;
        q.status = "Não verificado";
        q.reason = "Falha na consulta. Tente novamente.";
      }
      progress(++done, queue.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  signal.throwIfAborted();
  return result.map(({ check, ...r }) =>
    check ? { ...r, status: check.status, reason: check.reason } : r,
  );
}
export async function excel(data, file) {
  const write = (await import("write-excel-file/browser")).default;
  const cells = data.map((row, i) =>
    row.map((v) => ({
      value: String(v),
      type: String,
      ...(i
        ? {}
        : { fontWeight: "bold", backgroundColor: "#10304A", color: "#FFFFFF" }),
    })),
  );
  await write(cells, {
    columns: data[0].map((v, i) => ({
      width: v === "Motivo" ? 60 : v === "Produto" ? 35 : 20,
    })),
  }).toFile(file + ".xlsx");
}
