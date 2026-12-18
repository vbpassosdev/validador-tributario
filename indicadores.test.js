import test from "node:test";
import assert from "node:assert/strict";
import { productSummary, xmlSummary } from "./indicadores.js";
import { labels } from "./nfe.js";

test("uma linha pode ter vários motivos, sem duplicar produtos", () => {
  const p = productSummary([
    { status: "Compatível" },
    { status: "Incompleto", reason: "NCM ausente · CST ausente" },
    { status: "Não verificado", reason: "Falha na consulta" },
    { status: "Incompleto", reason: "NCM ausente" },
  ]);
  assert.deepEqual(p.counts, [1, 0, 2, 1]);
  assert.equal(p.issues.length, 3);
  assert.deepEqual(p.reasons[0], ["NCM ausente", 2]);
});
test("diferenças opostas não se anulam na coluna absoluta e itens não comparados ficam de fora", () => {
  const x = xmlSummary(
    [
      { erp: [500, 100, 10, 1, 11], rtc: [500, 80, 10, 1, 11] },
      { erp: [300, 50, 10, 2, 12], rtc: [300, 70, 10, 2, 12], simulated: true },
      { issue: "REG-005", erp: [500, 200, 10, 10, 20] },
    ],
    [1300, 350, 30, 13, 43],
    labels,
  );
  assert.deepEqual(x.counts, [0, 2, 1]);
  assert.equal(x.simulated, 1);
  assert.equal(x.issues.length, 3);
  assert.deepEqual(x.stats[1], {
    label: "CBS",
    count: 2,
    absolute: 40,
    erp: 150,
    rtc: 150,
  });
});
test("compara totais declarados separadamente e distingue zero de valor ausente", () => {
  const x = xmlSummary(
    [{ erp: [500, 100, 10, 0, 10], rtc: [500, 100, 10, 0, 10] }],
    [500, 101, 10, null, 10],
    labels,
  );
  assert.deepEqual(x.counts, [1, 0, 0]);
  assert.deepEqual(
    x.issues.map((i) => i.status),
    ["Sem total", "Total divergente"],
  );
});
test("nenhum item comparável não é tratado como sucesso", () => {
  const x = xmlSummary([{ issue: "Sem valores" }], null, labels);
  assert.equal(x.compared, 0);
  assert.deepEqual(x.counts, [0, 0, 1]);
});
