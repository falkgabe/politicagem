import type { Metadata } from "next";

import { BuscaDeputados } from "@/componentes/BuscaDeputados";
import { anoAtual, indicadores, listarDeputados } from "@/lib/dados";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Deputados federais",
  description: "Os deputados federais em exercício: busque pelo nome, partido ou estado e veja presença, projetos e gastos.",
};

type Props = { searchParams: Promise<{ nome?: string; partido?: string; uf?: string }> };

export default async function Deputados({ searchParams }: Props) {
  const busca = await searchParams;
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
        <h1>Os {lista.length} deputados federais</h1>
        <p>
          Busque pelo nome, pelo partido ou pelo estado. Em cada página, presença, projetos, gastos, votações e bens
          declarados, sempre ao lado da média.
        </p>
      </section>
      <BuscaDeputados
        deputados={fichas}
        inicial={{ nome: busca.nome?.slice(0, 80), partido: busca.partido, uf: busca.uf?.toUpperCase() }}
      />
    </>
  );
}
