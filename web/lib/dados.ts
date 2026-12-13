// Tudo o que o site lê. Com o banco configurado, lê do Supabase; sem ele, usa os dados de exemplo.

import { cache } from "react";

import * as exemplo from "./exemplo";
import { buscar, temBanco } from "./supabase";
import { anoDeChegada, corrigirHistorico } from "./trajetoria";
import type {
  AusenciaJustificada, BemPorTipo, DeclaracaoBens, DetalheDeputado, Deputado, GastoCategoria, Indicadores, PresencaMes, ResumoVotacoes, VotoDetalhe,
} from "./tipos";

export const usandoExemplo = !temBanco;

const COLUNAS_DEPUTADO =
  "id,nome,nome_civil,sexo,data_nascimento,uf_nascimento,municipio_nascimento,url_foto,sigla_partido," +
  "sigla_uf,email,situacao,condicao_eleitoral,escolaridade,telefone_gabinete,sala_gabinete," +
  "predio_gabinete,url_website,redes_sociais,data_referencia";

/** Os deputados em exercício, em ordem alfabética. */
export const listarDeputados = cache(async (): Promise<Deputado[]> => {
  if (!temBanco) return exemplo.deputadosExemplo;
  return buscar<Deputado>("deputados_atuais", COLUNAS_DEPUTADO, {}, "nome.asc");
});

/**
 * O ano de referência: o do último dia carregado, desde que já tenha sessão no plenário.
 * No começo do ano (recesso até fevereiro) o ano novo ainda não tem dado nenhum de presença,
 * projetos ou gastos; até a primeira sessão, o site continua mostrando o ano anterior.
 */
export const anoAtual = cache(async (): Promise<number> => {
  const lista = await listarDeputados();
  const data = lista[0]?.data_referencia;
  const doDia = data ? Number(data.slice(0, 4)) : new Date().getFullYear();
  if (!temBanco) return doDia;
  const ultimo = await buscar<{ ano: number }>(
    "resumo_sessoes_mensal", "ano", { dias_sessao: "gt.0", ano: `lte.${doDia}` }, "ano.desc", 1,
  ).catch(() => []);
  return ultimo[0]?.ano ?? doDia;
});

type LinhaPresenca = {
  id_deputado: number;
  dias_presente: number;
  dias_sessao: number;
  dias_no_cargo: number | null;
  dias_justificados: number;
};

/** Presença do ano. Antes da carga da frequência oficial, as colunas novas ainda não existem: lê só as antigas. */
async function buscarPresencas(ano: number): Promise<LinhaPresenca[]> {
  try {
    return await buscar<LinhaPresenca>(
      "resumo_presenca", "id_deputado,dias_presente,dias_sessao,dias_no_cargo,dias_justificados", { ano: `eq.${ano}` },
    );
  } catch {
    const antigas = await buscar<{ id_deputado: number; dias_presente: number; dias_sessao: number }>(
      "resumo_presenca", "id_deputado,dias_presente,dias_sessao", { ano: `eq.${ano}` },
    );
    return antigas.map((p) => ({ ...p, dias_no_cargo: null, dias_justificados: 0 }));
  }
}

/**
 * A presença de um deputado: dias em que esteve e dias em que devia estar (no cargo e sem ausência
 * justificada). Sem registro no ano (por exemplo, ainda não tinha assumido), devolve presença zero
 * só quando o ano já tem dados.
 */
function presencaDoDeputado(p: LinhaPresenca | undefined, diasPlenario: number | null) {
  if (diasPlenario === null) {
    return { dias_presente: null, dias_sessao: null, dias_plenario: null, dias_no_cargo: null, dias_justificados: 0 };
  }
  if (!p) {
    return { dias_presente: 0, dias_sessao: diasPlenario, dias_plenario: diasPlenario, dias_no_cargo: diasPlenario, dias_justificados: 0 };
  }
  const noCargo = p.dias_no_cargo ?? p.dias_sessao;
  return {
    dias_presente: p.dias_presente,
    dias_sessao: Math.max(noCargo - (p.dias_justificados ?? 0), 0),
    dias_plenario: diasPlenario,
    dias_no_cargo: noCargo,
    dias_justificados: p.dias_justificados ?? 0,
  };
}

/** Presença, projetos e gastos de cada deputado em exercício, no ano pedido. */
export const indicadores = cache(async (ano: number): Promise<Indicadores[]> => {
  if (!temBanco) return exemplo.indicadoresExemplo(ano);
  const [lista, presencas, proposicoes, gastos] = await Promise.all([
    listarDeputados(),
    buscarPresencas(ano),
    // A coluna das leis como autor principal chega com a migração 0012 (aplicada na carga noturna);
    // até lá, lê sem ela para a página não quebrar.
    buscar<{ id_deputado: number; total: number; como_primeiro_autor: number; viraram_lei: number; em_tramitacao: number; arquivadas: number; leis_como_primeiro_autor?: number }>(
      "resumo_proposicoes", "id_deputado,total,como_primeiro_autor,viraram_lei,em_tramitacao,arquivadas,leis_como_primeiro_autor",
    ).catch(() =>
      buscar<{ id_deputado: number; total: number; como_primeiro_autor: number; viraram_lei: number; em_tramitacao: number; arquivadas: number; leis_como_primeiro_autor?: number }>(
        "resumo_proposicoes", "id_deputado,total,como_primeiro_autor,viraram_lei,em_tramitacao,arquivadas",
      ),
    ),
    buscar<{ id_deputado: number; total: number }>("resumo_gastos_anual", "id_deputado,total", { ano: `eq.${ano}` }),
  ]);
  const presencaPor = new Map(presencas.map((p) => [p.id_deputado, p]));
  const proposicoesPor = new Map(proposicoes.map((p) => [p.id_deputado, p]));
  const gastosPor = new Map(gastos.map((g) => [g.id_deputado, Number(g.total)]));
  // Dias com votação no plenário no ano: o mesmo para todos; pega de quem tiver registro.
  const diasPlenario = presencas[0]?.dias_sessao ?? null;
  return lista.map((d) => {
    const p = proposicoesPor.get(d.id);
    return {
      id: d.id,
      sigla_uf: d.sigla_uf,
      sigla_partido: d.sigla_partido,
      ...presencaDoDeputado(presencaPor.get(d.id), diasPlenario),
      projetos: p?.total ?? 0,
      como_primeiro_autor: p?.como_primeiro_autor ?? 0,
      leis_como_primeiro_autor: p ? p.leis_como_primeiro_autor ?? null : 0,
      viraram_lei: p?.viraram_lei ?? 0,
      em_tramitacao: p?.em_tramitacao ?? 0,
      arquivadas: p?.arquivadas ?? 0,
      gastos_ano: gastosPor.get(d.id) ?? 0,
    };
  });
});

/** Perfil, gastos por mês, trajetória e bio de um deputado em exercício. */
export const detalhe = cache(async (id: number): Promise<DetalheDeputado | null> => {
  if (!temBanco) return exemplo.detalheExemplo(id);
  const deputado = (await listarDeputados()).find((d) => d.id === id);
  if (!deputado) return null;
  const filtro = { id_deputado: `eq.${id}` };
  const [gastosMensais, historico, mandatosExternos, profissoes] = await Promise.all([
    buscar<{ ano: number; mes: number; total: number }>("resumo_gastos_mensal", "ano,mes,total", filtro, "ano.asc,mes.asc"),
    buscar<DetalheDeputado["historico"][number]>(
      "deputados_historico",
      "data_hora,id_legislatura,sigla_partido,sigla_uf,situacao,condicao_eleitoral,descricao",
      filtro,
      "data_hora.asc",
    ),
    buscar<DetalheDeputado["mandatosExternos"][number]>(
      "deputados_mandatos_externos", "cargo,sigla_uf,municipio,ano_inicio,ano_fim,sigla_partido", filtro, "ano_inicio.asc",
    ),
    buscar<{ titulo: string }>("deputados_profissoes", "titulo", filtro),
  ]);
  return {
    deputado,
    gastosMensais: gastosMensais.map((g) => ({ ...g, total: Number(g.total) })),
    historico: corrigirHistorico(historico),
    mandatosExternos,
    profissoes: profissoes.map((p) => p.titulo),
  };
});

/** Gastos por tipo de despesa de um grupo de deputados no ano (para a média do estado). */
export async function categoriasDoGrupo(
  ids: number[],
  ano: number,
): Promise<{ id_deputado: number; tipo_despesa: string; total: number }[]> {
  if (ids.length === 0) return [];
  if (!temBanco) return exemplo.categoriasExemplo(ids, ano);
  const linhas = await buscar<{ id_deputado: number; tipo_despesa: string; total: number }>(
    "resumo_gastos_categoria",
    "id_deputado,tipo_despesa,total",
    { ano: `eq.${ano}`, id_deputado: `in.(${ids.join(",")})` },
  );
  return linhas.map((l) => ({ ...l, total: Number(l.total) }));
}

export async function categoriasDoDeputado(id: number, ano: number): Promise<GastoCategoria[]> {
  return (await categoriasDoGrupo([id], ano)).map(({ tipo_despesa, total }) => ({ tipo_despesa, total }));
}

/**
 * Presença do deputado mês a mês no ano (12 meses). Volta null enquanto as tabelas mensais
 * ainda não existirem no banco, e a página simplesmente esconde o gráfico.
 */
export async function presencaMensal(id: number, ano: number): Promise<PresencaMes[] | null> {
  if (!temBanco) return exemplo.presencaMensalExemplo(id, ano);
  try {
    type Mes = { mes: number; dias_presente: number; dias_no_cargo: number | null; dias_justificados: number };
    const filtro = { ano: `eq.${ano}`, id_deputado: `eq.${id}` };
    const [sessoes, presencas] = await Promise.all([
      buscar<{ mes: number; dias_sessao: number }>("resumo_sessoes_mensal", "mes,dias_sessao", { ano: `eq.${ano}` }),
      buscar<Mes>("resumo_presenca_mensal", "mes,dias_presente,dias_no_cargo,dias_justificados", filtro).catch(async () =>
        (await buscar<{ mes: number; dias_presente: number }>("resumo_presenca_mensal", "mes,dias_presente", filtro))
          .map((p) => ({ ...p, dias_no_cargo: null, dias_justificados: 0 })),
      ),
    ]);
    if (sessoes.length === 0) return null;
    // Com a frequência oficial, todo mês com votação tem linha para quem estava no cargo:
    // mês sem linha quer dizer fora do cargo (0 dias no cargo).
    const oficial = presencas.some((p) => p.dias_no_cargo != null);
    return Array.from({ length: 12 }, (_, i) => {
      const p = presencas.find((x) => x.mes === i + 1);
      return {
        mes: i + 1,
        dias_sessao: sessoes.find((s) => s.mes === i + 1)?.dias_sessao ?? 0,
        dias_presente: p?.dias_presente ?? 0,
        dias_justificados: p?.dias_justificados ?? 0,
        dias_no_cargo: oficial ? p?.dias_no_cargo ?? 0 : null,
      };
    });
  } catch {
    return null;
  }
}

/** Ausências justificadas do deputado no ano, por motivo (do maior para o menor). */
export async function ausenciasJustificadas(id: number, ano: number): Promise<AusenciaJustificada[]> {
  if (!temBanco) return exemplo.ausenciasExemplo(id);
  return buscar<AusenciaJustificada>(
    "resumo_ausencias_justificadas", "motivo,dias", { ano: `eq.${ano}`, id_deputado: `eq.${id}` }, "dias.desc",
  ).catch(() => []);
}

/** Quantos dias com sessão de votação no plenário houve no ano (para comparar com o ano anterior). */
export async function diasDeSessao(ano: number): Promise<number | null> {
  if (!temBanco) return 60;
  // O número é o mesmo em todas as linhas do ano; usamos a primeira.
  const linhas = await buscar<{ dias_sessao: number }>("resumo_presenca", "dias_sessao", { ano: `eq.${ano}` }, "dias_presente.desc")
    .catch(() => []);
  return linhas[0]?.dias_sessao ?? null;
}

/** Gastos por mês de um grupo de deputados (para a média mensal do estado). */
export async function gastosMensaisDoGrupo(
  ids: number[],
  ano: number,
): Promise<{ id_deputado: number; mes: number; total: number }[]> {
  if (ids.length === 0) return [];
  if (!temBanco) return exemplo.gastosMensaisExemplo(ids, ano);
  const linhas = await buscar<{ id_deputado: number; mes: number; total: number }>(
    "resumo_gastos_mensal", "id_deputado,mes,total", { ano: `eq.${ano}`, id_deputado: `in.(${ids.join(",")})` },
  );
  return linhas.map((l) => ({ ...l, total: Number(l.total) }));
}

const COLUNAS_DECLARACAO = "id_deputado,ano_eleicao,cargo,sigla_uf,sigla_partido,total_bens,quantidade_bens";

/** As declarações de bens ao TSE de um deputado, da mais antiga à mais recente. Null se a tabela ainda não existe. */
export async function declaracoesDeBens(id: number): Promise<DeclaracaoBens[] | null> {
  if (!temBanco) return exemplo.declaracoesExemplo(id);
  try {
    const linhas = await buscar<DeclaracaoBens>(
      "patrimonio_candidaturas", COLUNAS_DECLARACAO, { id_deputado: `eq.${id}` }, "ano_eleicao.asc",
    );
    return linhas.map((l) => ({ ...l, total_bens: Number(l.total_bens) }));
  } catch {
    return null;
  }
}

/** Total declarado por todos os deputados em exercício numa eleição (para a comparação). */
export const declaracoesDoAno = cache(async (ano: number): Promise<DeclaracaoBens[]> => {
  if (!temBanco) return exemplo.deputadosExemplo.flatMap((d) => exemplo.declaracoesExemplo(d.id).filter((x) => x.ano_eleicao === ano));
  const linhas = await buscar<DeclaracaoBens>("patrimonio_candidaturas", COLUNAS_DECLARACAO, { ano_eleicao: `eq.${ano}` })
    .catch(() => []);
  const atuais = new Set((await listarDeputados()).map((d) => d.id));
  return linhas.filter((l) => atuais.has(l.id_deputado)).map((l) => ({ ...l, total_bens: Number(l.total_bens) }));
});

/** Bens de uma declaração somados por tipo (imóvel, veículo, aplicação...). */
export async function bensPorTipo(id: number, ano: number): Promise<BemPorTipo[]> {
  const linhas = temBanco
    ? await buscar<{ tipo_bem: string | null; valor: number }>(
        "patrimonio_bens", "tipo_bem,valor", { id_deputado: `eq.${id}`, ano_eleicao: `eq.${ano}` },
      ).catch(() => [])
    : exemplo.bensExemplo(id, ano);
  const porTipo = new Map<string, BemPorTipo>();
  for (const l of linhas) {
    const tipo = l.tipo_bem ?? "Não informado";
    const atual = porTipo.get(tipo) ?? { tipo_bem: tipo, total: 0, quantidade: 0 };
    atual.total += Number(l.valor);
    atual.quantidade += 1;
    porTipo.set(tipo, atual);
  }
  return [...porTipo.values()].sort((a, b) => b.total - a.total);
}

const COLUNAS_RESUMO_VOTACOES =
  "id_deputado,ano,votacoes_no_ano,votou,com_partido,comparaveis_partido,com_governo,comparaveis_governo";

/** Participação e alinhamento de todos os deputados em exercício num ano. Null se a tabela ainda não existe. */
export const resumoVotacoes = cache(async (ano: number): Promise<ResumoVotacoes[] | null> => {
  if (!temBanco) return exemplo.resumoVotacoesExemplo(ano);
  try {
    const linhas = await buscar<ResumoVotacoes>("resumo_votacoes", COLUNAS_RESUMO_VOTACOES, { ano: `eq.${ano}` });
    const atuais = new Set((await listarDeputados()).map((d) => d.id));
    return linhas.filter((l) => atuais.has(l.id_deputado));
  } catch {
    return null;
  }
});

/** Os votos mais recentes do deputado em votações sobre proposições, do mais novo ao mais antigo. */
export async function votosRecentes(id: number, limite = 10): Promise<VotoDetalhe[]> {
  if (!temBanco) return exemplo.votosExemplo(id).slice(0, limite);
  return buscar<VotoDetalhe>(
    "votos_detalhe",
    "id_votacao,data,voto,sigla_partido,aprovacao,votos_sim,votos_nao,descricao,titulo_proposicao,ementa_proposicao,orientacao_governo,maioria_partido",
    { id_deputado: `eq.${id}`, titulo_proposicao: "not.is.null" },
    "data_hora_registro.desc",
    limite,
  ).catch(() => []);
}

/** Quando a última carga terminou sem erro. */
export const ultimaAtualizacao = cache(async (): Promise<string | null> => {
  if (!temBanco) return null;
  const linhas = await buscar<{ terminado_em: string }>(
    "execucoes_ingestao", "terminado_em", { status: "eq.ok", fonte: "eq.deputados_exercicio" }, "terminado_em.desc",
  ).catch(() => []);
  return linhas[0]?.terminado_em ?? null;
});

/** Gastos por tipo de despesa de todos os deputados em exercício no ano (para os rankings por tema). */
export async function categoriasDoAno(ano: number): Promise<{ id_deputado: number; tipo_despesa: string; total: number }[]> {
  const ids = (await listarDeputados()).map((d) => d.id);
  if (!temBanco) return exemplo.categoriasExemplo(ids, ano);
  const atuais = new Set(ids);
  const linhas = await buscar<{ id_deputado: number; tipo_despesa: string; total: number }>(
    "resumo_gastos_categoria", "id_deputado,tipo_despesa,total", { ano: `eq.${ano}` },
  ).catch(() => []);
  return linhas.filter((l) => atuais.has(l.id_deputado)).map((l) => ({ ...l, total: Number(l.total) }));
}

const AFASTAMENTO = /licen|afast/i;

/**
 * Para cada deputado em exercício: o ano em que chegou à Câmara (o mesmo "Na Câmara desde" da página do
 * deputado) e os anos em que o histórico registra licença ou afastamento do mandato.
 */
export const resumoHistorico = cache(async (): Promise<Map<number, { desde: number | null; anosAfastado: Set<number> }>> => {
  const ids = (await listarDeputados()).map((d) => d.id);
  if (!temBanco) {
    return new Map(ids.map((id, i) => [id, { desde: [1995, 2007, 2011, 2015, 2019, 2023][i % 6], anosAfastado: new Set(i % 7 === 3 ? [2026] : []) }]));
  }
  const linhas = await buscar<{ id_deputado: number; data_hora: string; id_legislatura: number | null; situacao: string | null; descricao: string | null }>(
    "deputados_historico", "id_deputado,data_hora,id_legislatura,situacao,descricao", { id_deputado: `in.(${ids.join(",")})` },
  ).catch(() => []);
  const porDeputado = new Map<number, typeof linhas>();
  for (const l of linhas) porDeputado.set(l.id_deputado, [...(porDeputado.get(l.id_deputado) ?? []), l]);
  const resumo = new Map<number, { desde: number | null; anosAfastado: Set<number> }>();
  for (const [id, h] of porDeputado) {
    const corrigido = corrigirHistorico(h);
    const anosAfastado = new Set(
      corrigido.filter((e) => AFASTAMENTO.test(e.situacao ?? "") || AFASTAMENTO.test(e.descricao ?? "")).map((e) => Number(e.data_hora.slice(0, 4))),
    );
    resumo.set(id, { desde: anoDeChegada(corrigido), anosAfastado });
  }
  return resumo;
});

/** O ano em que cada deputado em exercício chegou à Câmara. */
export const inicioNaCamara = cache(async (): Promise<Map<number, number>> => {
  const inicio = new Map<number, number>();
  for (const [id, r] of await resumoHistorico()) if (r.desde) inicio.set(id, r.desde);
  return inicio;
});
