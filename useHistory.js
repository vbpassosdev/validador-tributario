import { useEffect, useState } from "react";
import { prefix, loadRecords, summarize } from "./historico";

function read() {
  try {
    return loadRecords(window.localStorage);
  } catch {
    return { records: [], unavailable: true };
  }
}
export function useHistory() {
  const [data, set] = useState(read);
  const [error, fail] = useState("");
  useEffect(() => {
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
          " registro(s) do histórico deste navegador? Esta ação não pode ser desfeita.",
      )
    )
      return;
    try {
      for (const entry of entries)
        window.localStorage.removeItem(prefix + entry.id);
      fail("");
    } catch {
      fail("O navegador não permitiu remover os registros.");
    }
    set(read());
  }
  return { ...data, record, remove, error };
}
