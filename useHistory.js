import { useEffect, useState, useRef } from "react";
import { listHistory, sendHistory, deleteHistory } from "./cloud";
import { prefix, loadRecords, summarize } from "./historico";

function read() {
  try {
    return loadRecords(window.localStorage);
  } catch {
    return { records: [], unavailable: true };
  }
}
export function useHistory(company) {
  const [data, set] = useState(() => (company ? { records: [] } : read()));
  const [error, fail] = useState("");
  const [syncing, busy] = useState(!!company);
  const [notice, notify] = useState("");
  const pending = useRef(new Map());
  const revision = useRef(0);
  async function sync(action) {
    const n = ++revision.current;
    busy(true);
    try {
      if (action) await action();
      const waiting = [...pending.current.values()];
      if (waiting.length) {
        await sendHistory(company.id, waiting);
        waiting.forEach((e) => pending.current.delete(e.id));
      }
      const result = await listHistory(company.id);
      if (n === revision.current) {
        set(result);
        fail("");
      }
    } catch {
      if (n === revision.current)
        fail(
          pending.current.size
            ? "Há validações não sincronizadas. Tente novamente antes de sair ou trocar de empresa."
            : "Não foi possível sincronizar o histórico. Confira a conexão e atualize os dados.",
        );
    } finally {
      if (n === revision.current) busy(false);
    }
  }
  useEffect(() => {
    if (company) {
      const refresh = () => sync();
      refresh();
      window.addEventListener("focus", refresh);
      return () => window.removeEventListener("focus", refresh);
    }
    function update(e) {
      if (!e.key || e.key.startsWith(prefix)) set(read());
    }
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  function record(kind, result, version) {
    if (!result) return;
    try {
      const entry = summarize(kind, result, version);
      if (company) {
        pending.current.set(entry.id, entry);
        notify("");
        sync();
        return;
      }
      window.localStorage.setItem(prefix + entry.id, JSON.stringify(entry));
      set(read());
      fail("");
    } catch {
      fail(
        "O resultado está disponível nesta aba, mas não foi salvo no histórico. Confira o espaço e as permissões do navegador.",
      );
    }
  }
  function remove(entries) {
    if (
      !window.confirm(
        "Excluir " +
          entries.length +
          (company
            ? " registro(s) da empresa " +
              company.nome +
              " em todos os dispositivos?"
            : " registro(s) do histórico deste navegador?") +
          " Esta ação não pode ser desfeita.",
      )
    )
      return;
    if (company) {
      notify("");
      return sync(() => deleteHistory(company.id, entries));
    }
    try {
      for (const entry of entries)
        window.localStorage.removeItem(prefix + entry.id);
      fail("");
    } catch {
      fail("O navegador não permitiu remover os registros.");
    }
    set(read());
  }
  function copyLocal() {
    const local = read();
    if (!local.records.length) {
      notify("Nenhum resumo local disponível para copiar.");
      return;
    }
    if (
      !window.confirm(
        "Copiar todos os " +
          local.records.length +
          " resumos deste navegador para " +
          company.nome +
          "? Confirme apenas se todos pertencem a esta empresa. Os originais locais serão mantidos.",
      )
    )
      return;
    notify("");
    sync(async () => {
      await sendHistory(company.id, local.records);
      notify("Cópia concluída. Registros já existentes foram mantidos.");
    });
  }
  return {
    ...data,
    record,
    remove,
    error,
    company,
    syncing,
    refresh: () => sync(),
    copyLocal,
    notice,
  };
}
