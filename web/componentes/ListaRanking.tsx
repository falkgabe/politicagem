import Link from "next/link";

import { Foto } from "./Foto";

export type LinhaRanking = {
  id: number;
  nome: string;
  url_foto: string | null;
  sigla_partido: string | null;
  sigla_uf: string | null;
  valor: number;
  /** Ano em que chegou à Câmara. */
  desde?: number;
  /** Uma linha a mais, por exemplo "52 como autor principal". */
  detalhe?: string;
};

/**
 * Uma lista de deputados com foto, nome e uma barra do valor, todas na mesma escala (o maior valor
 * do tema enche a barra). A linha tracejada marca a média (ou mediana) da Câmara. As barras não têm
 * cor de "bom" ou "ruim": o ranking mostra a ordem, não dá nota.
 */
export function ListaRanking({
  linhas,
  maximo,
  referencia,
  formatar,
}: {
  linhas: LinhaRanking[];
  maximo: number;
  referencia: number;
  formatar: (valor: number) => string;
}) {
  const pct = (v: number) => (maximo > 0 ? Math.min(100, (v / maximo) * 100) : 0);
  return (
    <ol className="lista-ranking">
      {linhas.map((l) => (
        <li key={l.id}>
          <Link href={`/deputado/${l.id}`} className="ranking-linha">
            <span className="ranking-foto">
              <Foto url={l.url_foto} nome={l.nome} />
            </span>
            <span className="ranking-nome">
              <strong>{l.nome}</strong>
              <span className="meta">{l.sigla_partido} · {l.sigla_uf}</span>
              {l.desde && <span className="ranking-detalhe">Na Câmara desde {l.desde}</span>}
              {l.detalhe && <span className="ranking-detalhe">{l.detalhe}</span>}
            </span>
            <span className="ranking-valor">{formatar(l.valor)}</span>
            <span className="ranking-trilha" aria-hidden="true">
              <span className="ranking-barra" style={{ width: `${pct(l.valor)}%` }} />
              <span className="ranking-media" style={{ left: `${pct(referencia)}%` }} />
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
