"""O diário na virada do ano: arquivo do ano novo ainda não publicado e etapas independentes."""

import zipfile
from datetime import date

import httpx
import pytest

from politicagem_ingest import __main__ as m


def _erro_http(status: int) -> httpx.HTTPStatusError:
    req = httpx.Request("GET", "https://exemplo")
    return httpx.HTTPStatusError("erro", request=req, response=httpx.Response(status, request=req))


def test_ano_corrente_sem_arquivo_e_pulado():
    ano = date.today().year
    assert m._ainda_nao_publicado(_erro_http(404), ano)
    assert m._ainda_nao_publicado(zipfile.BadZipFile("não é zip"), ano)


def test_ano_passado_sem_arquivo_e_erro_de_verdade():
    ano = date.today().year - 1
    assert not m._ainda_nao_publicado(_erro_http(404), ano)
    assert not m._ainda_nao_publicado(zipfile.BadZipFile("não é zip"), ano)


def test_outros_erros_nao_sao_pulados():
    ano = date.today().year
    assert not m._ainda_nao_publicado(_erro_http(500), ano)
    assert not m._ainda_nao_publicado(ValueError("x"), ano)


def test_por_ano_segue_quando_ano_novo_nao_existe(capsys):
    ano = date.today().year
    feitos = []

    def carregar(a):
        if a == ano:
            raise _erro_http(404)
        feitos.append(a)

    m._por_ano("despesas", [ano - 1, ano], carregar)
    assert feitos == [ano - 1]
    assert "ainda não publicou" in capsys.readouterr().out


def test_por_ano_propaga_erro_de_ano_passado():
    def carregar(a):
        raise _erro_http(404)

    with pytest.raises(httpx.HTTPStatusError):
        m._por_ano("despesas", [date.today().year - 1], carregar)


class _Conexao:
    def __init__(self):
        self.rollbacks = 0

    def rollback(self):
        self.rollbacks += 1


def test_etapa_com_erro_nao_impede_as_seguintes():
    con, feitas = _Conexao(), []

    def falha():
        raise RuntimeError("caiu")

    falhas = m.rodar_etapas(con, [
        ("deputados", lambda: feitas.append("deputados")),
        ("despesas", falha),
        ("resumos", lambda: feitas.append("resumos")),
    ])
    assert falhas == ["despesas"]
    assert feitas == ["deputados", "resumos"]
    assert con.rollbacks == 1
