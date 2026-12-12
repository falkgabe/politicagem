import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Como ler os dados" };

export default function Sobre() {
  return (
    <article className="texto-longo">
      <h1>Como ler os dados</h1>
      <p>
        O Brasilidados junta dados públicos da Câmara dos Deputados e mostra cada número ao lado da média, para você
        saber se ele é alto, baixo ou normal. Não damos notas: um número sozinho raramente conta a história
        toda.
      </p>

      <h2>Presença no plenário</h2>
      <p>
        Usamos a frequência oficial da Câmara: para cada dia com sessão deliberativa do Plenário (aquelas em que há
        votação), ela diz se o deputado esteve, se teve ausência justificada ou se faltou. Ausência justificada é a
        que a Câmara aceita: licença médica, licença-maternidade, missão oficial autorizada ou decisão da Mesa. Ela
        não conta como falta. Contamos em quantos dos dias em que devia estar (no cargo e sem ausência justificada)
        o deputado registrou presença; quem assumiu no meio do ano é contado só a partir da posse. Como cada um tem a
        sua base, a comparação com a média usa porcentagens. Reuniões de comissões não entram.
      </p>

      <h2>Projetos de lei</h2>
      <p>
        Somamos os projetos de lei (PL), projetos de lei complementar (PLP), propostas de emenda à Constituição (PEC) e
        projetos de decreto legislativo (PDL) de que o deputado é autor ou coautor, desde 2003. &quot;Virou lei&quot;
        quer dizer que a Câmara registra o projeto como transformado em norma jurídica. Requerimentos, emendas e
        pareceres não entram na conta.
      </p>

      <h2>Gastos da cota parlamentar</h2>
      <p>
        A cota parlamentar (CEAP) paga despesas do mandato, como passagens, aluguel de escritório e divulgação. O valor
        máximo muda de estado para estado, por isso comparamos cada deputado com a média dos deputados do mesmo
        estado. A Câmara publica os recibos com atraso, então os últimos meses costumam aparecer incompletos.
      </p>
      <p>
        Usamos o arquivo anual de despesas da Câmara, com dois acertos. As passagens aéreas compradas pela própria
        Câmara (sistema SIGEPA) deixaram de aparecer nesse arquivo em agosto de 2025; a partir de 2025 nós as buscamos
        na API de dados abertos da Câmara, que traz os mesmos valores. E o arquivo traz o complemento do
        auxílio-moradia e as passagens de missão oficial com sinal negativo, embora sejam gastos da cota: contamos
        esses valores como gasto. Passagens canceladas continuam entrando como crédito (valor negativo).
      </p>

      <h2>Presença mês a mês</h2>
      <p>
        O gráfico de quadradinhos mostra o ano até agora: um quadrado por dia com sessão de votação, cheio quando o
        deputado registrou presença e vazado quando não registrou. O número de dias muda muito de um ano para outro.
        Em ano de eleição, por exemplo, a Câmara quase não vota entre agosto e outubro.
      </p>

      <h2>Os selos verde, vermelho e cinza</h2>
      <p>
        Ao lado de cada número há um selo que compara o deputado com a média. Verde quando o número é melhor para quem
        paga a conta (mais presença, mais projetos, menos gastos), vermelho quando é pior, e cinza quando está a até
        10% da média. As cores dizem só isso: não é uma nota ao deputado, e não têm relação com partidos.
      </p>
      <p>
        Nos gastos por tipo de despesa, o trecho vermelho da barra é o quanto o deputado passou da média do estado.
        O selo mostra quantas vezes a média ele gastou quando passa de 1,5 vez.
      </p>

      <h2>Bens declarados ao TSE</h2>
      <p>
        Todo candidato informa à Justiça Eleitoral os bens que tem ao registrar a candidatura. Mostramos o total que cada
        deputado declarou em cada eleição geral (2006 a 2026) em que foi candidato, a qualquer cargo. São valores
        informados pelo próprio candidato, quase sempre pelo preço de compra e não pelo valor de mercado, e sem descontar
        a inflação. Não é o patrimônio de hoje.
      </p>
      <p>
        Para achar o deputado entre os candidatos usamos o CPF que a Câmara informa. O CPF é usado só durante a carga dos
        dados: não fica guardado no nosso banco e não aparece no site. Também não mostramos a descrição de cada bem,
        só o tipo e o valor. Como poucas fortunas muito grandes puxariam a média para cima, aqui comparamos com a
        mediana: metade dos deputados declarou menos, metade declarou mais.
      </p>

      <h2>Votações no plenário</h2>
      <p>
        Usamos só as votações nominais do plenário, em que o voto de cada deputado fica registrado. Mostramos três números
        por ano: a <strong>participação</strong> (em quantas votações votou Sim, Não, Abstenção ou Obstrução; faltas e
        licenças contam como não votou), quantas vezes votou com a <strong>maioria do partido</strong> (a maioria dos
        outros deputados do mesmo partido naquela votação, só quando há ao menos dois colegas votando Sim ou Não e sem
        empate) e quantas vezes votou como o <strong>governo orientou</strong> (a orientação do líder do governo na
        Câmara, quando ela é Sim ou Não). O presidente da Câmara, que não vota, fica de fora.
      </p>
      <p>
        Usamos a maioria do partido, e não a orientação do líder, porque muitas vezes a orientação é dada por bloco ou
        federação, com nomes abreviados que não dá para ligar a um partido com segurança. Votar com o partido ou com o
        governo não é bom nem ruim, por isso esses números aparecem sem cor.
      </p>

      <h2>Rankings por tema</h2>
      <p>
        Na página <Link href="/rankings">Rankings</Link> você escolhe um tema (projetos, gastos da cota, bens
        declarados) e vê os deputados em ordem, do maior número ao menor. É sempre um tema de cada vez: não juntamos
        temas numa nota, não mostramos a posição de um deputado e as barras não têm cor de bom ou ruim. Ficar no topo
        de um tema não quer dizer ser melhor ou pior deputado; cada ranking traz um aviso do que pode distorcer a
        comparação.
      </p>

      <h2>A média</h2>
      <p>
        A média é calculada entre os deputados em exercício hoje. Quem assumiu no meio do ano, como suplentes, tem
        menos dias e menos gastos, o que puxa a média um pouco para baixo.
      </p>

      <h2>As cores das fichas</h2>
      <p>
        A faixa colorida de cada ficha indica a região do estado do deputado (Norte, Nordeste, Centro-Oeste, Sudeste
        ou Sul). As cores nunca representam partidos.
      </p>

      <h2>De onde vêm os dados</h2>
      <p>
        Tudo vem do portal <a href="https://dadosabertos.camara.leg.br">Dados Abertos da Câmara dos Deputados</a> e é
        atualizado automaticamente toda madrugada. Achou um erro? Conte para a gente em{" "}
        <a href="https://github.com/falkgabe/politicagem/issues">github.com/falkgabe/politicagem</a>.
      </p>
    </article>
  );
}
