// Presença no plenário: a conta que usamos em todo o site.
//
// Esteve em X dos dias em que devia estar. "Devia estar" = dias com votação em que estava no cargo,
// menos as ausências justificadas (licença médica, licença-maternidade, missão autorizada, decisão
// da Mesa...). Assim, quem estava de licença ou assumiu no meio do ano não aparece como faltoso.

import type { AusenciaJustificada, Indicadores } from "./tipos";

/** Porcentagem de presença (0 a 100), ou null sem dados. */
export function porCentoPresenca(n: Pick<Indicadores, "dias_presente" | "dias_sessao">): number | null {
  if (n.dias_presente == null || !n.dias_sessao) return null;
  return Math.min((n.dias_presente / n.dias_sessao) * 100, 100);
}

/** Porcentagem arredondada para exibir e agrupar empates: 100% só para quem não faltou nenhum dia. */
export function porCentoInteiro(n: Pick<Indicadores, "dias_presente" | "dias_sessao">): number | null {
  const v = porCentoPresenca(n);
  if (v == null) return null;
  return n.dias_presente! >= n.dias_sessao! ? 100 : Math.min(99, Math.round(v));
}

/** Faltas sem justificativa: dias em que devia estar e não registrou presença. */
export function faltasSemJustificativa(n: Pick<Indicadores, "dias_presente" | "dias_sessao">): number | null {
  if (n.dias_presente == null || n.dias_sessao == null) return null;
  return Math.max(n.dias_sessao - n.dias_presente, 0);
}

/** Nome curto e claro para o motivo oficial da ausência justificada. */
export function nomeMotivo(motivo: string): string {
  const m = motivo.toLowerCase();
  if (m.includes("saúde") || m.includes("saude")) return "licença médica";
  if (m.includes("maternidade") || m.includes("gestante")) return "licença-maternidade";
  if (m.includes("paternidade")) return "licença-paternidade";
  if (m.includes("missão") || m.includes("missao")) return "missão oficial autorizada";
  if (m.includes("mesa")) return "decisão da Mesa da Câmara";
  if (m.includes("obstru")) return "obstrução partidária";
  return motivo.charAt(0).toLowerCase() + motivo.slice(1);
}

/** "3 de licença médica e 1 de missão oficial autorizada". */
export function textoMotivos(motivos: AusenciaJustificada[]): string {
  const partes = motivos.map((m) => `${m.dias} de ${nomeMotivo(m.motivo)}`);
  return partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
}
