"""Perfil, trajetória, presença em plenário e proposições."""

import json
import os
from datetime import datetime
from pathlib import Path

import psycopg
import pytest

from politicagem_ingest import arquivos_anuais as a, banco, perfil

FIXTURES = Path(__file__).parent / "fixtures"
URL = os.environ.get("TEST_DATABASE_URL")


def _perfil():
    return json.loads((FIXTURES / "perfil_74371.json").read_text(encoding="utf-8"))


def _anuais():
    return json.loads((FIXTURES / "anuais_2026.json").read_text(encoding="utf-8"))


def test_redes_sociais_descarta_enderecos_quebrados_e_repetidos():
    assert perfil.limpar_redes(_perfil()["detalhe"]["redeSocial"]) == [
        "https://www.facebook.com/rubensotoni",
        "https://www.instagram.com/rubensotoni",
    ]


def test_perfil_usa_email_do_gabinete_e_nao_guarda_cpf():
    linha = perfil.linha_perfil(_perfil()["detalhe"])
    assert linha[0] == 74371
    assert linha[7] == "dep.rubensotoni@camara.leg.br"
    assert "00000000000" not in [str(v) for v in linha]


def test_historico_sem_repeticoes():
    linhas = perfil.linhas_historico(74371, _perfil()["historico"])
    assert len(linhas) == 2
    assert linhas[0][1] == datetime(2023, 2, 1, 12, 5)


def test_mandatos_externos_e_ocupacoes_vazias():
    p = _perfil()
    assert perfil.linhas_mandatos_externos(74371, p["mandatos"])[0][1:6] == (
        "Deputado(a) Estadual", "GO", None, 1992, 1994,
    )
    assert perfil.linhas_ocupacoes(74371, p["ocupacoes"]) == []


def test_autores_que_nao_sao_deputados_ficam_sem_id():
    linhas = list(a.linhas_autores(_anuais()["proposicoesAutores"], 2026))
    assert linhas[-1][2] is None and linhas[-1][4] == "Órgão"


def test_presencas_repetidas_contam_uma_vez():
    assert len(list(a.linhas_presencas(_anuais()["eventosPresencaDeputados"], 2026))) == 5


@pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
def test_contagens_no_banco():
    with psycopg.connect(URL) as con:
        with con.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        con.commit()
        banco.migrar(con)
        d = _anuais()
        for _ in range(2):  # recarregar o mesmo ano não duplica
            banco.substituir_ano(con, "eventos", 2026, a.COLUNAS_EVENTOS, a.linhas_eventos(d["eventos"], 2026), chave="id")
            banco.substituir_ano(con, "eventos_orgaos", 2026, a.COLUNAS_EVENTOS_ORGAOS, a.linhas_eventos_orgaos(d["eventosOrgaos"], 2026))
            banco.substituir_ano(con, "eventos_presencas", 2026, a.COLUNAS_PRESENCAS, a.linhas_presencas(d["eventosPresencaDeputados"], 2026))
            banco.substituir_ano(con, "proposicoes", 2026, a.COLUNAS_PROPOSICOES, a.linhas_proposicoes(d["proposicoes"], 2026), chave="id")
            banco.substituir_ano(con, "proposicoes_autores", 2026, a.COLUNAS_AUTORES, a.linhas_autores(d["proposicoesAutores"], 2026))
        banco.substituir_perfil(con, 74371, _perfil(), perfil)
        banco.substituir_perfil(con, 74371, _perfil(), perfil)
        con.commit()
        with con.cursor() as cur:
            # 2 dias com sessão deliberativa encerrada (a sessão "Convocada" de dezembro não conta).
            cur.execute("select id_deputado, dias_presente, dias_sessao from presenca_plenario_anual order by id_deputado")
            assert cur.fetchall() == [(74371, 2, 2), (204379, 1, 2)]
            cur.execute("select * from proposicoes_resumo_deputado order by id_deputado")
            # Última coluna: leis como autor principal. 204379 só assinou como coautor a que virou lei.
            assert cur.fetchall() == [(74371, 2, 2, 1, 0, 1, 1), (204379, 1, 0, 1, 0, 0, 0)]
            cur.execute("select count(*) from deputados_historico")
            assert cur.fetchone()[0] == 2
            cur.execute("select redes_sociais from deputados_perfil")
            assert len(cur.fetchone()[0]) == 2


def test_historico_de_mandatos_antigos_ganha_a_data_da_legislatura():
    # Como vem da API para Laura Carneiro: legislaturas antigas com data 01/02/2023.
    def h(data, leg, desc=""):
        return {"dataHora": data, "idLegislatura": leg, "descricaoStatus": desc}

    linhas = perfil.linhas_historico(74856, [
        h("2023-02-01T00:00", 57, "Posse"), h("2023-02-01T00:00", 56), h("2021-06-17T12:45", 56, "Posse de Suplente"),
        h("2003-02-01T00:00", 52), h("2023-02-01T00:00", 52), h("2023-02-01T00:00", 51), h("2023-02-01T00:00", 50),
    ])
    datas = sorted((l[1].year, l[2]) for l in linhas)
    assert datas == [(1995, 50), (1999, 51), (2003, 52), (2021, 56), (2023, 57)]
