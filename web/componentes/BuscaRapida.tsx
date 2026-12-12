"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export type NomeDeputado = { id: number; nome: string; sigla_partido: string | null; sigla_uf: string | null };

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Caixa de busca da página inicial: mostra até 6 nomes enquanto a pessoa digita. */
export function BuscaRapida({ deputados }: { deputados: NomeDeputado[] }) {
  const [texto, setTexto] = useState("");
  const router = useRouter();
  const achados = useMemo(() => {
    const b = semAcento(texto.trim());
    if (b.length < 2) return [];
    return deputados.filter((d) => semAcento(d.nome).includes(b)).slice(0, 6);
  }, [texto, deputados]);

  return (
    <form
      className="busca-rapida"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (achados.length === 1) router.push(`/deputado/${achados[0].id}`);
        else router.push(texto.trim() ? `/deputados?nome=${encodeURIComponent(texto.trim())}` : "/deputados");
      }}
    >
      <label htmlFor="busca-rapida">Procure um deputado pelo nome</label>
      <div className="busca-rapida-linha">
        <input
          id="busca-rapida"
          type="search"
          placeholder="Digite um nome"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          autoComplete="off"
          aria-describedby="busca-rapida-dica"
        />
        <button type="submit" className="botao">Buscar</button>
      </div>
      {achados.length > 0 ? (
        <ul className="busca-rapida-achados">
          {achados.map((d) => (
            <li key={d.id}>
              <Link href={`/deputado/${d.id}`}>
                <strong>{d.nome}</strong>
                <span>{[d.sigla_partido, d.sigla_uf].filter(Boolean).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p id="busca-rapida-dica" className="busca-rapida-dica">
          Ou <Link href="/deputados">veja todos</Link> e filtre por partido ou estado.
        </p>
      )}
    </form>
  );
}
