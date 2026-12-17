import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSimulationInput, needsNominalRates, summarizeSimulation,
} from "./simulation.js";

const id = "00000000000040008000000000000001";
const rates = { cbs: "10.4", ibsEstadual: "0.05", ibsMunicipal: "0.05" };
const item = {
  ncm: "39241000", cst: "000", cClassTrib: "000001", unidade: "UN",
  quantidade: "1", baseCalculo: "1000", aliquotasNominais: rates,
};
const form = (date, ...items) => ({ date, uf: "RS", city: "4314902", items });
const fixture = (objetos, cbs, ibs) => ({
  objetos,
  total: { tribCalc: { IBSCBSTot: { gCBS: { vCBS: cbs }, gIBS: { vIBS: ibs } } } },
});
const row = (nObj, estadoItem) => ({ nObj, estadoItem });

test("31/12/2026 omite alíquotas, mesmo depois de preencher janeiro", () => {
  assert.equal(needsNominalRates("2026-12-31"), false);
  const sent = buildSimulationInput(form("2026-12-31", item), id);
  assert.deepEqual(sent, {
    id, versao: "0.0.1", dhFatoGerador: "2026-12-31T12:00:00-03:00",
    uf: "RS", municipio: 4314902,
    itens: [{ ncm: "39241000", cst: "000", cClassTrib: "000001",
      unidade: "UN", quantidade: 1, baseCalculo: 1000, numero: 1 }],
  });
  const result = summarizeSimulation(fixture([row(1, "CALCULADO")], "9.00", "1.00"), 1);
  assert.deepEqual([result.summary, result.simulated, result.cbs, result.ibs],
    ["Todos os itens calculados", false, 9, 1]);
});

test("01/01/2027 envia alíquotas por item e preserva zero", () => {
  assert.equal(needsNominalRates("2027-01-01"), true);
  const zero = { ...item, aliquotasNominais: { cbs: "0", ibsEstadual: "0", ibsMunicipal: "0" } };
  const sent = buildSimulationInput(form("2027-01-01", item, zero), id);
  assert.equal(sent.dhFatoGerador, "2027-01-01T12:00:00-03:00");
  assert.equal("dataHoraEmissao" in sent, false);
  assert.deepEqual(sent.itens.map(({ numero, aliquotasNominais }) => [numero, aliquotasNominais]), [
    [1, { cbs: 10.4, ibsEstadual: 0.05, ibsMunicipal: 0.05 }],
    [2, { cbs: 0, ibsEstadual: 0, ibsMunicipal: 0 }],
  ]);
});

test("janeiro rejeita alíquota ausente, vazia, inválida ou fora da faixa", () => {
  for (const cbs of [undefined, "", "  ", "NaN", "-1", "101"]) {
    assert.throws(() => buildSimulationInput(form("2027-01-01", {
      ...item, aliquotasNominais: { ...rates, cbs },
    }), id), /Item 1: informe CBS nominal/);
  }
});

test("cálculo simulado completo não tem pendências", () => {
  const o = fixture([row(1, "CALCULO_SIMULADO")], "104.00", "1.00");
  const result = summarizeSimulation(o, 1);
  assert.deepEqual([result.summary, result.bad, result.simulated, result.cbs, result.ibs],
    ["Simulação completa", 0, true, 104, 1]);
});

test("simulação com falha de outro item exibe total parcial", () => {
  const o = fixture([row(2, "INCONSISTENCIA_ENTRADA"), row(1, "CALCULO_SIMULADO")], "104.00", "1.00");
  const result = summarizeSimulation(o, 2);
  assert.deepEqual(result.itemResults.map(r => r.nObj), [1, 2]);
  assert.deepEqual([result.summary, result.bad, result.simulated],
    ["1 pendência(s) • Total parcial", 1, true]);
});

test("sem retorno ou sem itens calculados não anuncia total parcial", () => {
  assert.equal(summarizeSimulation({ objetos: [row(2, "FALHA_TECNICA")] }, 2).summary,
    "2 pendência(s) • Nenhum item calculado");
});
