"""Frequência oficial no plenário (SitCamaraWS): leitura, ligação ao id da API e resumos."""

import os
from datetime import date
from pathlib import Path

import psycopg
import pytest

from politicagem_ingest import banco, presenca_oficial as po

FIXTURES = Path(__file__).parent / "fixtures"
URL = os.environ.get("TEST_DATABASE_URL")

EM_EXERCICIO = [
    (204379, "Acácio Favacho", "AP"),
    (204356, "Adail Filho", "AM"),
    (141470, "José Airton Félix Cirilo", "CE"),  # nome escrito diferente nos dois sistemas
    (999001, "Outro de Tal", "SP"),
    (999002, "Fulano de Tal", "SP"),
]


def _registros():
    return po.ler_dia((FIXTURES / "frequencia_dia.xml").read_bytes())


def test_le_presenca_justificativa_e_ausencia():
    r = _registros()
    assert [x.frequencia for x in r] == ["presenca", "justificada", "ausencia", "justificada"]
    assert r[0].nome == "Acácio Favacho" and r[0].uf == "AP" and r[0].justificativa is None
    assert r[1].justificativa == "Licença para Tratamento de Saúde"


def test_dia_sem_sessao_vem_vazio():
    assert po.ler_dia(b'<?xml version="1.0" encoding="utf-8"?>\r\n<dia />') == []


def test_liga_por_nome_e_estado_e_por_palavra_em_comum():
    conhecidos = {}
    ligados, sem_ligar = po.ligar(_registros(), EM_EXERCICIO, conhecidos)
    assert sem_ligar == []
    assert ligados == {"10": 204379, "37": 204356, "191": 141470, "200": 999002}
    assert conhecidos == ligados


def test_carteira_conhecida_vale_em_outro_dia_se_o_deputado_esta_em_exercicio():
    r = [po.Registro("10", "Acacio F.", "AP", "presenca", None)]
    ligados, _ = po.ligar(r, [(204379, "Acácio Favacho", "AP"), (1, "Outro", "AP")], {"10": 204379})
    assert ligados == {"10": 204379}


def test_ambiguo_fica_sem_ligar():
    r = [po.Registro("5", "Tal", "SP", "presenca", None)]
    _, sem_ligar = po.ligar(r, [(1, "Tal Um", "SP"), (2, "Tal Dois", "SP")], {})
    assert sem_ligar == r


def test_linhas_do_dia():
    ligados, _ = po.ligar(_registros(), EM_EXERCICIO, {})
    linhas = po.linhas_do_dia(date(2025, 12, 10), _registros(), ligados)
    assert (2025, date(2025, 12, 10), 204356, "justificada", "Licença para Tratamento de Saúde") in linhas
    assert len(linhas) == 4


@pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
def test_resumos_usam_a_frequencia_oficial():
    with psycopg.connect(URL) as con:
        with con.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        con.commit()
        banco.migrar(con)
        linhas = []
        for dia, freq in ((date(2025, 3, 4), "presenca"), (date(2025, 3, 5), "justificada"), (date(2025, 4, 1), "ausencia")):
            linhas.append((2025, dia, 1, freq, "Missão Autorizada" if freq == "justificada" else None))
            linhas.append((2025, dia, 2, "presenca", None))
        # O deputado 3 só assumiu em abril: conta 1 dia no cargo, não 3.
        linhas.append((2025, date(2025, 4, 1), 3, "presenca", None))
        dias = sorted({l[1] for l in linhas})
        banco.substituir_frequencia(con, dias, linhas)
        banco.substituir_frequencia(con, dias, linhas)  # regravar não duplica
        banco.atualizar_resumos(con)
        con.commit()
        with con.cursor() as cur:
            cur.execute("select id_deputado, dias_presente, dias_sessao, dias_no_cargo, dias_justificados"
                        " from resumo_presenca where ano = 2025 order by id_deputado")
            assert cur.fetchall() == [(1, 1, 3, 3, 1), (2, 3, 3, 3, 0), (3, 1, 3, 1, 0)]
            cur.execute("select mes, dias_sessao from resumo_sessoes_mensal where ano = 2025 order by mes")
            assert cur.fetchall() == [(3, 2), (4, 1)]
            cur.execute("select mes, dias_presente, dias_no_cargo, dias_justificados from resumo_presenca_mensal"
                        " where ano = 2025 and id_deputado = 1 order by mes")
            assert cur.fetchall() == [(3, 1, 2, 1), (4, 0, 1, 0)]
            cur.execute("select motivo, dias from resumo_ausencias_justificadas where id_deputado = 1")
            assert cur.fetchall() == [("Missão Autorizada", 1)]


def test_legislatura_do_dia():
    assert po.legislatura(date(2019, 2, 1)) == 56
    assert po.legislatura(date(2023, 1, 31)) == 56
    assert po.legislatura(date(2023, 2, 1)) == 57
    assert po.legislatura(date(2027, 3, 1)) == 58


def test_mesmo_deputado_repetido_na_lista_da_legislatura():
    r = [po.Registro("10", "Acácio Favacho", "AP", "presenca", None)]
    ligados, _ = po.ligar(r, [(204379, "Acácio Favacho", "AP"), (204379, "Acácio Favacho", "AP")], {})
    assert ligados == {"10": 204379}


@pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
def test_comando_frequencia_cria_a_tabela_e_usa_os_dias_com_sessao(monkeypatch):
    import json

    from politicagem_ingest import __main__ as m, arquivos_anuais as a

    with psycopg.connect(URL) as con:
        with con.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        con.commit()
        banco.migrar(con)
        with con.cursor() as cur:  # como no banco real antes do diário: a migração nova ainda não rodou
            cur.execute("drop table presenca_plenario_dia; delete from migracoes where nome like '0011%'")
        con.commit()
        d = json.loads((FIXTURES / "anuais_2026.json").read_text(encoding="utf-8"))
        banco.substituir_ano(con, "eventos", 2026, a.COLUNAS_EVENTOS, a.linhas_eventos(d["eventos"], 2026), chave="id")
        banco.substituir_ano(con, "eventos_orgaos", 2026, a.COLUNAS_EVENTOS_ORGAOS, a.linhas_eventos_orgaos(d["eventosOrgaos"], 2026))
        con.commit()
        pedidos = []
        monkeypatch.setattr(po, "baixar_dia", lambda dia: pedidos.append(dia) or _registros())
        monkeypatch.setattr(po, "baixar_legislatura", lambda leg: EM_EXERCICIO)
        m.cmd_frequencia(con, [2026])
        with con.cursor() as cur:
            cur.execute("select count(distinct dia), count(*) from presenca_plenario_dia")
            dias, linhas = cur.fetchone()
            cur.execute("select count(*) from sessoes_plenario_dias where ano = 2026")
            (esperados,) = cur.fetchone()
        assert len(pedidos) == esperados > 0
        assert (dias, linhas) == (esperados, 4 * esperados)


@pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
def test_dia_que_nao_respondeu_fica_como_estava_e_ano_passado_pula_dias_prontos(monkeypatch):
    from politicagem_ingest import __main__ as m

    with psycopg.connect(URL) as con:
        with con.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        con.commit()
        banco.migrar(con)
        dias = [date(2025, 3, 4), date(2025, 3, 5), date(2025, 3, 6)]
        with con.cursor() as cur:
            datas = ", ".join(f"'{d.isoformat()}'" for d in dias)
            cur.execute("create or replace view sessoes_plenario_dias as"
                        f" select 2025::smallint as ano, d::date as dia from unnest(array[{datas}]::date[]) d")
        # 4/3 já carregado antes; 5/3 não responde; 6/3 responde.
        banco.substituir_frequencia(con, [dias[0]], [(2025, dias[0], 204379, "presenca", None)])
        con.commit()
        pedidos = []

        def baixar(dia):
            pedidos.append(dia)
            if dia == dias[1]:
                raise TimeoutError("sem resposta")
            return _registros()

        monkeypatch.setattr(po, "baixar_dia", baixar)
        monkeypatch.setattr(po, "baixar_legislatura", lambda leg: EM_EXERCICIO)
        falharam = m._frequencia_do_ano(con, 2025)
        assert sorted(pedidos) == dias[1:]  # 4/3 de ano passado não é consultado de novo
        assert falharam == [dias[1]]
        with con.cursor() as cur:
            cur.execute("select dia, count(*) from presenca_plenario_dia group by dia order by dia")
            assert cur.fetchall() == [(dias[0], 1), (dias[2], 4)]
