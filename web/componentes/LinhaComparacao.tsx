import type { Comparacao } from "@/lib/comparar";

/** Uma linha do menor ao maior valor entre os deputados, com o ponto do deputado e a marca da média. */
export function LinhaComparacao({
  rotulo,
  valor,
  c,
  minimo,
  maximo,
  leitura,
}: {
  rotulo: string;
  valor: string;
  c: Comparacao;
  minimo: string;
  maximo: string;
  leitura: React.ReactNode;
}) {
  return (
    <div className="comparacao">
      <div className="linha-titulo">
        <span className="rotulo">{rotulo}</span>
        <span className="valor">{valor}</span>
      </div>
      <div className="trilho" aria-hidden="true">
        <span className="base" />
        <span className="marca-media" style={{ left: `${c.posicaoMedia}%` }} />
        <span className="ponto" style={{ left: `${c.posicaoValor}%` }} />
      </div>
      <div className="extremos" aria-hidden="true">
        <span>{minimo}</span>
        <span>{maximo}</span>
      </div>
      <p className="leitura">{leitura}</p>
    </div>
  );
}
