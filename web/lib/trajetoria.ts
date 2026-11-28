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

const AFASTADO = /licen|afast|suplência|fim de mandato|vacân/i;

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
          titulo: voltou ? "Voltou ao mandato" : `Afastou-se (${(e.situacao ?? "afastamento").toLowerCase()})`,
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
