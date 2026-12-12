// Carrossel do Instagram de um deputado: 6 imagens de 1080×1350, uma abaixo da outra.
// O robô de publicação abre esta página e fotografa cada <section id="slide-N">.
// Página técnica: fora do menu e dos buscadores.

import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { notFound } from "next/navigation";

import { formatarData, formatarNumero, formatarReaisCurto, nomeCategoria, nomeUf } from "@/lib/formato";
import { type DadosPost, dadosDoPost, encurtar } from "@/lib/instagram";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Carrossel do Instagram", robots: { index: false, follow: false } };

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700", "900"], display: "block" });

const VERDE = "#009C3B";
const AMARELO = "#FFDF00";
const AZUL = "#002776";
const TINTA = "#14213D";
const TINTA_2 = "#4A5568";
const CINZA = "#A0A7B4";
const GRAFITE = "#5A6372";
const VERMELHO = "#C0392B";
const FUNDO = "#F7F7F4";
const TOTAL_SLIDES = 6;

type Props = { params: Promise<{ id: string }> };

export default async function CarrosselInstagram({ params }: Props) {
  const { id } = await params;
  const p = await dadosDoPost(Number(id));
  if (!p) notFound();
  return (
    <div className={roboto.className} style={{ display: "flex", flexDirection: "column", gap: 40, alignItems: "center", padding: "40px 0", background: "#E5E7EB" }}>
      {/* Só a área das imagens: sem o topo e o rodapé do site, que atrapalhariam a captura. */}
      <style>{".topo, .rodape, .aviso-exemplo { display: none !important; } main.recipiente { max-width: none; padding: 0; margin: 0; }"}</style>
      <SlideQuemE p={p} />
      <SlideVotacoes p={p} />
      <SlideGastos p={p} />
      <SlideGastosTipos p={p} />
      <SlideProjetos p={p} />
      <SlideBens p={p} />
    </div>
  );
}

// ---------- Peças comuns ----------

function Slide({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <section
      id={`slide-${n}`}
      style={{ width: 1080, height: 1350, boxSizing: "border-box", background: FUNDO, color: TINTA, display: "flex", flexDirection: "column", flexShrink: 0, overflow: "hidden" }}
    >
      <div style={{ display: "flex", height: 16 }}>
        <div style={{ flex: "7 1 0", background: VERDE }} />
        <div style={{ flex: "5 1 0", background: AMARELO }} />
        <div style={{ flex: "5 1 0", background: AZUL }} />
      </div>
      <div style={{ flexGrow: 1, padding: "64px 80px 56px", display: "flex", flexDirection: "column", gap: 32 }}>{children}</div>
    </section>
  );
}

function Cabecalho({ p, n, titulo, subtitulo }: { p: DadosPost; n: number; titulo: string; subtitulo?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: TINTA_2 }}>
        <span>{p.d.nome} · {p.d.sigla_partido}-{p.d.sigla_uf}</span>
        <span style={{ letterSpacing: 0, fontWeight: 500 }}>{n}/{TOTAL_SLIDES}</span>
      </div>
      <h1 style={{ margin: 0, fontFamily: "inherit", fontSize: 64, fontWeight: 900, lineHeight: 1.02, letterSpacing: "-0.03em", color: AZUL }}>{titulo}</h1>
      {subtitulo && <div style={{ fontSize: 26, color: TINTA_2 }}>{subtitulo}</div>}
    </div>
  );
}

function Rodape({ texto }: { texto?: string }) {
  return (
    <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 24, fontSize: 20, color: TINTA_2 }}>
      <div style={{ maxWidth: 680 }}>{texto}</div>
      <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>brasilidados.com.br</div>
    </div>
  );
}

function Cartao({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: "#FFFFFF", borderRadius: 20, padding: "28px 32px", display: "flex", flexDirection: "column", gap: 8, ...style }}>{children}</div>;
}

const rotulo: React.CSSProperties = { fontSize: 20, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: TINTA_2 };
const pctTexto = (v: number) => `${formatarNumero(Math.round(v))}%`;
const largura = (v: number, max: number) => `${max > 0 ? Math.min(Math.max((v / max) * 100, v > 0 ? 1 : 0), 100) : 0}%`;

/** Barra com o valor do deputado e um traço preto na média. */
function BarraComMedia({ valor, media, max, cor }: { valor: number; media: number; max: number; cor: string }) {
  return (
    <div style={{ position: "relative", height: 36, background: "#E2E4E8", borderRadius: 8 }}>
      <div style={{ width: largura(valor, max), height: 36, background: cor, borderRadius: 8 }} />
      <div style={{ position: "absolute", left: largura(media, max), top: -8, width: 4, height: 52, background: TINTA }} />
    </div>
  );
}

// ---------- 1. Quem é ----------

function SlideQuemE({ p }: { p: DadosPost }) {
  const { d } = p;
  const nascimento = d.data_nascimento
    ? `${formatarData(d.data_nascimento)}${d.municipio_nascimento ? ` · ${d.municipio_nascimento} (${d.uf_nascimento})` : ""}`
    : null;
  const ficha = [
    d.nome_civil && { r: "Nome civil", v: nomeProprio(d.nome_civil) },
    nascimento && { r: "Nascimento", v: nascimento },
    d.escolaridade && { r: "Escolaridade", v: d.escolaridade },
    p.profissoes.length > 0 && { r: p.profissoes.length > 1 ? "Profissões" : "Profissão", v: p.profissoes.slice(0, 2).join(", ") },
  ].filter(Boolean) as { r: string; v: string }[];
  return (
    <Slide n={1}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 36, fontWeight: 900, letterSpacing: "-0.03em" }}>
          <span style={{ color: VERDE }}>brasili</span><span style={{ color: AZUL }}>dados</span>
        </div>
        <div style={{ fontSize: 24, fontWeight: 500, color: TINTA_2 }}>1/{TOTAL_SLIDES}</div>
      </div>

      <div style={{ display: "flex", gap: 44, alignItems: "stretch" }}>
        <div style={{ width: 300, height: 380, flexShrink: 0, borderRadius: 24, background: "#DDE1E7", overflow: "hidden" }}>
          {d.url_foto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.url_foto} alt={`Foto oficial de ${d.nome}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, justifyContent: "center", minWidth: 0 }}>
          <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: TINTA_2 }}>
            {p.ela ? "Deputada federal" : "Deputado federal"}
          </div>
          <h1 style={{ margin: 0, fontFamily: "inherit", fontSize: d.nome.length > 18 ? 64 : 80, fontWeight: 900, lineHeight: 0.98, letterSpacing: "-0.03em", color: AZUL }}>{d.nome}</h1>
          <div style={{ fontSize: 34, fontWeight: 500 }}>{d.sigla_partido} · {nomeUf(d.sigla_uf)}</div>
          {p.presenca && (
            <div style={{ marginTop: 12, background: "#FFFFFF", borderRadius: 20, padding: "22px 26px", display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 22, fontWeight: 500, color: TINTA_2 }}>Presença no plenário em {p.ano}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                <span style={{ fontSize: 60, fontWeight: 900, lineHeight: 1, color: corRelacao(p.presenca.porCento, p.presenca.media, true) }}>{p.presenca.dias}</span>
                <span style={{ fontSize: 26, fontWeight: 500 }}>de {p.presenca.sessoes} dias com votação</span>
              </div>
              <div style={{ fontSize: 22, color: TINTA_2 }}>{Math.round(p.presenca.porCento)}% · média da Câmara: {Math.round(p.presenca.media)}% dos dias</div>
            </div>
          )}
        </div>
      </div>

      {ficha.length > 0 && (
        <Cartao style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "22px 32px" }}>
          {ficha.map((f) => (
            <div key={f.r} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={rotulo}>{f.r}</div>
              <div style={{ fontSize: 28, fontWeight: 500 }}>{f.v}</div>
            </div>
          ))}
        </Cartao>
      )}

      {p.trajetoria.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 26, fontWeight: 700 }}>Trajetória</div>
          <div style={{ position: "relative", display: "grid", gridTemplateColumns: `repeat(${p.trajetoria.length}, minmax(0, 1fr))`, gap: 20 }}>
            <div style={{ position: "absolute", left: 12, right: 12, top: 11, height: 4, background: "#C9CED6" }} />
            {p.trajetoria.map((t, i) => (
              <div key={`${t.ano}-${i}`} style={{ position: "relative", display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ width: 26, height: 26, borderRadius: "50%", boxSizing: "border-box", background: t.atual ? VERDE : i === p.trajetoria.length - 1 && !t.atual ? AZUL : "#FFFFFF", border: t.atual || i === p.trajetoria.length - 1 ? "none" : `5px solid ${VERDE}` }} />
                <div style={{ fontSize: 30, fontWeight: 900 }}>{t.ano}</div>
                <div style={{ fontSize: 22, lineHeight: 1.3 }}>{encurtar(t.titulo, 44)}{t.detalhe && <><br /><span style={{ color: TINTA_2 }}>{encurtar(t.detalhe, 36)}</span></>}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Rodape texto="Arraste para ver como trabalha →  Fonte: dados abertos da Câmara." />
    </Slide>
  );
}

// ---------- 2. Votações ----------

function SlideVotacoes({ p }: { p: DadosPost }) {
  const v = p.votos;
  return (
    <Slide n={2}>
      <Cabecalho p={p} n={2} titulo={v ? `Como votou no plenário em ${v.ano}` : "Votações no plenário"} />
      {!v ? (
        <Cartao><div style={{ fontSize: 30 }}>Ainda não há votações nominais do plenário para {p.d.nome} neste ano.</div></Cartao>
      ) : (
        <>
          <Linha titulo="Participação" valor={<><b style={{ fontWeight: 900 }}>{v.votou}</b> de {v.total} votações</>}>
            <BarraComMedia valor={v.votou} media={v.mediaVotou} max={v.total} cor={corRelacao(v.votou, v.mediaVotou, true)} />
            <Nota>Traço preto = média da Câmara ({formatarNumero(Math.round(v.mediaVotou))}).</Nota>
          </Linha>
          {v.partido && (
            <Linha titulo={`Votou com a maioria do ${p.d.sigla_partido}`} valor={<b style={{ fontWeight: 900 }}>{pctTexto(v.partido.pct)}</b>}>
              <BarraComMedia valor={v.partido.pct} media={v.partido.media} max={100} cor={GRAFITE} />
              <Nota>{formatarNumero(v.partido.com)} de {formatarNumero(v.partido.de)} votos. Média da Câmara: {pctTexto(v.partido.media)}.</Nota>
            </Linha>
          )}
          {v.governo && (
            <Linha titulo="Votou como o governo orientou" valor={<b style={{ fontWeight: 900 }}>{pctTexto(v.governo.pct)}</b>}>
              <BarraComMedia valor={v.governo.pct} media={v.governo.media} max={100} cor={GRAFITE} />
              <Nota>{formatarNumero(v.governo.com)} de {formatarNumero(v.governo.de)} votos. Média da Câmara: {pctTexto(v.governo.media)}.</Nota>
            </Linha>
          )}
          {v.recentes.length > 0 && (
            <Cartao style={{ gap: 18, padding: "24px 32px" }}>
              <div style={rotulo}>{v.recentes.length > 1 ? "Votos mais recentes" : "Voto mais recente"}</div>
              {v.recentes.map((r, i) => (
                <div key={r.id_votacao} style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: i ? 16 : 0, borderTop: i ? "2px solid #EEF0F3" : "none" }}>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>
                    {r.titulo_proposicao}
                    {r.aprovacao != null && ` · ${r.aprovacao ? "aprovada" : "rejeitada"}`}
                    {r.data && ` · ${formatarData(r.data).slice(0, 5)}`}
                  </div>
                  {r.ementa_proposicao && <div style={{ fontSize: 24, color: TINTA_2 }}>{encurtar(r.ementa_proposicao, 110)}</div>}
                  <div style={{ fontSize: 24 }}>
                    Votou <b>{r.voto}</b>
                    {r.orientacao_governo && ` · Governo: ${r.orientacao_governo}`}
                    {r.maioria_partido && ` · Maioria do ${r.sigla_partido ?? "partido"}: ${r.maioria_partido}`}
                  </div>
                </div>
              ))}
            </Cartao>
          )}
        </>
      )}
      <Rodape texto="Votar com o partido ou com o governo não é bom nem ruim: mostra de que lado o voto costuma ficar." />
    </Slide>
  );
}

function Linha({ titulo, valor, children }: { titulo: string; valor: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 24 }}>
        <div style={{ fontSize: 32, fontWeight: 700 }}>{titulo}</div>
        <div style={{ fontSize: 32, whiteSpace: "nowrap" }}>{valor}</div>
      </div>
      {children}
    </div>
  );
}

function Nota({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 24, color: TINTA_2 }}>{children}</div>;
}

// ---------- 3. Gastos ----------

function SlideGastos({ p }: { p: DadosPost }) {
  const g = p.gastos;
  const max = Math.max(g.total, g.mediaEstado, 1);
  const cor = corRelacao(g.total, g.mediaEstado, false);
  const razao = g.mediaEstado > 0 ? g.total / g.mediaEstado : null;
  return (
    <Slide n={3}>
      <Cabecalho p={p} n={3} titulo={`Quanto gastou da cota parlamentar em ${g.ano}`} />
      <div style={{ display: "flex", flexDirection: "column", gap: 36, marginTop: 24 }}>
        <BarraGrande nome={p.d.nome} valor={g.total} max={max} cor={cor} />
        <BarraGrande nome={`Média dos deputados de ${g.ano === p.ano ? "" : ""}${p.d.sigla_uf}`} valor={g.mediaEstado} max={max} cor={CINZA} corTexto={GRAFITE} />
      </div>
      {razao != null && (
        <Cartao style={{ flexDirection: "row", gap: 28, alignItems: "center", padding: 32, marginTop: 24 }}>
          <div style={{ fontSize: 80, fontWeight: 900, lineHeight: 1, color: cor, whiteSpace: "nowrap" }}>{fracao(razao)}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 34, fontWeight: 700 }}>{fraseRazao(razao)}</div>
            {g.mesesComparaveis > 0 && (
              <div style={{ fontSize: 26, color: TINTA_2 }}>
                {g.mesesAcima === 0
                  ? `Ficou abaixo da média de ${p.d.sigla_uf} em ${g.mesesAbaixo} dos ${g.mesesComparaveis} meses com dados.`
                  : g.mesesAbaixo === 0
                    ? `Ficou acima da média de ${p.d.sigla_uf} em ${g.mesesAcima} dos ${g.mesesComparaveis} meses com dados.`
                    : `Acima da média de ${p.d.sigla_uf} em ${g.mesesAcima} e abaixo em ${g.mesesAbaixo} dos ${g.mesesComparaveis} meses com dados.`}
              </div>
            )}
          </div>
        </Cartao>
      )}
      <Rodape texto={`A cota paga despesas do mandato, como viagens, escritório e divulgação. Comparamos com os ${g.deputadosEstado} deputados de ${nomeUf(p.d.sigla_uf)} porque o limite da cota muda de estado para estado.${g.ano === p.ano ? " O ano ainda não acabou." : ""}`} />
    </Slide>
  );
}

function BarraGrande({ nome, valor, max, cor, corTexto }: { nome: string; valor: number; max: number; cor: string; corTexto?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 24 }}>
        <span style={{ fontSize: 30, fontWeight: 700 }}>{nome}</span>
        <span style={{ fontSize: 64, fontWeight: 900, color: corTexto ?? cor, whiteSpace: "nowrap" }}>{formatarReaisCurto(valor)}</span>
      </div>
      <div style={{ width: largura(valor, max), height: 56, background: cor, borderRadius: 10 }} />
    </div>
  );
}

/** "⅓", "½", "2×": a proporção em relação à média, em forma que se lê de relance. */
function fracao(r: number): string {
  if (r >= 1.5) return `${formatarNumero(Math.round(r * 10) / 10)}×`;
  if (r > 1.1) return `+${formatarNumero(Math.round((r - 1) * 100))}%`;
  if (r >= 0.9) return "≈";
  if (r >= 0.6) return "⅔";
  if (r >= 0.42) return "½";
  if (r >= 0.29) return "⅓";
  if (r >= 0.2) return "¼";
  return `${formatarNumero(Math.round(r * 100))}%`;
}

function fraseRazao(r: number): string {
  if (r >= 1.5) return `Gastou ${formatarNumero(Math.round(r * 10) / 10)} vezes a média`;
  if (r > 1.1) return `Gastou ${formatarNumero(Math.round((r - 1) * 100))}% acima da média`;
  if (r >= 0.9) return "Gastou perto da média";
  if (r >= 0.6) return "Gastou cerca de dois terços da média";
  if (r >= 0.42) return "Gastou cerca de metade da média";
  if (r >= 0.29) return "Gastou cerca de um terço da média";
  if (r >= 0.2) return "Gastou cerca de um quarto da média";
  return `Gastou ${formatarNumero(Math.round(r * 100))}% da média`;
}

// ---------- 4. Gastos por tipo ----------

function SlideGastosTipos({ p }: { p: DadosPost }) {
  const g = p.gastos;
  const max = Math.max(...g.tipos.map((t) => Math.max(t.total, t.media)), 1);
  const acima = g.tipos.filter((t) => t.media > 0 && t.total > t.media * 1.1);
  const maior = g.tipos[0];
  const vezesMaior = maior && maior.media > 0 ? maior.total / maior.media : null;
  return (
    <Slide n={4}>
      <Cabecalho p={p} n={4} titulo={`Com o que gastou em ${g.ano}`} />
      <div style={{ display: "flex", gap: 28, fontSize: 22, color: TINTA_2, alignItems: "center", flexWrap: "wrap", marginTop: -12 }}>
        <Legenda cor={VERMELHO} texto="acima da média" />
        <Legenda cor={VERDE} texto="abaixo da média" />
        <Legenda cor={CINZA} texto={`média dos deputados de ${p.d.sigla_uf}`} />
      </div>
      {g.tipos.length === 0 ? (
        <Cartao><div style={{ fontSize: 30 }}>Ainda não há despesas registradas em {g.ano}.</div></Cartao>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          {g.tipos.map((t) => {
            const cor = corRelacao(t.total, t.media, false);
            return (
              <div key={t.nome} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, fontSize: 28 }}>
                  <span style={{ fontWeight: 700 }}>{nomeCategoria(t.nome)}</span>
                  <span style={{ whiteSpace: "nowrap" }}>
                    <b style={{ color: cor === CINZA ? TINTA : cor }}>{formatarReaisCurto(t.total)}</b>{" "}
                    <span style={{ fontSize: 22, color: TINTA_2 }}>· média {formatarReaisCurto(t.media)}</span>
                  </span>
                </div>
                <div style={{ width: largura(t.total, max), height: 20, background: cor === CINZA ? GRAFITE : cor, borderRadius: 5 }} />
                <div style={{ width: largura(t.media, max), height: 20, background: CINZA, borderRadius: 5 }} />
              </div>
            );
          })}
        </div>
      )}
      {maior && (
        <Cartao style={{ fontSize: 26, lineHeight: 1.35, padding: "24px 32px", display: "block" }}>
          O maior gasto foi com <b>{nomeCategoria(maior.nome).toLowerCase()}</b>
          {vezesMaior != null && vezesMaior >= 1.5 ? `: ${formatarNumero(Math.round(vezesMaior))} vezes a média de ${p.d.sigla_uf}.` : "."}
          {acima.length === 0 ? ` Em todos os tipos, gastou ${vezesMaior != null && vezesMaior > 1.1 ? "" : "até "}a média ou menos.` : acima.length === 1 && acima[0] === maior ? " Nos outros tipos, gastou menos que a média." : ` Ficou acima da média em ${acima.length} de ${g.tipos.length} tipos.`}
        </Cartao>
      )}
      <Rodape texto="Gastar acima da média não é irregular por si só: cada mandato tem necessidades diferentes." />
    </Slide>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <span style={{ width: 20, height: 20, borderRadius: 4, background: cor }} />
      {texto}
    </span>
  );
}

// ---------- 5. Projetos de lei ----------

function SlideProjetos({ p }: { p: DadosPost }) {
  const pr = p.projetos;
  const etapas = [
    { rotulo: "Apresentados", valor: pr.apresentados, fundo: AZUL, texto: "#FFFFFF", largura: 100 },
    { rotulo: "Ainda em análise", valor: pr.tramitando, fundo: "#3D5A99", texto: "#FFFFFF", largura: 86 },
    { rotulo: "Arquivados ou retirados", valor: pr.arquivados, fundo: CINZA, texto: TINTA, largura: 66 },
    { rotulo: "Viraram lei", valor: pr.viraramLei, fundo: VERDE, texto: "#FFFFFF", largura: 48 },
  ];
  const outros = pr.apresentados - pr.tramitando - pr.arquivados - pr.viraramLei;
  const taxa = pr.apresentados > 0 ? Math.round((pr.viraramLei / pr.apresentados) * 1000) / 10 : 0;
  return (
    <Slide n={5}>
      <Cabecalho
        p={p}
        n={5}
        titulo="O caminho dos projetos de lei"
        subtitulo={`Projetos de que é ${p.ela ? "autora ou coautora" : "autor ou coautor"}, desde ${pr.desde}`}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "center", marginTop: 8 }}>
        {etapas.map((e) => (
          <div
            key={e.rotulo}
            style={{ width: `${e.largura}%`, height: 120, background: e.fundo, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 36px", boxSizing: "border-box", color: e.texto }}
          >
            <span style={{ fontSize: 32, fontWeight: 700 }}>{e.rotulo}</span>
            <span style={{ fontSize: 60, fontWeight: 900 }}>{formatarNumero(e.valor)}</span>
          </div>
        ))}
      </div>
      <Cartao>
        <div style={{ fontSize: 30, fontWeight: 700 }}>
          {pr.apresentados > 0 ? `${formatarNumero(taxa)}% dos projetos ${p.ela ? "dela" : "dele"} viraram lei` : "Nenhum projeto apresentado ainda"}
        </div>
        <div style={{ fontSize: 24, color: TINTA_2 }}>
          Na Câmara toda, {formatarNumero(pr.taxaCamara)}% dos projetos dos deputados em exercício viraram lei.
          {outros > 0 && ` Os outros ${outros} projetos ${p.ela ? "dela" : "dele"} estão em situações como “aguardando sanção” ou foram anexados a outros.`}
        </div>
      </Cartao>
      <Rodape texto="Cada projeto aparece em uma só etapa." />
    </Slide>
  );
}

// ---------- 6. Bens declarados ----------

function SlideBens({ p }: { p: DadosPost }) {
  const b = p.bens;
  return (
    <Slide n={6}>
      <Cabecalho p={p} n={6} titulo="Bens declarados à Justiça Eleitoral" />
      {!b ? (
        <Cartao><div style={{ fontSize: 30 }}>Não encontramos declaração de bens de {p.d.nome} nos arquivos do TSE.</div></Cartao>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 20 }}>
            <Cartao>
              <div style={{ fontSize: 24, fontWeight: 500, color: TINTA_2 }}>Total declarado em {b.ano}</div>
              <div style={{ fontSize: 64, fontWeight: 900, lineHeight: 1.05 }}>{reaisCompacto(b.total)}</div>
              <div style={{ fontSize: 24, color: TINTA_2 }}>{b.quantidade} {b.quantidade === 1 ? "bem" : "bens"}</div>
            </Cartao>
            <Cartao>
              <div style={{ fontSize: 24, fontWeight: 500, color: TINTA_2 }}>Mediana dos deputados</div>
              <div style={{ fontSize: 64, fontWeight: 900, lineHeight: 1.05, color: GRAFITE }}>{reaisCompacto(b.mediana)}</div>
              <div style={{ fontSize: 24, color: TINTA_2 }}>metade declarou menos, metade mais</div>
            </Cartao>
          </div>
          {b.anterior && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ fontSize: 30, fontWeight: 700 }}>Eleição por eleição</div>
              {[b.anterior, { ano: b.ano, total: b.total }].map((x, i) => (
                <div key={x.ano} style={{ display: "flex", alignItems: "center", gap: 24 }}>
                  <div style={{ width: 90, fontSize: 30, fontWeight: 900 }}>{x.ano}</div>
                  <div style={{ flex: "1 1 0", display: "flex", alignItems: "center", gap: 24, minWidth: 0 }}>
                    <div style={{ width: largura(x.total, Math.max(b.anterior!.total, b.total, 1) * 1.4), height: 48, background: i ? AZUL : GRAFITE, borderRadius: 8 }} />
                    <div style={{ fontSize: 30, fontWeight: 700, whiteSpace: "nowrap" }}>{formatarReaisCurto(x.total)}</div>
                  </div>
                </div>
              ))}
              {b.anterior.total > 0 && (
                <div style={{ fontSize: 24, color: TINTA_2 }}>
                  {b.total >= b.anterior.total ? "Subiu" : "Caiu"} {formatarNumero(Math.abs(Math.round((b.total / b.anterior.total - 1) * 100)))}% de {b.anterior.ano} para {b.ano} (sem descontar a inflação).
                </div>
              )}
            </div>
          )}
          {b.tipos.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontSize: 30, fontWeight: 700 }}>O que declarou em {b.ano}</div>
              {b.tipos.slice(0, 4).map((t, i, lista) => (
                <div key={t.nome} style={{ display: "flex", justifyContent: "space-between", gap: 24, fontSize: 28, paddingBottom: 12, borderBottom: i < lista.length - 1 ? "2px solid #E2E4E8" : "none" }}>
                  <span>{encurtar(t.nome, 48)}{t.quantidade > 1 && ` (${t.quantidade})`}</span>
                  <b style={{ whiteSpace: "nowrap" }}>{formatarReaisCurto(t.total)}</b>
                </div>
              ))}
              {b.tipos.length > 4 && (
                <div style={{ fontSize: 24, color: TINTA_2 }}>
                  e mais {b.tipos.length - 4} tipos, somando {formatarReaisCurto(b.tipos.slice(4).reduce((s, t) => s + t.total, 0))}
                </div>
              )}
            </div>
          )}
        </>
      )}
      <Rodape texto="Valor informado pelo próprio candidato ao registrar a candidatura, quase sempre pelo preço de compra. Não é o patrimônio de hoje. Fonte: TSE." />
    </Slide>
  );
}

// ---------- Utilidades ----------

/** "R$ 3,5 mi" em vez de "R$ 3,5 milhões", para caber nos cartões. */
function reaisCompacto(v: number): string {
  return formatarReaisCurto(v).replace(/ milh(ão|ões)$/, " mi");
}

/** Verde/vermelho conforme fique acima ou abaixo da média (até 10% de diferença é "perto", em cinza). */
function corRelacao(valor: number, media: number, maisEMelhor: boolean): string {
  if (media <= 0) return GRAFITE;
  if (valor > media * 1.1) return maisEMelhor ? VERDE : VERMELHO;
  if (valor < media * 0.9) return maisEMelhor ? VERMELHO : VERDE;
  return maisEMelhor ? VERDE : CINZA;
}

/** "ERIKA SANTOS SILVA" → "Erika Santos Silva" (mantém "da", "de", "dos" em minúsculas). */
function nomeProprio(nome: string): string {
  return nome
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && ["da", "de", "do", "das", "dos", "e"].includes(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}
