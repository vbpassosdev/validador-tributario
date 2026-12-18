import { productSummary, xmlSummary } from "./indicadores.js";
import { labels } from "./nfe.js";

export const prefix = "rtc.history.v1.";
export function summarize(kind, result, version) {
  const isBatch = kind === "batch";
  const summary = isBatch
    ? productSummary(result.rows)
    : xmlSummary(result.rows, result.declared, labels);
  const item = {
    id: crypto.randomUUID(),
    time: Date.now(),
    kind,
    example: !!result.example,
    reference: result.date?.slice(0, 10) || "",
    version: version?.versaoApp || "",
    base: version?.versaoDb || "",
    counts: summary.counts,
  };
  if (isBatch) return { ...item, reasons: summary.reasons };
  return {
    ...item,
    simulated: summary.simulated,
    totals: summary.issues
      .filter((x) => x.ref === "Totais")
      .map((x) => x.status),
    fields: summary.stats.map((s) => ({
      count: s.count,
      absolute: s.absolute,
      balance: s.erp - s.rtc,
    })),
  };
}
export function metrics(entry) {
  const [good, bad, other, unverified] = entry.counts;
  const problems = bad + (entry.kind === "batch" ? other : 0);
  const pending = entry.kind === "batch" ? unverified : other;
  const assessed = good + problems;
  return {
    total: assessed + pending,
    assessed,
    problems,
    pending,
    rate: assessed ? (100 * problems) / assessed : null,
  };
}
export function loadRecords(store) {
  const records = [];
  let invalid = 0;
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith(prefix)) continue;
    try {
      const item = JSON.parse(store.getItem(key));
      if (
        key !== prefix + item.id ||
        !["batch", "xml"].includes(item.kind) ||
        !Number.isFinite(item.time) ||
        typeof item.reference !== "string" ||
        item.counts.length !== (item.kind === "batch" ? 4 : 3) ||
        !item.counts.every((n) => Number.isSafeInteger(n) && n >= 0)
      )
        throw Error();
      if (
        item.kind === "batch"
          ? !Array.isArray(item.reasons) ||
            !item.reasons.every(
              (x) => typeof x?.[0] === "string" && Number.isInteger(x[1]),
            )
          : !Array.isArray(item.totals) ||
            item.fields?.length !== labels.length ||
            !item.fields.every(
              (f) =>
                Number.isFinite(f.count) &&
                Number.isFinite(f.absolute) &&
                Number.isFinite(f.balance),
            )
      )
        throw Error();
      records.push(item);
    } catch {
      invalid++;
    }
  }
  return { records: records.sort((a, b) => b.time - a.time), invalid };
}
