export const nominalFields = [
  ["cbs", "CBS nominal (%)"],
  ["ibsEstadual", "IBS estadual nominal (%)"],
  ["ibsMunicipal", "IBS municipal nominal (%)"],
];
export const needsNominalRates = (date) => Number(date.slice(0, 4)) >= 2027;
export const isCalculated = (row) =>
  row?.estadoItem === "CALCULADO" || row?.estadoItem === "CALCULO_SIMULADO";

export function buildSimulationInput(f, id) {
  const sendRates = needsNominalRates(f.date);
  return {
    id,
    versao: "0.0.1",
    dhFatoGerador: f.date + "T12:00:00-03:00",
    uf: f.uf,
    municipio: +f.city,
    itens: f.items.map(({ aliquotasNominais, ...x }, i) => {
      const item = {
        ...x,
        numero: i + 1,
        quantidade: +x.quantidade,
        baseCalculo: +x.baseCalculo,
      };
      if (sendRates) {
        item.aliquotasNominais = Object.fromEntries(
          nominalFields.map(([key, label]) => {
            const value = aliquotasNominais?.[key];
            const rate = Number(value);
            if (value == null || String(value).trim() === "" ||
                !Number.isFinite(rate) || rate < 0 || rate > 100) {
              throw Error(`Item ${i + 1}: informe ${label} entre 0 e 100.`);
            }
            return [key, rate];
          }),
        );
      }
      return item;
    }),
  };
}

export function summarizeSimulation(output, itemCount) {
  const rows = output?.objetos || [];
  const rowsByItem = new Map(rows.map((row) => [Number(row.nObj), row]));
  const itemResults = Array.from({ length: itemCount }, (_, i) => rowsByItem.get(i + 1));
  const good = itemResults.filter(isCalculated).length;
  const bad = itemResults.length - good;
  const simulated = itemResults.some((row) => row?.estadoItem === "CALCULO_SIMULADO");
  const summary = bad
    ? `${bad} pendência(s) • ${good === 0 ? "Nenhum item calculado" : "Total parcial"}`
    : simulated ? "Simulação completa" : "Todos os itens calculados";
  const total = output?.total?.tribCalc?.IBSCBSTot;
  const cbs = Number(total?.gCBS?.vCBS || 0),
    ibs = Number(total?.gIBS?.vIBS || 0);
  return { itemResults, bad, simulated, summary, total, cbs, ibs };
}
