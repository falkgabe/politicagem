"use client";

import Link from "next/link";
import { useState } from "react";

import type { DeputadoExemplo } from "@/lib/destaques";

import { corDaRegiao } from "./cores";
import { Foto } from "./Foto";
import { LinhaComparacao } from "./LinhaComparacao";
import { useVisivel } from "./Revelar";

/**
 * Um deputado de verdade, sorteado, com os números do resumo da página dele. As barras crescem quando o
 * bloco aparece na tela, e o botão troca por outro deputado sorteado.
 */
export function ExemploDeputado({ deputados }: { deputados: DeputadoExemplo[] }) {
  const [i, setI] = useState(0);
  const [ref, visivel] = useVisivel<HTMLDivElement>();
  const d = deputados[i];
  if (!d) return null;
  return (
    <div ref={ref} className={`exemplo-deputado revelar ${visivel ? "visivel" : ""}`}>
      <div className="exemplo-cabeca">
        <span className="exemplo-faixa" style={{ background: corDaRegiao(d.sigla_uf) }} aria-hidden="true" />
        <Foto url={d.url_foto} nome={d.nome} className="exemplo-foto" />
        <div>
          <span className="exemplo-sorteado">Sorteado hoje</span>
          <strong>{d.nome}</strong>
          <span className="meta">{[d.sigla_partido, d.sigla_uf].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
      {/* A chave força as barras a começarem do zero de novo a cada troca de deputado. */}
      <div key={d.id} className="exemplo-indicadores">
        {d.indicadores.map((x) => (
          <LinhaComparacao key={x.rotulo} {...x} nome={d.nome} />
        ))}
      </div>
      <div className="exemplo-acoes">
        <Link className="botao" href={`/deputado/${d.id}`}>Ver a página completa</Link>
        {deputados.length > 1 && (
          <button type="button" className="botao botao-claro" onClick={() => setI((i + 1) % deputados.length)}>
            Sortear outro
          </button>
        )}
      </div>
    </div>
  );
}
