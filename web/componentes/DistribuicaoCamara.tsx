"use client";

import { useMemo, useState } from "react";

export type BancadaPartido = {
  id: string;
  sigla: string;
  nome: string;
  deputados: number;
  fundacao: number;
  maisNovo: boolean;
  /** Endereço da árvore filtrada por este partido. */
  link: string;
};

type Props = { bancadas: BancadaPartido[] };

const LARGURA = 360;
const RAIO_EXTERNO = 170;
const RAIO_INTERNO = 84;
const FILEIRAS = 12;

type Cadeira = { x: number; y: number; angulo: number };

/**
 * As cadeiras em meia-lua: cada fileira tem cadeiras na proporção do seu raio, e os partidos ocupam
 * fatias da esquerda para a direita, do maior para o menor.
 */
function cadeiras(total: number): Cadeira[] {
  const raios = Array.from({ length: FILEIRAS }, (_, i) => RAIO_INTERNO + (i * (RAIO_EXTERNO - RAIO_INTERNO)) / (FILEIRAS - 1));
  const somaRaios = raios.reduce((a, b) => a + b, 0);
  const porFileira = raios.map((r) => Math.round((total * r) / somaRaios));
  // Ajusta o arredondamento na fileira de fora.
  porFileira[FILEIRAS - 1] += total - porFileira.reduce((a, b) => a + b, 0);
  const lista: Cadeira[] = [];
  raios.forEach((r, i) => {
    const n = porFileira[i];
    for (let j = 0; j < n; j++) {
      const angulo = Math.PI - (Math.PI * j) / Math.max(1, n - 1);
      lista.push({ x: LARGURA / 2 + r * Math.cos(angulo), y: RAIO_EXTERNO + 8 - r * Math.sin(angulo), angulo });
    }
  });
  // Da esquerda para a direita; no mesmo ângulo, de dentro para fora.
  return lista.sort((a, b) => b.angulo - a.angulo || a.y - b.y);
}

export function DistribuicaoCamara({ bancadas }: Props) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const ordenadas = useMemo(() => [...bancadas].sort((a, b) => b.deputados - a.deputados || a.sigla.localeCompare(b.sigla, "pt-BR")), [bancadas]);
  const total = ordenadas.reduce((s, b) => s + b.deputados, 0);
  const maior = ordenadas[0]?.deputados ?? 1;
  const metade = Math.floor(total / 2) + 1;

  const assentos = useMemo(() => {
    const lugares = cadeiras(total);
    const dono: { x: number; y: number; partido: string; tom: number }[] = [];
    let k = 0;
    ordenadas.forEach((b, i) => {
      for (let j = 0; j < b.deputados; j++, k++) dono.push({ ...lugares[k], partido: b.id, tom: i % 2 });
    });
    return dono;
  }, [ordenadas, total]);

  const atual = escolhido ? ordenadas.find((b) => b.id === escolhido) : null;
  const alternar = (id: string) => setEscolhido((e) => (e === id ? null : id));

  return (
    <div className="camara">
      <figure className="camara-meia-lua">
        <svg viewBox={`0 0 ${LARGURA} ${RAIO_EXTERNO + 16}`} role="img" aria-label={`As ${total} cadeiras da Câmara, divididas entre ${ordenadas.length} partidos. A lista abaixo traz os mesmos números.`}>
          {assentos.map((a, i) => (
            <circle
              key={i}
              cx={a.x}
              cy={a.y}
              r={3.6}
              className={`camara-cadeira tom-${a.tom} ${atual ? (atual.id === a.partido ? "escolhida" : "apagada") : ""}`}
              onClick={() => alternar(a.partido)}
            />
          ))}
        </svg>
        <figcaption className="camara-centro" aria-live="polite">
          {atual ? (
            <>
              <strong>{atual.sigla}</strong>
              <span>{atual.deputados} {atual.deputados === 1 ? "deputado" : "deputados"} · {(Math.round((atual.deputados / total) * 1000) / 10).toLocaleString("pt-BR")}%</span>
            </>
          ) : (
            <>
              <strong>{total}</strong>
              <span>deputados de {ordenadas.length} partidos</span>
            </>
          )}
        </figcaption>
      </figure>
      <p className="camara-nota">
        Cada ponto é uma cadeira. Os partidos estão em ordem de tamanho, da esquerda para a direita; a posição não diz
        nada sobre ideologia. A maioria absoluta, exigida por exemplo para
        aprovar leis complementares, é de {metade} deputados. Toque num partido para destacá-lo.
      </p>

      <ol className={`camara-lista ${atual ? "com-escolha" : ""}`}>
        {ordenadas.map((b) => (
          <li key={b.id} className={atual?.id === b.id ? "escolhida" : undefined}>
            <button type="button" className="camara-linha" onClick={() => alternar(b.id)} aria-pressed={atual?.id === b.id}>
              <span className="camara-nome">
                <strong>{b.sigla}</strong>
                {b.nome !== b.sigla && <span>{b.nome}</span>}
              </span>
              <span className="camara-trilha" aria-hidden="true">
                <span className="camara-barra" style={{ width: `${(b.deputados / maior) * 100}%` }} />
              </span>
              <span className="camara-valor">{b.deputados}</span>
            </button>
            <p className="camara-meta">
              {b.maisNovo && <span className="partido-selo">O mais novo</span>}
              <span>Desde {b.fundacao}</span>
              <a href={b.link}>Ver a história</a>
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
