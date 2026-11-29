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

export type OpcoesComparacao = {
  /** "mediana" para números muito desiguais, como patrimônio, em que poucos valores enormes puxam a média. */
  centro?: "media" | "mediana";
  /** "log" espalha valores que vão de milhares a milhões na mesma linha. */
  escala?: "linear" | "log";
};

export function mediana(valores: number[]): number {
  const v = [...valores].sort((a, b) => a - b);
  if (v.length === 0) return 0;
  const meio = Math.floor(v.length / 2);
  return v.length % 2 ? v[meio] : (v[meio - 1] + v[meio]) / 2;
}

export function comparar(valor: number, todos: number[], opcoes: OpcoesComparacao = {}): Comparacao {
  const lista = todos.length > 0 ? todos : [valor];
  const minimo = Math.min(...lista);
  const maximo = Math.max(...lista);
  const media = opcoes.centro === "mediana" ? mediana(lista) : lista.reduce((s, v) => s + v, 0) / lista.length;
  const f = opcoes.escala === "log" ? (v: number) => Math.log10(Math.max(v, 0) + 1) : (v: number) => v;
  const faixa = f(maximo) - f(minimo) || 1;
  const pos = (v: number) => Math.min(100, Math.max(0, ((f(v) - f(minimo)) / faixa) * 100));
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

/**
 * Como ler a diferença para a média. "mais-e-melhor": presença e projetos. "mais-e-pior": gastos.
 * O tom só colore a leitura; o texto sempre diz o que aconteceu, sem nota nem adjetivo.
 */
export type Sentido = "mais-e-melhor" | "mais-e-pior" | "neutro";
export type Tom = "bom" | "ruim" | "neutro";

export function veredito(c: Comparacao, sentido: Sentido, centro = "média"): { tom: Tom; texto: string } {
  if (c.relacao === "perto") return { tom: "neutro", texto: `Na ${centro}` };
  // Patrimônio não é bom nem ruim: só dizemos se está acima ou abaixo, sem cor.
  if (sentido === "neutro") return { tom: "neutro", texto: c.relacao === "acima" ? `Acima da ${centro}` : `Abaixo da ${centro}` };
  const melhor = (c.relacao === "acima") === (sentido === "mais-e-melhor");
  const texto =
    sentido === "mais-e-pior"
      ? c.relacao === "acima" ? "Gasta mais que a média" : "Gasta menos que a média"
      : c.relacao === "acima" ? "Acima da média" : "Abaixo da média";
  return { tom: melhor ? "bom" : "ruim", texto };
}
