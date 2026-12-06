import { BuscaDeputados } from "@/componentes/BuscaDeputados";
import { anoAtual, indicadores, listarDeputados } from "@/lib/dados";

export const revalidate = 3600;

export default async function Inicio() {
  const ano = await anoAtual();
  const [lista, numeros] = await Promise.all([listarDeputados(), indicadores(ano)]);
  const porId = new Map(numeros.map((n) => [n.id, n]));
  const fichas = lista.map((d) => {
    const n = porId.get(d.id);
    return {
      id: d.id,
      nome: d.nome,
      url_foto: d.url_foto,
      sigla_partido: d.sigla_partido,
      sigla_uf: d.sigla_uf,
      destaque:
        n?.dias_sessao != null && n.dias_presente != null
          ? `Presença: ${n.dias_presente} de ${n.dias_sessao} dias`
          : undefined,
    };
  });

  return (
    <>
      <section className="chamada">
        <p className="sobretitulo">Câmara dos Deputados</p>
        <h1>Quem trabalha por você em Brasília?</h1>
        <p>
          Fiscalizar quem elegemos é papel de todo brasileiro. O{" "}
          <strong className="marca-no-texto">
            <span className="marca-verde">Brasili</span>
            <span className="marca-azul">dados</span>
          </strong>{" "}
          nasceu para facilitar o acesso aos dados
          dos {lista.length} deputados federais: como trabalham e como gastam o dinheiro público, com dados oficiais da
          Câmara atualizados diariamente. Dados não têm lado: um passo pela despolarização do Brasil.
        </p>
      </section>
      <BuscaDeputados deputados={fichas} />
    </>
  );
}
