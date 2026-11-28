// Tudo o que o site lê. Com o banco configurado, lê do Supabase; sem ele, usa os dados de exemplo.

import { cache } from "react";

import * as exemplo from "./exemplo";
import { buscar, temBanco } from "./supabase";
import type { DetalheDeputado, Deputado, GastoCategoria, Indicadores } from "./tipos";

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

/** O ano de referência: o do último dia carregado. */
export async function anoAtual(): Promise<number> {
  const lista = await listarDeputados();
  const data = lista[0]?.data_referencia;
  return data ? Number(data.slice(0, 4)) : new Date().getFullYear();
}

/** Presença, projetos e gastos de cada deputado em exercício, no ano pedido. */
export const indicadores = cache(async (ano: number): Promise<Indicadores[]> => {
  if (!temBanco) return exemplo.indicadoresExemplo(ano);
  const [lista, presencas, proposicoes, gastos] = await Promise.all([
    listarDeputados(),
    buscar<{ id_deputado: number; dias_presente: number; dias_sessao: number }>(
      "resumo_presenca", "id_deputado,dias_presente,dias_sessao", { ano: `eq.${ano}` },
    ),
    buscar<{ id_deputado: number; total: number; viraram_lei: number; em_tramitacao: number; arquivadas: number }>(
      "resumo_proposicoes", "id_deputado,total,viraram_lei,em_tramitacao,arquivadas",
    ),
    buscar<{ id_deputado: number; total: number }>("resumo_gastos_anual", "id_deputado,total", { ano: `eq.${ano}` }),
  ]);
  const presencaPor = new Map(presencas.map((p) => [p.id_deputado, p]));
  const proposicoesPor = new Map(proposicoes.map((p) => [p.id_deputado, p]));
  const gastosPor = new Map(gastos.map((g) => [g.id_deputado, Number(g.total)]));
  // Dias com sessão no ano: o mesmo para todos; pega de quem tiver registro.
  const diasSessao = presencas[0]?.dias_sessao ?? null;
  return lista.map((d) => {
    const p = proposicoesPor.get(d.id);
    return {
      id: d.id,
      sigla_uf: d.sigla_uf,
      sigla_partido: d.sigla_partido,
      dias_presente: presencaPor.get(d.id)?.dias_presente ?? (diasSessao === null ? null : 0),
      dias_sessao: diasSessao,
      projetos: p?.total ?? 0,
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
    historico,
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

/** Quando a última carga terminou sem erro. */
export const ultimaAtualizacao = cache(async (): Promise<string | null> => {
  if (!temBanco) return null;
  const linhas = await buscar<{ terminado_em: string }>(
    "execucoes_ingestao", "terminado_em", { status: "eq.ok", fonte: "eq.deputados_exercicio" }, "terminado_em.desc",
  ).catch(() => []);
  return linhas[0]?.terminado_em ?? null;
});
