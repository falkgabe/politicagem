import Link from "next/link";

import { nomeUf } from "@/lib/formato";

import { corDaRegiao } from "./cores";
import { Foto } from "./Foto";

export type DadosFicha = {
  id: number;
  nome: string;
  url_foto: string | null;
  sigla_partido: string | null;
  sigla_uf: string | null;
  /** Uma linha de destaque, por exemplo "Presença: 52 de 60 dias". */
  destaque?: string;
};

export function Ficha({ d, completa = true }: { d: DadosFicha; completa?: boolean }) {
  return (
    <Link href={`/deputado/${d.id}`} className="ficha">
      <span className="faixa" style={{ background: corDaRegiao(d.sigla_uf) }} />
      <Foto url={d.url_foto} nome={d.nome} />
      <span className="texto">
        <strong>{d.nome}</strong>
        <span className="meta">
          {d.sigla_partido} · {completa ? nomeUf(d.sigla_uf) : d.sigla_uf}
        </span>
        {d.destaque && <span className="dado">{d.destaque}</span>}
      </span>
    </Link>
  );
}
