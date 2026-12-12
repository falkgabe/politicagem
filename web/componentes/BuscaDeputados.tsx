"use client";

import { useMemo, useState } from "react";

import { REGIOES } from "./cores";
import { Ficha, type DadosFicha } from "./Ficha";

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function BuscaDeputados({
  deputados,
  inicial = {},
}: {
  deputados: DadosFicha[];
  /** Busca que já chega pela URL, por exemplo da caixa de busca da página inicial. */
  inicial?: { nome?: string; partido?: string; uf?: string };
}) {
  const [nome, setNome] = useState(inicial.nome ?? "");
  const [partido, setPartido] = useState(inicial.partido ?? "");
  const [uf, setUf] = useState(inicial.uf ?? "");

  const partidos = useMemo(
    () => [...new Set(deputados.map((d) => d.sigla_partido).filter(Boolean) as string[])].sort(),
    [deputados],
  );
  const ufs = useMemo(
    () => [...new Set(deputados.map((d) => d.sigla_uf).filter(Boolean) as string[])].sort(),
    [deputados],
  );
  const filtrados = useMemo(() => {
    const busca = semAcento(nome.trim());
    return deputados.filter(
      (d) =>
        (!busca || semAcento(d.nome).includes(busca)) &&
        (!partido || d.sigla_partido === partido) &&
        (!uf || d.sigla_uf === uf),
    );
  }, [deputados, nome, partido, uf]);

  return (
    <>
      <form className="busca" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="campo-nome">
          Nome
          <input
            type="search"
            placeholder="Busque um deputado pelo nome"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="campo-filtro">
          Partido
          <select value={partido} onChange={(e) => setPartido(e.target.value)}>
            <option value="">Todos</option>
            {partidos.map((p) => (<option key={p} value={p}>{p}</option>))}
          </select>
        </label>
        <label className="campo-filtro">
          Estado
          <select value={uf} onChange={(e) => setUf(e.target.value)}>
            <option value="">Todos</option>
            {ufs.map((u) => (<option key={u} value={u}>{u}</option>))}
          </select>
        </label>
      </form>
      <div className="legenda-regioes" aria-label="Cor da faixa: região do estado">
        <span>Faixa colorida = região:</span>
        {REGIOES.map((r) => (
          <span key={r.nome}><i style={{ background: r.cor }} />{r.nome}</span>
        ))}
      </div>
      <p className="contagem" aria-live="polite">
        {filtrados.length === 1 ? "1 deputado" : `${filtrados.length} deputados`}
        {filtrados.length !== deputados.length && ` de ${deputados.length}`}
      </p>
      <div className="grade">
        {filtrados.map((d) => (<Ficha key={d.id} d={d} completa={false} />))}
      </div>
    </>
  );
}
