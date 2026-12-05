// Formatação de números, datas e textos em português do Brasil.

const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export function formatarReais(valor: number): string {
  return reais.format(valor);
}

/** "R$ 390 mil", "R$ 1,2 milhão": para títulos e números grandes. */
export function formatarReaisCurto(valor: number): string {
  const abs = Math.abs(valor);
  if (abs >= 1_000_000) {
    const m = numero.format(valor / 1_000_000);
    return `R$ ${m} ${abs >= 2_000_000 ? "milhões" : "milhão"}`;
  }
  if (abs >= 1_000) return `R$ ${numero.format(Math.round(valor / 1_000))} mil`;
  return formatarReais(valor);
}

export function formatarNumero(valor: number): string {
  return numero.format(valor);
}

export function formatarData(iso: string | null): string {
  if (!iso) return "";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONGOS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

const NOMES_UF: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul",
  MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí",
  RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export function nomeUf(sigla: string | null): string {
  return (sigla && NOMES_UF[sigla]) || sigla || "";
}

const REGIOES: Record<string, string> = {
  AC: "Norte", AP: "Norte", AM: "Norte", PA: "Norte", RO: "Norte", RR: "Norte", TO: "Norte",
  AL: "Nordeste", BA: "Nordeste", CE: "Nordeste", MA: "Nordeste", PB: "Nordeste", PE: "Nordeste",
  PI: "Nordeste", RN: "Nordeste", SE: "Nordeste",
  DF: "Centro-Oeste", GO: "Centro-Oeste", MT: "Centro-Oeste", MS: "Centro-Oeste",
  ES: "Sudeste", MG: "Sudeste", RJ: "Sudeste", SP: "Sudeste",
  PR: "Sul", RS: "Sul", SC: "Sul",
};

export function regiao(sigla: string | null): string {
  return (sigla && REGIOES[sigla]) || "";
}

/** "deputada" ou "deputado". */
export function tratamento(sexo: string | null): string {
  return sexo === "F" ? "deputada" : "deputado";
}

/** Tipos de despesa da Câmara vêm em maiúsculas e com ponto no fim; deixa legível. */
export function nomeCategoria(tipo: string): string {
  const limpo = tipo.replace(/\.$/, "").replace(/\s*-\s*SIGEPA$/i, "").trim().toLowerCase();
  const curto: Record<string, string> = {
    "divulgação da atividade parlamentar": "Divulgação do mandato",
    "passagem aérea": "Passagens aéreas",
    "passagens aéreas": "Passagens aéreas",
    "passagem aérea - reembolso": "Passagens aéreas (reembolso)",
    "passagem aérea - rpa": "Passagens aéreas (agência)",
    "passagem aérea - missão oficial": "Passagens aéreas (missão oficial)",
    "complementação do auxílio-moradia": "Complemento do auxílio-moradia",
    "manutenção de escritório de apoio à atividade parlamentar": "Escritório de apoio",
    "combustíveis e lubrificantes": "Combustíveis",
    "locação ou fretamento de veículos automotores": "Aluguel de veículos",
    "telefonia": "Telefone",
    "serviços postais": "Correios",
    "consultorias, pesquisas e trabalhos técnicos": "Consultorias e pesquisas",
    "fornecimento de alimentação do parlamentar": "Alimentação",
    "hospedagem ,exceto do parlamentar no distrito federal": "Hospedagem",
    "locação ou fretamento de aeronaves": "Fretamento de aeronaves",
    "serviço de segurança prestado por empresa especializada": "Segurança",
    "serviço de táxi, pedágio e estacionamento": "Táxi, pedágio e estacionamento",
  };
  if (curto[limpo]) return curto[limpo];
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
}
