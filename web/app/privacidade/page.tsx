import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacidade" };

export default function Privacidade() {
  return (
    <article className="texto-longo">
      <h1>Política de privacidade</h1>
      <p>Última atualização: 5 de dezembro de 2026.</p>
      <p>
        O Brasilidados é um projeto gratuito e apartidário que mostra dados públicos da Câmara dos Deputados. Esta
        página explica, em linguagem simples, o que fazemos (e o que não fazemos) com informações pessoais, no site e no
        nosso perfil do Instagram.
      </p>

      <h2>Quem visita o site</h2>
      <p>
        O site não tem cadastro, login, formulários nem anúncios. Não usamos cookies de rastreamento nem ferramentas de
        análise de audiência. Não sabemos quem você é.
      </p>
      <p>
        O site é hospedado pela Vercel e os dados ficam num banco da Supabase. Como qualquer servidor na internet, eles
        registram dados técnicos de cada acesso (como endereço IP, data e navegador) para funcionar e se proteger de
        ataques. Esses registros seguem as políticas de privacidade dessas empresas e não são usados por nós para
        identificar ninguém.
      </p>

      <h2>Quem segue o Instagram</h2>
      <p>
        Usamos a API da Meta só para publicar posts no nosso próprio perfil. Não coletamos, guardamos nem analisamos
        dados de seguidores, curtidas, comentários ou mensagens, e não pedimos acesso a contas de outras pessoas.
      </p>

      <h2>Dados sobre os deputados</h2>
      <p>
        Os números sobre deputados vêm dos dados abertos da Câmara dos Deputados e, no caso dos bens declarados, do
        Tribunal Superior Eleitoral. São informações públicas sobre o exercício de um cargo público. Não guardamos nem
        mostramos o CPF de ninguém nem os nomes de passageiros que aparecem nos gastos.
      </p>

      <h2>Exclusão de dados</h2>
      <p>
        Como não guardamos dados de quem visita o site ou segue o perfil, não há nada para apagar. Se mesmo assim você
        tiver um pedido ou uma dúvida sobre seus dados, com base na Lei Geral de Proteção de Dados (LGPD), fale com a
        gente pelo endereço abaixo e respondemos em até 15 dias.
      </p>

      <h2>Contato</h2>
      <p>
        Abra uma conversa em{" "}
        <a href="https://github.com/falkgabe/politicagem/issues">github.com/falkgabe/politicagem/issues</a>.
      </p>
    </article>
  );
}
