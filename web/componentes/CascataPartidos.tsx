"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { slugDaSigla, type LinhaPartido, type Momento } from "@/lib/partidos-historia";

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

function yBase(ano: number): number {
  let y = TOPO;
  for (let i = 0; i < ESCALA.length; i++) {
    const [inicio, px] = ESCALA[i];
    const fim = ESCALA[i + 1]?.[0] ?? Infinity;
    if (ano <= inicio) break;
    y += (Math.min(ano, fim) - inicio) * px;
  }
  return y;
}

function anoBase(y: number): number {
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

/**
 * A linhagem de um partido: ele, os partidos de onde saiu (e assim por diante) e os que entraram nele.
 * Dos partidos de onde ele saiu, só entram os que se juntaram a eles antes da separação.
 */
function linhagem(id: string, todas: LinhaDesenho[]): Set<string> {
  const porId = new Map(todas.map((l) => [l.id, l]));
  const ids = new Set<string>();
  const incluir = (atual: string, ate: number) => {
    const l = porId.get(atual);
    if (!l || ids.has(atual)) return;
    ids.add(atual);
    for (const o of l.origem ?? []) incluir(o.de, l.inicio);
    for (const outra of todas) {
      if (outra.destino?.para === atual && (outra.fim ?? Infinity) <= ate) incluir(outra.id, outra.inicio);
    }
  };
  incluir(id, Infinity);
  return ids;
}

// Nomes femininos (a UDN, a ARENA, a Rede...), para os artigos das frases saírem certos.
const FEMININOS = new Set(["UDN", "ARENA", "Rede", "Missão", "União"]);
const fem = (sigla: string) => FEMININOS.has(sigla);
const o = (sigla: string) => `${fem(sigla) ? "a" : "o"} ${sigla}`;
const O = (sigla: string) => `${fem(sigla) ? "A" : "O"} ${sigla}`;
const doP = (sigla: string) => `${fem(sigla) ? "da" : "do"} ${sigla}`;
const aoP = (sigla: string) => `${fem(sigla) ? "à" : "ao"} ${sigla}`;

/** Os acontecimentos de uma linhagem, ano a ano, escritos a partir dos próprios dados. */
function momentosDaLinhagem(linhas: LinhaDesenho[]): Momento[] {
  const porId = new Map(linhas.map((l) => [l.id, l]));
  const nomeEm = (l: LinhaDesenho, ano: number) => [...l.nomes].reverse().find((n) => n.ano <= ano) ?? l.nomes[0];
  const porAno = new Map<number, string[]>();
  const anotar = (ano: number, frase: string) => porAno.set(ano, [...(porAno.get(ano) ?? []), frase]);
  for (const l of linhas) {
    const primeiro = l.nomes[0].sigla;
    const cisao = l.origem?.find((x) => x.tipo === "cisao" && porId.has(x.de));
    const refundacao = l.origem?.find((x) => x.tipo === "refundacao" && porId.has(x.de));
    if (cisao) anotar(l.inicio, `Um grupo sai ${doP(nomeEm(porId.get(cisao.de)!, l.inicio).sigla)} e funda ${o(primeiro)}.`);
    else if (refundacao) anotar(l.inicio, `${O(primeiro)} é ${fem(primeiro) ? "refundada" : "refundado"}, sem ligação legal com o antigo.`);
    else if (l.origem?.some((x) => x.tipo === "migracao" && porId.has(x.de))) anotar(l.inicio, `Nasce ${o(primeiro)}, para onde vão políticos dos partidos extintos.`);
    else anotar(l.inicio, `É ${fem(primeiro) ? "fundada" : "fundado"} ${o(primeiro)}.`);
    l.nomes.slice(1).forEach((n, i) => anotar(n.ano, `${O(l.nomes[i].sigla)} passa a se chamar ${n.sigla}.`));
    if (l.destino && l.fim !== null) {
      const alvo = porId.get(l.destino.para);
      const sigla = nomeEm(l, l.fim).sigla;
      if (l.destino.tipo === "extincao") anotar(l.fim, `O AI-2 extingue ${o(sigla)}, como todos os partidos.`);
      else if (alvo && l.destino.tipo === "fusao") anotar(l.fim, `${O(sigla)} se funde com ${o(nomeEm(alvo, l.fim - 1).sigla)}.`);
      else if (alvo) anotar(l.fim, `${O(sigla)} é ${fem(sigla) ? "incorporada" : "incorporado"} ${aoP(nomeEm(alvo, l.fim).sigla)}.`);
    }
  }
  return [...porAno.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ano, frases]) => ({ ano, titulo: "", texto: frases.join(" ") }));
}

/** Endereço da página com o partido escolhido, para dar para compartilhar. */
function slugPartido(l: LinhaDesenho): string {
  return slugDaSigla(l.nomes[l.nomes.length - 1].sigla);
}

export function CascataPartidos({ linhas: todas, momentos, anoFinal }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(360);
  const [ano, setAno] = useState(1922);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<string>("");

  // Os partidos que dá para escolher: os que têm deputado hoje, em ordem alfabética.
  const opcoes = useMemo(
    () => todas
      .filter((l) => l.fim === null && !l.semDeputados)
      .sort((a, b) => a.nomes[a.nomes.length - 1].sigla.localeCompare(b.nomes[b.nomes.length - 1].sigla, "pt-BR")),
    [todas],
  );
  const linhas = useMemo(() => {
    if (!filtro) return todas;
    const ids = linhagem(filtro, todas);
    return todas.filter((l) => ids.has(l.id));
  }, [filtro, todas]);

  // Com filtro, o desenho começa no ano da linha mais antiga daquela história, sem espaço vazio em cima.
  const anoInicial = filtro ? Math.min(...linhas.map((l) => l.inicio)) : 1922;
  const desloc = yBase(anoInicial) - TOPO;
  const yDoAno = (a: number) => yBase(a) - desloc;
  const anoDoY = (y: number) => anoBase(y + desloc);

  // Abre já filtrado quando o endereço traz ?partido=pt.
  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("partido");
    const achado = pedido ? opcoes.find((l) => slugPartido(l) === pedido.toLowerCase()) : null;
    if (achado) setFiltro(achado.id);
  }, [opcoes]);

  const filtrar = (id: string) => {
    setFiltro(id);
    setEscolhida(null);
    const url = new URL(window.location.href);
    const l = opcoes.find((o) => o.id === id);
    if (l) url.searchParams.set("partido", slugPartido(l));
    else url.searchParams.delete("partido");
    window.history.replaceState(null, "", url.toString());
  };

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
      setAno(Math.max(anoInicial, Math.min(anoFinal + 0.99, anoBase(y + desloc))));
    };
    atualizar();
    window.addEventListener("scroll", atualizar, { passive: true });
    window.addEventListener("resize", atualizar);
    return () => {
      window.removeEventListener("scroll", atualizar);
      window.removeEventListener("resize", atualizar);
    };
  }, [anoFinal, anoInicial, desloc]);

  // Sem filtro, cada coluna tem o seu lugar na largura. Com filtro, as poucas colunas que sobram
  // ficam lado a lado, na mesma ordem, centralizadas e com espaço maior entre elas.
  const posicao = useMemo(() => {
    const util = largura - MARGEM_ESQ - MARGEM_DIR;
    if (!filtro) {
      const cols = todas.map((l) => l.coluna);
      const min = Math.min(...cols);
      const passo = util / Math.max(1, Math.max(...cols) - min);
      return { passo, x: (c: number) => MARGEM_ESQ + (c - min) * passo };
    }
    const cols = [...new Set(linhas.map((l) => l.coluna))].sort((a, b) => a - b);
    const passo = cols.length > 1 ? Math.min(64, util / (cols.length - 1)) : util;
    const inicio = MARGEM_ESQ + (util - passo * (cols.length - 1)) / 2;
    const indice = new Map(cols.map((c, i) => [c, i]));
    return { passo, x: (c: number) => inicio + (indice.get(c) ?? 0) * passo };
  }, [filtro, todas, linhas, largura]);
  const passo = posicao.passo;
  const x = posicao.x;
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
  }, [linhas, porId, posicao, anoFinal]); // eslint-disable-line react-hooks/exhaustive-deps

  const vivas = linhas.filter((l) => l.fim === null);
  // Com um partido escolhido, a legenda conta só a história dele.
  const momentosVisiveis = useMemo(() => {
    if (!filtro) return momentos;
    const lista = momentosDaLinhagem(linhas);
    const escolhido = linhas.find((l) => l.id === filtro);
    if (escolhido && escolhido.deputados !== null) {
      const n = escolhido.deputados;
      lista.push({ ano: anoFinal, titulo: "Hoje", texto: `${O(escolhido.nomes[escolhido.nomes.length - 1].sigla)} tem ${n} ${n === 1 ? "deputado" : "deputados"} na Câmara.` });
    }
    return lista;
  }, [filtro, linhas, momentos, anoFinal]);
  const momento =
    [...momentosVisiveis].reverse().find((m) => m.ano <= Math.floor(ano)) ??
    { ano: momentosVisiveis[0]?.ano ?? 1922, titulo: "Antes de tudo", texto: `Role para baixo: a história começa em ${momentosVisiveis[0]?.ano ?? 1922}.` };
  const linhaEscolhida = escolhida ? porId.get(escolhida) : null;
  const yLeitura = yDoAno(ano);
  const anoMostrado = Math.min(Math.floor(ano), anoFinal);

  const filtrada = filtro ? porId.get(filtro) : null;

  return (
    <>
    <div className="cascata-filtro seletor-frase">
      <span className="frase-inicio">Mostrar a história de</span>
      <label className="frase-escolha">
        <span className="frase-texto">
          {filtrada ? filtrada.nomes[filtrada.nomes.length - 1].nome : "todos os partidos"}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="3" /></svg>
        <select value={filtro} aria-label="Partido" onChange={(e) => filtrar(e.target.value)}>
          <option value="">Todos os partidos</option>
          {opcoes.map((l) => {
            const atual = l.nomes[l.nomes.length - 1];
            return (
              <option key={l.id} value={l.id}>
                {atual.sigla === atual.nome ? atual.nome : `${atual.sigla} · ${atual.nome}`}
              </option>
            );
          })}
        </select>
      </label>
      {filtrada && (
        <button type="button" className="cascata-limpar" onClick={() => filtrar("")}>Ver todos os partidos</button>
      )}
    </div>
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
              {linhaEscolhida.registroTse && ` Registro atual no TSE: ${linhaEscolhida.registroTse}.`}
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
          {anoInicial < 1980 && (<>
          <rect x={0} y={yDoAno(Math.max(1965, anoInicial))} width={largura} height={yDoAno(1980) - yDoAno(Math.max(1965, anoInicial))} className="cascata-faixa" />
          <text x={largura - 6} y={yDoAno(1965) + 16} className="cascata-faixa-texto" textAnchor="end">AI-2: partidos extintos</text>
          <text x={largura - 6} y={yDoAno(1966) + 16} className="cascata-faixa-texto" textAnchor="end">Só ARENA e MDB</text>
          </>)}

          {/* Anos */}
          {[...new Set([anoInicial, ...MARCAS_DE_ANO.filter((a) => a > anoInicial + 3)])].map((a) => (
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
    </>
  );
}
