-- Frequência oficial no plenário, dia a dia, vinda do serviço SitCamaraWS da Câmara (ListarPresencasDia).
-- Diferente das presenças dos Dados Abertos, traz as ausências justificadas e o motivo
-- (licença para tratamento de saúde, missão autorizada, decisão da Mesa...).
-- Só aparecem os deputados em exercício no dia.
create table if not exists presenca_plenario_dia (
    ano            smallint not null,
    dia            date     not null,
    id_deputado    integer  not null,
    frequencia     text     not null check (frequencia in ('presenca', 'justificada', 'ausencia')),
    justificativa  text,
    primary key (dia, id_deputado)
);
create index if not exists presenca_plenario_dia_ano on presenca_plenario_dia (ano, id_deputado);
alter table presenca_plenario_dia enable row level security;

-- Os resumos ganham, por deputado: em quantos dias com votação estava no cargo e quantas
-- ausências foram justificadas. Nos anos sem a frequência oficial, no_cargo = dias_sessao e 0 justificadas.
alter table resumo_presenca add column if not exists dias_no_cargo integer;
alter table resumo_presenca add column if not exists dias_justificados integer not null default 0;
alter table resumo_presenca_mensal add column if not exists dias_no_cargo integer;
alter table resumo_presenca_mensal add column if not exists dias_justificados integer not null default 0;

-- Ausências justificadas por motivo, por deputado e ano.
create table if not exists resumo_ausencias_justificadas (
    id_deputado  integer  not null,
    ano          smallint not null,
    motivo       text     not null,
    dias         integer  not null,
    primary key (id_deputado, ano, motivo)
);
alter table resumo_ausencias_justificadas enable row level security;

do $$
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        create policy leitura_publica on resumo_ausencias_justificadas for select to anon, authenticated using (true);
        grant select on resumo_ausencias_justificadas to anon, authenticated;
    end if;
end $$;
