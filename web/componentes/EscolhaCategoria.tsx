"use client";

import { useRouter } from "next/navigation";

/** Lista de tipos de despesa da cota; ao escolher um, o ranking muda para ele. */
export function EscolhaCategoria({ tipos, escolhido }: { tipos: { slug: string; nome: string }[]; escolhido: string }) {
  const router = useRouter();
  return (
    <label className="escolha-tipo">
      Tipo de despesa
      <select
        value={escolhido}
        onChange={(e) => router.replace(`/rankings?tema=categoria&tipo=${e.target.value}`, { scroll: false })}
      >
        {tipos.map((t) => (<option key={t.slug} value={t.slug}>{t.nome}</option>))}
      </select>
    </label>
  );
}
