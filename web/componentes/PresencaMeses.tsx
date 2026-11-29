import { MESES_CURTOS } from "@/lib/formato";
import type { PresencaMes } from "@/lib/tipos";

/**
 * O ano até agora: uma coluna por mês e um quadradinho por dia com sessão de votação no plenário.
 * Cheio = esteve presente; vazio = faltou. Meses sem sessão ficam com um traço.
 */
export function PresencaMeses({ meses, ateMes }: { meses: PresencaMes[]; ateMes: number }) {
  const visiveis = meses.filter((m) => m.mes <= ateMes);
  const descricao = visiveis
    .map((m) => `${MESES_CURTOS[m.mes - 1]}: ${m.dias_sessao ? `${m.dias_presente} de ${m.dias_sessao}` : "sem sessão"}`)
    .join(", ");
  return (
    <div className="presenca-meses" role="img" aria-label={`Presença mês a mês. ${descricao}.`}>
      {visiveis.map((m) => {
        const faltas = Math.max(m.dias_sessao - m.dias_presente, 0);
        return (
          <div key={m.mes} className="mes">
            <div className="dias" aria-hidden="true">
              {m.dias_sessao === 0 && <span className="sem-sessao">–</span>}
              {Array.from({ length: m.dias_presente }, (_, i) => <span key={`p${i}`} className="dia presente" />)}
              {Array.from({ length: faltas }, (_, i) => <span key={`f${i}`} className="dia falta" />)}
            </div>
            <span className="nome-mes" aria-hidden="true">{MESES_CURTOS[m.mes - 1]}</span>
            <span className="conta" aria-hidden="true">{m.dias_sessao ? `${m.dias_presente}/${m.dias_sessao}` : ""}</span>
          </div>
        );
      })}
    </div>
  );
}
