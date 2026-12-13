"""Conexão com o banco (Supabase/Postgres), migrações e cargas."""

from __future__ import annotations

import os
import re
from contextlib import contextmanager
from pathlib import Path
from typing import Iterable, Iterator

import psycopg

PASTA_MIGRACOES = Path(__file__).resolve().parents[2] / "db" / "migrations"


def _senha(url: str) -> str | None:
    """Senha dentro de postgresql://usuario:SENHA@host..., sem depender de a URL ser válida."""
    m = re.match(r"^[a-z]+://[^:/@]*:(.*)@[^@]*$", url, re.S)
    return m.group(1) if m else None


def ocultar(texto: str, url: str | None = None) -> str:
    """Remove a senha do banco (inteira ou em pedaços) de qualquer mensagem de erro.

    Os logs do GitHub Actions de um repositório público são públicos, e a tabela
    execucoes_ingestao também: nenhuma mensagem pode carregar a senha.
    """
    url = url if url is not None else os.environ.get("SUPABASE_DB_URL", "")
    senha = _senha(url) if url else None
    if url:
        texto = texto.replace(url, "postgresql://***")
    if senha:
        for parte in {senha, *re.split(r"[%@:/?#&]", senha)}:
            if len(parte) >= 4:
                texto = texto.replace(parte, "***")
    return texto


def conectar() -> psycopg.Connection:
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        raise SystemExit(
            "Falta a variável SUPABASE_DB_URL (no GitHub: Settings → Secrets and variables → Actions)."
        )
    try:
        return psycopg.connect(url, autocommit=False)
    except (psycopg.ProgrammingError, ValueError):
        # Erro de leitura da URL: a mensagem do psycopg repete trechos dela. Não mostrar.
        raise SystemExit(
            "SUPABASE_DB_URL está mal formatada. Causa comum: a senha tem caracteres especiais"
            " (% @ : / ? # [ ] &). Troque a senha no Supabase por uma só com letras e números."
        ) from None
    except psycopg.Error as erro:
        raise SystemExit(f"Não consegui conectar ao banco: {ocultar(str(erro), url)}") from None


def migrar(con: psycopg.Connection) -> list[str]:
    """Aplica, em ordem, os arquivos de db/migrations que ainda não rodaram."""
    with con.cursor() as cur:
        cur.execute(
            "create table if not exists migracoes (nome text primary key,"
            " aplicada_em timestamptz not null default now())"
        )
        cur.execute("select nome from migracoes")
        feitas = {n for (n,) in cur.fetchall()}
        aplicadas = []
        for arquivo in sorted(PASTA_MIGRACOES.glob("*.sql")):
            if arquivo.name in feitas:
                continue
            cur.execute(arquivo.read_text(encoding="utf-8"))
            cur.execute("insert into migracoes (nome) values (%s)", (arquivo.name,))
            aplicadas.append(arquivo.name)
    con.commit()
    return aplicadas


@contextmanager
def execucao(con: psycopg.Connection, fonte: str) -> Iterator[dict]:
    """Registra início, fim, linhas e erro de uma carga em `execucoes_ingestao`."""
    with con.cursor() as cur:
        cur.execute("insert into execucoes_ingestao (fonte) values (%s) returning id", (fonte,))
        (id_execucao,) = cur.fetchone()
    con.commit()
    info = {"linhas": 0}
    try:
        yield info
    except Exception as erro:
        con.rollback()
        with con.cursor() as cur:
            cur.execute(
                "update execucoes_ingestao set status='erro', terminado_em=now(), detalhe=%s where id=%s",
                (ocultar(repr(erro))[:2000], id_execucao),
            )
        con.commit()
        raise
    with con.cursor() as cur:
        cur.execute(
            "update execucoes_ingestao set status='ok', terminado_em=now(), linhas=%s where id=%s",
            (info["linhas"], id_execucao),
        )
    con.commit()


def gravar_deputados(con: psycopg.Connection, linhas: Iterable[tuple]) -> int:
    linhas = list(linhas)
    with con.cursor() as cur:
        # executemany manda tudo em lote (pipeline): uma ida ao banco, não milhares.
        cur.executemany(
                """
                insert into deputados (id, nome, nome_civil, sexo, data_nascimento, data_falecimento,
                    uf_nascimento, municipio_nascimento, id_legislatura_inicial, id_legislatura_final)
                values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                on conflict (id) do update set
                    nome = excluded.nome, nome_civil = excluded.nome_civil, sexo = excluded.sexo,
                    data_nascimento = excluded.data_nascimento, data_falecimento = excluded.data_falecimento,
                    uf_nascimento = excluded.uf_nascimento, municipio_nascimento = excluded.municipio_nascimento,
                    id_legislatura_inicial = excluded.id_legislatura_inicial,
                    id_legislatura_final = excluded.id_legislatura_final,
                    atualizado_em = now()
                """,
                linhas,
            )
    return len(linhas)


def gravar_exercicio(con: psycopg.Connection, linhas: Iterable[tuple]) -> int:
    linhas = list(linhas)
    with con.cursor() as cur:
        cur.executemany(
                """
                insert into deputados_exercicio_diario
                    (data, id_deputado, nome, sigla_partido, sigla_uf, id_legislatura, email)
                values (%s, %s, %s, %s, %s, %s, %s)
                on conflict (data, id_deputado) do update set
                    nome = excluded.nome, sigla_partido = excluded.sigla_partido,
                    sigla_uf = excluded.sigla_uf, id_legislatura = excluded.id_legislatura,
                    email = excluded.email
                """,
                linhas,
            )
    return len(linhas)


def substituir_despesas_do_ano(
    con: psycopg.Connection, ano_arquivo: int, linhas: Iterable[tuple], colunas: tuple[str, ...]
) -> int:
    """Apaga o ano e grava de novo, na mesma transação (quem lê nunca vê o ano vazio)."""
    n = 0
    with con.cursor() as cur:
        # Um ano inteiro tem até 400 mil linhas: mais do que o limite padrão de tempo por comando
        # do Supabase. Vale só para esta transação.
        cur.execute("set local statement_timeout = '30min'")
        cur.execute("delete from despesas where ano_arquivo = %s", (ano_arquivo,))
        with cur.copy(f"copy despesas ({', '.join(colunas)}) from stdin") as copia:
            for linha in linhas:
                copia.write_row(linha)
                n += 1
    return n


def substituir_ano(
    con: psycopg.Connection,
    tabela: str,
    ano_arquivo: int,
    colunas: tuple[str, ...],
    linhas: Iterable[tuple],
    chave: str | None = None,
) -> int:
    """Recarrega o ano inteiro de uma tabela, numa só transação.

    Com `chave`, também apaga linhas de outros anos que reaparecem no arquivo deste ano
    (por exemplo, um evento remarcado de um ano para outro).
    """
    lista = ", ".join(colunas)
    n = 0
    with con.cursor() as cur:
        cur.execute("drop table if exists _carga")
        cur.execute(f"create temp table _carga (like {tabela} including defaults) on commit drop")
        with cur.copy(f"copy _carga ({lista}) from stdin") as copia:
            for linha in linhas:
                copia.write_row(linha)
                n += 1
        cur.execute(f"delete from {tabela} where ano_arquivo = %s", (ano_arquivo,))
        if chave:
            cur.execute(f"delete from {tabela} where {chave} in (select {chave} from _carga)")
        cur.execute(f"insert into {tabela} ({lista}) select {lista} from _carga")
    return n


def substituir_perfil(con: psycopg.Connection, id_deputado: int, partes: dict, perfil_mod) -> None:
    """Regrava o perfil, a trajetória, os mandatos, as profissões e as ocupações de um deputado."""
    linha = perfil_mod.linha_perfil(partes["detalhe"])
    with con.cursor() as cur:
        cur.execute(
            """
            insert into deputados_perfil (id_deputado, nome_eleitoral, sigla_partido, sigla_uf, situacao,
                condicao_eleitoral, escolaridade, email, telefone_gabinete, sala_gabinete, predio_gabinete,
                url_website, redes_sociais)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            on conflict (id_deputado) do update set
                nome_eleitoral = excluded.nome_eleitoral, sigla_partido = excluded.sigla_partido,
                sigla_uf = excluded.sigla_uf, situacao = excluded.situacao,
                condicao_eleitoral = excluded.condicao_eleitoral, escolaridade = excluded.escolaridade,
                email = excluded.email, telefone_gabinete = excluded.telefone_gabinete,
                sala_gabinete = excluded.sala_gabinete, predio_gabinete = excluded.predio_gabinete,
                url_website = excluded.url_website, redes_sociais = excluded.redes_sociais,
                atualizado_em = now()
            """,
            linha,
        )
        for tabela, linhas, n_colunas in (
            ("deputados_historico", perfil_mod.linhas_historico(id_deputado, partes["historico"]), 8),
            ("deputados_mandatos_externos", perfil_mod.linhas_mandatos_externos(id_deputado, partes["mandatos"]), 7),
            ("deputados_profissoes", perfil_mod.linhas_profissoes(id_deputado, partes["profissoes"]), 2),
            ("deputados_ocupacoes", perfil_mod.linhas_ocupacoes(id_deputado, partes["ocupacoes"]), 5),
        ):
            cur.execute(f"delete from {tabela} where id_deputado = %s", (id_deputado,))
            if linhas:
                marcadores = ", ".join(["%s"] * n_colunas)
                cur.executemany(f"insert into {tabela} values ({marcadores})", linhas)


def substituir_patrimonio(con: psycopg.Connection, ano: int, ligadas: dict, bens_por_sq: dict) -> int:
    """Regrava as candidaturas e os bens de uma eleição. `ligadas`: {(id_deputado, ano): Candidatura}."""
    linhas_cand, linhas_bens = [], []
    for (id_deputado, ano_c), c in ligadas.items():
        if ano_c != ano:
            continue
        itens = bens_por_sq.get(c.sq_candidato, [])
        linhas_cand.append((id_deputado, ano, c.sq_candidato, c.sigla_uf, c.cargo, c.sigla_partido, c.situacao,
                            sum((v for _, _, v in itens), 0), len(itens)))
        linhas_bens.extend((id_deputado, ano, ordem, tipo, valor) for ordem, tipo, valor in itens)
    with con.cursor() as cur:
        cur.execute("delete from patrimonio_bens where ano_eleicao = %s", (ano,))
        cur.execute("delete from patrimonio_candidaturas where ano_eleicao = %s", (ano,))
        if linhas_cand:
            cur.executemany("insert into patrimonio_candidaturas values (%s, %s, %s, %s, %s, %s, %s, %s, %s)", linhas_cand)
        if linhas_bens:
            cur.executemany("insert into patrimonio_bens values (%s, %s, %s, %s, %s)", linhas_bens)
    return len(linhas_cand)


def substituir_frequencia(con: psycopg.Connection, dias: list, linhas: list[tuple]) -> int:
    """Regrava a frequência oficial dos dias consultados (presença, ausência justificada e motivo, ausência)."""
    with con.cursor() as cur:
        if dias:
            cur.execute("delete from presenca_plenario_dia where dia = any(%s)", (list(dias),))
        if linhas:
            cur.executemany(
                "insert into presenca_plenario_dia (ano, dia, id_deputado, frequencia, justificativa)"
                " values (%s, %s, %s, %s, %s)",
                linhas,
            )
    return len(linhas)


RESUMOS = (
    (
        "resumo_gastos_mensal",
        """
        insert into resumo_gastos_mensal (id_deputado, ano, mes, total)
        select id_deputado, ano, mes, sum(valor_liquido)
        from despesas
        where id_deputado is not null and ano is not null and mes is not null
        group by id_deputado, ano, mes
        """,
    ),
    (
        "resumo_gastos_anual",
        """
        insert into resumo_gastos_anual (id_deputado, ano, total)
        select id_deputado, ano, sum(total) from resumo_gastos_mensal group by id_deputado, ano
        """,
    ),
    (
        "resumo_gastos_categoria",
        """
        insert into resumo_gastos_categoria (id_deputado, ano, tipo_despesa, total)
        select id_deputado, ano, coalesce(tipo_despesa, 'Não informado'), sum(valor_liquido)
        from despesas
        where id_deputado is not null and ano is not null
        group by id_deputado, ano, coalesce(tipo_despesa, 'Não informado')
        """,
    ),
    (
        "resumo_presenca",
        """
        insert into resumo_presenca (id_deputado, ano, dias_presente, dias_sessao, dias_no_cargo, dias_justificados)
        -- Anos com a frequência oficial: cada deputado conta só os dias em que estava no cargo,
        -- e as ausências justificadas ficam separadas.
        select f.id_deputado, f.ano,
            count(*) filter (where f.frequencia = 'presenca'),
            d.dias,
            count(*),
            count(*) filter (where f.frequencia = 'justificada')
        from presenca_plenario_dia f
        join (select ano, count(distinct dia)::int as dias from presenca_plenario_dia group by ano) d on d.ano = f.ano
        group by f.id_deputado, f.ano, d.dias
        union all
        -- Anos sem ela: as presenças dos Dados Abertos, como antes.
        select id_deputado, ano, dias_presente, dias_sessao, dias_sessao, 0 from presenca_plenario_anual
        where ano not in (select distinct ano from presenca_plenario_dia)
        """,
    ),
    (
        "resumo_sessoes_mensal",
        """
        insert into resumo_sessoes_mensal (ano, mes, dias_sessao)
        select ano, extract(month from dia)::smallint, count(distinct dia)
        from presenca_plenario_dia
        group by ano, extract(month from dia)
        union all
        select ano, extract(month from dia)::smallint, count(*)
        from sessoes_plenario_dias
        where ano not in (select distinct ano from presenca_plenario_dia)
        group by ano, extract(month from dia)
        """,
    ),
    (
        "resumo_presenca_mensal",
        """
        insert into resumo_presenca_mensal (id_deputado, ano, mes, dias_presente, dias_no_cargo, dias_justificados)
        select id_deputado, ano, extract(month from dia)::smallint,
            count(*) filter (where frequencia = 'presenca'),
            count(*),
            count(*) filter (where frequencia = 'justificada')
        from presenca_plenario_dia
        group by id_deputado, ano, extract(month from dia)
        union all
        select id_deputado, ano, mes, count(*), null, 0
        from (
            select distinct p.id_deputado, e.ano_arquivo as ano,
                extract(month from e.data_hora_inicio)::smallint as mes, e.data_hora_inicio::date as dia
            from eventos_presencas p
            join eventos e on e.id = p.id_evento
            join eventos_orgaos o on o.id_evento = e.id and o.sigla_orgao = 'PLEN'
            where e.tipo = 'Sessão Deliberativa'
              and e.situacao like 'Encerrada%'
              and e.ano_arquivo not in (select distinct ano from presenca_plenario_dia)
        ) presencas
        group by id_deputado, ano, mes
        """,
    ),
    (
        "resumo_ausencias_justificadas",
        """
        insert into resumo_ausencias_justificadas (id_deputado, ano, motivo, dias)
        select id_deputado, ano, coalesce(nullif(justificativa, ''), 'Sem motivo informado'), count(*)
        from presenca_plenario_dia
        where frequencia = 'justificada'
        group by id_deputado, ano, coalesce(nullif(justificativa, ''), 'Sem motivo informado')
        """,
    ),
    (
        "resumo_proposicoes",
        """
        insert into resumo_proposicoes (id_deputado, total, como_primeiro_autor, viraram_lei, arquivadas,
            em_tramitacao, leis_como_primeiro_autor)
        select id_deputado, total, como_primeiro_autor, viraram_lei, arquivadas, em_tramitacao, leis_como_primeiro_autor
        from proposicoes_resumo_deputado
        """,
    ),
    (
        "resumo_votos_partido",
        """
        insert into resumo_votos_partido (id_votacao, sigla_partido, sim, nao)
        select id_votacao, sigla_partido, count(*) filter (where voto = 'Sim'), count(*) filter (where voto = 'Não')
        from votacoes_votos
        where sigla_partido is not null
        group by id_votacao, sigla_partido
        """,
    ),
    (
        # "Votou com o partido": o voto (Sim ou Não) foi o mesmo da maioria dos OUTROS deputados do
        # partido na votação. Só conta quando há pelo menos 2 colegas votando Sim ou Não e sem empate.
        # "Votou com o governo": o voto foi igual à orientação do líder do governo (quando Sim ou Não).
        "resumo_votacoes",
        """
        insert into resumo_votacoes (id_deputado, ano, votacoes_no_ano, votou, com_partido, comparaveis_partido,
            com_governo, comparaveis_governo)
        with nominais as (
            select ano_arquivo as ano, count(distinct id_votacao) as total from votacoes_votos group by ano_arquivo
        ),
        votos as (
            select v.id_deputado, v.ano_arquivo as ano, v.voto,
                p.sim - (v.voto = 'Sim')::int as outros_sim,
                p.nao - (v.voto = 'Não')::int as outros_nao,
                og.orientacao as governo
            from votacoes_votos v
            left join resumo_votos_partido p on p.id_votacao = v.id_votacao and p.sigla_partido = v.sigla_partido
            left join votacoes_orientacoes og on og.id_votacao = v.id_votacao and og.sigla_bancada = 'Governo'
            where v.voto <> 'Artigo 17'
        ),
        marcados as (
            select *,
                voto in ('Sim', 'Não') and outros_sim + outros_nao >= 2 and outros_sim <> outros_nao as cmp_partido,
                case when outros_sim > outros_nao then 'Sim' else 'Não' end as maioria,
                voto in ('Sim', 'Não') and governo in ('Sim', 'Não') as cmp_governo
            from votos
        )
        select m.id_deputado, m.ano, n.total, count(*),
            count(*) filter (where cmp_partido and voto = maioria),
            count(*) filter (where cmp_partido),
            count(*) filter (where cmp_governo and voto = governo),
            count(*) filter (where cmp_governo)
        from marcados m
        join nominais n on n.ano = m.ano
        group by m.id_deputado, m.ano, n.total
        """,
    ),
)


def atualizar_resumos(con: psycopg.Connection) -> dict[str, int]:
    """Recalcula as tabelas de resumo que o site lê. Tudo numa transação: o site nunca vê tabela vazia."""
    contagens = {}
    with con.cursor() as cur:
        # Com o banco maior (votos, despesas recarregadas), o recálculo passa do limite padrão de
        # tempo por comando do Supabase. Vale só para esta transação.
        cur.execute("set local statement_timeout = '30min'")
        # Estatísticas atualizadas depois das recargas, para o banco escolher bons planos de consulta.
        cur.execute("analyze despesas")
        for tabela, consulta in RESUMOS:
            cur.execute(f"delete from {tabela}")
            cur.execute(consulta)
            contagens[tabela] = cur.rowcount
    return contagens
