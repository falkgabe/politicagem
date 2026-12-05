// Serve as imagens do carrossel que o robô gerou, para a API do Instagram baixar.
// As imagens ficam na tabela instagram_imagens (leitura pública) e somem alguns dias depois de publicadas.

import { buscar, temBanco } from "@/lib/supabase";

const NOME_VALIDO = /^\d+-\d{12}-\d\.jpg$/;

export async function GET(_pedido: Request, { params }: { params: Promise<{ nome: string }> }) {
  const { nome } = await params;
  if (!temBanco || !NOME_VALIDO.test(nome)) return new Response("Não encontrada", { status: 404 });
  const linhas = await buscar<{ dados: string }>("instagram_imagens", "dados", { nome: `eq.${nome}` }, undefined, 1).catch(() => []);
  const hex = linhas[0]?.dados;
  if (!hex) return new Response("Não encontrada", { status: 404 });
  // O Supabase devolve o bytea como texto "\x..." em hexadecimal.
  const bytes = Buffer.from(hex.replace(/^\\x/, ""), "hex");
  return new Response(bytes, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, immutable" },
  });
}
