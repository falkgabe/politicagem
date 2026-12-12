// A árvore dos partidos: de onde vem cada partido que tem deputados hoje.
//
// Estes dados não vêm da API da Câmara: foram reunidos à mão, a partir do registro de partidos do TSE
// (fusões, incorporações e mudanças de nome) e das histórias publicadas pelos próprios partidos.
// Só entram os partidos que levam a algum partido com deputado hoje. Incorporações pequenas
// (PGT e PST no PL em 2003, o antigo PSD e o PAN no PTB em 2003 e 2007) ficaram de fora para a
// árvore continuar legível; a página avisa disso.
//
// Cada "linha" é um partido do jeito que a lei o reconhece: a mesma linha muda de nome
// (PMDB virou MDB) sem virar outro partido. Quando dois partidos se juntam, uma linha termina
// e entra na outra. A coluna diz onde a linha fica na largura do desenho (0 = esquerda).
// A ordem das colunas agrupa as famílias (quem veio de quem) e não diz nada sobre ideologia.

export type TipoOrigem =
  | "cisao" // um grupo saiu de um partido e fundou outro
  | "migracao" // os partidos foram extintos e os políticos foram para o novo (1965-1966)
  | "refundacao"; // um partido extinto voltou com o mesmo nome, sem continuidade legal

export type TipoFim =
  | "fusao" // dois ou mais partidos viraram um novo
  | "incorporacao" // um partido entrou em outro, que continuou com o próprio nome
  | "extincao"; // o partido deixou de existir (AI-2, em 1965)

export type NomePartido = { ano: number; sigla: string; nome: string };

export type LinhaPartido = {
  id: string;
  coluna: number;
  inicio: number;
  /** Último ano da linha; null quando o partido existe hoje. */
  fim: number | null;
  nomes: NomePartido[];
  /** De qual linha saiu, e como. */
  origem?: { de: string; tipo: TipoOrigem }[];
  /** Em qual linha entrou ao terminar, e como. */
  destino?: { para: string; tipo: TipoFim };
  /** Anos em que o partido existiu fora da lei (desenhados com tracejado). */
  clandestino?: [number, number][];
  /** Sigla usada pela Câmara para os deputados deste partido hoje. */
  siglaCamara?: string;
  /** Data do registro no TSE (dd/mm/aaaa), para os partidos que existem hoje. */
  registroTse?: string;
  /** Uma ou duas frases sobre o partido. */
  nota: string;
};

export const LINHAS: LinhaPartido[] = [
  // Família do PCB
  {
    id: "pcb", coluna: 1, inicio: 1922, fim: null, siglaCamara: "CIDADANIA", registroTse: "19/03/1992",
    nomes: [
      { ano: 1922, sigla: "PCB", nome: "Partido Comunista (PCB)" },
      { ano: 1992, sigla: "PPS", nome: "Partido Popular Socialista" },
      { ano: 2019, sigla: "Cidadania", nome: "Cidadania" },
    ],
    clandestino: [[1922, 1945], [1947, 1985]],
    nota: "O partido mais antigo da árvore. Passou a maior parte do século 20 na ilegalidade. Em 1992 a maioria decidiu mudar de nome e de programa, e virou o PPS; em 2019, o Cidadania.",
  },
  {
    id: "pcdob", coluna: 0, inicio: 1962, fim: null, siglaCamara: "PCDOB", registroTse: "23/06/1988",
    nomes: [{ ano: 1962, sigla: "PCdoB", nome: "Partido Comunista do Brasil" }],
    origem: [{ de: "pcb", tipo: "cisao" }],
    clandestino: [[1962, 1985]],
    nota: "Nasceu de uma divisão do PCB em 1962 e considera 1922 a sua fundação. Ficou na ilegalidade até 1985. Em 2019 incorporou o PPL.",
  },
  {
    id: "ppl", coluna: 0.5, inicio: 2009, fim: 2019,
    nomes: [{ ano: 2009, sigla: "PPL", nome: "Partido Pátria Livre" }],
    destino: { para: "pcdob", tipo: "incorporacao" },
    nota: "Incorporado ao PCdoB em 2019.",
  },

  // PSB
  {
    id: "psb45", coluna: 2, inicio: 1947, fim: 1965,
    nomes: [{ ano: 1947, sigla: "PSB", nome: "Partido Socialista Brasileiro" }],
    destino: { para: "mdb", tipo: "extincao" },
    nota: "Fundado em 1947 e extinto pelo AI-2 em 1965.",
  },
  {
    id: "psb", coluna: 2, inicio: 1985, fim: null, siglaCamara: "PSB", registroTse: "01/07/1988",
    nomes: [{ ano: 1985, sigla: "PSB", nome: "Partido Socialista Brasileiro" }],
    origem: [{ de: "psb45", tipo: "refundacao" }],
    nota: "Refundado em 1985 com o nome e a história do PSB de 1947, mas como um partido novo perante a lei.",
  },

  // Herdeiros do trabalhismo
  {
    id: "ptb45", coluna: 3.5, inicio: 1945, fim: 1965,
    nomes: [{ ano: 1945, sigla: "PTB", nome: "Partido Trabalhista Brasileiro" }],
    destino: { para: "mdb", tipo: "extincao" },
    nota: "O partido de Getúlio Vargas e de João Goulart. Extinto pelo AI-2 em 1965; a maior parte dos seus políticos foi para o MDB.",
  },
  {
    id: "pdt", coluna: 3, inicio: 1980, fim: null, siglaCamara: "PDT", registroTse: "10/11/1981",
    nomes: [{ ano: 1980, sigla: "PDT", nome: "Partido Democrático Trabalhista" }],
    nota: "Fundado por Leonel Brizola em 1980, depois que a Justiça Eleitoral deu a sigla PTB a outro grupo.",
  },
  {
    id: "ptb", coluna: 4, inicio: 1980, fim: null, siglaCamara: "PRD", registroTse: "09/11/2023",
    nomes: [
      { ano: 1980, sigla: "PTB", nome: "Partido Trabalhista Brasileiro" },
      { ano: 2023, sigla: "PRD", nome: "Partido Renovação Democrática" },
    ],
    nota: "O PTB de 1980, liderado por Ivete Vargas, ficou com a sigla do antigo PTB. Em 2023 se fundiu com o Patriota e virou o PRD.",
  },
  {
    id: "patriota", coluna: 4.5, inicio: 2011, fim: 2023,
    nomes: [
      { ano: 2011, sigla: "PEN", nome: "Partido Ecológico Nacional" },
      { ano: 2018, sigla: "Patriota", nome: "Patriota" },
    ],
    destino: { para: "ptb", tipo: "fusao" },
    nota: "Fundado como PEN, virou Patriota em 2018, incorporou o PRP em 2019 e se fundiu com o PTB em 2023, formando o PRD.",
  },
  {
    id: "prp", coluna: 5.5, inicio: 1989, fim: 2019,
    nomes: [{ ano: 1989, sigla: "PRP", nome: "Partido Republicano Progressista" }],
    destino: { para: "patriota", tipo: "incorporacao" },
    nota: "Incorporado ao Patriota em 2019.",
  },

  // PT e PSOL
  {
    id: "pt", coluna: 5, inicio: 1980, fim: null, siglaCamara: "PT", registroTse: "11/02/1982",
    nomes: [{ ano: 1980, sigla: "PT", nome: "Partido dos Trabalhadores" }],
    nota: "Fundado em 1980 por sindicalistas, intelectuais e movimentos sociais, sem vir de nenhum partido anterior.",
  },
  {
    id: "psol", coluna: 6, inicio: 2004, fim: null, siglaCamara: "PSOL", registroTse: "15/09/2005",
    nomes: [{ ano: 2004, sigla: "PSOL", nome: "Partido Socialismo e Liberdade" }],
    origem: [{ de: "pt", tipo: "cisao" }],
    nota: "Fundado em 2004 por parlamentares expulsos do PT.",
  },

  // Os partidos de 1945 que deram origem à ARENA e ao MDB
  {
    id: "psd45", coluna: 7.5, inicio: 1945, fim: 1965,
    nomes: [{ ano: 1945, sigla: "PSD", nome: "Partido Social Democrático (1945)" }],
    destino: { para: "arena", tipo: "extincao" },
    nota: "O maior partido de 1945 a 1965. Extinto pelo AI-2; seus políticos se dividiram entre ARENA e MDB. Não tem ligação legal com o PSD de hoje.",
  },
  {
    id: "udn", coluna: 9.5, inicio: 1945, fim: 1965,
    nomes: [{ ano: 1945, sigla: "UDN", nome: "União Democrática Nacional" }],
    destino: { para: "arena", tipo: "extincao" },
    nota: "Principal partido de oposição a Vargas. Extinto pelo AI-2; a maior parte dos seus políticos foi para a ARENA.",
  },

  // MDB e PSDB
  {
    id: "mdb", coluna: 7, inicio: 1966, fim: null, siglaCamara: "MDB", registroTse: "30/06/1981",
    nomes: [
      { ano: 1966, sigla: "MDB", nome: "Movimento Democrático Brasileiro" },
      { ano: 1980, sigla: "PMDB", nome: "Partido do Movimento Democrático Brasileiro" },
      { ano: 2017, sigla: "MDB", nome: "Movimento Democrático Brasileiro" },
    ],
    origem: [{ de: "ptb45", tipo: "migracao" }, { de: "psd45", tipo: "migracao" }, { de: "psb45", tipo: "migracao" }],
    nota: "A oposição permitida durante o bipartidarismo. Com a reforma de 1979 virou PMDB e, em 2017, voltou a se chamar MDB.",
  },
  {
    id: "psdb", coluna: 8, inicio: 1988, fim: null, siglaCamara: "PSDB", registroTse: "24/08/1989",
    nomes: [{ ano: 1988, sigla: "PSDB", nome: "Partido da Social Democracia Brasileira" }],
    origem: [{ de: "mdb", tipo: "cisao" }],
    nota: "Fundado em 1988 por um grupo que saiu do PMDB durante a Constituinte.",
  },

  // Família da ARENA
  {
    id: "arena", coluna: 9, inicio: 1966, fim: null, siglaCamara: "PP", registroTse: "16/11/1995",
    nomes: [
      { ano: 1966, sigla: "ARENA", nome: "Aliança Renovadora Nacional" },
      { ano: 1980, sigla: "PDS", nome: "Partido Democrático Social" },
      { ano: 1993, sigla: "PPR", nome: "Partido Progressista Reformador" },
      { ano: 1995, sigla: "PPB", nome: "Partido Progressista Brasileiro" },
      { ano: 2003, sigla: "PP", nome: "Progressistas" },
    ],
    origem: [{ de: "udn", tipo: "migracao" }, { de: "psd45", tipo: "migracao" }],
    nota: "O partido de apoio ao regime militar. Com a reforma de 1979 virou PDS; juntou-se ao PDC em 1993 (PPR) e ao PP de 1993 em 1995 (PPB). Desde 2003 se chama PP, ou Progressistas.",
  },
  {
    id: "pdc", coluna: 8.5, inicio: 1985, fim: 1993,
    nomes: [{ ano: 1985, sigla: "PDC", nome: "Partido Democrata Cristão" }],
    destino: { para: "arena", tipo: "fusao" },
    nota: "Fundiu-se com o PDS em 1993, formando o PPR.",
  },
  {
    id: "pp93", coluna: 9.5, inicio: 1993, fim: 1995,
    nomes: [{ ano: 1993, sigla: "PP", nome: "Partido Progressista (1993)" }],
    destino: { para: "arena", tipo: "fusao" },
    nota: "Formado em 1993 pela fusão de PTR e PST. Juntou-se ao PPR em 1995, formando o PPB.",
  },
  {
    id: "pfl", coluna: 10, inicio: 1985, fim: null, siglaCamara: "UNIAO", registroTse: "08/02/2022",
    nomes: [
      { ano: 1985, sigla: "PFL", nome: "Partido da Frente Liberal" },
      { ano: 2007, sigla: "DEM", nome: "Democratas" },
      { ano: 2022, sigla: "União", nome: "União Brasil" },
    ],
    origem: [{ de: "arena", tipo: "cisao" }],
    nota: "Nasceu em 1985 de um grupo que saiu do PDS para apoiar Tancredo Neves. Virou DEM em 2007 e, em 2022, fundiu-se com o PSL, formando o União Brasil.",
  },
  {
    id: "psl", coluna: 10.5, inicio: 1994, fim: 2022,
    nomes: [{ ano: 1994, sigla: "PSL", nome: "Partido Social Liberal" }],
    destino: { para: "pfl", tipo: "fusao" },
    nota: "Fundiu-se com o DEM em 2022, formando o União Brasil.",
  },
  {
    id: "psd", coluna: 11, inicio: 2011, fim: null, siglaCamara: "PSD", registroTse: "27/09/2011",
    nomes: [{ ano: 2011, sigla: "PSD", nome: "Partido Social Democrático" }],
    origem: [{ de: "pfl", tipo: "cisao" }],
    nota: "Fundado em 2011 por Gilberto Kassab, que saiu do DEM com outros políticos. Usa o nome do PSD de 1945, mas não tem ligação com ele.",
  },

  // PL
  {
    id: "pl", coluna: 12, inicio: 1985, fim: null, siglaCamara: "PL", registroTse: "19/12/2006",
    nomes: [
      { ano: 1985, sigla: "PL", nome: "Partido Liberal" },
      { ano: 2006, sigla: "PR", nome: "Partido da República" },
      { ano: 2019, sigla: "PL", nome: "Partido Liberal" },
    ],
    nota: "Fundado em 1985. Em 2006 se fundiu com o PRONA e virou PR; em 2019 voltou a se chamar PL.",
  },
  {
    id: "prona", coluna: 12.5, inicio: 1989, fim: 2006,
    nomes: [{ ano: 1989, sigla: "PRONA", nome: "Partido de Reedificação da Ordem Nacional" }],
    destino: { para: "pl", tipo: "fusao" },
    nota: "Fundiu-se com o PL em 2006, formando o PR.",
  },

  // Podemos
  {
    id: "ptn", coluna: 13, inicio: 1995, fim: null, siglaCamara: "PODE", registroTse: "02/10/1997",
    nomes: [
      { ano: 1995, sigla: "PTN", nome: "Partido Trabalhista Nacional" },
      { ano: 2017, sigla: "Podemos", nome: "Podemos" },
    ],
    nota: "Fundado como PTN, virou Podemos em 2017. Incorporou o PHS em 2019 e o PSC em 2023.",
  },
  {
    id: "phs", coluna: 13.5, inicio: 1995, fim: 2019,
    nomes: [{ ano: 1995, sigla: "PHS", nome: "Partido Humanista da Solidariedade" }],
    destino: { para: "ptn", tipo: "incorporacao" },
    nota: "Incorporado ao Podemos em 2019.",
  },
  {
    id: "psc", coluna: 14.5, inicio: 1985, fim: 2023,
    nomes: [{ ano: 1985, sigla: "PSC", nome: "Partido Social Cristão" }],
    destino: { para: "ptn", tipo: "incorporacao" },
    nota: "Incorporado ao Podemos em 2023.",
  },

  // Os que nasceram sem vir de outro partido
  {
    id: "pv", coluna: 14, inicio: 1986, fim: null, siglaCamara: "PV", registroTse: "30/09/1993",
    nomes: [{ ano: 1986, sigla: "PV", nome: "Partido Verde" }],
    nota: "Fundado em 1986 por ambientalistas.",
  },
  {
    id: "avante", coluna: 15, inicio: 1989, fim: null, siglaCamara: "AVANTE", registroTse: "11/10/1994",
    nomes: [
      { ano: 1989, sigla: "PTdoB", nome: "Partido Trabalhista do Brasil" },
      { ano: 2017, sigla: "Avante", nome: "Avante" },
    ],
    nota: "Fundado como PTdoB, virou Avante em 2017.",
  },
  {
    id: "republicanos", coluna: 16, inicio: 2005, fim: null, siglaCamara: "REPUBLICANOS", registroTse: "25/08/2005",
    nomes: [
      { ano: 2005, sigla: "PMR", nome: "Partido Municipalista Renovador" },
      { ano: 2006, sigla: "PRB", nome: "Partido Republicano Brasileiro" },
      { ano: 2019, sigla: "Republicanos", nome: "Republicanos" },
    ],
    nota: "Registrado em 2005 como PMR, virou PRB no ano seguinte e Republicanos em 2019.",
  },
  {
    id: "solidariedade", coluna: 17, inicio: 2013, fim: null, siglaCamara: "SOLIDARIEDADE", registroTse: "24/09/2013",
    nomes: [{ ano: 2013, sigla: "Solidariedade", nome: "Solidariedade" }],
    nota: "Registrado em 2013, com origem na Força Sindical. Incorporou o PROS em 2023.",
  },
  {
    id: "pros", coluna: 17.5, inicio: 2013, fim: 2023,
    nomes: [{ ano: 2013, sigla: "PROS", nome: "Partido Republicano da Ordem Social" }],
    destino: { para: "solidariedade", tipo: "incorporacao" },
    nota: "Incorporado ao Solidariedade em 2023.",
  },
  {
    id: "rede", coluna: 18, inicio: 2015, fim: null, siglaCamara: "REDE", registroTse: "22/09/2015",
    nomes: [{ ano: 2015, sigla: "Rede", nome: "Rede Sustentabilidade" }],
    nota: "Criado pelo grupo de Marina Silva; o registro saiu em 2015.",
  },
  {
    id: "novo", coluna: 19, inicio: 2015, fim: null, siglaCamara: "NOVO", registroTse: "15/09/2015",
    nomes: [{ ano: 2015, sigla: "Novo", nome: "Partido Novo" }],
    nota: "Fundado em 2011 por pessoas sem carreira política; o registro saiu em 2015.",
  },
  {
    id: "missao", coluna: 20, inicio: 2025, fim: null, siglaCamara: "MISSAO", registroTse: "04/11/2025",
    nomes: [{ ano: 2025, sigla: "Missão", nome: "Missão" }],
    nota: "Criado por integrantes do Movimento Brasil Livre (MBL). O TSE aprovou o registro em novembro de 2025: é o 30º partido do país e o mais novo da árvore.",
  },
];

/** Os momentos que a legenda conta ao rolar a página. */
export type Momento = { ano: number; titulo: string; texto: string };

export const MOMENTOS: Momento[] = [
  { ano: 1922, titulo: "A primeira gota", texto: "É fundado o Partido Comunista, o mais antigo da árvore. Até 1945 ele vive quase sempre na ilegalidade." },
  { ano: 1945, titulo: "Fim do Estado Novo", texto: "Com a volta das eleições, surgem os grandes partidos nacionais: PSD, UDN e PTB. O PCB é legalizado." },
  { ano: 1947, titulo: "PCB proibido, PSB fundado", texto: "O registro do PCB é cassado e ele volta à clandestinidade. No mesmo ano nasce o PSB." },
  { ano: 1962, titulo: "O PCB se divide", texto: "Um grupo sai do PCB e reorganiza o PCdoB, que também diz ter nascido em 1922." },
  { ano: 1965, titulo: "AI-2: todos os partidos são extintos", texto: "O regime militar acaba com todos os partidos. Não há continuidade legal entre os partidos de antes e os de depois: as linhas pontilhadas mostram só para onde foram os políticos." },
  { ano: 1966, titulo: "Só dois partidos", texto: "ARENA, de apoio ao governo, e MDB, de oposição, são os únicos permitidos por 13 anos." },
  { ano: 1979, titulo: "A reforma volta a abrir", texto: "A Lei 6.767 acaba com o bipartidarismo. Em 1980 a ARENA vira PDS, o MDB vira PMDB, e nascem PT, PDT e PTB." },
  { ano: 1985, titulo: "Redemocratização", texto: "Os partidos comunistas voltam à legalidade, um grupo sai do PDS e funda o PFL, o PSB é refundado e surgem o PL e o PSC." },
  { ano: 1988, titulo: "Constituinte", texto: "Um grupo deixa o PMDB e funda o PSDB." },
  { ano: 1993, titulo: "Fusões na direita", texto: "PDS e PDC se juntam no PPR (1993), que em 1995 se junta ao PP e vira PPB, hoje PP." },
  { ano: 2004, titulo: "O PT se divide", texto: "Parlamentares expulsos do PT fundam o PSOL." },
  { ano: 2006, titulo: "PL e PRONA viram PR", texto: "A fusão cria o Partido da República, que em 2019 volta a se chamar PL." },
  { ano: 2011, titulo: "Novos partidos", texto: "Gilberto Kassab sai do DEM e funda o PSD. Nos anos seguintes surgem Solidariedade, PROS, Rede e Novo." },
  { ano: 2017, titulo: "Cláusula de desempenho", texto: "A Emenda 97 corta recursos de partidos com poucos votos. Vários mudam de nome e, a partir de 2019, os menores se juntam aos maiores." },
  { ano: 2022, titulo: "União Brasil", texto: "DEM e PSL se fundem e formam o União Brasil." },
  { ano: 2023, titulo: "Mais fusões", texto: "PTB e Patriota viram PRD; o PROS entra no Solidariedade e o PSC, no Podemos." },
  { ano: 2025, titulo: "O mais novo", texto: "O TSE aprova o registro do Missão, o partido mais novo com deputado na Câmara." },
];

export const FONTES = [
  { nome: "TSE: partidos registrados, fusões, incorporações e mudanças de nome", url: "https://www.tse.jus.br/partidos/partidos-registrados-no-tse/registrados-no-tse" },
  { nome: "Câmara dos Deputados: deputados em exercício e seus partidos", url: "https://dadosabertos.camara.leg.br" },
  { nome: "Ato Institucional nº 2, de 1965", url: "https://www.planalto.gov.br/ccivil_03/ait/ait-02-65.htm" },
  { nome: "Lei nº 6.767, de 1979 (reforma partidária)", url: "https://www.planalto.gov.br/ccivil_03/leis/1970-1979/l6767.htm" },
  { nome: "Emenda Constitucional nº 97, de 2017 (cláusula de desempenho)", url: "https://www.planalto.gov.br/ccivil_03/constituicao/emendas/emc/emc97.htm" },
];

/** "PCdoB", "União" → "PCDOB", "UNIAO": para comparar com a sigla da Câmara. */
export function normalizarSigla(sigla: string): string {
  return sigla.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** "PT" → "pt", "Missão" → "missao": o valor de ?partido= no endereço da página. */
export function slugDaSigla(sigla: string): string {
  return sigla.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
