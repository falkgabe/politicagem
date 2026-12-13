-- Leis aprovadas em que o deputado é o primeiro a assinar (autor principal), não só coautor.
-- A coluna nova vai no fim da view para o "create or replace" funcionar.
create or replace view proposicoes_resumo_deputado as
select
    a.id_deputado,
    count(distinct p.id)::int as total,
    count(distinct p.id) filter (where a.ordem_assinatura = 1)::int as como_primeiro_autor,
    count(distinct p.id) filter (where p.situacao = 'Transformado em Norma Jurídica')::int as viraram_lei,
    count(distinct p.id) filter (where p.situacao in ('Arquivada', 'Retirado pelo(a) Autor(a)', 'Perdeu a Eficácia', 'Prejudicialidade'))::int as arquivadas,
    count(distinct p.id) filter (where p.situacao not in ('Transformado em Norma Jurídica', 'Arquivada', 'Retirado pelo(a) Autor(a)', 'Perdeu a Eficácia', 'Prejudicialidade'))::int as em_tramitacao,
    count(distinct p.id) filter (where p.situacao = 'Transformado em Norma Jurídica' and a.ordem_assinatura = 1)::int as leis_como_primeiro_autor
from proposicoes_autores a
join proposicoes p on p.id = a.id_proposicao
where a.id_deputado is not null
  and p.sigla_tipo in ('PL', 'PLP', 'PEC', 'PDL')
group by a.id_deputado;

alter table resumo_proposicoes add column if not exists leis_como_primeiro_autor integer not null default 0;

do $$
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        alter view proposicoes_resumo_deputado set (security_invoker = true);
    end if;
end $$;
