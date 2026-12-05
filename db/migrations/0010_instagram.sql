-- Robô do Instagram: a fila do sorteio, as imagens geradas e o token de acesso.

-- A fila: a cada rodada (ciclo), todos os deputados em exercício são sorteados em ordem aleatória.
-- Ninguém aparece duas vezes antes de todos aparecerem uma vez. A fila é pública: qualquer pessoa
-- pode conferir a ordem do sorteio e quem já foi publicado.
create table if not exists instagram_fila (
    ciclo          integer     not null,
    posicao        integer     not null,
    id_deputado    integer     not null,
    sigla_partido  text,
    sorteado_em    timestamptz not null default now(),
    situacao       text        not null default 'na_fila',  -- na_fila, publicado, pulado (saiu do mandato)
    publicado_em   timestamptz,
    id_publicacao  text,                                     -- id do post no Instagram
    primary key (ciclo, posicao)
);
create unique index if not exists instagram_fila_deputado on instagram_fila (ciclo, id_deputado);

-- As imagens de cada carrossel (JPEG). O Instagram baixa as imagens por um link público do site;
-- depois de publicado, o post fica guardado no próprio Instagram e apagamos as imagens daqui.
create table if not exists instagram_imagens (
    nome       text        primary key,  -- ex.: 220645-20261205-1.jpg
    dados      bytea       not null,
    criado_em  timestamptz not null default now()
);

-- O token de acesso do Instagram vale 60 dias; o robô renova sozinho e guarda o novo aqui.
-- Sem leitura pública: só o robô (dono do banco) lê.
create table if not exists instagram_credencial (
    id             smallint    primary key default 1 check (id = 1),
    token          text        not null,
    atualizado_em  timestamptz not null default now()
);

alter table instagram_fila enable row level security;
alter table instagram_imagens enable row level security;
alter table instagram_credencial enable row level security;

do $$
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        create policy leitura_publica on instagram_fila for select to anon, authenticated using (true);
        grant select on instagram_fila to anon, authenticated;
        create policy leitura_publica on instagram_imagens for select to anon, authenticated using (true);
        grant select on instagram_imagens to anon, authenticated;
        revoke all on instagram_credencial from anon, authenticated;
    end if;
end $$;
