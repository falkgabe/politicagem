// Comparação de um número com os outros deputados: menor, maior, média e posição.

export type Comparacao = {
  valor: number;
  minimo: number;
  maximo: number;
  media: number;
  /** Posição do valor e da média na linha, de 0 a 100. */
  posicaoValor: number;
  posicaoMedia: number;
  /** Quantos deputados têm valor maior que este. */
  acima: number;
  total: number;
  relacao: "acima" | "perto" | "abaixo";
};

export function comparar(valor: number, todos: number[]): Comparacao {
  const lista = todos.length > 0 ? todos : [valor];
  const minimo = Math.min(...lista);
  const maximo = Math.max(...lista);
  const media = lista.reduce((s, v) => s + v, 0) / lista.length;
  const faixa = maximo - minimo || 1;
  const pos = (v: number) => Math.min(100, Math.max(0, ((v - minimo) / faixa) * 100));
  // "Perto" = até 10% da média para cima ou para baixo (ou 1 unidade, para contagens pequenas).
  const tolerancia = Math.max(Math.abs(media) * 0.1, media < 10 ? 0.5 : 0);
  const relacao = valor > media + tolerancia ? "acima" : valor < media - tolerancia ? "abaixo" : "perto";
  return {
    valor,
    minimo,
    maximo,
    media,
    posicaoValor: pos(valor),
    posicaoMedia: pos(media),
    acima: lista.filter((v) => v > valor).length,
    total: lista.length,
    relacao,
  };
}

export function textoRelacao(c: Comparacao): string {
  return c.relacao === "acima" ? "Acima da média" : c.relacao === "abaixo" ? "Abaixo da média" : "Perto da média";
}
