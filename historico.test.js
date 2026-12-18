import test from "node:test";
import assert from "node:assert/strict";
import { summarize, metrics, loadRecords, prefix } from "./historico.js";
test("a taxa de cadastro exclui falhas da API e inclui campos incompletos", () => {
  const m = metrics({ kind: "batch", counts: [2, 1, 1, 6] });
  assert.deepEqual(m, {
    assessed: 4,
    problems: 2,
    pending: 6,
    total: 10,
    rate: 50,
  });
  assert.equal(metrics({ kind: "xml", counts: [0, 0, 3] }).rate, null);
  assert.equal(metrics({ kind: "xml", counts: [3, 1, 6] }).rate, 25);
});
test("não retém identificadores de produto ou valores individuais do XML", () => {
  const common = { name: "SIGILOSO", id: "SIGILOSO", ncm: "24021000" };
  const a = summarize("xml", {
    rows: [
      {
        ...common,
        numero: 2,
        erp: [20000, 180, 0, 0, 0],
        rtc: [20000, 190, 0, 0, 0],
      },
    ],
  });
  const b = summarize("batch", {
    rows: [{ ...common, status: "Incompleto", reason: "CST ausente" }],
  });
  assert.doesNotMatch(JSON.stringify([a, b]), /SIGILOSO/);
  for (const entry of [a, b]) {
    assert.equal("rows" in entry, false);
    assert.equal("ncm" in entry, false);
  }
  assert.deepEqual(a.fields[0], { count: 0, balance: 0, absolute: 0 });
  assert.equal(a.fields[1].balance, -10);
  assert.deepEqual(b.reasons, [["CST ausente", 1]]);
});
test("ordena registros e preserva entradas válidas ao encontrar JSON corrompido", () => {
  const data = new Map([
    ["outra-chave", "{}"],
    [prefix + "bad", "{"],
  ]);
  for (const time of [1, 3, 2]) {
    const e = summarize("batch", { rows: [], example: true });
    e.time = time;
    data.set(prefix + e.id, JSON.stringify(e));
  }
  const { records, invalid } = loadRecords({
    length: data.size,
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k),
  });
  assert.equal(invalid, 1);
  assert.deepEqual(
    records.map((e) => e.time),
    [3, 2, 1],
  );
});
