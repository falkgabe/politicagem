"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export type OpcaoTema = { valor: string; nome: string; grupo: "Projetos" | "Gastos da cota" | "Bens"; curto: string };

/** Endereço da página para um tema ("leis", "gastos", "tipo:passagens-aereas"...). */
export function enderecoTema(valor: string, estilo?: string): string {
  const [tema, tipo] = valor.startsWith("tipo:") ? ["categoria", valor.slice(5)] : [valor, ""];
  const p = new URLSearchParams();
  if (tema !== "leis") p.set("tema", tema);
  if (tipo) p.set("tipo", tipo);
  if (estilo) p.set("estilo", estilo);
  const q = p.toString();
  return q ? `/rankings?${q}` : "/rankings";
}

function SelectAgrupado({ opcoes, atual, estilo, className }: { opcoes: OpcaoTema[]; atual: string; estilo?: string; className?: string }) {
  const router = useRouter();
  const grupos = [...new Set(opcoes.map((o) => o.grupo))];
  return (
    <select className={className} value={atual} onChange={(e) => router.replace(enderecoTema(e.target.value, estilo), { scroll: false })}>
      {grupos.map((g) => (
        <optgroup key={g} label={g}>
          {opcoes.filter((o) => o.grupo === g).map((o) => (<option key={o.valor} value={o.valor}>{o.nome}</option>))}
        </optgroup>
      ))}
    </select>
  );
}

/**
 * Três jeitos de escolher o tema (prévia para o Falk escolher um):
 * "frase": uma frase com o tema no meio, que abre a lista ao tocar;
 * "secoes": três seções em texto sublinhado (Projetos, Gastos, Bens) e, embaixo, as opções da seção;
 * "barra": uma barra discreta presa ao topo com uma lista só.
 */
export function SeletorTema({ opcoes, atual, estilo }: { opcoes: OpcaoTema[]; atual: string; estilo: string }) {
  const escolhida = opcoes.find((o) => o.valor === atual) ?? opcoes[0];

  if (estilo === "secoes") {
    const grupos = [...new Set(opcoes.map((o) => o.grupo))];
    const doGrupo = opcoes.filter((o) => o.grupo === escolhida.grupo);
    const visiveis = doGrupo.slice(0, 5);
    const resto = doGrupo.slice(5);
    return (
      <div className="seletor-secoes">
        <nav className="secoes-grupos" aria-label="Tema do ranking">
          {grupos.map((g) => {
            const primeira = opcoes.find((o) => o.grupo === g)!;
            return (
              <Link key={g} href={enderecoTema(primeira.valor, estilo)} scroll={false} aria-current={g === escolhida.grupo ? "page" : undefined}>
                {g}
              </Link>
            );
          })}
        </nav>
        {doGrupo.length > 1 && (
          <nav className="secoes-itens" aria-label={`Opções de ${escolhida.grupo}`}>
            {visiveis.map((o) => (
              <Link key={o.valor} href={enderecoTema(o.valor, estilo)} scroll={false} aria-current={o.valor === escolhida.valor ? "page" : undefined}>
                {o.curto}
              </Link>
            ))}
            {resto.length > 0 && (
              <SelectAgrupado
                className={`secoes-mais${resto.some((o) => o.valor === escolhida.valor) ? " ativo" : ""}`}
                opcoes={[{ valor: "", nome: "Outros tipos…", grupo: escolhida.grupo, curto: "" }, ...resto]}
                atual={resto.some((o) => o.valor === escolhida.valor) ? escolhida.valor : ""}
                estilo={estilo}
              />
            )}
          </nav>
        )}
      </div>
    );
  }

  if (estilo === "barra") {
    return (
      <div className="seletor-barra">
        <label>
          <span>Ranking de</span>
          <SelectAgrupado opcoes={opcoes} atual={escolhida.valor} estilo={estilo} />
        </label>
      </div>
    );
  }

  return (
    <label className="seletor-frase">
      <span className="frase-inicio">Deputados em ordem de</span>
      <span className="frase-escolha">
        <SelectAgrupado opcoes={opcoes} atual={escolhida.valor} estilo={estilo} />
        <span aria-hidden="true" className="frase-texto">{escolhida.nome.charAt(0).toLowerCase() + escolhida.nome.slice(1)}</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="22" height="22"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    </label>
  );
}
