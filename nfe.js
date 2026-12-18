// Os campos do XML são lidos pelo nome local, inclusive quando há prefixos.
function children(n, key) {
  return Array.from(n?.children || []).filter((c) => c.localName === key);
}
function get(n, path) {
  for (const key of path.split("/")) {
    const matches = children(n, key);
    if (matches.length > 1) throw Error("Campo duplicado no XML: " + key);
    n = matches[0];
  }
  return n;
}
const read = (n, path) => get(n, path)?.textContent.trim() || "";
function decimal(x, scale = 2) {
  if (!new RegExp("^\\d{1,13}(?:\\.\\d{1," + scale + "})?$").test(String(x)))
    return null;
  return Number(x);
}
function cents(x) {
  if (decimal(x) === null) return null;
  const [a, b = ""] = String(x).split(".");
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
}
export const labels = [
  "Base de cálculo",
  "CBS",
  "IBS estadual",
  "IBS municipal",
  "IBS total",
];
const fields = ["vBC", "gCBS/vCBS", "gIBSUF/vIBSUF", "gIBSMun/vIBSMun", "vIBS"];
function components(prod, tax) {
  const values = {};
  for (const key of ["vProd", "vFrete", "vSeg", "vOutro", "vDesc"]) {
    const field = get(prod, key);
    if (field || key === "vProd")
      values[key] = decimal(field?.textContent.trim());
  }
  for (const [group, keys] of Object.entries({
    ICMS: ["vICMS", "vFCP", "vICMSMono"],
    ICMSUFDest: ["vICMSUFDest", "vFCPUFDest"],
    PIS: ["vPIS"],
    COFINS: ["vCOFINS"],
    II: ["vII"],
    IS: ["vIS"],
    ISSQN: ["vISSQN"],
  })) {
    const node = get(tax, group);
    if (!node) continue;
    for (const key of keys) {
      const els = node.getElementsByTagNameNS("*", key);
      if (els.length > 1) throw Error("Componente ambíguo: " + key);
      if (els.length) values[key] = decimal(els[0].textContent.trim());
    }
  }
  const invalid = Object.keys(values).find((k) => values[k] === null);
  if (invalid) throw Error("Componente ausente ou inválido: " + invalid);
  return values;
}
function parseItem(det, numero, blocked) {
  const row = { numero };
  try {
    const p = get(det, "prod"),
      tax = get(det, "imposto"),
      group = get(tax, "IBSCBS");
    row.name = read(p, "xProd") || "Produto sem descrição";
    row.ncm = read(p, "NCM");
    const g = get(group, "gIBSCBS");
    row.erp = fields.map((f) => cents(read(g, f)));
    if (blocked) throw Error(blocked);
    if (!g)
      throw Error("Sem grupo gIBSCBS. Não há cálculo padrão para comparar.");
    const cst = read(group, "CST"),
      cClassTrib = read(group, "cClassTrib");
    const quantidade = decimal(read(p, "qCom"), 4),
      unidade = read(p, "uCom");
    if (
      !/^\d{8}$/.test(row.ncm) ||
      !/^\d{3}$/.test(cst) ||
      !/^\d{6}$/.test(cClassTrib)
    )
      throw Error("Revise NCM, CST e cClassTrib.");
    if (!quantidade || !unidade || unidade.length > 6)
      throw Error("Quantidade ou unidade comercial inválida.");
    if (
      get(tax, "IS") ||
      get(g, "gTribRegular") ||
      get(group, "gIBSCBSMono") ||
      get(tax, "ISSQN")
    )
      throw Error(
        "Operação especial exige parâmetros adicionais. Revise manualmente.",
      );
    if (row.erp.includes(null))
      throw Error(
        "Valor ausente ou inválido no XML: " +
          labels.filter((_, i) => row.erp[i] === null).join(", "),
      );
    row.rates = {
      cbs: decimal(read(g, "gCBS/pCBS"), 4),
      ibsEstadual: decimal(read(g, "gIBSUF/pIBSUF"), 4),
      ibsMunicipal: decimal(read(g, "gIBSMun/pIBSMun"), 4),
    };
    row.input = {
      numero,
      ncm: row.ncm,
      cst,
      cClassTrib,
      quantidade,
      unidade,
      gComponentesBC: components(p, tax),
    };
  } catch (e) {
    row.issue = e.message;
  }
  return row;
}
export function parseNfe(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    throw Error("XML com declarações externas não é aceito.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const root = doc.documentElement;
  if (
    doc.querySelector("parsererror") ||
    !["NFe", "nfeProc"].includes(root.localName)
  )
    throw Error("Selecione um XML de NF-e ou nfeProc válido.");
  const info = get(root, root.localName === "NFe" ? "infNFe" : "NFe/infNFe");
  if (read(info, "ide/mod") !== "55")
    throw Error("Somente NF-e modelo 55 é aceita.");
  const det = children(info, "det");
  if (!det.length || det.length > 990)
    throw Error("A nota deve conter de 1 a 990 itens.");
  const ids = det.map((d) => Number(d.getAttribute("nItem")));
  if (
    ids.some((n) => !Number.isInteger(n) || n < 1 || n > 990) ||
    new Set(ids).size !== ids.length
  )
    throw Error("Numeração de itens inválida ou duplicada.");
  const crt = read(info, "emit/CRT");
  const blocked = get(info, "ide/gCompraGov")
    ? "Compra governamental requer revisão manual."
    : ["1", "4"].includes(crt)
      ? "Emissor do Simples Nacional. Esta calculadora usa o regime regular."
      : null;
  const rows = det.map((d, i) => parseItem(d, ids[i], blocked));
  const city = read(info, "ide/cMunFGIBS");
  const address = ["entrega", "dest/enderDest", "ide"].map((path) => ({
    city: read(info, path + (path === "ide" ? "/cMunFG" : "/cMun")),
    uf: read(info, path === "ide" ? "emit/enderEmit/UF" : path + "/UF"),
    source:
      path === "entrega"
        ? "entrega"
        : path === "ide"
          ? "município do fato gerador"
          : "destinatário",
  }));
  const loc = address.find((a) => (city ? a.city === city : a.city && a.uf));
  const timestamp = read(info, "ide/dhEmi");
  const date = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(
    timestamp,
  )
    ? timestamp
    : "";
  const totals = get(info, "total/IBSCBSTot");
  return {
    rows,
    number: read(info, "ide/nNF"),
    date,
    uf: loc?.uf || "",
    city: city || loc?.city || "",
    source: city ? "cMunFGIBS" : loc?.source || "não informado",
    declared: [
      "vBCIBSCBS",
      "gCBS/vCBS",
      "gIBS/gIBSUF/vIBSUF",
      "gIBS/gIBSMun/vIBSMun",
      "gIBS/vIBS",
    ].map((f) => cents(read(totals, f))),
  };
}
export function compare(rows, output) {
  const results = new Map(output.objetos.map((x) => [x.nObj, x]));
  return rows.map((row) => {
    if (row.issue) return row;
    const r = results.get(row.numero);
    if (!["CALCULADO", "CALCULO_SIMULADO"].includes(r?.estadoItem)) {
      const errors = Object.values(r || {}).find(
        (v) => Array.isArray(v) && v[0]?.detail,
      );
      return {
        ...row,
        issue:
          errors?.map((e) => e.code + " · " + e.detail).join(" ") ||
          r?.estadoItem ||
          "Sem resposta para o item.",
      };
    }
    const g = r.tribCalc?.IBSCBS?.gIBSCBS;
    const rtc = fields.map((f) =>
      cents(f.split("/").reduce((obj, k) => obj?.[k], g)),
    );
    if (rtc.includes(null))
      return { ...row, issue: "Retorno da API incompleto." };
    return {
      ...row,
      rtc,
      simulated: r.calculoSimulado || r.estadoItem === "CALCULO_SIMULADO",
      diff: rtc.some((v, i) => row.erp[i] !== v),
    };
  });
}
