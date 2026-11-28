"use client";

import { useState } from "react";

/** Foto oficial da Câmara; se não carregar, mostra uma silhueta. */
export function Foto({ url, nome, className }: { url: string | null; nome: string; className?: string }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <span className={`foto ${className ?? ""}`}>
      {url && !falhou ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Foto oficial de ${nome}`} loading="lazy" onError={() => setFalhou(true)} />
      ) : (
        <svg viewBox="0 0 120 150" role="img" aria-label={`Sem foto de ${nome}`}>
          <circle cx="60" cy="52" r="30" fill="#c9c9c1" />
          <path d="M8 150c4-38 26-58 52-58s48 20 52 58z" fill="#c9c9c1" />
        </svg>
      )}
    </span>
  );
}
