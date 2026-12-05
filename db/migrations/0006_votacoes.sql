-- Votações nominais do plenário: como cada deputado votou e como o governo orientou.
-- Só guardamos o plenário (as comissões ficam de fora) para o banco não crescer demais.

-- Cada votação do plenário, com a proposição votada quando houver.
create table if not exists votacoes (
    id                 text     primary key,
    ano_arquivo        smallint not null,
    data               date,
    data_hora_registro timestamp,
    aprovacao          smallint,
    votos_sim          integer,
    votos_nao          integer,
    votos_outros       integer,
    descricao          text,
    id_proposicao      integer,
    titulo_proposicao  text,
    ementa_proposicao  text
);
create index if not exists votacoes_ano on votacoes (ano_arquivo);

-- O voto de cada deputado em cada votação nominal, com o partido que ele tinha no dia.
create table if not exists votacoes_votos (
    id_votacao    text     not null,
    ano_arquivo   smallint not null,
    id_deputado   integer  not null,
    sigla_partido text,
    voto          text     not null,
    primary key (id_votacao, id_deputado)
);
create index if not exists votacoes_votos_deputado on votacoes_votos (id_deputado);
create index if not exists votacoes_votos_ano on votacoes_votos (ano_arquivo);

-- Como cada bancada (partido, federação, bloco, governo, oposição...) orientou o voto.
create table if not exists votacoes_orientacoes (
    id_votacao    text     not null,
    ano_arquivo   smallint not null,
    sigla_bancada text     not null,
    orientacao    text,
    primary key (id_votacao, sigla_bancada)
);
create index if not exists votacoes_orientacoes_ano on votacoes_orientacoes (ano_arquivo);

-- Quantos "Sim" e "Não" cada partido deu em cada votação (base para "votou com o partido").
create table if not exists resumo_votos_partido (
    id_votacao    text not null,
    sigla_partido text not null,
    sim           integer not null,
    nao           integer not null,
    primary key (id_votacao, sigla_partido)
);

-- Por deputado e ano: participação e alinhamento com o partido e com o governo.
create table if not exists resumo_votacoes (
    id_deputado       integer  not null,
    ano               smallint not null,
    votacoes_no_ano   integer  not null,
    votou             integer  not null,
    com_partido       integer  not null,
    comparaveis_partido integer not null,
    com_governo       integer  not null,
    comparaveis_governo integer not null,
    primary key (id_deputado, ano)
);
create index if not exists resumo_votacoes_ano on resumo_votacoes (ano);

-- Cada voto do deputado com o contexto: o que foi votado, o resultado, a orientação do governo
-- e para que lado foram os outros deputados do mesmo partido.
create or replace view votos_detalhe as
select
    v.id_deputado,
    v.id_votacao,
    v.ano_arquivo as ano,
    vt.data,
    vt.data_hora_registro,
    v.voto,
    v.sigla_partido,
    vt.aprovacao,
    vt.votos_sim,
    vt.votos_nao,
    vt.descricao,
    vt.id_proposicao,
    vt.titulo_proposicao,
    vt.ementa_proposicao,
    og.orientacao as orientacao_governo,
    case
        when p.sim - (v.voto = 'Sim')::int > p.nao - (v.voto = 'Não')::int then 'Sim'
        when p.nao - (v.voto = 'Não')::int > p.sim - (v.voto = 'Sim')::int then 'Não'
    end as maioria_partido
from votacoes_votos v
join votacoes vt on vt.id = v.id_votacao
left join votacoes_orientacoes og on og.id_votacao = v.id_votacao and og.sigla_bancada = 'Governo'
left join resumo_votos_partido p on p.id_votacao = v.id_votacao and p.sigla_partido = v.sigla_partido;

alter table votacoes enable row level security;
alter table votacoes_votos enable row level security;
alter table votacoes_orientacoes enable row level security;
alter table resumo_votos_partido enable row level security;
alter table resumo_votacoes enable row level security;

do $$
declare t text;
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        foreach t in array array['votacoes', 'votacoes_votos', 'votacoes_orientacoes', 'resumo_votos_partido', 'resumo_votacoes']
        loop
            execute format('create policy leitura_publica on %I for select to anon, authenticated using (true)', t);
            execute format('grant select on %I to anon, authenticated', t);
        end loop;
        alter view votos_detalhe set (security_invoker = true);
        grant select on votos_detalhe to anon, authenticated;
    end if;
end $$;
