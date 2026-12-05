# politicagem

Dados de políticos brasileiros para que a gente não transforme o futuro da nação em uma partida de futebol.

Plataforma aberta, gratuita e apartidária para consultar deputados federais e ver, de forma clara e visual, como trabalham e como usam o dinheiro público. Todos os números vêm dos [Dados Abertos da Câmara dos Deputados](https://dadosabertos.camara.leg.br).

## Como funciona

1. **Toda noite**, às 05:00 (horário de Brasília), um robô do GitHub Actions baixa os dados mais recentes da Câmara.
2. Os dados são gravados em um banco Postgres (Supabase).
3. O site (em breve) lê esse banco e mostra uma página por deputado.

## O que já é coletado

| Dado | Fonte | Frequência |
| --- | --- | --- |
| Cadastro de todos os deputados da história | arquivo `deputados.json` | diária |
| Quem está em exercício hoje, com partido e UF | API `/deputados` | diária (uma foto por dia) |
| Despesas da cota parlamentar (CEAP), desde 2008 | arquivos `Ano-{ano}.csv.zip`; passagens SIGEPA a partir de 2025 pela API (`/deputados/{id}/despesas`), porque saíram do arquivo em ago/2025 | diária (ano passado e atual) |
| Perfil (escolaridade, e-mail e telefone do gabinete, site, redes sociais) | API `/deputados/{id}` | diária, para quem está em exercício |
| Trajetória (posses, afastamentos, trocas de partido) e outros cargos eletivos | API `/historico`, `/mandatosExternos` | diária |
| Profissões e ocupações declaradas | API `/profissoes`, `/ocupacoes` | diária |
| Sessões, reuniões e presenças registradas | arquivos `eventos`, `eventosOrgaos`, `eventosPresencaDeputados` | diária (ano passado e atual) |
| Proposições e autores | arquivos `proposicoes`, `proposicoesAutores` | diária (desde o início da legislatura atual) |

Consultas prontas para o site:

- `presenca_plenario_anual`: em quantos dias de sessão deliberativa do Plenário o deputado registrou presença, de quantos houve no ano.
- `proposicoes_resumo_deputado`: propostas de lei (PL, PLP, PEC, PDL) de que é autor, quantas viraram lei, quantas foram arquivadas e quantas seguem em tramitação.

Não guardamos CPF de parlamentares nem nomes de passageiros.

## O site

Fica na pasta `web/` (Next.js), publicado na Vercel. Lê o banco pela API do Supabase só com a chave pública,
que permite apenas leitura. Páginas:

- **Início**: busca por nome, partido e estado, com a ficha de cada deputado em exercício.
- **Deputado**: presença, projetos e gastos, sempre comparados com a média; gastos por mês e por tipo; trajetória;
  dados pessoais e contato.
- **Como ler**: explica cada número.

Para rodar no seu computador:

```bash
cd web
npm install
npm run dev   # sem .env.local, usa dados de exemplo inventados
```

Para ver dados reais, copie `web/.env.example` para `web/.env.local` e preencha a URL do projeto e a chave
pública (publishable) do Supabase, nas variáveis `NEXT_SUPABASE_URL` e `NEXT_SUPABASE_PUBLISHABLE_KEY`.

O site lê tabelas de resumo (`resumo_*`) e a view `deputados_atuais`, recalculadas pelo comando `resumos` ao fim
da carga diária.

## Para quem vai mexer no código

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
pytest                      # testes de leitura dos arquivos
```

Com um banco (variável `SUPABASE_DB_URL`):

```bash
python -m politicagem_ingest migrar                    # cria as tabelas
python -m politicagem_ingest deputados
python -m politicagem_ingest despesas --anos 2008-2026 # carga histórica
python -m politicagem_ingest diario                    # o que roda toda noite
```

Pastas:

- `ingest/politicagem_ingest/`: scripts de coleta
- `db/migrations/`: estrutura das tabelas, aplicada em ordem
- `tests/`: testes, com amostras reais dos arquivos da Câmara
- `.github/workflows/`: ingestão diária e testes
