import { type Comparacao, type Sentido, veredito } from "@/lib/comparar";

/**
 * Um indicador comparado com os outros deputados. Em cima, o número e um selo que diz, de relance,
 * se está acima, abaixo ou na média. Embaixo, uma linha do menor ao maior valor, com a média
 * marcada e o trecho entre a média e o deputado pintado na cor do selo.
 */
export function LinhaComparacao({
  rotulo,
  valor,
  complemento,
  c,
  sentido,
  media,
  minimo,
  maximo,
  leitura,
  centro,
}: {
  rotulo: string;
  valor: string;
  /** Texto pequeno ao lado do número, por exemplo "de 84 dias". */
  complemento?: string;
  c: Comparacao;
  sentido: Sentido;
  /** Rótulo da média, por exemplo "média 77,5". */
  media: string;
  minimo: string;
  maximo: string;
  leitura: React.ReactNode;
  /** "mediana" quando a comparação usa a mediana. */
  centro?: string;
}) {
  const v = veredito(c, sentido, centro);
  const de = Math.min(c.posicaoValor, c.posicaoMedia);
  const ate = Math.max(c.posicaoValor, c.posicaoMedia);
  // O rótulo da média não pode sair da linha nas pontas.
  const ancora = c.posicaoMedia < 12 ? "inicio" : c.posicaoMedia > 88 ? "fim" : "meio";
  return (
    <div className={`comparacao tom-${v.tom}`}>
      <div className="rotulo">{rotulo}</div>
      <div className="numero">
        <span className="valor">{valor}</span>
        {complemento && <span className="complemento">{complemento}</span>}
        <span className="selo">
          <span aria-hidden="true">{c.relacao === "perto" ? "●" : c.relacao === "acima" ? "▲" : "▼"}</span> {v.texto}
        </span>
      </div>
      <div className="trilho" aria-hidden="true">
        <span className="base" />
        <span className="diferenca" style={{ left: `${de}%`, width: `${ate - de}%` }} />
        <span className={`marca-media ancora-${ancora}`} style={{ left: `${c.posicaoMedia}%` }}>
          <span className="texto-media">{media}</span>
        </span>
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
