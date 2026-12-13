import type { Metadata } from "next";
import Link from "next/link";

import { ListaRanking, type LinhaRanking } from "@/componentes/ListaRanking";
import { SeletorTema, type OpcaoTema } from "@/componentes/SeletorTema";
import { mediana } from "@/lib/comparar";
import { anoAtual, categoriasDoAno, declaracoesDoAno, indicadores, listarDeputados, resumoHistorico } from "@/lib/dados";
import { formatarNumero, formatarReais, formatarReaisCurto, nomeCategoria } from "@/lib/formato";
import { porCentoInteiro } from "@/lib/presenca";
import type { Indicadores } from "@/lib/tipos";

export const metadata: Metadata = {
  title: "Rankings por tema",
  description: "Quem mais e quem menos, um tema de cada vez: projetos, gastos da cota e bens declarados dos deputados federais.",
};

// Os projetos da Câmara só estão nos dados a partir de 2003 (o mesmo corte da página do deputado).
const INICIO_PROJETOS = 2003;
// Eleição em que todos os deputados atuais declararam bens (a que os elegeu para este mandato).
const ANO_BENS = 2022;
const QUANTOS = 10;

type Tema = "presenca" | "leis" | "leisautor" | "projetos" | "autor" | "gastos" | "categoria" | "bens";
const TEMAS: Tema[] = ["presenca", "leis", "leisautor", "projetos", "autor", "gastos", "categoria", "bens"];
const TEMAS_DE_PROJETO: Tema[] = ["leis", "leisautor", "projetos", "autor"];

function slug(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** "87 de 88 dias · 2 ausências justificadas". */
function textoPresenca(n: Indicadores | undefined): string | undefined {
  if (!n || n.dias_presente == null || n.dias_sessao == null) return undefined;
  const j = n.dias_justificados;
  return `${n.dias_presente} de ${n.dias_sessao} dias${j ? ` · ${j} ${j === 1 ? "ausência justificada" : "ausências justificadas"}` : ""}`;
}

export default async function Rankings({ searchParams }: { searchParams: Promise<{ tema?: string; tipo?: string; conta?: string }> }) {
  const params = await searchParams;
  const tema: Tema = TEMAS.includes(params.tema as Tema) ? (params.tema as Tema) : "leis";
  const ano = await anoAtual();
  const [lista, numeros, historico] = await Promise.all([listarDeputados(), indicadores(ano), resumoHistorico()]);
  const inicio = new Map([...historico].filter(([, r]) => r.desde).map(([id, r]) => [id, r.desde!]));
  const diasSessao = numeros.find((n) => n.dias_plenario != null)?.dias_plenario ?? 0;
  const porId = new Map(numeros.map((n) => [n.id, n]));
  // O corte das leis por autor principal só aparece depois que o banco tiver a coluna nova.
  const temLeisAutor = numeros.some((n) => n.leis_como_primeiro_autor != null && n.leis_como_primeiro_autor > 0);
  const deProjeto = TEMAS_DE_PROJETO.includes(tema);
  // Nos temas de projetos, o leitor pode trocar o total da carreira pela média por ano na Câmara,
  // para comparar quem chegou ontem com quem está lá há 20 anos.
  const porAno = deProjeto && params.conta === "ano";
  // Anos na Câmara contados nos dados de projetos (que começam em 2003), incluindo o ano corrente.
  const anosNaConta = (id: number) => ano - Math.max(inicio.get(id) ?? INICIO_PROJETOS, INICIO_PROJETOS) + 1;

  // Tipos de despesa: juntamos os que têm o mesmo nome legível (a passagem comprada pela Câmara e a
  // reembolsada viram "Passagens aéreas") e ordenamos do que a Câmara mais gastou para o que menos gastou.
  const linhasCategoria = await categoriasDoAno(ano);
  const somaTipo = new Map<string, number>();
  for (const l of linhasCategoria) somaTipo.set(nomeCategoria(l.tipo_despesa), (somaTipo.get(nomeCategoria(l.tipo_despesa)) ?? 0) + l.total);
  const tipos = [...somaTipo.entries()].filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]).map(([nome]) => ({ slug: slug(nome), nome }));
  const tipoEscolhido = tema === "categoria" ? (tipos.find((t) => t.slug === params.tipo) ?? tipos[0] ?? null) : null;
  const valorPor = new Map<number, number>();
  let comDado = new Set<number>(lista.map((d) => d.id));

  const opcoes: OpcaoTema[] = [
    { valor: "presenca", nome: `Presença no plenário em ${ano}`, curto: "Presença", grupo: "Presença" },
    { valor: "leis", nome: "Projetos que viraram lei", curto: "Viraram lei", grupo: "Projetos" },
    { valor: "projetos", nome: "Projetos apresentados", curto: "Apresentados", grupo: "Projetos" },
    ...(temLeisAutor ? [{ valor: "leisautor", nome: "Leis como autor principal", curto: "Leis como autor principal", grupo: "Projetos" as const }] : []),
    { valor: "autor", nome: "Projetos como autor principal", curto: "Como autor principal", grupo: "Projetos" },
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
      const bruto =
        tema === "presenca" ? porCentoInteiro(n) ?? 0 : tema === "leis" ? n.viraram_lei : tema === "leisautor" ? n.leis_como_primeiro_autor ?? 0 : tema === "projetos" ? n.projetos : tema === "autor" ? n.como_primeiro_autor : n.gastos_ano;
      valorPor.set(n.id, porAno ? bruto / anosNaConta(n.id) : bruto);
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
      desde: inicio.get(d.id),
      detalhe:
        tema === "presenca"
          ? textoPresenca(porId.get(d.id))
          : tema === "projetos" && porId.get(d.id)
          ? `${formatarNumero(porId.get(d.id)!.como_primeiro_autor)} como autor principal`
          : tema === "leis" && !porAno && temLeisAutor && porId.get(d.id)
          ? `${formatarNumero(porId.get(d.id)!.leis_como_primeiro_autor ?? 0)} como autor principal`
          : porAno
            ? `${formatarNumero(tema === "leis" ? porId.get(d.id)?.viraram_lei ?? 0 : tema === "leisautor" ? porId.get(d.id)?.leis_como_primeiro_autor ?? 0 : tema === "autor" ? porId.get(d.id)?.como_primeiro_autor ?? 0 : porId.get(d.id)?.projetos ?? 0)} ${tema === "leis" || tema === "leisautor" ? "leis" : "projetos"} em ${anosNaConta(d.id)} ${anosNaConta(d.id) === 1 ? "ano" : "anos"}`
            : undefined,
    }))
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, "pt-BR"));

  const emDinheiro = tema === "gastos" || tema === "categoria" || tema === "bens";
  const umaCasa = (v: number) => formatarNumero(Math.round(v * 10) / 10);
  const formatar = emDinheiro ? formatarReaisCurto : tema === "presenca" ? (v: number) => `${Math.round(v)}% dos dias` : porAno ? (v: number) => `${umaCasa(v)} por ano` : formatarNumero;
  const valores = ordenados.map((l) => l.valor);
  // Patrimônio é muito desigual: poucos valores enormes puxam a média, então usamos a mediana.
  const usaMediana = tema === "bens";
  const referencia = usaMediana ? mediana(valores) : valores.reduce((s, v) => s + v, 0) / (valores.length || 1);
  const nomeReferencia = usaMediana ? "Mediana" : "Média";
  const maximo = valores[0] ?? 0;
  const zerados = valores.filter((v) => v === 0).length;
  const total = ordenados.length;

  // Quem mais: quando muitos empatam no topo (por exemplo, dezenas presentes em todos os dias), contamos
  // quantos são e listamos os que vêm logo depois, em vez de escolher 10 nomes ao acaso.
  const empatesTopo: { valor: number; quantos: number }[] = [];
  let inicioTopo = 0;
  while (inicioTopo < ordenados.length) {
    const v = ordenados[inicioTopo].valor;
    const quantos = ordenados.filter((l) => l.valor === v).length;
    if (quantos <= QUANTOS || v === 0) break;
    empatesTopo.push({ valor: v, quantos });
    inicioTopo += quantos;
  }
  const mais = ordenados.slice(inicioTopo, inicioTopo + QUANTOS);
  // Quem menos: do menor para o maior. Quando muitos empatam no mesmo valor (muitos com zero, muitos com 1),
  // não há como escolher 10 nomes entre eles sem ser arbitrário: contamos quantos são e listamos os que vêm
  // logo depois dos empates.
  const crescente = [...ordenados].reverse();
  const empates: { valor: number; quantos: number }[] = [];
  let inicioLista = 0;
  while (inicioLista < crescente.length) {
    const v = crescente[inicioLista].valor;
    const quantos = crescente.filter((l) => l.valor === v).length;
    if (quantos <= QUANTOS) break;
    empates.push({ valor: v, quantos });
    inicioLista += quantos;
  }
  const menos = crescente.slice(inicioLista, inicioLista + QUANTOS);

  const textos = {
    presenca: {
      titulo: `Presença no plenário em ${ano}`,
      explica: `Em que parte dos dias com votação no plenário em ${ano} (foram ${diasSessao}) cada deputado registrou presença, contando só os dias em que devia estar: ausências justificadas e dias fora do cargo não entram na conta. Reuniões de comissões também não.`,
      mais: "Os que mais estiveram presentes",
      menos: "Os que menos estiveram presentes",
      zero: `${zerados} dos ${total} deputados em exercício não registraram presença em nenhum dia.`,
      cuidado:
        "Ausência justificada é a que a Câmara aceita: licença médica, licença-maternidade, missão oficial autorizada ou decisão da Mesa. Ela não conta como falta, e mostramos quantas foram ao lado do nome. Quem assumiu o mandato no meio do ano é contado só a partir da posse; por isso comparamos porcentagens.",
    },
    leis: {
      titulo: "Projetos que viraram lei",
      explica: `Projetos de lei, de lei complementar, PECs e projetos de decreto legislativo de que o deputado é autor ou coautor e que viraram lei, desde ${INICIO_PROJETOS} (toda a carreira na Câmara).`,
      mais: "Os que mais tiveram projetos transformados em lei",
      menos: "Os que menos tiveram, entre os que aprovaram algum",
      zero: `${zerados} dos ${total} deputados em exercício não tiveram nenhum projeto transformado em lei.`,
      cuidado: "Quem está há mais tempo na Câmara teve mais tempo para aprovar projetos (o ano de chegada aparece ao lado de cada nome). Coautoria conta: uma lei assinada por muitos deputados conta para todos eles (por isso mostramos quantas foram como autor principal, e há um tema só para elas).",
    },
    leisautor: {
      titulo: "Leis como autor principal",
      explica: `Só as leis aprovadas em que o deputado é o primeiro a assinar o projeto, o autor da ideia, desde ${INICIO_PROJETOS} (toda a carreira na Câmara). Ter assinado como coautor não conta aqui.`,
      mais: "Os que mais tiveram leis aprovadas como autor principal",
      menos: "Os que menos tiveram, entre os que aprovaram alguma",
      zero: `${zerados} dos ${total} deputados em exercício não tiveram nenhuma lei aprovada como autor principal.`,
      cuidado: "Quem está há mais tempo na Câmara teve mais tempo para aprovar leis. Uma lei também depende de acordo com outros deputados, do Senado e da sanção do presidente: o autor principal não aprova nada sozinho.",
    },
    projetos: {
      titulo: "Projetos apresentados",
      explica: `Projetos de lei, de lei complementar, PECs e projetos de decreto legislativo de que o deputado é autor ou coautor, desde ${INICIO_PROJETOS} (toda a carreira na Câmara).`,
      mais: "Os que mais apresentaram projetos",
      menos: "Os que menos apresentaram, entre os que apresentaram algum",
      zero: `${zerados} dos ${total} deputados em exercício não apresentaram nenhum projeto.`,
      cuidado: "Apresentar muitos projetos não quer dizer trabalhar mais: há quem assine dezenas em conjunto (por isso mostramos quantos são como autor principal). Quem está há mais tempo na Câmara também soma mais.",
    },
    autor: {
      titulo: "Projetos como autor principal",
      explica: `Só os projetos em que o deputado é o primeiro a assinar, o autor da ideia, desde ${INICIO_PROJETOS} (toda a carreira na Câmara). Assinar como coautor não conta aqui.`,
      mais: "Os que mais apresentaram projetos como autor principal",
      menos: "Os que menos apresentaram",
      zero: `${zerados} dos ${total} deputados em exercício não apresentaram nenhum projeto como autor principal.`,
      cuidado: "Quem está há mais tempo na Câmara soma mais. Número de projetos não mede qualidade: muitos são parecidos entre si ou nunca chegam a ser votados.",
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
  const cuidadoPorAno =
    "Na média por ano, quem chegou há pouco tem poucos anos na conta, e um só projeto pesa muito. Os dados de projetos começam em 2003: quem chegou antes é contado a partir de 2003.";
  const textoEmpateTopo = (e: { valor: number; quantos: number }) =>
    tema === "presenca" && e.valor === 100
      ? `${e.quantos} deputados estiveram presentes em todos os dias em que deviam estar. Como são muitos, não listamos os nomes.`
      : `${e.quantos} deputados empatam com ${formatar(e.valor)}. Como são muitos, não listamos os nomes.`;
  const textoEmpate = (e: { valor: number; quantos: number }) =>
    e.valor === 0
      ? textos.zero
      : `${e.quantos} deputados empatam com ${formatar(e.valor)}. Como são muitos, não listamos os nomes.`;
  const endereco = (conta?: string) => `/rankings?tema=${tema}${conta ? `&conta=${conta}` : ""}`;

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

      <SeletorTema opcoes={opcoes} atual={atual} />

      <section className="secao ranking" aria-labelledby="titulo-ranking">
        <h2 id="titulo-ranking">{textos.titulo}</h2>
        <p className="explica">{textos.explica}</p>
        {deProjeto && (
          <p className="ranking-conta">
            Contar:{" "}
            <Link href={endereco()} scroll={false} aria-current={!porAno ? "page" : undefined}>o total da carreira</Link>
            {" · "}
            <Link href={endereco("ano")} scroll={false} aria-current={porAno ? "page" : undefined}>a média por ano na Câmara</Link>
          </p>
        )}
        <p className="ranking-referencia">
          <span className="chave"><i className="media-mini" />{nomeReferencia} da Câmara:</span>{" "}
          <strong>{emDinheiro ? formatarReais(referencia) : porAno || tema === "presenca" ? formatar(referencia) : umaCasa(referencia)}</strong>
          {usaMediana && <span className="nota-contexto"> (metade declarou menos, metade mais)</span>}
        </p>

        {total === 0 || maximo === 0 ? (
          <p className="explica">Ainda não há dados para este tema.</p>
        ) : (
          <>
            <h3 className="ranking-subtitulo">{textos.mais}</h3>
            {empatesTopo.map((e) => (<p key={e.valor} className="ranking-zero">{textoEmpateTopo(e)}</p>))}
            {empatesTopo.length > 0 && mais.length > 0 && <p className="ranking-zero">Logo depois deles vêm:</p>}
            <ListaRanking linhas={mais} maximo={maximo} referencia={referencia} formatar={formatar} />

            {tema === "presenca" && (
              <p className="ranking-cuidado"><strong>Antes de ler a lista abaixo:</strong> {textos.cuidado}</p>
            )}
            <h3 className="ranking-subtitulo">{textos.menos.replace(/, entre .*/, "")}</h3>
            {empates.map((e) => (<p key={e.valor} className="ranking-zero">{textoEmpate(e)}</p>))}
            {zerados > 0 && zerados <= QUANTOS && <p className="ranking-zero">{textos.zero}</p>}
            {empates.length > 0 && menos.length > 0 && <p className="ranking-zero">Logo depois deles vêm:</p>}
            <ListaRanking linhas={menos} maximo={maximo} referencia={referencia} formatar={formatar} />

            {tema !== "presenca" && <p className="ranking-cuidado">
              <strong>Antes de tirar conclusões:</strong> {textos.cuidado}{porAno && ` ${cuidadoPorAno}`}
            </p>}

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
