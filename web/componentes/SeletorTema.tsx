"use client";

import { useRouter } from "next/navigation";

export type OpcaoTema = { valor: string; nome: string; grupo: "Presença" | "Projetos" | "Gastos da cota" | "Bens"; curto: string };

/** Endereço da página para um tema ("leis", "gastos", "tipo:passagens-aereas"...). */
export function enderecoTema(valor: string): string {
  const [tema, tipo] = valor.startsWith("tipo:") ? ["categoria", valor.slice(5)] : [valor, ""];
  const p = new URLSearchParams();
  if (tema !== "leis") p.set("tema", tema);
  if (tipo) p.set("tipo", tipo);
  const q = p.toString();
  return q ? `/rankings?${q}` : "/rankings";
}

function SelectAgrupado({ opcoes, atual }: { opcoes: OpcaoTema[]; atual: string }) {
  const router = useRouter();
  const grupos = [...new Set(opcoes.map((o) => o.grupo))];
  return (
    <select value={atual} aria-label="Tema do ranking" onChange={(e) => router.replace(enderecoTema(e.target.value), { scroll: false })}>
      {grupos.map((g) => (
        <optgroup key={g} label={g}>
          {opcoes.filter((o) => o.grupo === g).map((o) => (<option key={o.valor} value={o.valor}>{o.nome}</option>))}
        </optgroup>
      ))}
    </select>
  );
}

/**
 * O tema escolhido aparece grande e sublinhado dentro de uma frase. Por cima dele fica uma lista
 * (invisível) com todos os temas: ao tocar, abre a lista nativa do celular ou do navegador.
 */
export function SeletorTema({ opcoes, atual }: { opcoes: OpcaoTema[]; atual: string }) {
  const escolhida = opcoes.find((o) => o.valor === atual) ?? opcoes[0];
  return (
    <label className="seletor-frase">
      <span className="frase-inicio">Deputados em ordem de</span>
      <span className="frase-escolha">
        <SelectAgrupado opcoes={opcoes} atual={escolhida.valor} />
        <span aria-hidden="true" className="frase-texto">{escolhida.nome.charAt(0).toLowerCase() + escolhida.nome.slice(1)}</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="22" height="22"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    </label>
  );
}
