"""Resumos que o site lê: somas por deputado e a lista de quem está em exercício."""

import json
import os
from datetime import date
from pathlib import Path

import psycopg
import pytest

from politicagem_ingest import arquivos_anuais as a, banco, deputados, despesas, perfil

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
FIXTURES = Path(__file__).parent / "fixtures"


def _json(nome):
    return json.loads((FIXTURES / nome).read_text(encoding="utf-8"))


def test_resumos_e_deputados_atuais():
    with psycopg.connect(URL) as con:
        with con.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        con.commit()
        banco.migrar(con)
        banco.substituir_despesas_do_ano(
            con, 2026, despesas.linhas((FIXTURES / "despesas_amostra.csv").read_bytes(), 2026), despesas.COLUNAS
        )
        d = _json("anuais_2026.json")
        banco.substituir_ano(con, "eventos", 2026, a.COLUNAS_EVENTOS, a.linhas_eventos(d["eventos"], 2026), chave="id")
        banco.substituir_ano(con, "eventos_orgaos", 2026, a.COLUNAS_EVENTOS_ORGAOS, a.linhas_eventos_orgaos(d["eventosOrgaos"], 2026))
        banco.substituir_ano(con, "eventos_presencas", 2026, a.COLUNAS_PRESENCAS, a.linhas_presencas(d["eventosPresencaDeputados"], 2026))
        banco.substituir_ano(con, "proposicoes", 2026, a.COLUNAS_PROPOSICOES, a.linhas_proposicoes(d["proposicoes"], 2026), chave="id")
        banco.substituir_ano(con, "proposicoes_autores", 2026, a.COLUNAS_AUTORES, a.linhas_autores(d["proposicoesAutores"], 2026))
        banco.gravar_deputados(con, deputados.linhas_cadastro(_json("deputados_amostra.json")))
        banco.gravar_exercicio(con, deputados.linhas_exercicio([_json("deputados_api_pagina.json")], date(2026, 11, 27)))
        banco.gravar_exercicio(con, deputados.linhas_exercicio([_json("deputados_api_pagina.json")], date(2026, 11, 28)))
        banco.substituir_perfil(con, 74371, _json("perfil_74371.json"), perfil)

        for _ in range(2):  # recalcular não duplica
            contagens = banco.atualizar_resumos(con)
        con.commit()

        assert contagens["resumo_presenca"] == 2
        assert contagens["resumo_proposicoes"] == 2
        with con.cursor() as cur:
            cur.execute("select sum(total) from resumo_gastos_mensal")
            mensal = cur.fetchone()[0]
            cur.execute("select sum(total) from resumo_gastos_anual")
            assert cur.fetchone()[0] == mensal
            cur.execute("select sum(total) from resumo_gastos_categoria")
            assert cur.fetchone()[0] == mensal
            cur.execute(
                "select coalesce(sum(valor_liquido), 0) from despesas where id_deputado is not null"
            )
            assert cur.fetchone()[0] == mensal
            # A presença mês a mês soma o total do ano.
            cur.execute(
                "select r.id_deputado, r.dias_presente, sum(m.dias_presente) from resumo_presenca r "
                "join resumo_presenca_mensal m using (id_deputado, ano) group by r.id_deputado, r.dias_presente"
            )
            linhas = cur.fetchall()
            assert linhas and all(total == soma for _, total, soma in linhas)
            cur.execute("select (select sum(dias_sessao) from resumo_sessoes_mensal where ano = 2026), "
                        "(select max(dias_sessao) from resumo_presenca where ano = 2026)")
            meses, ano = cur.fetchone()
            assert meses == ano
            # Só o último dia carregado aparece, sem repetir deputados.
            cur.execute("select count(*), count(distinct id), min(data_referencia) from deputados_atuais")
            total, distintos, dia = cur.fetchone()
            assert total == distintos and total > 0 and dia == date(2026, 11, 28)
