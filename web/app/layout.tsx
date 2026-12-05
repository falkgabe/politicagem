import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import Link from "next/link";

import { ultimaAtualizacao, usandoExemplo } from "@/lib/dados";
import { formatarData } from "@/lib/formato";

import "./globals.css";

const texto = Inter({ subsets: ["latin"], variable: "--fonte-texto", display: "swap" });
const titulo = Source_Serif_4({ subsets: ["latin"], variable: "--fonte-titulo", weight: ["600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Brasilidados: conheça os deputados federais", template: "%s · Brasilidados" },
  description:
    "Presença, projetos e gastos de cada deputado federal, comparados com a média. Dados abertos da Câmara, gratuito e apartidário.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fafaf7" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const atualizado = await ultimaAtualizacao();
  return (
    <html lang="pt-BR" className={`${texto.variable} ${titulo.variable}`}>
      <body>
        <header className="topo">
          <div className="recipiente">
            <Link href="/" className="marca">Brasilidados</Link>
            <nav aria-label="Principal">
              <Link href="/">Deputados</Link>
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
          <div className="recipiente">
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
