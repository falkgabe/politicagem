// Dados de um deputado já prontos para o carrossel do Instagram (6 imagens).
// Usa as mesmas fontes e as mesmas regras de comparação da página do deputado.

import { porCentoPresenca } from "./presenca";
import { comparar, mediana } from "./comparar";
import {
  anoAtual,
  bensPorTipo,
  categoriasDoGrupo,
  declaracoesDeBens,
  declaracoesDoAno,
  detalhe,
  gastosMensaisDoGrupo,
  indicadores,
  resumoVotacoes,
  votosRecentes,
} from "./dados";
import { montarTrajetoria } from "./trajetoria";
import type { Deputado, VotoDetalhe } from "./tipos";

export type PassoTrajetoria = { ano: string; titulo: string; detalhe: string; atual: boolean };

export type DadosPost = {
  d: Deputado;
  ela: boolean;
  profissoes: string[];
  trajetoria: PassoTrajetoria[];
  ano: number;
  /** dias de sessoes (dias em que devia estar); porCento e media (da Câmara) em %. */
  presenca: { dias: number; sessoes: number; porCento: number; media: number } | null;
  votos: {
    ano: number;
    total: number;
    votou: number;
    mediaVotou: number;
    partido: { pct: number; media: number; com: number; de: number } | null;
    governo: { pct: number; media: number; com: number; de: number } | null;
    recentes: VotoDetalhe[];
  } | null;
  gastos: {
    ano: number;
    total: number;
    mediaEstado: number;
    deputadosEstado: number;
    mesesAbaixo: number;
    mesesAcima: number;
    mesesComparaveis: number;
    tipos: { nome: string; total: number; media: number }[];
  };
  projetos: {
    desde: number;
    apresentados: number;
    tramitando: number;
    arquivados: number;
    viraramLei: number;
    taxaCamara: number;
  };
  bens: {
    ano: number;
    total: number;
    quantidade: number;
    mediana: number;
    anterior: { ano: number; total: number } | null;
    tipos: { nome: string; total: number; quantidade: number }[];
  } | null;
};

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

/** Encurta um texto no fim de uma palavra, para caber no slide. */
export function encurtar(texto: string, limite: number): string {
  const t = texto.replace(/\s+/g, " ").trim();
  if (t.length <= limite) return t;
  const corte = t.slice(0, limite);
  return `${corte.slice(0, Math.max(corte.lastIndexOf(" "), limite - 20)).replace(/[\s,;:.]+$/, "")}…`;
}

/**
 * Trajetória curta: só mandatos (na Câmara e fora), do mais antigo ao mais novo, no máximo 4.
 * Para mandatos na Câmara usa o ano de início do período (o registro da Câmara às vezes vem com outra data).
 */
function trajetoriaCurta(itens: ReturnType<typeof montarTrajetoria>, ela: boolean, uf: string | null, anoHoje: number): PassoTrajetoria[] {
  const passos = itens
    .filter((t) => t.tipo === "mandato" || t.tipo === "fora")
    .filter((t) => !t.titulo.startsWith("Voltou"))
    .map((t) => {
      const periodo = t.titulo.match(/\((\d{4})–(\d{4})\)/);
      if (t.tipo === "mandato" && periodo) {
        const inicio = Number(periodo[1]);
        const fim = Number(periodo[2]);
        return {
          ano: periodo[1],
          titulo: `${ela ? "Deputada federal" : "Deputado federal"}${uf ? ` por ${uf}` : ""}`,
          detalhe: `${inicio}–${fim}${inicio <= anoHoje && anoHoje < fim ? " · mandato atual" : inicio > anoHoje ? (ela ? " · eleita" : " · eleito") : ""}`,
          atual: inicio <= anoHoje && anoHoje < fim,
        };
      }
      return { ano: t.ano, titulo: t.titulo.replace("Vereador(a)", ela ? "Vereadora" : "Vereador"), detalhe: t.detalhe, atual: false };
    });
  // Sem repetir o mesmo período (a Câmara registra várias mudanças dentro de um mandato).
  const unicos = passos.filter((p, i) => passos.findIndex((q) => q.ano === p.ano && q.titulo === p.titulo) === i);
  return unicos.sort((a, b) => Number(a.ano) - Number(b.ano)).slice(-4);
}

export async function dadosDoPost(id: number): Promise<DadosPost | null> {
  const dados = await detalhe(id);
  if (!dados) return null;
  const d = dados.deputado;
  const ela = d.sexo === "F";
  const ano = await anoAtual();

  // Gastos: o ano atual se já houver dados; senão, o último ano com dados.
  const anosComGastos = [...new Set(dados.gastosMensais.map((g) => g.ano))].sort();
  const anoGastos = anosComGastos.includes(ano) ? ano : anosComGastos.at(-1) ?? ano;

  const [todos, todosAnoGastos, votosAtual, recentes, declaracoes] = await Promise.all([
    indicadores(ano),
    indicadores(anoGastos),
    resumoVotacoes(ano),
    votosRecentes(id, 20),
    declaracoesDeBens(id),
  ]);
  const meu = todos.find((n) => n.id === id)!;

  // Presença.
  // Em %, porque cada deputado tem a sua base (ausências justificadas e dias fora do cargo não contam).
  const todasPresencas = todos.map(porCentoPresenca).filter((v): v is number => v != null);
  const meuPorCento = porCentoPresenca(meu);
  const presenca =
    meu.dias_presente != null && meu.dias_sessao != null && meuPorCento != null
      ? { dias: meu.dias_presente, sessoes: meu.dias_sessao, porCento: meuPorCento, media: comparar(meuPorCento, todasPresencas).media }
      : null;

  // Votações: o ano atual; o anterior só se ainda não votou neste ano.
  let resumoAno = votosAtual;
  let anoVotos = ano;
  let meuVoto = votosAtual?.find((v) => v.id_deputado === id) ?? null;
  if (!meuVoto) {
    const anterior = await resumoVotacoes(ano - 1);
    const meuAnterior = anterior?.find((v) => v.id_deputado === id) ?? null;
    if (meuAnterior) {
      resumoAno = anterior;
      anoVotos = ano - 1;
      meuVoto = meuAnterior;
    }
  }
  let votos: DadosPost["votos"] = null;
  if (meuVoto && resumoAno?.length) {
    const grupo = resumoAno.filter((v) => v.comparaveis_partido >= 20 && v.comparaveis_governo >= 20);
    const media = (vals: number[]) => (vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0);
    // Uma linha por proposição: a mesma proposta costuma ter várias votações no mesmo dia.
    const vistos = new Set<string>();
    const unicos = recentes.filter((v) => {
      const chave = v.titulo_proposicao ?? v.id_votacao;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
    votos = {
      ano: anoVotos,
      total: meuVoto.votacoes_no_ano,
      votou: meuVoto.votou,
      mediaVotou: media(resumoAno.map((v) => v.votou)),
      partido: meuVoto.comparaveis_partido >= 20
        ? {
            pct: pct(meuVoto.com_partido, meuVoto.comparaveis_partido),
            media: media(grupo.map((v) => pct(v.com_partido, v.comparaveis_partido))),
            com: meuVoto.com_partido,
            de: meuVoto.comparaveis_partido,
          }
        : null,
      governo: meuVoto.comparaveis_governo >= 20
        ? {
            pct: pct(meuVoto.com_governo, meuVoto.comparaveis_governo),
            media: media(grupo.map((v) => pct(v.com_governo, v.comparaveis_governo))),
            com: meuVoto.com_governo,
            de: meuVoto.comparaveis_governo,
          }
        : null,
      recentes: unicos.slice(0, 2),
    };
  }

  // Gastos, comparados com os deputados do mesmo estado (o limite da cota muda por estado).
  const meuGasto = todosAnoGastos.find((n) => n.id === id)!;
  const doEstado = todosAnoGastos.filter((n) => n.sigla_uf === d.sigla_uf);
  const ids = doEstado.map((n) => n.id);
  const nEstado = Math.max(doEstado.length, 1);
  const [categoriasEstado, mensaisEstado] = await Promise.all([
    categoriasDoGrupo(ids, anoGastos),
    gastosMensaisDoGrupo(ids, anoGastos),
  ]);
  const doAno = dados.gastosMensais.filter((g) => g.ano === anoGastos);
  const ultimoMes = doAno.reduce((m, g) => Math.max(m, g.mes), 0);
  const mesesNoAno = anoGastos === ano ? Math.max(ultimoMes, 1) : 12;
  const comparaveis = Array.from({ length: mesesNoAno }, (_, i) => {
    const meuMes = doAno.find((g) => g.mes === i + 1)?.total ?? 0;
    const mediaMes = mensaisEstado.filter((g) => g.mes === i + 1).reduce((s, g) => s + g.total, 0) / nEstado;
    return { meuMes, mediaMes };
  }).filter((x) => x.mediaMes > 0);
  const somaEstado = new Map<string, number>();
  for (const c of categoriasEstado) somaEstado.set(c.tipo_despesa, (somaEstado.get(c.tipo_despesa) ?? 0) + c.total);
  const tipos = categoriasEstado
    .filter((c) => c.id_deputado === id && c.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 6)
    .map((c) => ({ nome: c.tipo_despesa, total: c.total, media: (somaEstado.get(c.tipo_despesa) ?? 0) / nEstado }));

  // Projetos: os dados da Câmara começam em 2003.
  const desde = dados.historico[0]?.data_hora.slice(0, 4);
  const somaProjetos = todos.reduce((t, n) => t + n.projetos, 0);

  // Bens: a declaração mais recente, comparada com a mediana dos deputados na mesma eleição.
  let bens: DadosPost["bens"] = null;
  const ultima = declaracoes?.at(-1) ?? null;
  if (ultima) {
    const [mesmoAno, porTipo] = await Promise.all([declaracoesDoAno(ultima.ano_eleicao), bensPorTipo(id, ultima.ano_eleicao)]);
    const anterior = declaracoes && declaracoes.length > 1 ? declaracoes.at(-2)! : null;
    bens = {
      ano: ultima.ano_eleicao,
      total: ultima.total_bens,
      quantidade: ultima.quantidade_bens,
      mediana: mediana(mesmoAno.map((x) => x.total_bens)),
      anterior: anterior ? { ano: anterior.ano_eleicao, total: anterior.total_bens } : null,
      tipos: porTipo.map((t) => ({ nome: t.tipo_bem, total: t.total, quantidade: t.quantidade })),
    };
  }

  return {
    d,
    ela,
    profissoes: dados.profissoes,
    trajetoria: trajetoriaCurta(montarTrajetoria(dados.historico, dados.mandatosExternos, d.sigla_uf), ela, d.sigla_uf, ano),
    ano,
    presenca,
    votos,
    gastos: {
      ano: anoGastos,
      total: meuGasto?.gastos_ano ?? 0,
      mediaEstado: doEstado.reduce((s, n) => s + n.gastos_ano, 0) / nEstado,
      deputadosEstado: doEstado.length,
      mesesAbaixo: comparaveis.filter((x) => x.meuMes < x.mediaMes * 0.9).length,
      mesesAcima: comparaveis.filter((x) => x.meuMes > x.mediaMes * 1.1).length,
      mesesComparaveis: comparaveis.length,
      tipos,
    },
    projetos: {
      desde: desde ? Math.max(Number(desde), 2003) : 2003,
      apresentados: meu.projetos,
      tramitando: meu.em_tramitacao,
      arquivados: meu.arquivadas,
      viraramLei: meu.viraram_lei,
      taxaCamara: somaProjetos ? Math.round((todos.reduce((t, n) => t + n.viraram_lei, 0) / somaProjetos) * 1000) / 10 : 0,
    },
    bens,
  };
}
