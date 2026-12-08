"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { LinhaPartido, Momento } from "@/lib/partidos-historia";

/** Uma linha já filtrada pela página, com o número de deputados de hoje (null quando não se sabe). */
export type LinhaDesenho = LinhaPartido & { deputados: number | null; maisNovo: boolean; semDeputados: boolean };

type Props = { linhas: LinhaDesenho[]; momentos: Momento[]; anoFinal: number };

// O tempo corre para baixo, com mais espaço para os anos em que mais coisa aconteceu.
// Cada par é [ano, pixels por ano a partir dali].
const ESCALA: [number, number][] = [
  [1922, 3],
  [1945, 10],
  [1965, 60], // o salto do AI-2 (1965) para a ARENA e o MDB (1966)
  [1966, 6],
  [1979, 30],
];
const TOPO = 24;
const CURVA = 22; // altura das curvas de separação e de fusão
const MARGEM_ESQ = 46;
const MARGEM_DIR = 34;

function yDoAno(ano: number): number {
  let y = TOPO;
  for (let i = 0; i < ESCALA.length; i++) {
    const [inicio, px] = ESCALA[i];
    const fim = ESCALA[i + 1]?.[0] ?? Infinity;
    if (ano <= inicio) break;
    y += (Math.min(ano, fim) - inicio) * px;
  }
  return y;
}

function anoDoY(y: number): number {
  let atual = TOPO;
  for (let i = 0; i < ESCALA.length; i++) {
    const [inicio, px] = ESCALA[i];
    const fim = ESCALA[i + 1]?.[0] ?? Infinity;
    const altura = (fim - inicio) * px;
    if (y <= atual + altura) return inicio + (y - atual) / px;
    atual += altura;
  }
  return ESCALA[ESCALA.length - 1][0];
}

/** Curva em S de um ponto a outro, saindo e chegando na vertical. */
function curva(x1: number, y1: number, x2: number, y2: number): string {
  const meio = (y1 + y2) / 2;
  return `M${x1},${y1} C${x1},${meio} ${x2},${meio} ${x2},${y2}`;
}

const MARCAS_DE_ANO = [1922, 1945, 1965, 1979, 1990, 2000, 2010, 2020];

export function CascataPartidos({ linhas, momentos, anoFinal }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(360);
  const [ano, setAno] = useState(1922);
  const [escolhida, setEscolhida] = useState<string | null>(null);

  // A largura do desenho acompanha a tela; o texto continua do mesmo tamanho.
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setLargura(Math.max(300, Math.min(el.clientWidth, 720)));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // O ano "lido" é o que está na altura da linha de leitura.
  useEffect(() => {
    const atualizar = () => {
      const el = caixa.current;
      if (!el) return;
      const topo = el.getBoundingClientRect().top;
      // A linha de leitura fica a 55% da altura da tela; em telas altas, em que o desenho já começa acima
      // disso com a página no topo, ela sobe para o começo do desenho. Assim a leitura sempre começa em 1922.
      const topoNaPagina = topo + window.scrollY;
      const leitura = Math.min(window.innerHeight * 0.55, topoNaPagina);
      const y = leitura - topo;
      setAno(Math.max(1922, Math.min(anoFinal + 0.99, anoDoY(y))));
    };
    atualizar();
    window.addEventListener("scroll", atualizar, { passive: true });
    window.addEventListener("resize", atualizar);
    return () => {
      window.removeEventListener("scroll", atualizar);
      window.removeEventListener("resize", atualizar);
    };
  }, [anoFinal]);

  const colunas = useMemo(() => {
    const todas = linhas.map((l) => l.coluna);
    return { min: Math.min(...todas), max: Math.max(...todas) };
  }, [linhas]);
  const passo = (largura - MARGEM_ESQ - MARGEM_DIR) / Math.max(1, colunas.max - colunas.min);
  const x = (coluna: number) => MARGEM_ESQ + (coluna - colunas.min) * passo;
  const yHoje = yDoAno(anoFinal + 1);
  const altura = yHoje + 110;
  const porId = useMemo(() => new Map(linhas.map((l) => [l.id, l])), [linhas]);

  // Desenho de cada linha: o tronco, as curvas de origem e de destino e os nomes.
  const desenho = useMemo(() => {
    const troncos: { id: string; d: string; tracejado: boolean; fraca: boolean }[] = [];
    const ligacoes: { id: string; d: string; tipo: "cheia" | "pontilhada"; fraca: boolean }[] = [];
    const gotas: { id: string; cx: number; cy: number; novo: boolean; fraca: boolean }[] = [];
    const fins: { id: string; x: number; y: number }[] = [];
    const rotulos: { id: string; x: number; y: number; texto: string; principal: boolean; fraca: boolean }[] = [];
    const ocupados: { x1: number; x2: number; y1: number; y2: number }[] = [];

    const rotular = (id: string, xx: number, yy: number, texto: string, principal: boolean, fraca: boolean) => {
      const w = texto.length * (principal ? 6.9 : 6) + 4;
      let y = yy;
      // Desce o nome até ele não cobrir outro nome.
      for (let i = 0; i < 12; i++) {
        const caixa = { x1: xx + 4, x2: xx + 4 + w, y1: y - 10, y2: y + 3 };
        if (!ocupados.some((o) => o.x1 < caixa.x2 && caixa.x1 < o.x2 && o.y1 < caixa.y2 && caixa.y1 < o.y2)) {
          ocupados.push(caixa);
          break;
        }
        y += 13;
      }
      rotulos.push({ id, x: xx + 5, y, texto, principal, fraca });
    };

    const ordenadas = [...linhas].sort((a, b) => a.inicio - b.inicio || a.coluna - b.coluna);
    for (const l of ordenadas) {
      const lx = x(l.coluna);
      const temCisao = l.origem?.some((o) => o.tipo === "cisao" && porId.has(o.de));
      const y0 = yDoAno(l.inicio) + (temCisao ? CURVA : 0);
      const fimAno = l.fim === null ? anoFinal + 1 : l.fim;
      const vaiJuntar = l.destino && l.destino.tipo !== "extincao" && porId.has(l.destino.para);
      const y1 = yDoAno(fimAno) - (vaiJuntar ? CURVA : 0);
      const fraca = l.semDeputados;

      // Tronco, em pedaços: cheio quando legal, tracejado quando clandestino.
      const cortes = new Set<number>([y0, y1]);
      for (const [a, b] of l.clandestino ?? []) {
        cortes.add(Math.min(Math.max(yDoAno(a), y0), y1));
        cortes.add(Math.min(Math.max(yDoAno(b), y0), y1));
      }
      const pontos = [...cortes].sort((a, b) => a - b);
      for (let i = 0; i < pontos.length - 1; i++) {
        const meio = anoDoY((pontos[i] + pontos[i + 1]) / 2);
        const tracejado = (l.clandestino ?? []).some(([a, b]) => meio >= a && meio < b);
        troncos.push({ id: l.id, d: `M${lx},${pontos[i]} L${lx},${pontos[i + 1]}`, tracejado, fraca });
      }

      // De onde veio.
      for (const o of l.origem ?? []) {
        const pai = porId.get(o.de);
        if (!pai) continue;
        if (o.tipo === "cisao") {
          ligacoes.push({ id: l.id, d: curva(x(pai.coluna), yDoAno(l.inicio), lx, y0), tipo: "cheia", fraca });
        } else {
          ligacoes.push({ id: l.id, d: curva(x(pai.coluna), yDoAno(pai.fim ?? l.inicio), lx, yDoAno(l.inicio)), tipo: "pontilhada", fraca });
        }
      }
      if (!temCisao && !(l.origem ?? []).some((o) => porId.has(o.de))) {
        gotas.push({ id: l.id, cx: lx, cy: y0, novo: l.maisNovo, fraca });
      }

      // Para onde foi.
      if (l.destino && vaiJuntar) {
        const alvo = porId.get(l.destino.para)!;
        ligacoes.push({ id: l.id, d: curva(lx, y1, x(alvo.coluna), yDoAno(fimAno)), tipo: "cheia", fraca });
      } else if (l.fim !== null) {
        fins.push({ id: l.id, x: lx, y: y1 });
      }

      // Nomes: o primeiro no começo da linha; as mudanças de nome na altura do ano.
      l.nomes.forEach((n, i) => {
        const yy = i === 0 ? y0 + 12 : yDoAno(n.ano) + 4;
        rotular(l.id, lx, yy, i === 0 ? n.sigla : `→ ${n.sigla}`, i === 0, fraca);
      });
    }
    return { troncos, ligacoes, gotas, fins, rotulos };
  }, [linhas, porId, passo, anoFinal]); // eslint-disable-line react-hooks/exhaustive-deps

  const vivas = linhas.filter((l) => l.fim === null);
  const momento = [...momentos].reverse().find((m) => m.ano <= Math.floor(ano)) ?? momentos[0];
  const linhaEscolhida = escolhida ? porId.get(escolhida) : null;
  const yLeitura = yDoAno(ano);
  const anoMostrado = Math.min(Math.floor(ano), anoFinal);

  return (
    <div className="cascata">
      <div className="cascata-legenda" aria-live="polite">
        {linhaEscolhida ? (
          <>
            <div className="cascata-legenda-topo">
              <span className="cascata-ano">{linhaEscolhida.nomes[linhaEscolhida.nomes.length - 1].sigla}</span>
              <button type="button" className="cascata-fechar" onClick={() => setEscolhida(null)}>Voltar à história</button>
            </div>
            <p className="cascata-titulo">
              {linhaEscolhida.nomes.map((n) => `${n.sigla} (${n.ano})`).join(" → ")}
              {linhaEscolhida.fim !== null && ` · até ${linhaEscolhida.fim}`}
            </p>
            <p className="cascata-texto">
              {linhaEscolhida.nota}
              {linhaEscolhida.deputados !== null && linhaEscolhida.fim === null &&
                ` Hoje: ${linhaEscolhida.deputados} ${linhaEscolhida.deputados === 1 ? "deputado" : "deputados"}.`}
            </p>
          </>
        ) : (
          <>
            <div className="cascata-legenda-topo">
              <span className="cascata-ano">{anoMostrado}</span>
              <span className="cascata-titulo">{momento.titulo}</span>
            </div>
            <p className="cascata-texto">{momento.texto}</p>
          </>
        )}
      </div>

      <div className="cascata-desenho" ref={caixa}>
        <svg
          width={largura}
          height={altura}
          viewBox={`0 0 ${largura} ${altura}`}
          role="img"
          aria-label="Árvore dos partidos de 1922 até hoje. A lista abaixo do desenho traz as mesmas informações em texto."
        >
          {/* Faixa do bipartidarismo */}
          <rect x={0} y={yDoAno(1965)} width={largura} height={yDoAno(1980) - yDoAno(1965)} className="cascata-faixa" />
          <text x={largura - 6} y={yDoAno(1965) + 16} className="cascata-faixa-texto" textAnchor="end">AI-2: partidos extintos</text>
          <text x={largura - 6} y={yDoAno(1966) + 16} className="cascata-faixa-texto" textAnchor="end">Só ARENA e MDB</text>

          {/* Anos */}
          {MARCAS_DE_ANO.map((a) => (
            <g key={a}>
              <line x1={MARGEM_ESQ - 8} x2={largura} y1={yDoAno(a)} y2={yDoAno(a)} className="cascata-grade" />
              <text x={0} y={yDoAno(a) + 4} className="cascata-eixo">{a}</text>
            </g>
          ))}
          <text x={0} y={yHoje + 4} className="cascata-eixo cascata-eixo-hoje">Hoje</text>

          {/* Duas camadas: tudo em cinza claro e, por cima, em azul só o que já passou na leitura. */}
          <defs>
            <clipPath id="cascata-lido">
              <rect x={0} y={0} width={largura} height={yLeitura} />
            </clipPath>
          </defs>
          {(["base", "lido"] as const).map((camada) => (
            <g key={camada} className={`cascata-camada-${camada}`} clipPath={camada === "lido" ? "url(#cascata-lido)" : undefined}>
              {desenho.ligacoes.map((l, i) => (
                <path key={`l${i}`} d={l.d} className={`cascata-ligacao ${l.tipo} ${l.fraca ? "fraca" : ""} ${escolhida === l.id ? "escolhida" : ""}`} />
              ))}
              {desenho.troncos.map((t, i) => (
                <path key={`t${i}`} d={t.d} className={`cascata-tronco ${t.tracejado ? "tracejado" : ""} ${t.fraca ? "fraca" : ""} ${escolhida === t.id ? "escolhida" : ""}`} />
              ))}
              {desenho.gotas.map((g) => (
                <circle key={g.id} cx={g.cx} cy={g.cy} r={4} className={`cascata-gota ${g.novo ? "novo" : ""} ${g.fraca ? "fraca" : ""}`} />
              ))}
              {desenho.fins.map((f) => (
                <line key={f.id} x1={f.x - 5} x2={f.x + 5} y1={f.y} y2={f.y} className="cascata-fim" />
              ))}
            </g>
          ))}

          {/* Linha de leitura */}
          <line x1={MARGEM_ESQ - 8} x2={largura} y1={yLeitura} y2={yLeitura} className="cascata-leitura" />

          {/* Nomes */}
          {desenho.rotulos.map((r, i) => (
            <text
              key={`r${i}`}
              x={r.x}
              y={r.y}
              className={`cascata-rotulo ${r.principal ? "principal" : ""} ${r.fraca ? "fraca" : ""} ${yDoAno(anoDoY(r.y)) <= yLeitura ? "lido" : ""}`}
            >
              {r.texto}
            </text>
          ))}

          {/* Os partidos de hoje, no pé de cada linha */}
          {vivas.map((l) => {
            const ultimo = l.nomes[l.nomes.length - 1];
            const texto = l.deputados === null ? ultimo.sigla : `${ultimo.sigla} · ${l.deputados}`;
            return (
              <g key={l.id} transform={`translate(${x(l.coluna)}, ${yHoje + 8})`}>
                <circle r={4} cy={-8} className={`cascata-foz ${l.maisNovo ? "novo" : ""} ${l.semDeputados ? "fraca" : ""}`} />
                <text transform="rotate(90)" x={4} y={4} className={`cascata-rotulo-hoje ${l.maisNovo ? "novo" : ""} ${l.semDeputados ? "fraca" : ""}`}>
                  {texto}
                </text>
              </g>
            );
          })}

          {/* Áreas de toque: cada linha abre a sua história na legenda */}
          {linhas.map((l) => {
            const lx = x(l.coluna);
            const y0 = yDoAno(l.inicio);
            const y1 = l.fim === null ? yHoje + 70 : yDoAno(l.fim);
            return (
              <rect
                key={`toque-${l.id}`}
                x={lx - Math.max(6, passo / 2)}
                y={y0 - 4}
                width={Math.max(12, passo)}
                height={y1 - y0 + 8}
                className="cascata-toque"
                onClick={() => setEscolhida(l.id === escolhida ? null : l.id)}
              >
                <title>{l.nomes.map((n) => n.sigla).join(" → ")}</title>
              </rect>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
