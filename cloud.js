import { createClient } from "@supabase/supabase-js";
import { loadRecords, prefix } from "./historico";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db =
  url && key ? createClient(url, key, { auth: { flowType: "pkce" } }) : null;

export async function listCompanies() {
  const { data, error } = await db
    .from("rtc_empresas")
    .select("id,nome")
    .order("nome");
  if (error) throw error;
  return data;
}
export async function createCompany(nome) {
  const { data, error } = await db
    .from("rtc_empresas")
    .insert({ nome: nome.trim() })
    .select("id,nome")
    .single();
  if (error) throw error;
  return data;
}
export async function listHistory(company) {
  const items = new Map();
  let cursor;
  while (true) {
    let query = db
      .from("rtc_validacoes")
      .select("id,resumo")
      .eq("empresa_id", company)
      .order("id")
      .limit(250);
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query;
    if (error) throw error;
    if (!data.length) break;
    for (const row of data)
      items.set(prefix + row.id, JSON.stringify(row.resumo));
    if (data.length < 250) break;
    cursor = data.at(-1).id;
  }
  const keys = [...items.keys()];
  return loadRecords({
    length: keys.length,
    key: (i) => keys[i],
    getItem: (k) => items.get(k),
  });
}
export async function sendHistory(company, entries) {
  for (let i = 0; i < entries.length; i += 100) {
    const rows = entries
      .slice(i, i + 100)
      .map((resumo) => ({ empresa_id: company, id: resumo.id, resumo }));
    const { error } = await db
      .from("rtc_validacoes")
      .upsert(rows, { onConflict: "empresa_id,id", ignoreDuplicates: true });
    if (error) throw error;
  }
}
export async function deleteHistory(company, entries) {
  for (let i = 0; i < entries.length; i += 80) {
    const ids = entries.slice(i, i + 80).map((e) => e.id);
    const { error } = await db
      .from("rtc_validacoes")
      .delete()
      .eq("empresa_id", company)
      .in("id", ids);
    if (error) throw error;
  }
}
