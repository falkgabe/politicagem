-- Perfil detalhado, trajetória, presença em plenário e proposições.

-- Perfil atual de cada deputado em exercício (API /deputados/{id}).
create table if not exists deputados_perfil (
    id_deputado         integer primary key,
    nome_eleitoral      text,
    sigla_partido       text,
    sigla_uf            text,
    situacao            text,            -- Exercício, Licença, ...
    condicao_eleitoral  text,            -- Titular, Suplente
    escolaridade        text,
    email               text,
    telefone_gabinete   text,
    sala_gabinete       text,
    predio_gabinete     text,
    url_website         text,
    redes_sociais       text[] not null default '{}',
    atualizado_em       timestamptz not null default now()
);

-- Trajetória na Câmara: posses, afastamentos, retornos, trocas de partido.
create table if not exists deputados_historico (
    id_deputado         integer not null,
    data_hora           timestamp not null,
    id_legislatura      integer,
    sigla_partido       text,
    sigla_uf            text,
    situacao            text,
    condicao_eleitoral  text,
    descricao           text,
    primary key (id_deputado, data_hora, descricao)
);

-- Outros cargos eletivos (vereador, prefeito, deputado estadual...).
create table if not exists deputados_mandatos_externos (
    id_deputado     integer not null,
    cargo           text not null,
    sigla_uf        text,
    municipio       text,
    ano_inicio      smallint,
    ano_fim         smallint,
    sigla_partido   text
);
create index if not exists mandatos_externos_deputado on deputados_mandatos_externos (id_deputado);

-- Profissões e ocupações declaradas.
create table if not exists deputados_profissoes (
    id_deputado integer not null,
    titulo      text not null,
    primary key (id_deputado, titulo)
);
create table if not exists deputados_ocupacoes (
    id_deputado     integer not null,
    titulo          text,
    entidade        text,
    ano_inicio      smallint,
    ano_fim         smallint
);
create index if not exists ocupacoes_deputado on deputados_ocupacoes (id_deputado);

-- Eventos (sessões, reuniões, audiências) e quem registrou presença.
create table if not exists eventos (
    id                  integer primary key,
    ano_arquivo         smallint not null,
    data_hora_inicio    timestamp,
    data_hora_fim       timestamp,
    situacao            text,
    tipo                text,
    local               text
);
create index if not exists eventos_ano on eventos (ano_arquivo);
create index if not exists eventos_tipo_data on eventos (tipo, data_hora_inicio);

create table if not exists eventos_orgaos (
    id_evento   integer not null,
    ano_arquivo smallint not null,
    id_orgao    integer not null,
    sigla_orgao text,
    primary key (id_evento, id_orgao)
);
create index if not exists eventos_orgaos_ano on eventos_orgaos (ano_arquivo);

create table if not exists eventos_presencas (
    id_evento   integer not null,
    ano_arquivo smallint not null,
    id_deputado integer not null,
    primary key (id_evento, id_deputado)
);
create index if not exists eventos_presencas_deputado on eventos_presencas (id_deputado);
create index if not exists eventos_presencas_ano on eventos_presencas (ano_arquivo);

-- Dias com sessão deliberativa do Plenário já encerrada, por ano.
create or replace view sessoes_plenario_dias as
select distinct
    e.ano_arquivo as ano,
    e.data_hora_inicio::date as dia
from eventos e
join eventos_orgaos o on o.id_evento = e.id and o.sigla_orgao = 'PLEN'
where e.tipo = 'Sessão Deliberativa'
  and e.situacao like 'Encerrada%';

-- Presença por deputado e ano: dias com sessão deliberativa em que registrou presença.
-- Mostrado como contagem ("presente em X dos Y dias de sessão"), não como porcentagem.
create or replace view presenca_plenario_anual as
with presencas as (
    select distinct p.id_deputado, e.ano_arquivo as ano, e.data_hora_inicio::date as dia
    from eventos_presencas p
    join eventos e on e.id = p.id_evento
    join eventos_orgaos o on o.id_evento = e.id and o.sigla_orgao = 'PLEN'
    where e.tipo = 'Sessão Deliberativa'
      and e.situacao like 'Encerrada%'
)
select
    pr.id_deputado,
    pr.ano,
    count(*)::int as dias_presente,
    (select count(*) from sessoes_plenario_dias s where s.ano = pr.ano)::int as dias_sessao
from presencas pr
group by pr.id_deputado, pr.ano;

-- Proposições (por ano de apresentação) e seus autores.
create table if not exists proposicoes (
    id                  integer primary key,
    ano_arquivo         smallint not null,
    sigla_tipo          text,
    descricao_tipo      text,
    numero              integer,
    ano                 smallint,
    ementa              text,
    data_apresentacao   timestamp,
    situacao            text,
    id_situacao         integer,
    data_ultimo_status  timestamp,
    url_inteiro_teor    text
);
create index if not exists proposicoes_ano on proposicoes (ano_arquivo);

create table if not exists proposicoes_autores (
    id_proposicao       integer not null,
    ano_arquivo         smallint not null,
    id_deputado         integer,           -- nulo quando o autor não é deputado
    nome_autor          text,
    tipo_autor          text,
    ordem_assinatura    smallint,
    proponente          boolean
);
create index if not exists proposicoes_autores_deputado on proposicoes_autores (id_deputado);
create index if not exists proposicoes_autores_ano on proposicoes_autores (ano_arquivo);

-- Resumo numérico por deputado das propostas de lei de que é autor ou coautor
-- (PL, PLP, PEC e PDL; requerimentos, pareceres e emendas não entram).
create or replace view proposicoes_resumo_deputado as
select
    a.id_deputado,
    count(distinct p.id)::int as total,
    count(distinct p.id) filter (where a.ordem_assinatura = 1)::int as como_primeiro_autor,
    count(distinct p.id) filter (where p.situacao = 'Transformado em Norma Jurídica')::int as viraram_lei,
    count(distinct p.id) filter (where p.situacao in ('Arquivada', 'Retirado pelo(a) Autor(a)', 'Perdeu a Eficácia', 'Prejudicialidade'))::int as arquivadas,
    count(distinct p.id) filter (where p.situacao not in ('Transformado em Norma Jurídica', 'Arquivada', 'Retirado pelo(a) Autor(a)', 'Perdeu a Eficácia', 'Prejudicialidade'))::int as em_tramitacao
from proposicoes_autores a
join proposicoes p on p.id = a.id_proposicao
where a.id_deputado is not null
  and p.sigla_tipo in ('PL', 'PLP', 'PEC', 'PDL')
group by a.id_deputado;

-- Leitura pública pelo site.
alter table deputados_perfil enable row level security;
alter table deputados_historico enable row level security;
alter table deputados_mandatos_externos enable row level security;
alter table deputados_profissoes enable row level security;
alter table deputados_ocupacoes enable row level security;
alter table eventos enable row level security;
alter table eventos_orgaos enable row level security;
alter table eventos_presencas enable row level security;
alter table proposicoes enable row level security;
alter table proposicoes_autores enable row level security;

do $$
declare t text;
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        foreach t in array array['deputados_perfil', 'deputados_historico', 'deputados_mandatos_externos',
            'deputados_profissoes', 'deputados_ocupacoes', 'eventos', 'eventos_orgaos', 'eventos_presencas',
            'proposicoes', 'proposicoes_autores']
        loop
            execute format('create policy leitura_publica on %I for select to anon, authenticated using (true)', t);
        end loop;
        -- As views rodam com as permissões de quem consulta (security_invoker), respeitando as regras acima.
        alter view sessoes_plenario_dias set (security_invoker = true);
        alter view presenca_plenario_anual set (security_invoker = true);
        alter view proposicoes_resumo_deputado set (security_invoker = true);
        grant select on sessoes_plenario_dias, presenca_plenario_anual, proposicoes_resumo_deputado to anon, authenticated;
    end if;
end $$;
