import type { Metadata } from "next";
import Link from "next/link";

import { ListaRanking, type LinhaRanking } from "@/componentes/ListaRanking";
import { SeletorTema, type OpcaoTema } from "@/componentes/SeletorTema";
import { mediana } from "@/lib/comparar";
import { anoAtual, categoriasDoAno, declaracoesDoAno, indicadores, listarDeputados } from "@/lib/dados";
import { formatarNumero, formatarReais, formatarReaisCurto, nomeCategoria } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Rankings por tema",
  description: "Quem mais e quem menos, um tema de cada vez: projetos, gastos da cota e bens declarados dos deputados federais.",
};

// Os projetos da Câmara só estão nos dados a partir de 2003 (o mesmo corte da página do deputado).
const INICIO_PROJETOS = 2003;
// Eleição em que todos os deputados atuais declararam bens (a que os elegeu para este mandato).
const ANO_BENS = 2022;
const QUANTOS = 10;

type Tema = "leis" | "projetos" | "gastos" | "categoria" | "bens";
const TEMAS: Tema[] = ["leis", "projetos", "gastos", "categoria", "bens"];

function slug(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default async function Rankings({ searchParams }: { searchParams: Promise<{ tema?: string; tipo?: string; estilo?: string }> }) {
  const params = await searchParams;
  const tema: Tema = TEMAS.includes(params.tema as Tema) ? (params.tema as Tema) : "leis";
  const ano = await anoAtual();
  const [lista, numeros] = await Promise.all([listarDeputados(), indicadores(ano)]);
  const porId = new Map(numeros.map((n) => [n.id, n]));

  // Tipos de despesa: juntamos os que têm o mesmo nome legível (a passagem comprada pela Câmara e a
  // reembolsada viram "Passagens aéreas") e ordenamos do que a Câmara mais gastou para o que menos gastou.
  // Tipos de despesa: juntamos os que têm o mesmo nome legível (a passagem comprada pela Câmara e a
  // reembolsada viram "Passagens aéreas") e ordenamos do que a Câmara mais gastou para o que menos gastou.
  const estilo = ["frase", "secoes", "barra"].includes(params.estilo ?? "") ? params.estilo! : "frase";
  const linhasCategoria = await categoriasDoAno(ano);
  const somaTipo = new Map<string, number>();
  for (const l of linhasCategoria) somaTipo.set(nomeCategoria(l.tipo_despesa), (somaTipo.get(nomeCategoria(l.tipo_despesa)) ?? 0) + l.total);
  const tipos = [...somaTipo.entries()].filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]).map(([nome]) => ({ slug: slug(nome), nome }));
  const tipoEscolhido = tema === "categoria" ? (tipos.find((t) => t.slug === params.tipo) ?? tipos[0] ?? null) : null;
  const valorPor = new Map<number, number>();
  let comDado = new Set<number>(lista.map((d) => d.id));

  const opcoes: OpcaoTema[] = [
    { valor: "leis", nome: "Projetos que viraram lei", curto: "Viraram lei", grupo: "Projetos" },
    { valor: "projetos", nome: "Projetos apresentados", curto: "Apresentados", grupo: "Projetos" },
    { valor: "gastos", nome: "Gasto total com a cota", curto: "Total", grupo: "Gastos da cota" },
    ...tipos.map((t) => ({ valor: `tipo:${t.slug}`, nome: `Gastos com ${t.nome.charAt(0).toLowerCase()}${t.nome.slice(1)}`, curto: t.nome, grupo: "Gastos da cota" as const })),
    { valor: "bens", nome: `Bens declarados em ${ANO_BENS}`, curto: "Bens declarados", grupo: "Bens" },
  ];
  const atual = tema === "categoria" ? `tipo:${tipoEscolhido?.slug ?? ""}` : tema;

  if (tema === "categoria") {
    for (const l of linhasCategoria) {
      if (tipoEscolhido && nomeCategoria(l.tipo_despesa) === tipoEscolhido.nome) {
        valorPor.set(l.id_deputado, (valorPor.get(l.id_deputado) ?? 0) + l.total);
      }
    }
  } else if (tema === "bens") {
    const declaracoes = await declaracoesDoAno(ANO_BENS);
    for (const d of declaracoes) valorPor.set(d.id_deputado, d.total_bens);
    // Só entra quem declarou bens ao TSE naquela eleição.
    comDado = new Set(declaracoes.map((d) => d.id_deputado));
  } else {
    for (const n of numeros) {
      valorPor.set(n.id, tema === "leis" ? n.viraram_lei : tema === "projetos" ? n.projetos : n.gastos_ano);
    }
  }

  const ordenados: LinhaRanking[] = lista
    .filter((d) => comDado.has(d.id))
    .map((d) => ({
      id: d.id,
      nome: d.nome,
      url_foto: d.url_foto,
      sigla_partido: d.sigla_partido,
      sigla_uf: d.sigla_uf,
      valor: Math.max(0, valorPor.get(d.id) ?? 0),
    }))
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, "pt-BR"));

  const emDinheiro = tema === "gastos" || tema === "categoria" || tema === "bens";
  const formatar = emDinheiro ? formatarReaisCurto : formatarNumero;
  const valores = ordenados.map((l) => l.valor);
  // Patrimônio é muito desigual: poucos valores enormes puxam a média, então usamos a mediana.
  const usaMediana = tema === "bens";
  const referencia = usaMediana ? mediana(valores) : valores.reduce((s, v) => s + v, 0) / (valores.length || 1);
  const nomeReferencia = usaMediana ? "Mediana" : "Média";
  const maximo = valores[0] ?? 0;
  const zerados = valores.filter((v) => v === 0).length;
  const total = ordenados.length;

  const mais = ordenados.slice(0, QUANTOS);
  // Quem menos: do menor para o maior. Quando muitos têm zero, não há como escolher 10 nomes entre eles,
  // então contamos quantos são e mostramos os menores valores acima de zero.
  const positivos = ordenados.filter((l) => l.valor > 0);
  const menos = (zerados > QUANTOS ? positivos : ordenados).slice(-QUANTOS).reverse();

  const textos = {
    leis: {
      titulo: "Projetos que viraram lei",
      explica: `Projetos de lei, de lei complementar, PECs e projetos de decreto legislativo de que o deputado é autor ou coautor e que viraram lei, desde ${INICIO_PROJETOS} (toda a carreira na Câmara).`,
      mais: "Os que mais tiveram projetos transformados em lei",
      menos: "Os que menos tiveram, entre os que aprovaram algum",
      zero: `${zerados} dos ${total} deputados em exercício não tiveram nenhum projeto transformado em lei.`,
      cuidado: "Quem está há mais tempo na Câmara teve mais tempo para aprovar projetos. Coautoria conta: um projeto assinado por muitos deputados conta para todos.",
    },
    projetos: {
      titulo: "Projetos apresentados",
      explica: `Projetos de lei, de lei complementar, PECs e projetos de decreto legislativo de que o deputado é autor ou coautor, desde ${INICIO_PROJETOS} (toda a carreira na Câmara).`,
      mais: "Os que mais apresentaram projetos",
      menos: "Os que menos apresentaram, entre os que apresentaram algum",
      zero: `${zerados} dos ${total} deputados em exercício não apresentaram nenhum projeto.`,
      cuidado: "Apresentar muitos projetos não quer dizer trabalhar mais: há quem assine dezenas em conjunto. Quem está há mais tempo na Câmara também soma mais.",
    },
    gastos: {
      titulo: `Gastos com a cota parlamentar em ${ano}`,
      explica: `Tudo o que cada deputado gastou da cota para o exercício da atividade parlamentar (passagens, escritório, divulgação, combustível...) em ${ano}, até o último dado publicado.`,
      mais: "Os que mais gastaram",
      menos: "Os que menos gastaram, entre os que usaram a cota",
      zero: `${zerados} dos ${total} deputados em exercício não gastaram nada da cota em ${ano}.`,
      cuidado: "O limite da cota muda de estado para estado (passagens para Brasília custam mais para quem vem de longe). Quem assumiu o mandato no meio do ano ou ficou de licença aparece com gasto menor.",
    },
    categoria: {
      titulo: `${tipoEscolhido?.nome ?? "Gastos por tipo"} em ${ano}`,
      explica: `Quanto cada deputado gastou da cota parlamentar com este tipo de despesa em ${ano}, até o último dado publicado.`,
      mais: "Os que mais gastaram",
      menos: "Os que menos gastaram, entre os que usaram",
      zero: `${zerados} dos ${total} deputados em exercício não gastaram nada com isso em ${ano}.`,
      cuidado: "Alguns gastos dependem da distância até Brasília ou do tamanho do estado. Quem assumiu o mandato no meio do ano ou ficou de licença aparece com gasto menor.",
    },
    bens: {
      titulo: `Bens declarados ao TSE em ${ANO_BENS}`,
      explica: `O total de bens que cada deputado declarou à Justiça Eleitoral ao se candidatar em ${ANO_BENS}, a eleição deste mandato. É o valor informado pelo próprio candidato.`,
      mais: "Os que declararam mais bens",
      menos: "Os que declararam menos bens, entre os que declararam algum",
      zero: `${zerados} dos ${total} deputados declararam não ter bens em ${ANO_BENS}.`,
      cuidado: "Bens costumam ser declarados pelo valor de compra, não pelo valor de mercado. Dívidas não entram na conta.",
    },
  }[tema];

  return (
    <div className="pagina-rankings">
      <section className="chamada">
        <p className="sobretitulo">Rankings por tema</p>
        <h1>Quem mais e quem menos</h1>
        <p>
          Escolha um tema e veja os deputados em ordem, do maior número ao menor. Um tema de cada vez, sem nota e sem
          vencedor: cada número conta só uma parte do trabalho de um deputado.
        </p>
      </section>

      <SeletorTema opcoes={opcoes} atual={atual} estilo={estilo} />

      <section className="secao ranking" aria-labelledby="titulo-ranking">
        <h2 id="titulo-ranking">{textos.titulo}</h2>
        <p className="explica">{textos.explica}</p>
        <p className="ranking-referencia">
          <span className="chave"><i className="media-mini" />{nomeReferencia} da Câmara:</span>{" "}
          <strong>{emDinheiro ? formatarReais(referencia) : formatarNumero(Math.round(referencia * 10) / 10)}</strong>
          {usaMediana && <span className="nota-contexto"> (metade declarou menos, metade mais)</span>}
        </p>

        {total === 0 || maximo === 0 ? (
          <p className="explica">Ainda não há dados para este tema.</p>
        ) : (
          <>
            <h3 className="ranking-subtitulo">{textos.mais}</h3>
            <ListaRanking linhas={mais} maximo={maximo} referencia={referencia} formatar={formatar} />

            <h3 className="ranking-subtitulo">{zerados > QUANTOS ? textos.menos : textos.menos.replace(/, entre .*/, "")}</h3>
            {zerados > 0 && <p className="ranking-zero">{textos.zero}</p>}
            <ListaRanking linhas={menos} maximo={maximo} referencia={referencia} formatar={formatar} />

            <p className="ranking-cuidado"><strong>Antes de tirar conclusões:</strong> {textos.cuidado}</p>

            <details className="ranking-completo">
              <summary>Ver os {total} deputados em ordem</summary>
              <ListaRanking linhas={ordenados} maximo={maximo} referencia={referencia} formatar={formatar} />
            </details>
          </>
        )}
      </section>
    </div>
  );
}
