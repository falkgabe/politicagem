import type { Metadata } from "next";

import { CascataPartidos, type LinhaDesenho } from "@/componentes/CascataPartidos";
import { listarDeputados, usandoExemplo } from "@/lib/dados";
import { FONTES, LINHAS, MOMENTOS, normalizarSigla, type LinhaPartido } from "@/lib/partidos-historia";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "De onde vêm os partidos",
  description: "A árvore dos partidos com deputados na Câmara: quem saiu de quem, quem se juntou com quem, de 1922 até hoje.",
};

/**
 * Quais linhas entram no desenho: os partidos com deputado hoje e tudo o que leva até eles
 * (os partidos que se juntaram a eles e os de onde eles saíram).
 */
function linhasVisiveis(bancadas: Map<string, number>, comDados: boolean): LinhaDesenho[] {
  const porId = new Map(LINHAS.map((l) => [l.id, l]));
  const deputadosDe = (l: LinhaPartido) => (l.siglaCamara ? (bancadas.get(l.siglaCamara) ?? 0) : 0);
  const vivasComDeputados = LINHAS.filter((l) => l.fim === null && (!comDados || deputadosDe(l) > 0));

  const incluidas = new Set<string>();
  const incluir = (id: string) => {
    if (incluidas.has(id)) return;
    const l = porId.get(id);
    if (!l) return;
    incluidas.add(id);
    for (const o of l.origem ?? []) incluir(o.de);
    // Os partidos que terminaram dentro deste também contam a história dele.
    for (const outro of LINHAS) if (outro.destino?.para === id && outro.destino.tipo !== "extincao") incluir(outro.id);
  };
  vivasComDeputados.forEach((l) => incluir(l.id));
  // Os partidos de 1945 que terminaram no AI-2 entram se algum partido de 1966 que eles alimentaram entrou.
  for (const l of LINHAS) {
    if (l.destino?.tipo === "extincao" && incluidas.has(l.destino.para)) incluir(l.id);
  }

  const vivos = LINHAS.filter((l) => incluidas.has(l.id) && l.fim === null && (!comDados || deputadosDe(l) > 0));
  const maisNovo = vivos.reduce<LinhaPartido | null>((a, l) => (!a || l.inicio > a.inicio ? l : a), null);

  return LINHAS.filter((l) => incluidas.has(l.id)).map((l) => ({
    ...l,
    deputados: comDados && l.fim === null ? deputadosDe(l) : null,
    maisNovo: l.id === maisNovo?.id,
    semDeputados: comDados && l.fim === null && deputadosDe(l) === 0,
  }));
}

export default async function Partidos() {
  const deputados = await listarDeputados();
  const bancadas = new Map<string, number>();
  for (const d of deputados) {
    const s = normalizarSigla(d.sigla_partido ?? "");
    bancadas.set(s, (bancadas.get(s) ?? 0) + 1);
  }
  const comDados = !usandoExemplo;
  const linhas = linhasVisiveis(bancadas, comDados);
  const hoje = linhas.filter((l) => l.fim === null && !l.semDeputados).sort((a, b) => a.inicio - b.inicio || a.coluna - b.coluna);
  const maisNovo = hoje.find((l) => l.maisNovo);
  const maisAntigo = hoje[0];
  const anoFinal = new Date().getFullYear();
  const semHistoria = comDados
    ? [...bancadas.keys()].filter((s) => !LINHAS.some((l) => l.fim === null && l.siglaCamara === s))
    : [];

  return (
    <div className="pagina-partidos">
      <header className="chamada">
        <p className="sobretitulo">Partidos</p>
        <h1>De onde vêm os partidos</h1>
        <p>
          Hoje {hoje.length} partidos têm deputados na Câmara. Role a página para ver como eles surgiram: quem saiu de
          quem, quem se juntou com quem e quem mudou de nome, desde {maisAntigo ? `o ${maisAntigo.nomes[0].sigla}, de ${maisAntigo.inicio}` : "o começo"}.
          Toque numa linha para ver a história daquele partido.
        </p>
      </header>

      <ul className="cascata-chave" aria-label="Como ler o desenho">
        <li><svg width="28" height="12" aria-hidden="true"><line x1="0" x2="28" y1="6" y2="6" className="cascata-chave-linha" /></svg>Partido</li>
        <li><svg width="28" height="12" aria-hidden="true"><line x1="0" x2="28" y1="6" y2="6" className="cascata-chave-linha tracejado" /></svg>Na ilegalidade</li>
        <li><svg width="28" height="12" aria-hidden="true"><line x1="0" x2="28" y1="6" y2="6" className="cascata-chave-linha pontilhada" /></svg>Sem ligação legal (os políticos migraram)</li>
        <li><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4" className="cascata-gota" /></svg>Partido novo, sem vir de outro</li>
      </ul>

      <CascataPartidos linhas={linhas} momentos={MOMENTOS} anoFinal={anoFinal} />

      <section className="secao partidos-hoje" aria-labelledby="titulo-hoje">
        <h2 id="titulo-hoje">Os {hoje.length} partidos de hoje</h2>
        <p className="explica">Do mais antigo para o mais novo, com o caminho de cada um até o nome atual.</p>
        <ol className="lista-partidos">
          {hoje.map((l) => {
            const atual = l.nomes[l.nomes.length - 1];
            const entraram = linhas.filter((o) => o.destino?.para === l.id && o.destino.tipo !== "extincao");
            return (
              <li key={l.id} className={l.maisNovo ? "mais-novo" : undefined}>
                <div className="partido-topo">
                  <strong>{atual.nome}</strong>
                  {l.deputados !== null && (
                    <span className="partido-deputados">{l.deputados} {l.deputados === 1 ? "deputado" : "deputados"}</span>
                  )}
                </div>
                {l.maisNovo && <span className="partido-selo">O mais novo com deputado</span>}
                <p className="partido-caminho">{l.nomes.map((n) => `${n.sigla} (${n.ano})`).join(" → ")}</p>
                {entraram.length > 0 && (
                  <p className="partido-meta">
                    Juntaram-se a ele: {entraram.map((o) => `${o.nomes[o.nomes.length - 1].sigla} (${o.fim})`).join(", ")}
                  </p>
                )}
                <p className="partido-nota">{l.nota}</p>
                {l.registroTse && <p className="partido-meta">Registro atual no TSE: {l.registroTse}</p>}
              </li>
            );
          })}
        </ol>
        {semHistoria.length > 0 && (
          <p className="nota-contexto">Ainda sem história nesta página: {semHistoria.join(", ")}.</p>
        )}
      </section>

      <section className="secao texto-longo" aria-labelledby="titulo-como">
        <h2 id="titulo-como">Como montamos esta árvore</h2>
        <p>
          A API da Câmara diz o partido de cada deputado hoje, mas não a história dos partidos. Reunimos fusões,
          incorporações e mudanças de nome a partir do registro do TSE e das leis que mudaram as regras. Os anos são os
          de fundação; quando o registro no TSE veio depois, ele aparece na lista acima.
        </p>
        <p>
          Entram só os partidos que levam a algum partido com deputado hoje. Algumas incorporações pequenas ficaram de
          fora para o desenho continuar legível (PGT e PST no PL, em 2003; o antigo PSD e o PAN no PTB, em 2003 e 2007).
          {maisNovo && ` O partido mais novo com deputado é o ${maisNovo.nomes[maisNovo.nomes.length - 1].sigla}; o deputado pode ter sido eleito por outro partido e mudado depois.`}
        </p>
        <p>
          Federações de partidos não aparecem como partidos novos: cada partido de uma federação
          continua existindo e tem a própria linha. A ordem das linhas da esquerda para a direita agrupa as famílias
          de partidos e não diz nada sobre ideologia.
        </p>
        <h3 className="partidos-fontes-titulo">Fontes</h3>
        <ul>
          {FONTES.map((f) => (
            <li key={f.url}><a href={f.url}>{f.nome}</a></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
