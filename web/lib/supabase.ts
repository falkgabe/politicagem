// Leitura do banco pela API REST do Supabase, só com a chave pública (o banco só permite leitura).

// Aceita os nomes com ou sem "PUBLIC": o site só lê o banco no servidor, então os dois funcionam.
const URL_INFORMADA = process.env.NEXT_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
// Aceita a URL com barra no fim ou já com "/rest/v1" (os dois formatos aparecem no painel do Supabase).
const URL_BASE = URL_INFORMADA?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const CHAVE = (process.env.NEXT_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)?.trim();

/** Sem as duas variáveis, o site mostra dados de exemplo (útil para testar sem o banco). */
export const temBanco = Boolean(URL_BASE && CHAVE);

const POR_PAGINA = 1000; // limite de linhas por resposta do Supabase
const REVALIDAR_SEGUNDOS = 60 * 60; // os dados mudam uma vez por noite

/**
 * Busca todas as linhas de uma tabela ou view, página por página.
 * `filtros` segue a sintaxe do PostgREST, por exemplo { ano: "eq.2026" }.
 */
export async function buscar<T>(
  tabela: string,
  colunas: string,
  filtros: Record<string, string> = {},
  ordem?: string,
  /** Quantas linhas no máximo (por padrão, todas). */
  maximo?: number,
): Promise<T[]> {
  if (!temBanco) throw new Error("Banco não configurado");
  const linhas: T[] = [];
  for (let inicio = 0; ; inicio += POR_PAGINA) {
    const params = new URLSearchParams({ select: colunas, ...filtros });
    if (ordem) params.set("order", ordem);
    params.set("limit", String(maximo ? Math.min(maximo, POR_PAGINA) : POR_PAGINA));
    params.set("offset", String(inicio));
    const resposta = await fetch(`${URL_BASE}/rest/v1/${tabela}?${params}`, {
      headers: { apikey: CHAVE!, Authorization: `Bearer ${CHAVE}` },
      next: { revalidate: REVALIDAR_SEGUNDOS },
    });
    if (!resposta.ok) {
      throw new Error(`Erro ao ler ${tabela}: ${resposta.status} ${await resposta.text()}`);
    }
    const pagina = (await resposta.json()) as T[];
    linhas.push(...pagina);
    if (pagina.length < POR_PAGINA || (maximo && linhas.length >= maximo)) return maximo ? linhas.slice(0, maximo) : linhas;
  }
}
