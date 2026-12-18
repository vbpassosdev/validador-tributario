import test from "node:test";
import assert from "node:assert/strict";
import { importFile, guess, prepare, checkBatch, sample } from "./produtos.js";

test("CSV e recomposição opcional de zeros fiscais", async () => {
  const csv =
    'Descrição;NCM;CST IBS/CBS;cClassTrib;Código\r\n"A;B";0101.21.00;0;1;001';
  const [{ data }] = await importFile(new File([csv], "cadastro.csv"));
  const columns = guess(data[0]);
  assert.equal(prepare(data, columns, false)[0].trib, "1");
  assert.deepEqual(prepare(data, columns, true)[0], {
    line: 2,
    name: "A;B",
    ncm: "01012100",
    cst: "000",
    trib: "000001",
    id: "001",
  });
});
test("valida tabelas, separa indisponibilidade e consulta combinações distintas uma vez", async (t) => {
  const rows = prepare([...sample, sample[1]], guess(sample[0]), false);
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    if (url.includes("/vigentes"))
      return Response.json([{ ncm: "24021000" }, { ncm: "01012100" }]);
    if (url.includes("situacoes-tributarias"))
      return Response.json([
        { codigo: "000", classificacoesTributarias: [{ codigo: "000001" }] },
        { codigo: "200", classificacoesTributarias: [{ codigo: "200003" }] },
      ]);
    if (url.includes("01012100")) return new Response("", { status: 503 });
    const { ncm, cClassTrib } = Object.fromEntries(
      new URL(url, "https://example.org").searchParams,
    );
    return Response.json({ ncm, cClassTrib, valido: cClassTrib === "000001" });
  });
  const output = await checkBatch(
    rows,
    "2026-01-01",
    new AbortController().signal,
    () => {},
  );
  assert.equal(calls.length, 5);
  assert.deepEqual(
    output.map((r) => r.status),
    [
      "Compatível",
      "Não verificado",
      "Inconsistente",
      "Inconsistente",
      "Incompleto",
      "Inconsistente",
      "Compatível",
    ],
  );
});
