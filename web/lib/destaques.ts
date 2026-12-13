// Os números da página inicial: fatos que chamam a atenção, calculados com os dados do dia.
// Nada aqui é escrito à mão: se os dados mudam, as frases mudam junto.

import { type Comparacao, comparar, mediana } from "./comparar";
import { anoAtual, declaracoesDoAno, indicadores, listarDeputados, resumoVotacoes } from "./dados";
import { formatarNumero, formatarReaisCurto, nomeUf } from "./formato";
import { porCentoInteiro, porCentoPresenca } from "./presenca";

// Eleição em que todos os deputados atuais declararam bens (a que os elegeu para este mandato).
export const ANO_BENS = 2022;
// Os projetos da Câmara só estão nos dados a partir de 2003.
export const INICIO_PROJETOS = 2003;

export type Destaques = {
  ano: number;
  totalDeputados: number;
  gastoTotal: number;
  gastoMedio: number;
  /** Dias com votação no plenário no ano. */
  diasSessao: number | null;
  /** Estiveram em todos os dias em que deviam estar. */
  presentesEmTodos: number;
  /** Deputados que estiveram em menos de 3 de cada 4 dias em que deviam estar (ausências justificadas não contam). */
  abaixoDeTresQuartos: number;
  /** Deputados com pelo menos uma ausência justificada no ano, e o total dessas ausências. */
  comAusenciaJustificada: number;
  ausenciasJustificadas: number;
  /** Faltas sem justificativa: total de dias somando todos, e quantos deputados faltaram mais de 5 dias. */
  faltasSemJustificativa: number;
  comMaisDeCincoFaltas: number;
  nuncaViraramLei: number;
  comPartidoPorCento: number | null;
  comGovernoPorCento: number | null;
  bensMediana: number | null;
  bensAcimaDeDezMilhoes: number | null;
};

export async function calcularDestaques(): Promise<Destaques> {
  const ano = await anoAtual();
  const [lista, numeros, votos, bens] = await Promise.all([
    listarDeputados(),
    indicadores(ano),
    resumoVotacoes(ano),
    declaracoesDoAno(ANO_BENS),
  ]);
  const gastoTotal = numeros.reduce((s, n) => s + n.gastos_ano, 0);
  const comPresenca = numeros.filter((n) => n.dias_sessao && n.dias_presente != null);
  const diasSessao = numeros.find((n) => n.dias_plenario != null)?.dias_plenario ?? null;

  // Média das proporções de cada deputado (cada deputado pesa o mesmo).
  const proporcao = (pares: [number, number][]) => {
    const validos = pares.filter(([, de]) => de > 0);
    if (validos.length === 0) return null;
    return (validos.reduce((s, [a, de]) => s + a / de, 0) / validos.length) * 100;
  };

  return {
    ano,
    totalDeputados: lista.length,
    gastoTotal,
    gastoMedio: lista.length ? gastoTotal / lista.length : 0,
    diasSessao,
    presentesEmTodos: comPresenca.filter((n) => n.dias_presente! >= n.dias_sessao!).length,
    abaixoDeTresQuartos: comPresenca.filter((n) => n.dias_presente! < n.dias_sessao! * 0.75).length,
    comAusenciaJustificada: numeros.filter((n) => n.dias_justificados > 0).length,
    ausenciasJustificadas: numeros.reduce((s, n) => s + n.dias_justificados, 0),
    faltasSemJustificativa: comPresenca.reduce((s, n) => s + Math.max(n.dias_sessao! - n.dias_presente!, 0), 0),
    comMaisDeCincoFaltas: comPresenca.filter((n) => n.dias_sessao! - n.dias_presente! > 5).length,
    nuncaViraramLei: numeros.filter((n) => n.viraram_lei === 0).length,
    comPartidoPorCento: votos ? proporcao(votos.map((v) => [v.com_partido, v.comparaveis_partido])) : null,
    comGovernoPorCento: votos ? proporcao(votos.map((v) => [v.com_governo, v.comparaveis_governo])) : null,
    bensMediana: bens.length ? mediana(bens.map((b) => b.total_bens)) : null,
    bensAcimaDeDezMilhoes: bens.length ? bens.filter((b) => b.total_bens > 10_000_000).length : null,
  };
}

/** Um indicador do exemplo de deputado, já pronto para o componente da página inicial. */
export type IndicadorExemplo = {
  rotulo: string;
  valor: string;
  complemento?: string;
  c: Comparacao;
  sentido: "mais-e-melhor" | "mais-e-pior" | "neutro";
  rotuloMedia: string;
  textoMedia: string;
  textoValor?: string;
  escala?: number;
};

export type DeputadoExemplo = {
  id: number;
  nome: string;
  url_foto: string | null;
  sigla_partido: string | null;
  sigla_uf: string | null;
  indicadores: IndicadorExemplo[];
};

/** Número estável para o dia: o exemplo muda uma vez por dia, igual para todo mundo, sem escolha nossa. */
function sementeDoDia(): number {
  const hoje = new Date().toISOString().slice(0, 10);
  let h = 0;
  for (const c of hoje) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * Alguns deputados sorteados (sorteio do dia, não escolha nossa) com os mesmos números do resumo da
 * página de cada um: presença, gastos comparados com o estado e projetos que viraram lei.
 */
export async function deputadosDeExemplo(quantos = 12): Promise<DeputadoExemplo[]> {
  const ano = await anoAtual();
  const [lista, numeros] = await Promise.all([listarDeputados(), indicadores(ano)]);
  const porId = new Map(numeros.map((n) => [n.id, n]));
  // Só quem tem o ano inteiro de dados, para o exemplo não mostrar um suplente que acabou de chegar.
  const candidatos = lista.filter((d) => {
    const n = porId.get(d.id);
    return n && n.dias_sessao && n.dias_presente && n.dias_presente > n.dias_sessao * 0.3 && n.gastos_ano > 0;
  });
  let semente = sementeDoDia();
  const sorteio = () => {
    semente = (semente * 1103515245 + 12345) >>> 0;
    return semente / 2 ** 32;
  };
  const embaralhados = [...candidatos];
  for (let i = embaralhados.length - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [embaralhados[i], embaralhados[j]] = [embaralhados[j], embaralhados[i]];
  }

  const todasPresencas = numeros.map(porCentoPresenca).filter((v): v is number => v != null);
  const todasLeis = numeros.map((n) => n.viraram_lei);
  return embaralhados.slice(0, quantos).map((d) => {
    const n = porId.get(d.id)!;
    const cPresenca = comparar(porCentoPresenca(n)!, todasPresencas);
    const mesmoEstado = numeros.filter((x) => x.sigla_uf === d.sigla_uf).map((x) => x.gastos_ano);
    const cGastos = comparar(n.gastos_ano, mesmoEstado);
    const cLeis = comparar(n.viraram_lei, todasLeis);
    return {
      id: d.id,
      nome: d.nome,
      url_foto: d.url_foto,
      sigla_partido: d.sigla_partido,
      sigla_uf: d.sigla_uf,
      indicadores: [
        {
          rotulo: "Presença no plenário",
          valor: String(n.dias_presente),
          complemento: `de ${n.dias_sessao} dias com votação (${porCentoInteiro(n)}%)`,
          textoValor: `${porCentoInteiro(n)}%`,
          c: cPresenca,
          sentido: "mais-e-melhor",
          rotuloMedia: "Média da Câmara",
          textoMedia: `${Math.round(cPresenca.media)}%`,
          escala: 100,
        },
        {
          rotulo: `Gastos com a cota em ${ano}`,
          valor: formatarReaisCurto(n.gastos_ano),
          c: cGastos,
          sentido: "mais-e-pior",
          rotuloMedia: `Média de ${nomeUf(d.sigla_uf)}`,
          textoMedia: formatarReaisCurto(cGastos.media),
        },
        {
          rotulo: "Projetos que viraram lei",
          valor: formatarNumero(n.viraram_lei),
          complemento: `desde ${INICIO_PROJETOS}`,
          c: cLeis,
          sentido: "mais-e-melhor",
          rotuloMedia: "Média da Câmara",
          textoMedia: formatarNumero(Math.round(cLeis.media * 10) / 10),
        },
      ],
    };
  });
}
