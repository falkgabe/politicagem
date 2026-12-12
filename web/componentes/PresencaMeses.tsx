import { MESES_CURTOS } from "@/lib/formato";
import type { PresencaMes } from "@/lib/tipos";

/**
 * O ano até agora: uma coluna por mês e um quadradinho por dia com sessão de votação no plenário.
 * Cheio = esteve; listrado = ausência justificada (licença médica, missão autorizada...);
 * vazio vermelho = faltou sem justificativa; contorno claro = não estava no cargo. Meses sem sessão ficam com um traço.
 */
export function PresencaMeses({ meses, ateMes }: { meses: PresencaMes[]; ateMes: number }) {
  const visiveis = meses.filter((m) => m.mes <= ateMes);
  const partes = (m: PresencaMes) => {
    const noCargo = Math.min(m.dias_no_cargo ?? m.dias_sessao, m.dias_sessao);
    const justificadas = Math.min(m.dias_justificados, Math.max(noCargo - m.dias_presente, 0));
    return {
      presentes: m.dias_presente,
      justificadas,
      faltas: Math.max(noCargo - m.dias_presente - justificadas, 0),
      fora: Math.max(m.dias_sessao - noCargo, 0),
    };
  };
  const descricao = visiveis
    .map((m) => {
      if (!m.dias_sessao) return `${MESES_CURTOS[m.mes - 1]}: sem sessão`;
      const p = partes(m);
      const extras = [
        p.justificadas ? `${p.justificadas} com ausência justificada` : "",
        p.fora ? `${p.fora} fora do cargo` : "",
      ].filter(Boolean);
      return `${MESES_CURTOS[m.mes - 1]}: ${m.dias_presente} de ${m.dias_sessao}${extras.length ? ` (${extras.join(", ")})` : ""}`;
    })
    .join(", ");
  return (
    <div className="presenca-meses" role="img" aria-label={`Presença mês a mês. ${descricao}.`}>
      {visiveis.map((m) => {
        const p = partes(m);
        return (
          <div key={m.mes} className="mes">
            <div className="dias" aria-hidden="true">
              {m.dias_sessao === 0 && <span className="sem-sessao">–</span>}
              {Array.from({ length: p.presentes }, (_, i) => <span key={`p${i}`} className="dia presente" />)}
              {Array.from({ length: p.justificadas }, (_, i) => <span key={`j${i}`} className="dia justificada" />)}
              {Array.from({ length: p.faltas }, (_, i) => <span key={`f${i}`} className="dia falta" />)}
              {Array.from({ length: p.fora }, (_, i) => <span key={`o${i}`} className="dia fora" />)}
            </div>
            <span className="nome-mes" aria-hidden="true">{MESES_CURTOS[m.mes - 1]}</span>
            <span className="conta" aria-hidden="true">{m.dias_sessao ? `${m.dias_presente}/${m.dias_sessao}` : ""}</span>
          </div>
        );
      })}
    </div>
  );
}
