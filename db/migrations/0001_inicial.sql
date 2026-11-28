-- Politicagem: tabelas iniciais (deputados e despesas da cota parlamentar).
-- Fonte: Dados Abertos da Câmara dos Deputados (https://dadosabertos.camara.leg.br).
-- Nunca guardamos CPF de parlamentares.

-- Cadastro histórico de todos os deputados (arquivo "deputados" da Câmara).
create table if not exists deputados (
    id                      integer primary key,          -- id da API da Câmara
    nome                    text not null,                -- nome parlamentar
    nome_civil              text,
    sexo                    text,
    data_nascimento         date,
    data_falecimento        date,
    uf_nascimento           text,
    municipio_nascimento    text,
    id_legislatura_inicial  integer,
    id_legislatura_final    integer,
    url_foto                text generated always as
        ('https://www.camara.leg.br/internet/deputado/bandep/' || id || '.jpg') stored,
    atualizado_em           timestamptz not null default now()
);

-- Foto diária de quem está em exercício: partido, UF, e-mail.
-- Guardar um registro por dia permite mostrar trocas de partido ao longo do tempo.
create table if not exists deputados_exercicio_diario (
    data            date    not null,
    id_deputado     integer not null,
    nome            text    not null,
    sigla_partido   text,
    sigla_uf        text,
    id_legislatura  integer,
    email           text,
    primary key (data, id_deputado)
);
create index if not exists deputados_exercicio_diario_deputado
    on deputados_exercicio_diario (id_deputado, data);

-- Despesas da Cota para o Exercício da Atividade Parlamentar (CEAP), desde 2008.
-- Recarregadas por ano: cada carga apaga e reescreve o ano inteiro (ano_arquivo),
-- porque a Câmara corrige e acrescenta registros antigos.
create table if not exists despesas (
    id                      bigint generated always as identity primary key,
    ano_arquivo             smallint not null,   -- ano do arquivo de origem
    ano                     smallint,
    mes                     smallint,
    id_deputado             integer,             -- nulo para lideranças partidárias
    nome_parlamentar        text not null,
    sigla_uf                text,
    sigla_partido           text,
    id_legislatura          integer,
    num_subcota             integer,
    tipo_despesa            text,
    especificacao           text,
    fornecedor              text,
    cnpj_cpf_fornecedor     text,                -- só dígitos
    numero_documento        text,
    tipo_documento          smallint,
    data_emissao            timestamp,
    valor_documento         numeric(14, 2),
    valor_glosa             numeric(14, 2),
    valor_liquido           numeric(14, 2),      -- pode ser negativo (créditos de passagens)
    valor_restituicao       numeric(14, 2),
    parcela                 integer,
    trecho                  text,
    lote                    bigint,
    ressarcimento           text,
    id_documento            bigint,
    url_documento           text
);
create index if not exists despesas_ano_arquivo on despesas (ano_arquivo);
create index if not exists despesas_deputado_mes on despesas (id_deputado, ano, mes);
create index if not exists despesas_fornecedor on despesas (cnpj_cpf_fornecedor);

-- Registro de cada execução da ingestão, para o site mostrar "dados atualizados em".
create table if not exists execucoes_ingestao (
    id              bigint generated always as identity primary key,
    fonte           text not null,
    iniciado_em     timestamptz not null default now(),
    terminado_em    timestamptz,
    status          text not null default 'rodando',   -- rodando | ok | erro
    linhas          integer,
    detalhe         text
);

-- Leitura pública pelo site (Supabase): só SELECT, nunca escrita.
alter table deputados enable row level security;
alter table deputados_exercicio_diario enable row level security;
alter table despesas enable row level security;
alter table execucoes_ingestao enable row level security;

do $$
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        create policy leitura_publica on deputados for select to anon, authenticated using (true);
        create policy leitura_publica on deputados_exercicio_diario for select to anon, authenticated using (true);
        create policy leitura_publica on despesas for select to anon, authenticated using (true);
        create policy leitura_publica on execucoes_ingestao for select to anon, authenticated using (true);
    end if;
end $$;
