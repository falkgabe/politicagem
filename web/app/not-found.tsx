import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <section className="texto-longo">
      <h1>Página não encontrada</h1>
      <p>
        Não achamos o que você procurava. Por enquanto, o Brasilidados mostra só os deputados em exercício hoje.
      </p>
      <p><Link href="/deputados">Ver todos os deputados</Link></p>
    </section>
  );
}
