-- Bens declarados ao TSE pelos deputados quando foram candidatos, eleição por eleição.
-- Não guardamos CPF (nem embaralhado) nem a descrição de cada bem: só o tipo e o valor.

-- Em qual candidatura de cada eleição geral o deputado foi encontrado, e o total declarado.
create table if not exists patrimonio_candidaturas (
    id_deputado     integer  not null,
    ano_eleicao     smallint not null,
    sq_candidato    bigint   not null,
    sigla_uf        text,
    cargo           text,
    sigla_partido   text,
    situacao        text,
    total_bens      numeric(16, 2) not null,
    quantidade_bens integer  not null,
    primary key (id_deputado, ano_eleicao)
);

-- Cada bem declarado, só com o tipo (imóvel, veículo, aplicação...) e o valor.
create table if not exists patrimonio_bens (
    id_deputado integer  not null,
    ano_eleicao smallint not null,
    ordem       integer  not null,
    tipo_bem    text,
    valor       numeric(16, 2) not null,
    primary key (id_deputado, ano_eleicao, ordem)
);

alter table patrimonio_candidaturas enable row level security;
alter table patrimonio_bens enable row level security;

do $$
declare t text;
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        foreach t in array array['patrimonio_candidaturas', 'patrimonio_bens']
        loop
            execute format('create policy leitura_publica on %I for select to anon, authenticated using (true)', t);
            execute format('grant select on %I to anon, authenticated', t);
        end loop;
    end if;
end $$;
