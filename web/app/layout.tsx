import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import Link from "next/link";

import { ultimaAtualizacao, usandoExemplo } from "@/lib/dados";
import { formatarData } from "@/lib/formato";

import "./globals.css";

// Mesma fonte dos posts do Instagram: Roboto, com o peso 900 nos títulos e na marca.
const roboto = Roboto({ subsets: ["latin"], variable: "--fonte-texto", weight: ["400", "500", "700", "900"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Brasilidados: conheça os deputados federais", template: "%s · Brasilidados" },
  description:
    "Presença, projetos e gastos de cada deputado federal, comparados com a média. Dados abertos da Câmara, gratuito e apartidário.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f7f4" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const atualizado = await ultimaAtualizacao();
  return (
    <html lang="pt-BR" className={roboto.variable}>
      <body>
        <header className="topo">
          <div className="faixa-marca" aria-hidden="true"><i /><i /><i /></div>
          <div className="recipiente">
            <Link href="/" className="marca" aria-label="Brasilidados, página inicial">
              <span className="marca-verde">brasili</span><span className="marca-azul">dados</span>
            </Link>
            <nav aria-label="Principal">
              <Link href="/">Início</Link>
              <Link href="/deputados">Deputados</Link>
              <Link href="/partidos">Partidos</Link>
              <Link href="/rankings">Rankings</Link>
              <Link href="/sobre">Como ler</Link>
            </nav>
          </div>
        </header>
        {usandoExemplo && (
          <div className="aviso-exemplo" role="note">
            <div className="recipiente">
              Versão de teste: nomes e números desta página são inventados. O site real mostra os dados da Câmara.
            </div>
          </div>
        )}
        <main className="recipiente">{children}</main>
        <footer className="rodape">
          <div className="faixa-marca" aria-hidden="true"><i /><i /><i /></div>
          <div className="recipiente">
            <p className="marca marca-rodape" aria-hidden="true">
              <span className="marca-verde">brasili</span><span className="marca-azul">dados</span>
            </p>
            <p>
              Fonte: <a href="https://dadosabertos.camara.leg.br">Dados Abertos da Câmara dos Deputados</a>.
              {atualizado && ` Dados atualizados em ${formatarData(atualizado)}.`}
            </p>
            <p>
              O Brasilidados é gratuito, não tem partido e não dá notas a ninguém: mostra os números e explica o que
              cada um significa. O código é aberto em{" "}
              <a href="https://github.com/falkgabe/politicagem">github.com/falkgabe/politicagem</a>.{" "}
              <Link href="/privacidade">Privacidade</Link>.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
