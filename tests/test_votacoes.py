"""Votações do plenário: leitura dos arquivos e cálculo de alinhamento com partido e governo."""

import os

import psycopg
import pytest

from politicagem_ingest import arquivos_anuais as a, banco

VOTACOES = [
    {"id": "1-1", "data": "2025-03-10", "dataHoraRegistro": "2025-03-10T18:00:00", "siglaOrgao": "PLEN",
     "aprovacao": 1, "votosSim": 3, "votosNao": 1, "votosOutros": 0, "descricao": "Aprovado o projeto."},
    {"id": "1-2", "data": "2025-03-11", "dataHoraRegistro": "2025-03-11T18:00:00", "siglaOrgao": "PLEN",
     "aprovacao": 0, "votosSim": 1, "votosNao": 3, "votosOutros": 0, "descricao": "Rejeitada a emenda."},
    {"id": "9-9", "data": "2025-03-11", "siglaOrgao": "CCJC", "descricao": "Comissão: fica de fora."},
]
PROPOSICOES = [{"idVotacao": "1-1", "proposicao_": {"id": 77, "titulo": "PL 1/2025", "ementa": "Cria algo."}}]


def _voto(vid, dep, partido, voto):
    return {"idVotacao": vid, "voto": voto, "deputado_": {"id": str(dep), "siglaPartido": partido}}


VOTOS = [
    # Votação 1-1: partido A (1, 2, 3) vota Sim, exceto o 3; partido B (4) vota Não.
    _voto("1-1", 1, "A", "Sim"), _voto("1-1", 2, "A", "Sim"), _voto("1-1", 3, "A", "Não"), _voto("1-1", 4, "B", "Sim"),
    # Votação 1-2: todos do A votam Não; o 4 se abstém. O 5 é o presidente (Artigo 17).
    _voto("1-2", 1, "A", "Não"), _voto("1-2", 2, "A", "Não"), _voto("1-2", 3, "A", "Não"), _voto("1-2", 4, "B", "Abstenção"),
    _voto("1-2", 5, "C", "Artigo 17"),
    _voto("9-9", 1, "A", "Sim"),  # comissão: ignorado
]
ORIENTACOES = [
    {"idVotacao": "1-1", "siglaBancada": "Governo", "orientacao": "Sim"},
    {"idVotacao": "1-1", "siglaBancada": "Governo", "orientacao": "Sim"},  # repetida
    {"idVotacao": "1-2", "siglaBancada": "Governo", "orientacao": "Sim"},
    {"idVotacao": "1-2", "siglaBancada": "Fdr A-B", "orientacao": ""},
    {"idVotacao": "9-9", "siglaBancada": "Governo", "orientacao": "Não"},
]


def test_so_plenario_e_sem_repetidos():
    plen = a.ids_votacoes_plenario(VOTACOES)
    assert plen == {"1-1", "1-2"}
    vs = list(a.linhas_votacoes(VOTACOES, PROPOSICOES, 2025))
    assert [v[0] for v in vs] == ["1-1", "1-2"]
    assert vs[0][9:] == (77, "PL 1/2025", "Cria algo.")
    assert len(list(a.linhas_votos(VOTOS, plen, 2025))) == 9
    orient = list(a.linhas_orientacoes(ORIENTACOES, plen, 2025))
    assert len(orient) == 3 and ("1-2", 2025, "Fdr A-B", None) in orient


URL = os.environ.get("TEST_DATABASE_URL")


@pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
def test_alinhamento_com_partido_e_governo():
    plen = a.ids_votacoes_plenario(VOTACOES)
    with psycopg.connect(URL) as con:
        with con.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        con.commit()
        banco.migrar(con)
        banco.substituir_ano(con, "votacoes", 2025, a.COLUNAS_VOTACOES, a.linhas_votacoes(VOTACOES, PROPOSICOES, 2025), chave="id")
        banco.substituir_ano(con, "votacoes_votos", 2025, a.COLUNAS_VOTOS, a.linhas_votos(VOTOS, plen, 2025))
        banco.substituir_ano(con, "votacoes_orientacoes", 2025, a.COLUNAS_ORIENTACOES, a.linhas_orientacoes(ORIENTACOES, plen, 2025))
        for _ in range(2):
            banco.atualizar_resumos(con)
        con.commit()
        with con.cursor() as cur:
            cur.execute("select id_deputado, votacoes_no_ano, votou, com_partido, comparaveis_partido,"
                        " com_governo, comparaveis_governo from resumo_votacoes order by 1")
            r = {x[0]: x[1:] for x in cur.fetchall()}
            # Deputado 1: na 1-1 os colegas empataram (1 Sim x 1 Não), então só a 1-2 conta para o partido.
            assert r[1] == (2, 2, 1, 1, 1, 2)
            # Deputado 3: contra os colegas na 1-1 (eles votaram Sim), junto na 1-2.
            assert r[3] == (2, 2, 1, 2, 0, 2)
            # Deputado 4: único do partido B, sem colegas para comparar; abstenção não conta para o governo.
            assert r[4] == (2, 2, 0, 0, 1, 1)
            # O presidente (Artigo 17) não entra.
            assert 5 not in r
            cur.execute("select id_votacao, voto, orientacao_governo, maioria_partido, titulo_proposicao"
                        " from votos_detalhe where id_deputado = 3 order by data")
            assert cur.fetchall() == [("1-1", "Não", "Sim", "Sim", "PL 1/2025"), ("1-2", "Não", "Sim", "Não", None)]
