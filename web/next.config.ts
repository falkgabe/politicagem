import type { NextConfig } from "next";

// Na Vercel, em produção, o site precisa das chaves do Supabase. Sem elas ele mostraria os dados de exemplo
// inventados para todo mundo; melhor a publicação falhar com uma mensagem clara.
if (
  process.env.VERCEL_ENV === "production" &&
  !(
    (process.env.NEXT_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    (process.env.NEXT_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  )
) {
  throw new Error(
    "Faltam NEXT_SUPABASE_URL e NEXT_SUPABASE_PUBLISHABLE_KEY nas Environment Variables da Vercel.",
  );
}

const config: NextConfig = {
  poweredByHeader: false,
};

export default config;
