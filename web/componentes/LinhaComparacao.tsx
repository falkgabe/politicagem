import { type Comparacao, type Sentido, veredito } from "@/lib/comparar";

/**
 * Um indicador comparado com a média. Em cima, o título em destaque, o número e um selo que diz,
 * de relance, se está acima, abaixo ou na média. Embaixo, duas barras na mesma escala: a do deputado
 * (na cor do selo) e a da média (cinza). Quem bate o olho vê qual é maior sem precisar ler eixo.
 */
export function LinhaComparacao({
  rotulo,
  valor,
  complemento,
  textoValor,
  c,
  sentido,
  nome,
  rotuloMedia,
  textoMedia,
  escala,
  maior,
  leitura,
  centro,
}: {
  rotulo: string;
  valor: string;
  /** Texto pequeno ao lado do número, por exemplo "de 84 dias". */
  complemento?: string;
  /** Valor na barra do deputado, quando difere do número em destaque (por exemplo "92%" para "71 dias"). */
  textoValor?: string;
  c: Comparacao;
  sentido: Sentido;
  /** Nome do deputado, na barra de cima. */
  nome: string;
  /** Nome da barra de baixo, por exemplo "Média da Câmara". */
  rotuloMedia: string;
  /** Valor da média já formatado, por exemplo "80,3 dias". */
  textoMedia: string;
  /** Valor que enche a barra inteira (por exemplo, o total de dias com votação). Sem ele, a maior das duas barras enche. */
  escala?: number;
  /** Uma linha sobre o maior valor da Câmara, por exemplo "O maior: 87 dias (106 deputados)". */
  maior?: string;
  leitura?: React.ReactNode;
  /** "mediana" quando a comparação usa a mediana. */
  centro?: string;
}) {
  const v = veredito(c, sentido, centro);
  const topo = Math.max(escala ?? 0, c.valor, c.media, 1e-9);
  const largura = (x: number) => `${Math.min(100, Math.max(0, (x / topo) * 100))}%`;
  return (
    <div className={`indicador tom-${v.tom}`}>
      <h3 className="indicador-titulo">{rotulo}</h3>
      <div className="numero">
        <span className="valor">{valor}</span>
        {complemento && <span className="complemento">{complemento}</span>}
        <span className="selo">
          <span aria-hidden="true">{c.relacao === "perto" ? "●" : c.relacao === "acima" ? "▲" : "▼"}</span> {v.texto}
        </span>
      </div>
      <div className="par-barras" aria-hidden="true">
        <div className="par-linha">
          <span className="par-nome">{nome}</span>
          <span className="par-trilha">
            <span className="par-barra deputado" style={{ width: largura(c.valor) }} />
          </span>
          <span className="par-valor">{textoValor ?? valor}</span>
        </div>
        <div className="par-linha">
          <span className="par-nome">{rotuloMedia}</span>
          <span className="par-trilha">
            <span className="par-barra media" style={{ width: largura(c.media) }} />
          </span>
          <span className="par-valor">{textoMedia}</span>
        </div>
      </div>
      {maior && <p className="indicador-maior">{maior}</p>}
      {leitura && <p className="leitura">{leitura}</p>}
    </div>
  );
}
