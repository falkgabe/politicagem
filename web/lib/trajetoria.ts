// Transforma o histórico da Câmara (um registro a cada mudança) em uma linha do tempo legível.

import type { EventoTrajetoria, MandatoExterno } from "./tipos";

export type ItemTrajetoria = {
  ano: string;
  titulo: string;
  detalhe: string;
  tipo: "mandato" | "mudanca" | "pausa" | "fora";
  ordem: string;
};

/** Ano de início de uma legislatura (a 57ª começou em 2023; cada uma dura 4 anos). */
export function inicioLegislatura(n: number): number {
  return 2023 - (57 - n) * 4;
}

/**
 * Corrige um defeito do histórico da API da Câmara: para mandatos antigos (por exemplo, 1995–1999), ela às
 * vezes manda um registro com a data de 01/02/2023 em vez da data do mandato. Registros com data depois do
 * fim da legislatura são descartados quando a legislatura tem outros registros, ou levados para o início da
 * legislatura quando são o único sinal dela. Devolve o histórico em ordem de data.
 */
export function corrigirHistorico<T extends { data_hora: string; id_legislatura: number | null }>(historico: T[]): T[] {
  const fora = (e: T) => e.id_legislatura != null && e.data_hora.slice(0, 10) >= `${inicioLegislatura(e.id_legislatura) + 4}-02-01`;
  const legislaturasComDataBoa = new Set(historico.filter((e) => !fora(e)).map((e) => e.id_legislatura));
  return historico
    .filter((e) => !fora(e) || !legislaturasComDataBoa.has(e.id_legislatura))
    .map((e) => (fora(e) ? { ...e, data_hora: `${inicioLegislatura(e.id_legislatura!)}-02-01T00:00:00` } : e))
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
}

/** Ano de chegada à Câmara a partir do histórico (já corrigido ou não). */
export function anoDeChegada(historico: { data_hora: string; id_legislatura: number | null }[]): number | null {
  const primeiro = corrigirHistorico(historico)[0];
  return primeiro ? Number(primeiro.data_hora.slice(0, 4)) : null;
}

const AFASTADO = /licen|afast|suplência|fim.de.mandato|fim_mandato|vacân/i;

/** Título legível para uma saída do mandato. A Câmara às vezes manda códigos como "FIM_MANDATO". */
export function tituloSaida(situacao: string | null): string {
  const chave = (situacao ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^fim( de)? mandato/.test(chave)) return "Fim do mandato";
  if (chave.startsWith("licenca")) return "Afastou-se (licença)";
  if (chave.startsWith("suplencia")) return "Voltou à suplência";
  if (chave.startsWith("vacancia")) return "Deixou o mandato (vacância)";
  if (!chave || chave.startsWith("afastad")) return "Afastou-se";
  return `Afastou-se (${chave})`;
}

export function montarTrajetoria(
  historico: EventoTrajetoria[],
  mandatos: MandatoExterno[],
  uf: string | null,
): ItemTrajetoria[] {
  const itens: ItemTrajetoria[] = [];
  let anterior: EventoTrajetoria | null = null;
  for (const e of historico) {
    const ano = e.data_hora.slice(0, 4);
    const base = { ano, ordem: e.data_hora };
    if (!anterior || e.id_legislatura !== anterior.id_legislatura) {
      const leg = e.id_legislatura;
      const periodo = leg ? `${inicioLegislatura(leg)}–${inicioLegislatura(leg) + 4}` : "";
      itens.push({
        ...base,
        titulo: `Mandato na Câmara${periodo ? ` (${periodo})` : ""}`,
        detalhe: [e.sigla_partido, e.sigla_uf, e.condicao_eleitoral?.toLowerCase()].filter(Boolean).join(" · "),
        tipo: "mandato",
      });
    } else if (e.sigla_partido && anterior.sigla_partido && e.sigla_partido !== anterior.sigla_partido) {
      itens.push({
        ...base,
        titulo: "Trocou de partido",
        detalhe: `Saiu do ${anterior.sigla_partido} e entrou no ${e.sigla_partido}`,
        tipo: "mudanca",
      });
    } else if (e.situacao !== anterior.situacao) {
      const saiu = AFASTADO.test(e.situacao ?? "") || AFASTADO.test(e.descricao ?? "");
      const voltou = /exerc/i.test(e.situacao ?? "") && !saiu;
      if (saiu || voltou) {
        itens.push({
          ...base,
          titulo: voltou ? "Voltou ao mandato" : tituloSaida(e.situacao),
          detalhe: e.descricao || "",
          tipo: voltou ? "mandato" : "pausa",
        });
      }
    }
    anterior = e;
  }
  for (const m of mandatos) {
    if (!m.ano_inicio) continue;
    const onde = m.municipio ? `${m.municipio} (${m.sigla_uf ?? uf ?? ""})` : m.sigla_uf ?? "";
    itens.push({
      ano: String(m.ano_inicio),
      ordem: `${m.ano_inicio}-00`,
      titulo: `${m.cargo}${onde ? ` em ${onde}` : ""}`,
      detalhe: [m.ano_fim ? `até ${m.ano_fim}` : "", m.sigla_partido].filter(Boolean).join(" · "),
      tipo: "fora",
    });
  }
  return itens.sort((a, b) => (a.ordem < b.ordem ? 1 : -1));
}
