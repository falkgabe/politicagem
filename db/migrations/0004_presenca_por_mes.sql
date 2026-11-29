-- Presença em plenário mês a mês, para o site mostrar o ano até agora (e não só o total).

-- Dias com sessão deliberativa no plenário, por ano e mês (iguais para todos os deputados).
create table if not exists resumo_sessoes_mensal (
    ano         smallint not null,
    mes         smallint not null,
    dias_sessao integer  not null,
    primary key (ano, mes)
);

-- Dias em que cada deputado registrou presença nessas sessões, por ano e mês.
create table if not exists resumo_presenca_mensal (
    id_deputado   integer  not null,
    ano           smallint not null,
    mes           smallint not null,
    dias_presente integer  not null,
    primary key (id_deputado, ano, mes)
);
create index if not exists resumo_presenca_mensal_ano on resumo_presenca_mensal (ano);

alter table resumo_sessoes_mensal enable row level security;
alter table resumo_presenca_mensal enable row level security;

do $$
declare t text;
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        foreach t in array array['resumo_sessoes_mensal', 'resumo_presenca_mensal']
        loop
            execute format('create policy leitura_publica on %I for select to anon, authenticated using (true)', t);
        end loop;
    end if;
end $$;
