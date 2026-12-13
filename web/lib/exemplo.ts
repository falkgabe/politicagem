// Dados de exemplo, inventados, para ver o site sem o banco (por exemplo, nos testes).
// O site avisa no topo de cada página quando está usando estes dados.

import type {
  DeclaracaoBens, DetalheDeputado, Deputado, GastoCategoria, Indicadores, PresencaMes, ResumoVotacoes, VotoDetalhe,
} from "./tipos";

const NOMES = [
  "Ana Exemplo", "Bruno Exemplo", "Carla Exemplo", "Davi Exemplo", "Elisa Exemplo", "Fábio Exemplo",
  "Gabriela Exemplo", "Hugo Exemplo", "Íris Exemplo", "João Exemplo", "Kátia Exemplo", "Lia Exemplo",
  "Marcos Exemplo", "Nina Exemplo", "Otávio Exemplo", "Paula Exemplo", "Rafael Exemplo", "Sara Exemplo",
  "Tiago Exemplo", "Vera Exemplo", "Wagner Exemplo", "Yara Exemplo",
];
const UFS = ["SP", "BA", "AM", "RS", "GO", "PE", "MG", "PA", "SP", "RJ", "CE", "PR"];
const PARTIDOS = ["PARTIDO A", "PARTIDO B", "PARTIDO C", "PARTIDO D"];
const CATEGORIAS = [
  "DIVULGAÇÃO DA ATIVIDADE PARLAMENTAR.",
  "PASSAGEM AÉREA - SIGEPA",
  "MANUTENÇÃO DE ESCRITÓRIO DE APOIO À ATIVIDADE PARLAMENTAR",
  "COMBUSTÍVEIS E LUBRIFICANTES.",
  "LOCAÇÃO OU FRETAMENTO DE VEÍCULOS AUTOMOTORES",
  "TELEFONIA",
];

/** Número pseudoaleatório estável a partir de uma semente. */
function sorteio(semente: number): number {
  const x = Math.sin(semente * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export const deputadosExemplo: Deputado[] = NOMES.map((nome, i) => ({
  id: 1000 + i,
  nome,
  nome_civil: `${nome.split(" ")[0]} Maria da Silva`,
  sexo: i % 2 === 0 ? "F" : "M",
  data_nascimento: `19${60 + (i % 30)}-0${1 + (i % 9)}-1${i % 9}`,
  uf_nascimento: UFS[i % UFS.length],
  municipio_nascimento: "Cidade Exemplo",
  url_foto: null,
  sigla_partido: PARTIDOS[i % PARTIDOS.length],
  sigla_uf: UFS[i % UFS.length],
  email: `dep.exemplo${i}@camara.leg.br`,
  situacao: "Exercício",
  condicao_eleitoral: "Titular",
  escolaridade: "Superior",
  telefone_gabinete: "3215-5000",
  sala_gabinete: String(200 + i),
  predio_gabinete: "4",
  url_website: null,
  redes_sociais: ["https://www.instagram.com/exemplo", "https://www.facebook.com/exemplo"],
  data_referencia: "2026-11-28",
}));

export function indicadoresExemplo(ano: number): Indicadores[] {
  return deputadosExemplo.map((d, i) => {
    const projetos = Math.round(sorteio(i + 1) * 50);
    const leis = Math.round(sorteio(i + 2) * 4);
    return {
      id: d.id,
      sigla_uf: d.sigla_uf,
      sigla_partido: d.sigla_partido,
      // Alguns com ausências justificadas, e um que assumiu no meio do ano (menos dias no cargo).
      ...(() => {
        const noCargo = i % 11 === 5 ? 24 : 60;
        const justificados = i % 5 === 1 ? 1 + Math.round(sorteio(i + 5) * 6) : 0;
        const devia = noCargo - justificados;
        return {
          dias_presente: Math.round(devia * (0.45 + sorteio(i + 3) * 0.55)),
          dias_sessao: devia,
          dias_plenario: 60,
          dias_no_cargo: noCargo,
          dias_justificados: justificados,
        };
      })(),
      projetos,
      como_primeiro_autor: Math.round(projetos * (0.2 + sorteio(i + 4) * 0.5)),
      leis_como_primeiro_autor: Math.round(leis * sorteio(i + 5)),
      viraram_lei: leis,
      arquivadas: Math.round(projetos * 0.3),
      em_tramitacao: Math.max(0, projetos - leis - Math.round(projetos * 0.3)),
      gastos_ano: Math.round(150000 + sorteio(i + ano) * 400000),
    };
  });
}

export function categoriasExemplo(ids: number[], ano: number) {
  const linhas: { id_deputado: number; tipo_despesa: string; total: number }[] = [];
  for (const id of ids) {
    CATEGORIAS.forEach((tipo, j) => {
      linhas.push({ id_deputado: id, tipo_despesa: tipo, total: Math.round(sorteio(id + j + ano) * 120000) });
    });
  }
  return linhas;
}

export function categoriasDeputadoExemplo(id: number, ano: number): GastoCategoria[] {
  return categoriasExemplo([id], ano).map(({ tipo_despesa, total }) => ({ tipo_despesa, total }));
}

export function detalheExemplo(id: number): DetalheDeputado | null {
  const deputado = deputadosExemplo.find((d) => d.id === id);
  if (!deputado) return null;
  const gastosMensais = [];
  for (const ano of [2023, 2024, 2025, 2026]) {
    for (let mes = 1; mes <= (ano === 2026 ? 11 : 12); mes++) {
      gastosMensais.push({ ano, mes, total: Math.round(15000 + sorteio(id + ano * 13 + mes) * 30000) });
    }
  }
  return {
    deputado,
    gastosMensais,
    historico: [
      { data_hora: "2019-02-01T10:00:00", id_legislatura: 56, sigla_partido: "PARTIDO C", sigla_uf: deputado.sigla_uf, situacao: "Exercício", condicao_eleitoral: "Titular", descricao: "" },
      { data_hora: "2020-03-10T10:00:00", id_legislatura: 56, sigla_partido: "PARTIDO C", sigla_uf: deputado.sigla_uf, situacao: "Licença", condicao_eleitoral: "Titular", descricao: "Licença para tratamento de saúde" },
      { data_hora: "2020-07-10T10:00:00", id_legislatura: 56, sigla_partido: "PARTIDO C", sigla_uf: deputado.sigla_uf, situacao: "Exercício", condicao_eleitoral: "Titular", descricao: "Reassunção" },
      { data_hora: "2022-04-01T10:00:00", id_legislatura: 56, sigla_partido: deputado.sigla_partido, sigla_uf: deputado.sigla_uf, situacao: "Exercício", condicao_eleitoral: "Titular", descricao: "Alteração de partido" },
      { data_hora: "2023-02-01T10:00:00", id_legislatura: 57, sigla_partido: deputado.sigla_partido, sigla_uf: deputado.sigla_uf, situacao: "Exercício", condicao_eleitoral: "Titular", descricao: "" },
    ],
    mandatosExternos: [
      { cargo: "Vereador(a)", sigla_uf: deputado.sigla_uf, municipio: "Cidade Exemplo", ano_inicio: 2013, ano_fim: 2016, sigla_partido: "PARTIDO C" },
    ],
    profissoes: ["Advogado(a)", "Professor(a)"],
  };
}

/** Presença mês a mês, inventada: sessões por mês e dias presentes do deputado. */
export function presencaMensalExemplo(id: number, ano: number): PresencaMes[] {
  const sessoes = [0, 6, 8, 7, 8, 6, 5, 2, 3, 3, 7, 0];
  return sessoes.map((dias_sessao, i) => {
    const total = ano === 2026 && i === 11 ? 0 : dias_sessao;
    const justificados = i === 4 || i === 5 ? Math.min(2, total) : 0;
    return {
      mes: i + 1,
      dias_sessao: total,
      dias_presente: Math.round((total - justificados) * (0.4 + sorteio(id + i + ano) * 0.6)),
      dias_justificados: justificados,
      dias_no_cargo: total,
    };
  });
}

/** Ausências justificadas, inventadas. */
export function ausenciasExemplo(id: number): { motivo: string; dias: number }[] {
  return [
    { motivo: "Licença para Tratamento de Saúde", dias: 3 },
    { motivo: "Missão Autorizada", dias: 1 },
  ].slice(0, id % 2 ? 2 : 1);
}

export function gastosMensaisExemplo(ids: number[], ano: number): { id_deputado: number; mes: number; total: number }[] {
  const linhas = [];
  for (const id of ids) {
    const d = detalheExemplo(id);
    for (const g of d?.gastosMensais ?? []) if (g.ano === ano) linhas.push({ id_deputado: id, mes: g.mes, total: g.total });
  }
  return linhas;
}

const TIPOS_BEM = ["Apartamento", "Casa", "Veículo automotor terrestre", "Caderneta de poupança", "Quotas ou quinhões de capital", "Terreno"];

export function bensExemplo(id: number, ano: number): { tipo_bem: string; valor: number }[] {
  const n = 2 + Math.round(sorteio(id + ano) * 5);
  const fator = 1 + (ano - 2014) * 0.12;
  return Array.from({ length: n }, (_, i) => ({
    tipo_bem: TIPOS_BEM[(id + i) % TIPOS_BEM.length],
    valor: Math.round(sorteio(id * 7 + i) * 400000 * fator * (1 + (id % 5))),
  }));
}

export function declaracoesExemplo(id: number): DeclaracaoBens[] {
  const d = deputadosExemplo.find((x) => x.id === id);
  if (!d) return [];
  return [2014, 2018, 2022, 2026]
    .filter((ano) => ano >= 2018 || id % 2 === 0)
    .map((ano) => {
      const bens = bensExemplo(id, ano);
      return {
        id_deputado: id,
        ano_eleicao: ano,
        cargo: ano === 2018 && id % 3 === 0 ? "DEPUTADO ESTADUAL" : "DEPUTADO FEDERAL",
        sigla_uf: d.sigla_uf,
        sigla_partido: d.sigla_partido,
        total_bens: bens.reduce((s, b) => s + b.valor, 0),
        quantidade_bens: bens.length,
      };
    });
}

export function resumoVotacoesExemplo(ano: number): ResumoVotacoes[] {
  return deputadosExemplo.map((d) => {
    const total = 400;
    const votou = Math.round(total * (0.55 + sorteio(d.id + ano) * 0.45));
    const cmp = Math.round(votou * 0.9);
    return {
      id_deputado: d.id,
      ano,
      votacoes_no_ano: total,
      votou,
      com_partido: Math.round(cmp * (0.75 + sorteio(d.id * 3) * 0.25)),
      comparaveis_partido: cmp,
      com_governo: Math.round(cmp * (0.2 + sorteio(d.id * 5) * 0.75)),
      comparaveis_governo: cmp,
    };
  });
}

const TEMAS = [
  ["PL 1234/2025", "Cria o programa nacional de exemplo para escolas públicas."],
  ["PEC 10/2025", "Altera a Constituição para tratar de um tema de exemplo."],
  ["MPV 1300/2025", "Abre crédito extraordinário de exemplo."],
  ["PLP 45/2025", "Muda regras fiscais de exemplo para estados e municípios."],
  ["PL 987/2024", "Regulamenta um serviço de exemplo."],
];

export function votosExemplo(id: number): VotoDetalhe[] {
  return Array.from({ length: 12 }, (_, i) => {
    const [titulo, ementa] = TEMAS[i % TEMAS.length];
    const voto = sorteio(id + i * 11) > 0.45 ? "Sim" : "Não";
    const governo = sorteio(i * 13) > 0.4 ? "Sim" : "Não";
    const maioria = sorteio(id * 2 + i) > 0.15 ? voto : voto === "Sim" ? "Não" : "Sim";
    return {
      id_votacao: `${id}-${i}`,
      data: `2026-${String(11 - Math.floor(i / 2)).padStart(2, "0")}-${String(20 - i).padStart(2, "0")}`,
      voto,
      sigla_partido: null,
      aprovacao: sorteio(i * 7) > 0.3 ? 1 : 0,
      votos_sim: 300 - i * 9,
      votos_nao: 120 + i * 7,
      descricao: "Aprovado o texto de exemplo.",
      titulo_proposicao: titulo,
      ementa_proposicao: ementa,
      orientacao_governo: governo,
      maioria_partido: maioria,
    };
  });
}
