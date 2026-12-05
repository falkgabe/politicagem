"""Testes com um Postgres de verdade. Rodam só se TEST_DATABASE_URL estiver definida
(no GitHub Actions, um Postgres temporário é criado para isso)."""

import json
import os
from datetime import date
from pathlib import Path

import psycopg
import pytest

from politicagem_ingest import banco, deputados, despesas

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture
def con():
    with psycopg.connect(URL) as c:
        with c.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        c.commit()
        yield c


def test_migracao_roda_uma_vez_so(con):
    # Todas as migrações da pasta, em ordem; assim o teste não quebra a cada migração nova.
    todas = sorted(p.name for p in (Path(__file__).parent.parent / "db" / "migrations").glob("*.sql"))
    assert todas[0] == "0001_inicial.sql"
    assert banco.migrar(con) == todas
    assert banco.migrar(con) == []


def test_recarregar_ano_nao_duplica(con):
    banco.migrar(con)
    conteudo = (FIXTURES / "despesas_amostra.csv").read_bytes()
    for _ in range(2):
        with banco.execucao(con, "despesas_2026") as info:
            info["linhas"] = banco.substituir_despesas_do_ano(
                con, 2026, despesas.linhas(conteudo, 2026), despesas.COLUNAS
            )
    with con.cursor() as cur:
        cur.execute("select count(*), sum(valor_liquido) from despesas where ano_arquivo = 2026")
        total, soma = cur.fetchone()
        cur.execute("select status, linhas from execucoes_ingestao order by id")
        execucoes = cur.fetchall()
    assert total == 8
    assert str(soma) == "4344.36"
    assert execucoes == [("ok", 8), ("ok", 8)]


def test_deputados_upsert_e_foto(con):
    banco.migrar(con)
    dados = json.loads((FIXTURES / "deputados_amostra.json").read_text(encoding="utf-8"))
    for _ in range(2):
        banco.gravar_deputados(con, deputados.linhas_cadastro(dados))
    pagina = json.loads((FIXTURES / "deputados_api_pagina.json").read_text(encoding="utf-8"))
    banco.gravar_exercicio(con, deputados.linhas_exercicio([pagina], date(2026, 11, 28)))
    con.commit()
    with con.cursor() as cur:
        cur.execute("select count(*) from deputados")
        assert cur.fetchone()[0] == 2
        cur.execute("select url_foto from deputados where id = 220593")
        assert cur.fetchone()[0].endswith("/bandep/220593.jpg")
        cur.execute("select sigla_partido from deputados_exercicio_diario where id_deputado = 204379")
        assert cur.fetchone()[0] == "MDB"


def test_erro_fica_registrado(con):
    banco.migrar(con)
    with pytest.raises(ValueError):
        with banco.execucao(con, "teste"):
            raise ValueError("falhou")
    with con.cursor() as cur:
        cur.execute("select status, detalhe from execucoes_ingestao")
        status, detalhe = cur.fetchone()
    assert status == "erro" and "falhou" in detalhe
