export const productStates = [
  "Compatível",
  "Inconsistente",
  "Incompleto",
  "Não verificado",
];
export const xmlStates = ["Sem diferença", "Divergente", "Sem comparação"];
export function productSummary(rows) {
  const counts = productStates.map(() => 0);
  const reasons = new Map(),
    issues = [];
  for (const r of rows) {
    const index = productStates.indexOf(r.status);
    counts[index < 0 ? 3 : index]++;
    if (index === 0) continue;
    issues.push({
      source: "Lote",
      ref: "Linha " + r.line,
      name: r.name || r.id,
      status: r.status,
      detail: r.reason,
    });
    for (const label of new Set(r.reason.split(" · "))) {
      reasons.set(label, (reasons.get(label) || 0) + 1);
    }
  }
  return { counts, issues, reasons: [...reasons].sort((a, b) => b[1] - a[1]) };
}
export const money = (cents) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const signed = (cents) => (cents > 0 ? "+" : "") + money(cents);
export function xmlSummary(rows, declared, labels) {
  const counts = [0, 0, 0],
    issues = [];
  const stats = labels.map((label) => ({
    label,
    count: 0,
    erp: 0,
    rtc: 0,
    absolute: 0,
  }));
  let simulated = 0;
  for (const r of rows) {
    const issue = { source: "NF-e", ref: "Item " + r.numero, name: r.name };
    if (!r.rtc) {
      counts[2]++;
      issues.push({
        ...issue,
        status: xmlStates[2],
        detail: r.issue || "Sem retorno",
      });
      continue;
    }
    if (r.simulated) simulated++;
    const differences = [];
    stats.forEach((s, i) => {
      s.erp += r.erp[i];
      s.rtc += r.rtc[i];
      const delta = r.erp[i] - r.rtc[i];
      if (delta) {
        s.count++;
        s.absolute += Math.abs(delta);
        differences.push(s.label + " " + signed(delta));
      }
    });
    counts[differences.length ? 1 : 0]++;
    if (differences.length)
      issues.push({
        ...issue,
        status: xmlStates[1],
        detail: differences.join(" · "),
      });
  }
  if (!counts[2] && declared) {
    const missing = [],
      diff = [];
    stats.forEach((s, i) => {
      if (declared[i] == null) missing.push(s.label);
      else if (declared[i] !== s.erp)
        diff.push(s.label + " " + signed(declared[i] - s.erp));
    });
    if (missing.length)
      issues.push({
        source: "NF-e",
        ref: "Totais",
        status: "Sem total",
        detail: "Não informado ou inválido: " + missing.join(", "),
      });
    if (diff.length)
      issues.push({
        source: "NF-e",
        ref: "Totais",
        status: "Total divergente",
        detail: "XML menos soma dos itens: " + diff.join(" · "),
      });
  }
  return { counts, issues, stats, simulated, compared: counts[0] + counts[1] };
}
