-- Resumos prontos para o site: somas por deputado e ano, recalculadas ao fim de cada carga.
-- Assim o site lê poucas linhas em vez de somar milhões de recibos a cada visita.

-- Gastos da cota por deputado, ano e mês.
create table if not exists resumo_gastos_mensal (
    id_deputado integer  not null,
    ano         smallint not null,
    mes         smallint not null,
    total       numeric(14, 2) not null,
    primary key (id_deputado, ano, mes)
);

create index if not exists resumo_gastos_mensal_ano on resumo_gastos_mensal (ano);

-- Total de gastos da cota por deputado e ano.
create table if not exists resumo_gastos_anual (
    id_deputado integer  not null,
    ano         smallint not null,
    total       numeric(14, 2) not null,
    primary key (id_deputado, ano)
);
create index if not exists resumo_gastos_anual_ano on resumo_gastos_anual (ano);

-- Gastos da cota por deputado, ano e tipo de despesa.
create table if not exists resumo_gastos_categoria (
    id_deputado     integer  not null,
    ano             smallint not null,
    tipo_despesa    text     not null,
    total           numeric(14, 2) not null,
    primary key (id_deputado, ano, tipo_despesa)
);
create index if not exists resumo_gastos_categoria_ano on resumo_gastos_categoria (ano);

-- Presença em plenário por deputado e ano (cópia da view presenca_plenario_anual).
create table if not exists resumo_presenca (
    id_deputado     integer  not null,
    ano             smallint not null,
    dias_presente   integer  not null,
    dias_sessao     integer  not null,
    primary key (id_deputado, ano)
);

-- Propostas de lei por deputado (cópia da view proposicoes_resumo_deputado).
create table if not exists resumo_proposicoes (
    id_deputado         integer primary key,
    total               integer not null,
    como_primeiro_autor integer not null,
    viraram_lei         integer not null,
    arquivadas          integer not null,
    em_tramitacao       integer not null
);

-- Quem está em exercício hoje (último dia carregado), com perfil e foto.
create or replace view deputados_atuais as
select
    e.id_deputado as id,
    e.nome,
    d.nome_civil,
    d.sexo,
    d.data_nascimento,
    d.uf_nascimento,
    d.municipio_nascimento,
    d.url_foto,
    e.sigla_partido,
    e.sigla_uf,
    coalesce(p.email, e.email) as email,
    p.situacao,
    p.condicao_eleitoral,
    p.escolaridade,
    p.telefone_gabinete,
    p.sala_gabinete,
    p.predio_gabinete,
    p.url_website,
    coalesce(p.redes_sociais, '{}') as redes_sociais,
    e.data as data_referencia
from deputados_exercicio_diario e
left join deputados d on d.id = e.id_deputado
left join deputados_perfil p on p.id_deputado = e.id_deputado
where e.data = (select max(data) from deputados_exercicio_diario);

alter table resumo_gastos_mensal enable row level security;
alter table resumo_gastos_anual enable row level security;
alter table resumo_gastos_categoria enable row level security;
alter table resumo_presenca enable row level security;
alter table resumo_proposicoes enable row level security;

do $$
declare t text;
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        foreach t in array array['resumo_gastos_mensal', 'resumo_gastos_anual', 'resumo_gastos_categoria', 'resumo_presenca',
            'resumo_proposicoes']
        loop
            execute format('create policy leitura_publica on %I for select to anon, authenticated using (true)', t);
        end loop;
        alter view deputados_atuais set (security_invoker = true);
        grant select on deputados_atuais to anon, authenticated;
    end if;
end $$;
