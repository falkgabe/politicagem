import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { corDaRegiao } from "@/componentes/cores";
import { Ficha } from "@/componentes/Ficha";
import { Foto } from "@/componentes/Foto";
import { IconeEmail, IconeRede, nomeRede } from "@/componentes/Icones";
import { LinhaComparacao } from "@/componentes/LinhaComparacao";
import { PresencaMeses } from "@/componentes/PresencaMeses";
import { type Comparacao, comparar, mediana } from "@/lib/comparar";
import {
  anoAtual,
  ausenciasJustificadas,
  bensPorTipo,
  declaracoesDeBens,
  declaracoesDoAno,
  categoriasDoDeputado,
  categoriasDoGrupo,
  detalhe,
  diasDeSessao,
  gastosMensaisDoGrupo,
  indicadores,
  listarDeputados,
  presencaMensal,
  resumoVotacoes,
  votosRecentes,
} from "@/lib/dados";
import {
  formatarData,
  formatarNumero,
  formatarReaisCurto,
  MESES_CURTOS,
  MESES_LONGOS,
  nomeCategoria,
  nomeUf,
  tratamento,
} from "@/lib/formato";
import { faltasSemJustificativa, porCentoInteiro, porCentoPresenca, textoMotivos } from "@/lib/presenca";
import { montarTrajetoria } from "@/lib/trajetoria";

export const revalidate = 3600;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ano?: string; aba?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const dados = await detalhe(Number(id));
  if (!dados) return { title: "Deputado não encontrado" };
  const d = dados.deputado;
  return {
    title: `${d.nome} (${d.sigla_partido}-${d.sigla_uf})`,
    description: `Presença, projetos e gastos de ${d.nome}, comparados com a média dos deputados.`,
  };
}

export default async function PaginaDeputado({ params, searchParams }: Props) {
  const { id } = await params;
  const dados = await detalhe(Number(id));
  if (!dados) notFound();
  const d = dados.deputado;
  const ano = await anoAtual();

  // Ano do gráfico de gastos: o pedido na URL, se existir nos dados; senão, o atual.
  const anosComGastos = [...new Set(dados.gastosMensais.map((g) => g.ano))].sort();
  const busca = await searchParams;
  const pedido = Number(busca.ano);
  const anoGastos = anosComGastos.includes(pedido) ? pedido : anosComGastos.includes(ano) ? ano : anosComGastos.at(-1) ?? ano;

  const [todos, todosAnoGastos, lista, categorias, meses, diasAnoAnterior, declaracoes, votosAtual, votos, motivos] = await Promise.all([
    indicadores(ano),
    indicadores(anoGastos),
    listarDeputados(),
    categoriasDoDeputado(d.id, anoGastos),
    presencaMensal(d.id, ano),
    diasDeSessao(ano - 1),
    declaracoesDeBens(d.id),
    resumoVotacoes(ano),
    votosRecentes(d.id, 10),
    ausenciasJustificadas(d.id, ano),
  ]);
  // Votações: o ano atual; se ainda não houver votações nominais nele (começo do ano), o anterior.
  // Usa o ano atual; só volta ao ano anterior se o deputado ainda não votou neste ano (por exemplo, em janeiro).
  const votoAtual = votosAtual?.find((v) => v.id_deputado === d.id) ?? null;
  const votosAnterior = votoAtual ? null : await resumoVotacoes(ano - 1);
  const votoAnterior = votosAnterior?.find((v) => v.id_deputado === d.id) ?? null;
  const usarAnterior = !votoAtual && votoAnterior !== null;
  const votosResumoAno = usarAnterior ? votosAnterior : votosAtual;
  const anoVotacoes = usarAnterior ? ano - 1 : ano;
  const meuVoto = usarAnterior ? votoAnterior : votoAtual;
  // Patrimônio: a declaração mais recente, comparada com a dos outros deputados na mesma eleição.
  const ultimaDeclaracao = declaracoes?.at(-1) ?? null;
  const [declaracoesMesmoAno, tiposDeBem] = ultimaDeclaracao
    ? await Promise.all([declaracoesDoAno(ultimaDeclaracao.ano_eleicao), bensPorTipo(d.id, ultimaDeclaracao.ano_eleicao)])
    : [[], []];
  const meu = todos.find((n) => n.id === d.id)!;
  const mesmoEstado = todos.filter((n) => n.sigla_uf === d.sigla_uf);
  const mesmoEstadoAnoGastos = todosAnoGastos.filter((n) => n.sigla_uf === d.sigla_uf);
  const idsEstado = mesmoEstadoAnoGastos.map((n) => n.id);
  const [categoriasEstado, mensaisEstado] = await Promise.all([
    categoriasDoGrupo(idsEstado, anoGastos),
    gastosMensaisDoGrupo(idsEstado, anoGastos),
  ]);
  const nomePorId = new Map(lista.map((o) => [o.id, o.nome]));

  const ela = d.sexo === "F";
  const trat = tratamento(d.sexo);
  const nomeUfDep = nomeUf(d.sigla_uf);

  // Comparações do resumo.
  // Presença em %: cada deputado tem a sua base (dias em que devia estar), então comparamos proporções.
  const comPresenca = todos.filter((n) => porCentoPresenca(n) != null);
  const meuPorCento = porCentoPresenca(meu);
  const cPresenca = meuPorCento != null ? comparar(meuPorCento, comPresenca.map((n) => porCentoPresenca(n)!)) : null;
  const minhasFaltas = faltasSemJustificativa(meu);
  const foraDoCargo = meu.dias_plenario != null && meu.dias_no_cargo != null ? meu.dias_plenario - meu.dias_no_cargo : 0;
  const cProjetos = comparar(meu.projetos, todos.map((n) => n.projetos));
  const cLeis = comparar(meu.viraram_lei, todos.map((n) => n.viraram_lei));
  const cGastos = comparar(meu.gastos_ano, mesmoEstado.map((n) => n.gastos_ano));
  const nuncaAprovaram = todos.filter((n) => n.viraram_lei === 0).length;

  /** "O maior da Câmara: 1.315 (Fulano)". Só a ponta de cima: a de baixo pode ser doença ou licença, e não cabe expor. */
  function maiorDe(c: Comparacao, grupo: typeof todos, campo: (n: (typeof todos)[number]) => number | null, formato: (v: number) => string, onde = "da Câmara") {
    const quem = grupo.filter((n) => campo(n) === c.maximo);
    const nome = quem.length === 1 ? nomePorId.get(quem[0].id) : `${quem.length} deputados`;
    return `O maior ${onde}: ${formato(c.maximo)}${nome ? ` (${nome})` : ""}.`;
  }

  const medianaProjetos = mediana(todos.map((n) => n.projetos));
  const somaProjetos = todos.reduce((t, n) => t + n.projetos, 0);
  const taxaLeiCamara = somaProjetos ? Math.round((todos.reduce((t, n) => t + n.viraram_lei, 0) / somaProjetos) * 1000) / 10 : 0;

  const cPatrimonio =
    ultimaDeclaracao && declaracoesMesmoAno.length > 1
      ? comparar(ultimaDeclaracao.total_bens, declaracoesMesmoAno.map((x) => x.total_bens), { centro: "mediana", escala: "log" })
      : null;
  const primeiraDeclaracao = declaracoes?.[0] ?? null;
  const maiorDeclaracao = Math.max(...(declaracoes ?? []).map((x) => x.total_bens), 1);

  // Presença: o ano até o último mês com dados.
  const ultimoMesPresenca = meses ? meses.reduce((m, x) => (x.dias_sessao > 0 ? x.mes : m), 0) : 0;
  const anoEleitoral = ano % 4 === 2;

  // Gráfico mensal.
  const doAno = dados.gastosMensais.filter((g) => g.ano === anoGastos);
  const porMes = MESES_CURTOS.map((_, i) => doAno.find((g) => g.mes === i + 1)?.total ?? 0);
  const ultimoMes = doAno.reduce((m, g) => Math.max(m, g.mes), 0);
  const mesesNoAno = anoGastos === ano ? Math.max(ultimoMes, 1) : 12;
  const nGrupo = Math.max(mesmoEstadoAnoGastos.length, 1);
  const mediaPorMes = MESES_CURTOS.map(
    (_, i) => mensaisEstado.filter((g) => g.mes === i + 1).reduce((s, g) => s + g.total, 0) / nGrupo,
  );
  const mediaMensalEstado =
    mesmoEstadoAnoGastos.reduce((s, n) => s + n.gastos_ano, 0) / nGrupo / mesesNoAno;
  const totalAno = porMes.reduce((s, v) => s + v, 0);
  // Gráfico de gastos: uma linha por mês e uma só média para comparar, a média mensal dos deputados do estado
  // nos meses já completos. Os dois últimos meses do ano corrente ainda recebem notas, por isso ficam de fora.
  const mesCompleto = (i: number) => i < mesesNoAno && !(anoGastos === ano && i + 1 >= ultimoMes - 1);
  const mesesMostrados = MESES_CURTOS.map((_, i) => i).filter((i) => i < mesesNoAno);
  const mediasCompletas = mesesMostrados.filter(mesCompleto).map((i) => mediaPorMes[i]);
  const mediaLinha = mediasCompletas.length
    ? mediasCompletas.reduce((s, v) => s + v, 0) / mediasCompletas.length
    : mediaMensalEstado;
  const relacaoMes = (v: number) => (mediaLinha <= 0 ? "perto" : v > mediaLinha * 1.1 ? "acima" : v < mediaLinha * 0.9 ? "abaixo" : "perto");
  const escalaMeses = Math.max(...mesesMostrados.map((i) => porMes[i]), mediaLinha, 1) * 1.05;
  const mesesComparaveis = mesesMostrados.filter(mesCompleto);
  const mesesAcima = mesesComparaveis.filter((i) => relacaoMes(porMes[i]) === "acima").length;
  const mesesAbaixo = mesesComparaveis.filter((i) => relacaoMes(porMes[i]) === "abaixo").length;

  // Categorias, com a média do estado.
  const somaEstado = new Map<string, number>();
  for (const c of categoriasEstado) somaEstado.set(c.tipo_despesa, (somaEstado.get(c.tipo_despesa) ?? 0) + c.total);
  const nEstado = Math.max(mesmoEstadoAnoGastos.length, 1);
  const principais = [...categorias].sort((a, b) => b.total - a.total).slice(0, 6);
  // O que fica fora das 6 maiores, para a lista fechar com o total do ano.
  const outrasCategorias = categorias.length - principais.length;
  const totalOutras = categorias.reduce((s, c) => s + c.total, 0) - principais.reduce((s, c) => s + c.total, 0);
  const escalaCat = Math.max(
    ...principais.map((c) => Math.max(c.total, (somaEstado.get(c.tipo_despesa) ?? 0) / nEstado)),
    1,
  );

  const trajetoria = montarTrajetoria(dados.historico, dados.mandatosExternos, d.sigla_uf);
  const desde = dados.historico[0]?.data_hora.slice(0, 4);
  // Os projetos da Câmara só estão nos dados a partir de 2003: quem chegou antes é contado desde 2003.
  const INICIO_PROJETOS = 2003;
  const desdeProjetos = desde ? Math.max(Number(desde), INICIO_PROJETOS) : INICIO_PROJETOS;
  const notaProjetos =
    desde && Number(desde) < INICIO_PROJETOS
      ? `Os dados de projetos da Câmara começam em ${INICIO_PROJETOS}, então contamos a partir daí.`
      : `${d.nome} está na Câmara desde ${desdeProjetos}. A média inclui deputados com mais tempo de Câmara (os dados de projetos começam em ${INICIO_PROJETOS}).`;
  const doPartido = lista.filter((o) => o.sigla_partido === d.sigla_partido && o.id !== d.id);
  const porId = new Map(todos.map((n) => [n.id, n]));

  const gmail = d.email ? `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(d.email)}` : null;
  const telefone = d.telefone_gabinete ? `(61) ${d.telefone_gabinete}` : null;

  // Abas: o resumo fica sempre no topo; o detalhe de cada assunto aparece em uma aba, para reduzir a rolagem.
  const temPresenca = Boolean(meses && ultimoMesPresenca > 0 && meu.dias_sessao != null);
  // Alinhamento em %, comparado só com quem tem pelo menos 20 votos comparáveis (para não distorcer).
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
  const grupoVotos = (votosResumoAno ?? []).filter((v) => v.comparaveis_partido >= 20 && v.comparaveis_governo >= 20);
  const cParticipacao = meuVoto && votosResumoAno?.length
    ? comparar(meuVoto.votou, votosResumoAno.map((v) => v.votou)) : null;
  const cPartido = meuVoto && meuVoto.comparaveis_partido >= 20
    ? comparar(pct(meuVoto.com_partido, meuVoto.comparaveis_partido), grupoVotos.map((v) => pct(v.com_partido, v.comparaveis_partido))) : null;
  const cGoverno = meuVoto && meuVoto.comparaveis_governo >= 20
    ? comparar(pct(meuVoto.com_governo, meuVoto.comparaveis_governo), grupoVotos.map((v) => pct(v.com_governo, v.comparaveis_governo))) : null;
  const fmtPct = (v: number) => `${formatarNumero(Math.round(v))}%`;

  const abas = [
    { id: "resumo", nome: "Resumo" },
    { id: "votacoes", nome: "Votações" },
    { id: "presenca", nome: "Presença" },
    { id: "gastos", nome: "Gastos" },
    { id: "projetos", nome: "Projetos" },
    { id: "bens", nome: "Bens" },
    { id: "perfil", nome: "Perfil" },
  ];
  // Quem chega pelo seletor de ano dos gastos (link antigo com ?ano=) cai direto na aba de gastos.
  const aba = abas.some((a) => a.id === busca.aba) ? busca.aba! : busca.ano ? "gastos" : "resumo";

  return (
    <div className="pagina-deputado">
      <div className="corpo-deputado">
      <aside className="coluna-lateral">
        <section className="ficha-grande" aria-label={`Ficha de ${d.nome}`}>
          <div className="faixa" style={{ background: corDaRegiao(d.sigla_uf) }} />
          <div className="cabeca">
            <Foto url={d.url_foto} nome={d.nome} />
            <div>
              <span className="sobretitulo">
                {ela ? "Deputada federal" : "Deputado federal"}
                {d.situacao && ` · ${d.situacao === "Exercício" ? "em exercício" : d.situacao.toLowerCase()}`}
              </span>
              <h1>{d.nome}</h1>
              <div className="meta">{d.sigla_partido} · {nomeUfDep}</div>
              {desde && <div className="meta-2">Na Câmara desde {desde}</div>}
            </div>
          </div>
          <div className="acoes">
            {d.email && (
              <a className="botao" href={`mailto:${d.email}`}>
                <IconeEmail /> Enviar e-mail
              </a>
            )}
            {d.redes_sociais.map((url) => (
              <a key={url} className="botao-icone" href={url} target="_blank" rel="noopener noreferrer" aria-label={nomeRede(url)}>
                <IconeRede url={url} />
              </a>
            ))}
          </div>
          <div className="contato">
            {d.email && <p>{d.email}{gmail && <> · <a href={gmail} target="_blank" rel="noopener noreferrer">abrir no Gmail</a></>}</p>}
            {telefone && <p>Telefone do gabinete: {telefone}</p>}
            {d.sala_gabinete && <p>Gabinete {d.sala_gabinete}{d.predio_gabinete && `, Anexo ${d.predio_gabinete}`}, Câmara dos Deputados</p>}
            {d.url_website && <p><a href={d.url_website} target="_blank" rel="noopener noreferrer">Site oficial</a></p>}
          </div>
        </section>
      </aside>

      <div className="coluna-principal">
        <nav className="abas" aria-label="Seções da página">
          {abas.map((a) => (
            <Link
              key={a.id}
              href={`/deputado/${d.id}?aba=${a.id}${a.id === "gastos" && busca.ano ? `&ano=${anoGastos}` : ""}`}
              scroll={false}
              aria-current={a.id === aba ? "page" : undefined}
            >
              {a.nome}
            </Link>
          ))}
        </nav>

        {aba === "resumo" && (
        <section className="secao" aria-labelledby="resumo">
          <h2 id="resumo">Em resumo, {ano}</h2>
          <p className="explica">
            Cada número de {d.nome} ao lado da média dos deputados. A barra cinza é a média. O selo diz se está
            acima, abaixo ou na média (até 10% de diferença). Verde quando é bom para quem paga a conta (mais
            presença, menos gasto), vermelho quando não é.
          </p>
          <div>
            {cPresenca && meu.dias_sessao != null && (
              <LinhaComparacao
                rotulo="Presença no plenário"
                valor={String(meu.dias_presente)}
                complemento={`de ${meu.dias_sessao} dias com votação (${porCentoInteiro(meu)}%)`}
                textoValor={`${porCentoInteiro(meu)}%`}
                c={cPresenca}
                sentido="mais-e-melhor"
                nome={d.nome}
                rotuloMedia="Média da Câmara"
                textoMedia={`${Math.round(cPresenca.media)}%`}
                escala={100}
                maior={maiorDe(cPresenca, comPresenca, (n) => porCentoPresenca(n), (v) => `${Math.round(v)}% dos dias`)}
                leitura={
                  <>
                    Em {ano}, até {ultimoMesPresenca ? MESES_LONGOS[ultimoMesPresenca - 1] : "agora"}, o plenário teve{" "}
                    {meu.dias_plenario} dias com sessão de votação.{" "}
                    {foraDoCargo > 0 && `${d.nome} não estava no cargo em ${foraDoCargo} deles. `}
                    {meu.dias_justificados > 0 && `Teve ${meu.dias_justificados} ${meu.dias_justificados === 1 ? "ausência justificada" : "ausências justificadas"}${motivos.length ? ` (${textoMotivos(motivos)})` : ""}, que não contam como falta. `}
                    Dos {meu.dias_sessao} dias em que devia estar, esteve em {meu.dias_presente}
                    {minhasFaltas ? ` e faltou sem justificativa em ${minhasFaltas}` : ""}. A média da Câmara é de{" "}
                    {Math.round(cPresenca.media)}% dos dias. Veja mês a mês na aba{" "}
                    <Link href={`/deputado/${d.id}?aba=presenca`} scroll={false}>Presença</Link>.
                  </>
                }
              />
            )}
            <LinhaComparacao
              rotulo="Projetos de lei apresentados"
              valor={formatarNumero(meu.projetos)}
              complemento={`desde ${desdeProjetos}`}
              c={cProjetos}
              sentido="mais-e-melhor"
              nome={d.nome}
              rotuloMedia="Média da Câmara"
              textoMedia={formatarNumero(Math.round(cProjetos.media))}
              maior={maiorDe(cProjetos, todos, (n) => n.projetos, formatarNumero)}
              leitura={
                <>
                  Conta os projetos em que é {ela ? "autora ou coautora" : "autor ou coautor"}. A média é de {formatarNumero(cProjetos.media)} por
                  deputado
                  {cProjetos.media > medianaProjetos * 1.2
                    ? `, puxada para cima por quem assina muitos projetos em conjunto: metade dos deputados tem até ${formatarNumero(medianaProjetos)}.`
                    : "."}{" "}
                  <span className="nota-contexto">{notaProjetos}</span>
                </>
              }
            />
            <LinhaComparacao
              rotulo="Projetos que viraram lei"
              valor={formatarNumero(meu.viraram_lei)}
              complemento={`desde ${desdeProjetos}`}
              c={cLeis}
              sentido="mais-e-melhor"
              nome={d.nome}
              rotuloMedia="Média da Câmara"
              textoMedia={formatarNumero(Math.round(cLeis.media * 10) / 10)}
              maior={maiorDe(cLeis, todos, (n) => n.viraram_lei, formatarNumero)}
              leitura={<>{nuncaAprovaram} dos {todos.length} deputados em exercício não tiveram nenhum projeto transformado em lei. A média é {formatarNumero(cLeis.media)}.</>}
            />
            <LinhaComparacao
              rotulo={`Gastos com a cota em ${ano}`}
              valor={formatarReaisCurto(meu.gastos_ano)}
              c={cGastos}
              sentido="mais-e-pior"
              nome={d.nome}
              rotuloMedia={`Média de ${nomeUfDep}`}
              textoMedia={formatarReaisCurto(cGastos.media)}
              maior={maiorDe(cGastos, mesmoEstado, (n) => n.gastos_ano, formatarReaisCurto, `de ${nomeUfDep}`)}
              leitura={<>Comparado com os {mesmoEstado.length} deputados de {nomeUfDep}, que gastaram em média {formatarReaisCurto(cGastos.media)}. Usamos o mesmo estado porque o limite da cota muda de estado para estado.</>}
            />
          </div>
        </section>
        )}


        {aba === "votacoes" && (!meuVoto ? (
          <p className="explica">Ainda não há votações nominais do plenário para {d.nome} em {anoVotacoes}.</p>
        ) : (
          <section className="secao" aria-labelledby="votacoes">
            <h2 id="votacoes">Votações no plenário em {anoVotacoes}</h2>
            <p className="explica">
              Só as votações nominais do plenário, em que o voto de cada deputado fica registrado. Em {anoVotacoes}, foram{" "}
              {meuVoto.votacoes_no_ano}. Votar com o partido ou com o governo não é bom nem ruim: mostra como{" "}
              {trat === "deputada" ? "a deputada" : "o deputado"} se posiciona, por isso essas linhas não têm cor.
            </p>
            <div>
              {cParticipacao && (
                <LinhaComparacao
                  rotulo="Participação nas votações"
                  valor={formatarNumero(meuVoto.votou)}
                  complemento={`de ${meuVoto.votacoes_no_ano} votações`}
                  c={cParticipacao}
                  sentido="mais-e-melhor"
                  nome={d.nome}
                  rotuloMedia="Média da Câmara"
                  textoMedia={formatarNumero(Math.round(cParticipacao.media))}
                  escala={meuVoto.votacoes_no_ano}
                  leitura={<>Conta os votos Sim, Não, Abstenção e Obstrução. Faltas e licenças contam como não votou.</>}
                />
              )}
              {cPartido && (
                <LinhaComparacao
                  rotulo={`Votou com a maioria do ${d.sigla_partido}`}
                  valor={fmtPct(cPartido.valor)}
                  complemento={`em ${formatarNumero(meuVoto.com_partido)} de ${formatarNumero(meuVoto.comparaveis_partido)} votos`}
                  c={cPartido}
                  sentido="neutro"
                  nome={d.nome}
                  rotuloMedia="Média da Câmara"
                  textoMedia={fmtPct(cPartido.media)}
                  escala={100}
                  leitura={
                    <>
                      Quantas vezes votou igual à maioria dos outros deputados do mesmo partido naquela votação. Só contam
                      votos Sim ou Não, quando os colegas não empataram.
                    </>
                  }
                />
              )}
              {cGoverno && (
                <LinhaComparacao
                  rotulo="Votou como o governo orientou"
                  valor={fmtPct(cGoverno.valor)}
                  complemento={`em ${formatarNumero(meuVoto.com_governo)} de ${formatarNumero(meuVoto.comparaveis_governo)} votos`}
                  c={cGoverno}
                  sentido="neutro"
                  nome={d.nome}
                  rotuloMedia="Média da Câmara"
                  textoMedia={fmtPct(cGoverno.media)}
                  escala={100}
                  leitura={
                    <>
                      Quantas vezes o voto foi igual à orientação do líder do governo na Câmara (Sim ou Não). Ajuda a ver se{" "}
                      {trat === "deputada" ? "a deputada" : "o deputado"} costuma votar com a base do governo ou com a oposição.
                    </>
                  }
                />
              )}
            </div>
            {votos.length > 0 && (
              <>
                <h3 style={{ fontSize: 19, marginTop: 16 }}>Votos mais recentes</h3>
                <ol className="lista-votos">
                  {votos.map((v) => {
                    const contraPartido = v.maioria_partido && (v.voto === "Sim" || v.voto === "Não") && v.voto !== v.maioria_partido;
                    return (
                      <li key={v.id_votacao}>
                        <div className="voto-topo">
                          <span className="voto-data">{formatarData(v.data)}</span>
                          <strong>{v.titulo_proposicao}</strong>
                          {v.aprovacao != null && <span className="voto-resultado">{v.aprovacao ? "aprovada" : "rejeitada"}</span>}
                        </div>
                        {v.ementa_proposicao && <p className="voto-ementa">{v.ementa_proposicao}</p>}
                        <div className="voto-chips">
                          <span className={`chip-voto voto-${v.voto === "Sim" ? "sim" : v.voto === "Não" ? "nao" : "outro"}`}>Votou {v.voto}</span>
                          {v.orientacao_governo && <span className="chip">Governo: {v.orientacao_governo}</span>}
                          {v.maioria_partido && <span className="chip">Maioria do {v.sigla_partido ?? "partido"}: {v.maioria_partido}</span>}
                          {contraPartido && <span className="chip destaque-chip">votou diferente do partido</span>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <p className="explica">
                  Fonte: <a href="https://dadosabertos.camara.leg.br">Dados Abertos da Câmara</a>. Mostramos as votações sobre
                  proposições; votações de requerimentos e procedimentos ficam de fora desta lista.
                </p>
              </>
            )}
          </section>
        ))}

        {aba === "presenca" && (!temPresenca ? (
          <p className="explica">Ainda não há dados de presença no plenário em {ano}.</p>
        ) : (
          <section className="secao" aria-labelledby="presenca">
            <h2 id="presenca">Presença no plenário em {ano}</h2>
            <p className="explica">
              Um quadrado por dia com sessão de votação.{" "}
              <span className="chave"><span className="dia-mini presente" /> esteve</span> ·{" "}
              <span className="chave"><span className="dia-mini justificada" /> ausência justificada</span> ·{" "}
              <span className="chave"><span className="dia-mini falta" /> faltou sem justificativa</span>
              {foraDoCargo > 0 && (
                <>
                  {" "}· <span className="chave"><span className="dia-mini fora" /> não estava no cargo</span>
                </>
              )}
            </p>
            <PresencaMeses meses={meses ?? []} ateMes={ultimoMesPresenca} />
            {meu.dias_sessao != null && (
              <dl className="presenca-conta">
                <div><dt>Esteve</dt><dd>{meu.dias_presente} dias</dd></div>
                <div><dt>Ausências justificadas</dt><dd>{meu.dias_justificados} {meu.dias_justificados === 1 ? "dia" : "dias"}</dd></div>
                <div><dt>Faltas sem justificativa</dt><dd>{minhasFaltas ?? 0} {minhasFaltas === 1 ? "dia" : "dias"}</dd></div>
                {foraDoCargo > 0 && <div><dt>Fora do cargo</dt><dd>{foraDoCargo} {foraDoCargo === 1 ? "dia" : "dias"}</dd></div>}
              </dl>
            )}
            {motivos.length > 0 && meu.dias_justificados > 0 && (
              <p className="explica">
                Motivos das ausências justificadas, segundo a Câmara: {textoMotivos(motivos)}.
              </p>
            )}
            <p className="explica">
              Só contam os dias com sessão de votação no plenário; reuniões de comissão ficam de fora. Ausência
              justificada é a que a Câmara aceita como justificada: licença médica, licença-maternidade, missão oficial
              autorizada ou decisão da Mesa. Ela não conta como falta, nem na porcentagem nem na comparação com a média.
              {anoEleitoral && " Em ano de eleição, a Câmara quase não vota entre agosto e outubro, durante a campanha."}
              {diasAnoAnterior != null && ` Em ${ano - 1}, foram ${diasAnoAnterior} dias com votação no ano todo.`}
            </p>
          </section>
        ))}

        {aba === "gastos" && (
        <section className="secao" aria-labelledby="gastos">
          <h2 id="gastos">Gastos com a cota parlamentar</h2>
          <nav className="anos" aria-label="Escolha o ano">
            {anosComGastos.slice(-4).map((a) => (
              <Link key={a} href={`/deputado/${d.id}?aba=gastos&ano=${a}`} scroll={false} aria-current={a === anoGastos ? "page" : undefined}>
                {a}
              </Link>
            ))}
          </nav>
          <p className="explica" style={{ color: "var(--tinta-2)", fontSize: 15 }}>
            Total em {anoGastos}: <strong style={{ color: "var(--tinta)" }}>{formatarReaisCurto(totalAno)}</strong>.
            Média dos deputados de {nomeUfDep}: <strong style={{ color: "var(--tinta)" }}>{formatarReaisCurto(mediaLinha)} por mês</strong>.
            {anoGastos === ano &&
              (ano === new Date().getFullYear()
                ? " O ano ainda não acabou: os dois últimos meses ainda recebem notas e aparecem como incompletos."
                : " Os dois últimos meses ainda recebem notas e aparecem como incompletos.")}
          </p>
          {mesesComparaveis.length > 0 && (
            <p className="resumo-meses">
              Gastou <strong className="texto-ruim">mais que a média</strong> em {mesesAcima} de {mesesComparaveis.length} meses
              {mesesAbaixo > 0 && <> e <strong className="texto-bom">menos</strong> em {mesesAbaixo}</>}.
              {mesesComparaveis.length - mesesAcima - mesesAbaixo > 0 && ` Nos outros, ficou perto da média (até 10% de diferença).`}
            </p>
          )}
          <div className="gasto-meses" role="img" aria-label={`Gastos por mês em ${anoGastos}, comparados com a média de ${formatarReaisCurto(mediaLinha)} por mês dos deputados de ${nomeUfDep}. ${mesesMostrados.map((i) => `${MESES_LONGOS[i]}: ${formatarReaisCurto(porMes[i])}`).join("; ")}.`}>
            <div className="gasto-mes gasto-cabeca" aria-hidden="true">
              <span />
              <span className="gasto-trilha">
                <span className="gasto-media-rotulo" style={{ left: `${(mediaLinha / escalaMeses) * 100}%`, transform: mediaLinha / escalaMeses > 0.6 ? "translateX(calc(-100% + 1px))" : mediaLinha / escalaMeses < 0.25 ? "none" : undefined }}>
                  média de {d.sigla_uf}: {formatarReaisCurto(mediaLinha)}
                </span>
              </span>
              <span />
            </div>
            {mesesMostrados.map((i) => {
              const incompleto = !mesCompleto(i);
              const classe = incompleto ? "incompleto" : relacaoMes(porMes[i]);
              return (
                <div key={i} className={`gasto-mes ${classe}`} aria-hidden="true">
                  <span className="gasto-nome">{MESES_CURTOS[i]}</span>
                  <span className="gasto-trilha">
                    <span className="gasto-barra" style={{ width: `${(Math.max(porMes[i], 0) / escalaMeses) * 100}%` }} />
                    <span className="gasto-linha-media" style={{ left: `${(mediaLinha / escalaMeses) * 100}%` }} />
                  </span>
                  <span className="gasto-valor">{incompleto ? "incompleto" : formatarReaisCurto(porMes[i])}</span>
                </div>
              );
            })}
          </div>
          <div className="legenda">
            <span className="chave"><span className="barra-mini acima" /> mês acima da média</span>
            <span className="chave"><span className="barra-mini abaixo" /> abaixo</span>
            <span className="chave"><span className="barra-mini perto" /> perto (até 10%)</span>
            <span className="chave"><span className="media-mini" /> média de {d.sigla_uf}</span>
          </div>
          {principais.length > 0 && (
            <>
              <h3 style={{ fontSize: 19, marginTop: 16 }}>Onde mais gastou em {anoGastos}</h3>
              <p className="explica">Cada tipo de despesa comparado com a média dos deputados de {nomeUfDep}.</p>
              <div>
                {principais.map((c) => {
                  const media = (somaEstado.get(c.tipo_despesa) ?? 0) / nEstado;
                  const vezes = media > 0 ? c.total / media : null;
                  // Mesma regra do resumo: até 10% de diferença é "perto da média".
                  const tom = vezes == null ? "neutro" : vezes > 1.1 ? "ruim" : vezes < 0.9 ? "bom" : "neutro";
                  const selo =
                    vezes == null ? "sem média para comparar"
                      : vezes >= 1.5 ? `▲ ${formatarNumero(Math.round(vezes * 10) / 10)}× a média`
                      : vezes > 1.1 ? "▲ acima da média"
                      : vezes < 0.9 ? "▼ abaixo da média"
                      : "● perto da média";
                  return (
                    <div key={c.tipo_despesa} className={`categoria tom-${tom}`}>
                      <div className="topo-cat">
                        <span className="nome-cat">{nomeCategoria(c.tipo_despesa)}</span>
                        <span className="valor-cat">{formatarReaisCurto(c.total)}</span>
                        <span className="selo">{selo}</span>
                      </div>
                      <div className="barra-cat" aria-hidden="true">
                        <div className="preenchido" style={{ width: `${(Math.max(tom === "ruim" ? media : c.total, 0) / escalaCat) * 100}%` }} />
                        {tom === "ruim" && (
                          <div className="excesso" style={{ left: `${(media / escalaCat) * 100}%`, width: `${((c.total - media) / escalaCat) * 100}%` }} />
                        )}
                        <span className="marca-media" style={{ left: `${(media / escalaCat) * 100}%` }} />
                      </div>
                      <span className="nota">
                        Média de {nomeUfDep}: {formatarReaisCurto(media)}
                        {tom === "ruim" && ` · gastou ${formatarReaisCurto(c.total - media)} a mais`}
                      </span>
                    </div>
                  );
                })}
              </div>
              {outrasCategorias > 0 && Math.abs(totalOutras) >= 1 && (
                <p className="explica">
                  {outrasCategorias === 1 ? "Outro tipo de despesa soma" : `Outros ${outrasCategorias} tipos de despesa somam`}{" "}
                  {formatarReaisCurto(totalOutras)}.
                </p>
              )}
            </>
          )}
        </section>
        )}

        {aba === "projetos" && (
        <section className="secao" aria-labelledby="projetos">
          <h2 id="projetos">Projetos de lei</h2>
          <p className="explica">
            O caminho dos projetos de que {d.nome} é {ela ? "autora ou coautora" : "autor ou coautor"} desde {desdeProjetos}. Cada
            projeto está em uma só situação.
          </p>
          <ol className="funil">
            {[
              { rotulo: "Apresentados", valor: meu.projetos },
              { rotulo: "Ainda em tramitação", valor: meu.em_tramitacao },
              { rotulo: "Arquivados ou retirados", valor: meu.arquivadas },
              { rotulo: "Viraram lei", valor: meu.viraram_lei, destaque: true },
            ].map((etapa) => (
              <li key={etapa.rotulo} className={etapa.destaque ? "destaque" : undefined}>
                <span className="etapa-texto">
                  <span>{etapa.rotulo}</span>
                  <strong>{formatarNumero(etapa.valor)}</strong>
                  {etapa.rotulo !== "Apresentados" && meu.projetos > 0 && (
                    <span className="porcento">{formatarNumero(Math.round((etapa.valor / meu.projetos) * 1000) / 10)}%</span>
                  )}
                </span>
                <span className="etapa-barra" aria-hidden="true">
                  <span style={{ width: `${meu.projetos > 0 ? Math.max((etapa.valor / meu.projetos) * 100, etapa.valor > 0 ? 2 : 0) : 0}%` }} />
                </span>
              </li>
            ))}
          </ol>
          <p className="explica">
            Entre todos os deputados em exercício, {formatarNumero(taxaLeiCamara)}% dos projetos apresentados viraram lei.
            {meu.projetos > meu.em_tramitacao + meu.arquivadas + meu.viraram_lei &&
              ` Os outros ${meu.projetos - meu.em_tramitacao - meu.arquivadas - meu.viraram_lei} estão em situações como "aguardando sanção" ou foram anexados a outros projetos.`}
          </p>
        </section>
        )}

        {aba === "bens" && (!declaracoes ? (
          <p className="explica">Ainda não encontramos declarações de bens ao TSE para {d.nome}.</p>
        ) : (
          <section className="secao" aria-labelledby="patrimonio">
            <h2 id="patrimonio">Bens declarados ao TSE</h2>
            {!ultimaDeclaracao ? (
              <p className="explica">
                Não encontramos declaração de bens de {d.nome} nos arquivos do Tribunal Superior Eleitoral.
              </p>
            ) : (
              <>
                <p className="explica">
                  O que {d.nome} declarou ter ao registrar cada candidatura. É o valor informado pelo próprio candidato,
                  quase sempre pelo preço de compra, não pelo valor de mercado. Não é o patrimônio de hoje.
                </p>
                {cPatrimonio && (
                  <LinhaComparacao
                    rotulo={`Total declarado em ${ultimaDeclaracao.ano_eleicao}`}
                    valor={formatarReaisCurto(ultimaDeclaracao.total_bens)}
                    complemento={`${ultimaDeclaracao.quantidade_bens} ${ultimaDeclaracao.quantidade_bens === 1 ? "bem" : "bens"}`}
                    c={cPatrimonio}
                    sentido="neutro"
                    centro="mediana"
                    nome={d.nome}
                    rotuloMedia="Mediana da Câmara"
                    textoMedia={formatarReaisCurto(cPatrimonio.media)}
                    leitura={
                      <>
                        Comparado com os {declaracoesMesmoAno.length} deputados em exercício que declararam bens em{" "}
                        {ultimaDeclaracao.ano_eleicao}. Usamos a mediana (metade declarou menos, metade mais) porque
                        poucas fortunas muito grandes puxariam a média para cima. Patrimônio não é bom nem ruim, por isso
                        não usamos cores aqui.
                      </>
                    }
                  />
                )}
                {declaracoes.length > 1 && (
                  <>
                    <h3 style={{ fontSize: 19, marginTop: 12 }}>Eleição por eleição</h3>
                    <ol className="funil evolucao">
                      {declaracoes.map((x) => (
                        <li key={x.ano_eleicao}>
                          <span className="etapa-texto">
                            <span>{x.ano_eleicao}</span>
                            <strong>{formatarReaisCurto(x.total_bens)}</strong>
                            <span className="porcento">
                              {x.cargo ? x.cargo.toLowerCase() : "candidatura"}
                              {x.sigla_uf && ` (${x.sigla_uf})`}
                              {x.sigla_partido && ` · ${x.sigla_partido}`}
                            </span>
                          </span>
                          <span className="etapa-barra" aria-hidden="true">
                            <span style={{ width: `${Math.max((x.total_bens / maiorDeclaracao) * 100, x.total_bens > 0 ? 1 : 0)}%` }} />
                          </span>
                        </li>
                      ))}
                    </ol>
                    {primeiraDeclaracao && primeiraDeclaracao.total_bens > 0 && (
                      <p className="explica">
                        De {primeiraDeclaracao.ano_eleicao} para {ultimaDeclaracao.ano_eleicao}, o total declarado foi de{" "}
                        {formatarReaisCurto(primeiraDeclaracao.total_bens)} para {formatarReaisCurto(ultimaDeclaracao.total_bens)} (
                        {ultimaDeclaracao.total_bens >= primeiraDeclaracao.total_bens ? "+" : ""}
                        {formatarNumero(Math.round(((ultimaDeclaracao.total_bens / primeiraDeclaracao.total_bens) - 1) * 1000) / 10)}%).
                        A inflação do período não está descontada.
                      </p>
                    )}
                  </>
                )}
                {tiposDeBem.length > 0 && (
                  <>
                    <h3 style={{ fontSize: 19, marginTop: 12 }}>O que declarou em {ultimaDeclaracao.ano_eleicao}</h3>
                    <dl className="dados-pessoais">
                      {tiposDeBem.slice(0, 6).map((t) => (
                        <div key={t.tipo_bem}>
                          <dt>{t.tipo_bem}{t.quantidade > 1 && ` (${t.quantidade})`}</dt>
                          <dd>{formatarReaisCurto(t.total)}</dd>
                        </div>
                      ))}
                      {tiposDeBem.length > 6 && (
                        <div>
                          <dt>Outros {tiposDeBem.length - 6} tipos</dt>
                          <dd>{formatarReaisCurto(tiposDeBem.slice(6).reduce((s2, t) => s2 + t.total, 0))}</dd>
                        </div>
                      )}
                    </dl>
                  </>
                )}
                <p className="explica" style={{ fontSize: 13 }}>
                  Fonte: <a href="https://dadosabertos.tse.jus.br">Dados Abertos do TSE</a>. Ligamos o deputado ao
                  candidato pelo CPF informado pela Câmara, que não guardamos nem mostramos.
                </p>
              </>
            )}
          </section>
        ))}

        {aba === "perfil" && trajetoria.length > 0 && (
          <section className="secao" aria-labelledby="trajetoria">
            <h2 id="trajetoria">Trajetória</h2>
            <ol className="linha-do-tempo">
              {trajetoria.map((t, i) => (
                <li key={`${t.ordem}-${i}`}>
                  <span className="ano">{t.ano}</span>
                  <span className="trilha" aria-hidden="true"><span className={`bolinha ${t.tipo}`} /><span className="fio" /></span>
                  <span className="evento"><strong>{t.titulo}</strong>{t.detalhe && <span>{t.detalhe}</span>}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {aba === "perfil" && (
        <section className="secao" aria-labelledby="quem">
          <h2 id="quem">Quem é</h2>
          <dl className="dados-pessoais">
            {d.nome_civil && <div><dt>Nome civil</dt><dd>{d.nome_civil}</dd></div>}
            {d.data_nascimento && (
              <div><dt>Nascimento</dt><dd>{formatarData(d.data_nascimento)}{d.municipio_nascimento && `, ${d.municipio_nascimento} (${d.uf_nascimento})`}</dd></div>
            )}
            {d.escolaridade && <div><dt>Escolaridade</dt><dd>{d.escolaridade}</dd></div>}
            {dados.profissoes.length > 0 && <div><dt>Profissões</dt><dd>{dados.profissoes.join(", ")}</dd></div>}
          </dl>
        </section>
        )}
      </div>

      </div>

      {doPartido.length > 0 && (
        <section className="secao largura-total" aria-labelledby="partido">
          <h2 id="partido">Outros deputados do {d.sigla_partido}</h2>
          <div className="carrossel">
            {doPartido.slice(0, 16).map((o) => {
              const n = porId.get(o.id);
              return (
                <Ficha
                  key={o.id}
                  completa={false}
                  d={{
                    ...o,
                    destaque: n?.dias_presente != null && n.dias_sessao != null ? `Presença: ${n.dias_presente}/${n.dias_sessao}` : undefined,
                  }}
                />
              );
            })}
          </div>
        </section>
      )}
      <p className="explica largura-total" style={{ fontSize: 13, color: "var(--tinta-3)", margin: 0 }}>
        Quer entender como cada número é calculado? Veja <Link href="/sobre">como ler os dados</Link>. Esta página fala
        de {trat === "deputada" ? "uma deputada" : "um deputado"} em exercício hoje.
      </p>
    </div>
  );
}
