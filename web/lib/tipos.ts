// Formatos dos dados que o site lê do banco.

export type Deputado = {
  id: number;
  nome: string;
  nome_civil: string | null;
  sexo: string | null;
  data_nascimento: string | null;
  uf_nascimento: string | null;
  municipio_nascimento: string | null;
  url_foto: string | null;
  sigla_partido: string | null;
  sigla_uf: string | null;
  email: string | null;
  situacao: string | null;
  condicao_eleitoral: string | null;
  escolaridade: string | null;
  telefone_gabinete: string | null;
  sala_gabinete: string | null;
  predio_gabinete: string | null;
  url_website: string | null;
  redes_sociais: string[];
  data_referencia: string;
};

/** Números de um deputado em exercício, usados nas comparações com a média. */
export type Indicadores = {
  id: number;
  sigla_uf: string | null;
  sigla_partido: string | null;
  dias_presente: number | null;
  dias_sessao: number | null;
  projetos: number;
  /** Projetos em que é o primeiro a assinar (autor principal), não só coautor. */
  como_primeiro_autor: number;
  viraram_lei: number;
  em_tramitacao: number;
  arquivadas: number;
  gastos_ano: number;
};

export type GastoMensal = { ano: number; mes: number; total: number };
export type GastoCategoria = { tipo_despesa: string; total: number };

export type EventoTrajetoria = {
  data_hora: string;
  id_legislatura: number | null;
  sigla_partido: string | null;
  sigla_uf: string | null;
  situacao: string | null;
  condicao_eleitoral: string | null;
  descricao: string | null;
};

export type MandatoExterno = {
  cargo: string;
  sigla_uf: string | null;
  municipio: string | null;
  ano_inicio: number | null;
  ano_fim: number | null;
  sigla_partido: string | null;
};

export type DetalheDeputado = {
  deputado: Deputado;
  gastosMensais: GastoMensal[];
  historico: EventoTrajetoria[];
  mandatosExternos: MandatoExterno[];
  profissoes: string[];
};

/** Presença em plenário num mês: dias com sessão de votação e dias em que o deputado esteve. */
export type PresencaMes = { mes: number; dias_sessao: number; dias_presente: number };

/** Uma declaração de bens ao TSE, numa eleição em que o deputado foi candidato. */
export type DeclaracaoBens = {
  id_deputado: number;
  ano_eleicao: number;
  cargo: string | null;
  sigla_uf: string | null;
  sigla_partido: string | null;
  total_bens: number;
  quantidade_bens: number;
};

export type BemPorTipo = { tipo_bem: string; total: number; quantidade: number };

/** Participação e alinhamento nas votações nominais do plenário, num ano. */
export type ResumoVotacoes = {
  id_deputado: number;
  ano: number;
  votacoes_no_ano: number;
  votou: number;
  com_partido: number;
  comparaveis_partido: number;
  com_governo: number;
  comparaveis_governo: number;
};

/** Um voto do deputado, com o que foi votado e como o governo e os colegas de partido votaram. */
export type VotoDetalhe = {
  id_votacao: string;
  data: string | null;
  voto: string;
  sigla_partido: string | null;
  aprovacao: number | null;
  votos_sim: number | null;
  votos_nao: number | null;
  descricao: string | null;
  titulo_proposicao: string | null;
  ementa_proposicao: string | null;
  orientacao_governo: string | null;
  maioria_partido: string | null;
};
