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
        cur.execute("delete from despesas where ano_arquivo = %s", (ano_arquivo,))
        with cur.copy(f"copy despesas ({', '.join(colunas)}) from stdin") as copia:
            for linha in linhas:
                copia.write_row(linha)
                n += 1
    return n
