import Link from "next/link";

import { BuscaRapida } from "@/componentes/BuscaRapida";
import { ExemploDeputado } from "@/componentes/ExemploDeputado";
import { Foto } from "@/componentes/Foto";
import { NumeroAnimado } from "@/componentes/NumeroAnimado";
import { Revelar } from "@/componentes/Revelar";
import { listarDeputados } from "@/lib/dados";
import { ANO_BENS, INICIO_PROJETOS, calcularDestaques, deputadosDeExemplo } from "@/lib/destaques";
import { formatarNumero, formatarReaisCurto } from "@/lib/formato";

export const revalidate = 3600;

/** Página inicial: alguns números que chamam a atenção, como ler a página de um deputado e por onde seguir. */
export default async function Inicio() {
  const [lista, n, exemplos] = await Promise.all([listarDeputados(), calcularDestaques(), deputadosDeExemplo()]);
  const nomes = lista.map((d) => ({ id: d.id, nome: d.nome, sigla_partido: d.sigla_partido, sigla_uf: d.sigla_uf }));
  const partidos = new Set(lista.map((d) => d.sigla_partido).filter(Boolean)).size;
  const rostos = exemplos.slice(0, 6);
  const fracaoNunca = n.totalDeputados ? n.nuncaViraramLei / n.totalDeputados : 0;
  const porCentoNunca = Math.round(fracaoNunca * 100);
  const comPresenca = n.diasSessao != null;
  const entreUmECinco = n.totalDeputados - n.comMaisDeCincoFaltas - n.presentesEmTodos;

  return (
    <div className="capa">
      <section className="capa-abertura">
        <p className="sobretitulo">Câmara dos Deputados · dados oficiais</p>
        <h1>
          <NumeroAnimado valor={n.gastoTotal} formato="reais" />
        </h1>
        <p className="capa-frase">
          foi quanto os {n.totalDeputados} deputados federais gastaram em {n.ano} com a cota parlamentar: passagens,
          escritório, divulgação, combustível. <strong>É dinheiro público, e fica fora do salário.</strong>
        </p>
        <p className="capa-sub">
          Em média, {formatarReaisCurto(n.gastoMedio)} por deputado. Quanto gastou o seu? Quantas vezes ele faltou? Algum
          projeto dele virou lei?
        </p>
        <BuscaRapida deputados={nomes} />
      </section>

      <section className="capa-secao" aria-labelledby="numeros">
        <h2 id="numeros">O que os números mostram</h2>
        <p className="capa-explica">
          Quatro fatos sobre a Câmara de hoje, calculados toda madrugada com os dados oficiais.
        </p>
        <div className="fatos">
          <Revelar className="fato">
            <p className="fato-numero">
              <NumeroAnimado valor={n.nuncaViraramLei} /> <span>de {n.totalDeputados}</span>
            </p>
            <p className="fato-texto">
              deputados em exercício <strong>nunca tiveram um projeto transformado em lei</strong>, nem como coautores.
              {porCentoNunca > 0 && ` São ${porCentoNunca}% da Câmara.`}
            </p>
            <div className="fato-pontos" aria-hidden="true">
              {Array.from({ length: n.totalDeputados }, (_, i) => (
                <i key={i} className={i < n.nuncaViraramLei ? "cheio" : ""} style={{ ["--i" as string]: i }} />
              ))}
            </div>
            <p className="fato-nota">
              Cada quadrado é um deputado. Contamos os projetos de {INICIO_PROJETOS} para cá; quem chegou há pouco teve
              menos tempo.
            </p>
            <Link className="fato-link" href="/rankings?tema=leis">Quem aprovou mais e quem aprovou menos →</Link>
          </Revelar>

          {comPresenca && (
            <Revelar className="fato">
              <p className="fato-numero">
                <NumeroAnimado valor={n.presentesEmTodos} /> <span>de {n.totalDeputados}</span>
              </p>
              <p className="fato-texto">
                deputados <strong>não faltaram sem justificativa a nenhum dos {n.diasSessao} dias de votação</strong> no
                plenário em {n.ano}. {formatarNumero(n.comMaisDeCincoFaltas)} faltaram mais de 5 dias.
              </p>
              <div className="fato-faixa" aria-hidden="true">
                <span className="parte-ruim" style={{ flexGrow: n.comMaisDeCincoFaltas }} />
                <span className="parte-meio" style={{ flexGrow: Math.max(entreUmECinco, 0) }} />
                <span className="parte-bom" style={{ flexGrow: n.presentesEmTodos }} />
              </div>
              <p className="fato-legenda" aria-hidden="true">
                <span><i className="parte-ruim" />mais de 5 faltas</span>
                <span><i className="parte-meio" />1 a 5 faltas</span>
                <span><i className="parte-bom" />nenhuma falta</span>
              </p>
              <p className="fato-nota">
                Somadas, foram {formatarNumero(n.faltasSemJustificativa)} faltas sem justificativa
                {n.ausenciasJustificadas > 0 &&
                  ` e ${formatarNumero(n.ausenciasJustificadas)} ausências justificadas (licença médica, missão oficial), que não contam como falta`}
                . Quem assumiu no meio do ano é contado só a partir da posse.
              </p>
              <Link className="fato-link" href="/rankings?tema=presenca">Quem mais e quem menos esteve presente →</Link>
            </Revelar>
          )}

          {n.comPartidoPorCento != null && (
            <Revelar className="fato">
              <p className="fato-numero">
                <NumeroAnimado valor={n.comPartidoPorCento} formato="porcento" />
              </p>
              <p className="fato-texto">
                das vezes, um deputado <strong>vota igual à maioria do próprio partido</strong>.
                {n.comGovernoPorCento != null &&
                  ` Igual à orientação do governo: ${Math.round(n.comGovernoPorCento)}%.`}
              </p>
              <div className="fato-medidor" aria-hidden="true">
                <span className="medidor-barra" style={{ width: `${n.comPartidoPorCento}%` }} />
                {n.comGovernoPorCento != null && (
                  <span className="medidor-governo" style={{ left: `${n.comGovernoPorCento}%` }} />
                )}
              </div>
              <p className="fato-legenda" aria-hidden="true">
                <span><i className="parte-partido" />com o partido</span>
                {n.comGovernoPorCento != null && <span><i className="parte-governo" />com o governo</span>}
              </p>
              <p className="fato-nota">Média das votações nominais do plenário em {n.ano}. Votar com o partido não é bom nem ruim.</p>
              <Link className="fato-link" href="/deputados">Veja como cada deputado vota →</Link>
            </Revelar>
          )}

          {n.bensAcimaDeDezMilhoes != null && n.bensMediana != null && (
            <Revelar className="fato">
              <p className="fato-numero">
                <NumeroAnimado valor={n.bensAcimaDeDezMilhoes} /> <span>deputados</span>
              </p>
              <p className="fato-texto">
                declararam <strong>mais de R$ 10 milhões em bens</strong> à Justiça Eleitoral em {ANO_BENS}. Metade dos
                deputados declarou menos de {formatarReaisCurto(n.bensMediana)}.
              </p>
              <p className="fato-nota">
                Valores informados pelo próprio candidato, quase sempre pelo preço de compra.
              </p>
              <Link className="fato-link" href="/rankings?tema=bens">Ranking de bens declarados →</Link>
            </Revelar>
          )}
        </div>
      </section>

      <section className="capa-secao" aria-labelledby="como-ler">
        <h2 id="como-ler">Como ler um deputado em 30 segundos</h2>
        <div className="como-ler">
          <ol className="como-ler-passos">
            <li>
              <strong>Todo número vem com a média ao lado.</strong> A barra cinza é a média da Câmara. Nos gastos, é a
              média do mesmo estado, porque o limite da cota muda de estado para estado.
            </li>
            <li>
              <strong>O selo diz de relance.</strong>{" "}
              <span className="selo-exemplo tom-bom">verde</span> quando o número é melhor para quem paga a conta (mais
              presença, menos gasto), <span className="selo-exemplo tom-ruim">vermelho</span> quando é pior e{" "}
              <span className="selo-exemplo tom-neutro">cinza</span> quando está a até 10% da média.
            </li>
            <li>
              <strong>Não damos notas.</strong> Um número sozinho raramente conta a história toda, e as cores nunca
              representam partidos. <Link href="/sobre">Veja como calculamos cada número</Link>.
            </li>
          </ol>
          <ExemploDeputado deputados={exemplos} />
        </div>
      </section>

      <section className="capa-secao" aria-labelledby="caminhos">
        <h2 id="caminhos">Por onde começar</h2>
        <div className="caminhos">
          <Link className="caminho" href="/deputados">
            <span className="caminho-rostos" aria-hidden="true">
              {rostos.map((d) => (<Foto key={d.id} url={d.url_foto} nome={d.nome} />))}
            </span>
            <strong>Deputados</strong>
            <span>Os {n.totalDeputados}, com busca por nome, partido ou estado. Presença, gastos, projetos, votações e bens.</span>
            <span className="caminho-seta">Ver os deputados →</span>
          </Link>
          <Link className="caminho" href="/rankings">
            <span className="caminho-desenho barras" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            <strong>Rankings por tema</strong>
            <span>Quem mais e quem menos, um tema de cada vez: leis aprovadas, gastos por tipo de despesa, bens.</span>
            <span className="caminho-seta">Ver os rankings →</span>
          </Link>
          <Link className="caminho" href="/partidos">
            <span className="caminho-desenho ramos" aria-hidden="true">
              <svg viewBox="0 0 120 48"><path d="M4 24h36c10 0 14-16 26-16h50M40 24c10 0 14 16 26 16h50M66 8c8 0 10 8 20 8h30" /></svg>
            </span>
            <strong>Partidos</strong>
            <span>De onde vêm os {partidos} partidos da Câmara: quem saiu de quem e quem se juntou, desde 1922.</span>
            <span className="caminho-seta">Ver a árvore →</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
