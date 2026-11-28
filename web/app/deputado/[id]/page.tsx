import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { corDaRegiao } from "@/componentes/cores";
import { Ficha } from "@/componentes/Ficha";
import { Foto } from "@/componentes/Foto";
import { IconeEmail, IconeRede, nomeRede } from "@/componentes/Icones";
import { LinhaComparacao } from "@/componentes/LinhaComparacao";
import { comparar, textoRelacao } from "@/lib/comparar";
import { anoAtual, categoriasDoDeputado, categoriasDoGrupo, detalhe, indicadores, listarDeputados } from "@/lib/dados";
import {
  formatarData,
  formatarNumero,
  formatarReaisCurto,
  MESES_CURTOS,
  nomeCategoria,
  nomeUf,
  tratamento,
} from "@/lib/formato";
import { montarTrajetoria } from "@/lib/trajetoria";

export const revalidate = 3600;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ano?: string }> };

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
  const pedido = Number((await searchParams).ano);
  const anoGastos = anosComGastos.includes(pedido) ? pedido : anosComGastos.includes(ano) ? ano : anosComGastos.at(-1) ?? ano;

  const [todos, todosAnoGastos, lista, categorias] = await Promise.all([
    indicadores(ano),
    indicadores(anoGastos),
    listarDeputados(),
    categoriasDoDeputado(d.id, anoGastos),
  ]);
  const meu = todos.find((n) => n.id === d.id)!;
  const mesmoEstado = todos.filter((n) => n.sigla_uf === d.sigla_uf);
  const mesmoEstadoAnoGastos = todosAnoGastos.filter((n) => n.sigla_uf === d.sigla_uf);
  const categoriasEstado = await categoriasDoGrupo(mesmoEstadoAnoGastos.map((n) => n.id), anoGastos);

  const ela = d.sexo === "F";
  const trat = tratamento(d.sexo);
  const nomeUfDep = nomeUf(d.sigla_uf);

  // Comparações do resumo.
  const comPresenca = todos.filter((n) => n.dias_presente != null);
  const cPresenca =
    meu.dias_presente != null ? comparar(meu.dias_presente, comPresenca.map((n) => n.dias_presente!)) : null;
  const cProjetos = comparar(meu.projetos, todos.map((n) => n.projetos));
  const cLeis = comparar(meu.viraram_lei, todos.map((n) => n.viraram_lei));
  const cGastos = comparar(meu.gastos_ano, mesmoEstado.map((n) => n.gastos_ano));
  const nuncaAprovaram = todos.filter((n) => n.viraram_lei === 0).length;

  // Gráfico mensal.
  const doAno = dados.gastosMensais.filter((g) => g.ano === anoGastos);
  const porMes = MESES_CURTOS.map((_, i) => doAno.find((g) => g.mes === i + 1)?.total ?? 0);
  const ultimoMes = doAno.reduce((m, g) => Math.max(m, g.mes), 0);
  const mesesNoAno = anoGastos === ano ? Math.max(ultimoMes, 1) : 12;
  const mediaMensalEstado =
    mesmoEstadoAnoGastos.reduce((s, n) => s + n.gastos_ano, 0) / Math.max(mesmoEstadoAnoGastos.length, 1) / mesesNoAno;
  const totalAno = porMes.reduce((s, v) => s + v, 0);
  const escala = Math.max(...porMes, mediaMensalEstado, 1);

  // Categorias, com a média do estado.
  const somaEstado = new Map<string, number>();
  for (const c of categoriasEstado) somaEstado.set(c.tipo_despesa, (somaEstado.get(c.tipo_despesa) ?? 0) + c.total);
  const nEstado = Math.max(mesmoEstadoAnoGastos.length, 1);
  const principais = [...categorias].sort((a, b) => b.total - a.total).slice(0, 6);
  const escalaCat = Math.max(
    ...principais.map((c) => Math.max(c.total, (somaEstado.get(c.tipo_despesa) ?? 0) / nEstado)),
    1,
  );

  const trajetoria = montarTrajetoria(dados.historico, dados.mandatosExternos, d.sigla_uf);
  const desde = dados.historico[0]?.data_hora.slice(0, 4);
  const doPartido = lista.filter((o) => o.sigla_partido === d.sigla_partido && o.id !== d.id);
  const porId = new Map(todos.map((n) => [n.id, n]));

  const gmail = d.email ? `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(d.email)}` : null;
  const telefone = d.telefone_gabinete ? `(61) ${d.telefone_gabinete}` : null;

  return (
    <div className="pagina-deputado">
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
        <section className="secao" aria-labelledby="resumo">
          <h2 id="resumo">Em resumo, {ano}</h2>
          <p className="explica">
            Cada linha vai do menor ao maior valor entre os deputados em exercício.{" "}
            <span className="chave"><span className="ponto-mini" /> {d.nome}</span> ·{" "}
            <span className="chave"><span className="media-mini" /> média</span>
          </p>
          <div>
            {cPresenca && meu.dias_sessao != null && (
              <LinhaComparacao
                rotulo="Presença no plenário"
                valor={`${meu.dias_presente} de ${meu.dias_sessao} dias`}
                c={cPresenca}
                minimo={`${cPresenca.minimo} dias`}
                maximo={`${cPresenca.maximo} dias`}
                leitura={<><strong>{textoRelacao(cPresenca)}</strong> da Câmara, que é de {formatarNumero(cPresenca.media)} dias com sessão de votação em {ano}.</>}
              />
            )}
            <LinhaComparacao
              rotulo="Projetos de lei apresentados"
              valor={String(meu.projetos)}
              c={cProjetos}
              minimo={String(cProjetos.minimo)}
              maximo={String(cProjetos.maximo)}
              leitura={<><strong>{textoRelacao(cProjetos)}</strong>, que é de {formatarNumero(cProjetos.media)} projetos por deputado (como autor ou coautor, desde 2003).</>}
            />
            <LinhaComparacao
              rotulo="Projetos que viraram lei"
              valor={String(meu.viraram_lei)}
              c={cLeis}
              minimo={String(cLeis.minimo)}
              maximo={String(cLeis.maximo)}
              leitura={<>{nuncaAprovaram} dos {todos.length} deputados em exercício não tiveram nenhum projeto transformado em lei. A média é {formatarNumero(cLeis.media)}.</>}
            />
            <LinhaComparacao
              rotulo={`Gastos com a cota em ${ano}`}
              valor={formatarReaisCurto(meu.gastos_ano)}
              c={cGastos}
              minimo={formatarReaisCurto(cGastos.minimo)}
              maximo={formatarReaisCurto(cGastos.maximo)}
              leitura={<><strong>{textoRelacao(cGastos)}</strong> dos {mesmoEstado.length} deputados de {nomeUfDep} ({formatarReaisCurto(cGastos.media)}). Comparamos com o mesmo estado porque o limite da cota muda de estado para estado.</>}
            />
          </div>
        </section>

        <section className="secao" aria-labelledby="gastos">
          <h2 id="gastos">Gastos com a cota parlamentar</h2>
          <nav className="anos" aria-label="Escolha o ano">
            {anosComGastos.slice(-4).map((a) => (
              <Link key={a} href={`/deputado/${d.id}?ano=${a}`} scroll={false} aria-current={a === anoGastos ? "page" : undefined}>
                {a}
              </Link>
            ))}
          </nav>
          <p className="explica" style={{ color: "var(--tinta-2)", fontSize: 15 }}>
            Total em {anoGastos}: <strong style={{ color: "var(--tinta)" }}>{formatarReaisCurto(totalAno)}</strong>.
            {anoGastos === ano && " O ano ainda não acabou, e os últimos meses costumam estar incompletos."}
          </p>
          <div className="grafico" role="img" aria-label={`Gastos por mês em ${anoGastos}. ${porMes.map((v, i) => `${MESES_CURTOS[i]}: ${formatarReaisCurto(v)}`).join(", ")}.`}>
            <span className="linha-media" style={{ bottom: `${(mediaMensalEstado / escala) * 100}%` }}>
              <span className="rotulo-media">média {d.sigla_uf}</span>
            </span>
            {porMes.map((v, i) => (
              <span
                key={i}
                className={`barra${anoGastos === ano && i + 1 >= ultimoMes - 1 ? " incompleta" : ""}`}
                style={{ height: `${(Math.max(v, 0) / escala) * 100}%` }}
              />
            ))}
          </div>
          <div className="meses" aria-hidden="true">
            {MESES_CURTOS.map((m) => (<span key={m}>{m}</span>))}
          </div>
          {principais.length > 0 && (
            <>
              <h3 style={{ fontSize: 17, marginTop: 12 }}>Onde mais gastou em {anoGastos}</h3>
              <div>
                {principais.map((c) => {
                  const media = (somaEstado.get(c.tipo_despesa) ?? 0) / nEstado;
                  return (
                    <div key={c.tipo_despesa} className="categoria">
                      <div className="topo-cat"><span>{nomeCategoria(c.tipo_despesa)}</span><strong>{formatarReaisCurto(c.total)}</strong></div>
                      <div className="barra-cat" aria-hidden="true">
                        <div className="preenchido" style={{ width: `${(Math.max(c.total, 0) / escalaCat) * 100}%` }} />
                        <span className="marca-media" style={{ left: `${(media / escalaCat) * 100}%` }} />
                      </div>
                      <span className="nota">Média dos deputados de {nomeUfDep}: {formatarReaisCurto(media)}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className="secao" aria-labelledby="projetos">
          <h2 id="projetos">Projetos de lei</h2>
          <dl className="dados-pessoais">
            <div><dt>Apresentados (autor ou coautor)</dt><dd>{meu.projetos}</dd></div>
            <div><dt>Viraram lei</dt><dd>{meu.viraram_lei}</dd></div>
            <div><dt>Em tramitação</dt><dd>{meu.em_tramitacao}</dd></div>
            <div><dt>Arquivados ou retirados</dt><dd>{meu.arquivadas}</dd></div>
          </dl>
        </section>

        {trajetoria.length > 0 && (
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

        <section className="secao" aria-labelledby="quem">
          <h2 id="quem">Quem é</h2>
          <dl className="dados-pessoais">
            {d.nome_civil && <div><dt>Nome civil</dt><dd>{d.nome_civil}</dd></div>}
            {d.data_nascimento && (
              <div><dt>Nascimento</dt><dd>{formatarData(d.data_nascimento)}{d.municipio_nascimento && `, ${d.municipio_nascimento} (${d.uf_nascimento})`}</dd></div>
            )}
            {d.escolaridade && <div><dt>Escolaridade</dt><dd>{d.escolaridade}</dd></div>}
            {dados.profissoes.length > 0 && <div><dt>Profissões</dt><dd>{dados.profissoes.join(", ")}</dd></div>}
            <div><dt>Bens declarados ao TSE</dt><dd>em breve</dd></div>
          </dl>
        </section>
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
