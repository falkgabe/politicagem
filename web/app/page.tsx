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
        <h1>Conheça quem te representa em Brasília.</h1>
        <p>
          Os {lista.length} deputados federais em exercício, com presença, projetos e gastos, sempre comparados com a
          média. Dados abertos da Câmara, atualizados toda noite.
        </p>
      </section>
      <BuscaDeputados deputados={fichas} />
    </>
  );
}
