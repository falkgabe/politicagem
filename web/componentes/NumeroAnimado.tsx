"use client";

import { useEffect, useState } from "react";

import { formatarNumero, formatarReaisCurto } from "@/lib/formato";

import { useVisivel } from "./Revelar";

const FORMATOS = {
  inteiro: (v: number) => formatarNumero(Math.round(v)),
  reais: (v: number) => formatarReaisCurto(v),
  porcento: (v: number) => `${Math.round(v)}%`,
};

/**
 * Um número que conta de zero até o valor quando aparece na tela.
 * Sem JavaScript, ou para quem pediu menos movimento no aparelho, mostra direto o valor final.
 */
export function NumeroAnimado({ valor, formato = "inteiro", duracao = 1400 }: { valor: number; formato?: keyof typeof FORMATOS; duracao?: number }) {
  const [ref, visivel] = useVisivel<HTMLSpanElement>();
  const [atual, setAtual] = useState(valor);
  const [comecou, setComecou] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setAtual(0);
    setComecou(true);
  }, []);

  useEffect(() => {
    if (!visivel || !comecou) return;
    let quadro = 0;
    const inicio = performance.now();
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      setAtual(valor * (1 - Math.pow(1 - t, 3)));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [visivel, comecou, valor, duracao]);

  const texto = FORMATOS[formato](atual);
  return (
    <span ref={ref} className="numero-animado">
      {/* Leitores de tela ouvem só o valor final, não a contagem. */}
      <span aria-hidden="true">{texto}</span>
      <span className="so-leitor">{FORMATOS[formato](valor)}</span>
    </span>
  );
}
