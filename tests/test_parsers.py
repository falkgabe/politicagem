"""Testes de leitura dos arquivos da Câmara (sem internet e sem banco).

As amostras em tests/fixtures foram tiradas dos arquivos reais em 28/11/2026,
com o CPF apagado e três casos difíceis acrescentados: linha de liderança sem
deputado, crédito de passagem com valor negativo e quebra de linha dentro de um campo.
"""

from datetime import date, datetime
from decimal import Decimal
import json
from pathlib import Path

from politicagem_ingest import deputados, despesas

FIXTURES = Path(__file__).parent / "fixtures"


def _despesas():
    conteudo = (FIXTURES / "despesas_amostra.csv").read_bytes()
    return [dict(zip(despesas.COLUNAS, linha)) for linha in despesas.linhas(conteudo, 2026)]


def test_despesas_le_todas_as_linhas_inclusive_campo_com_quebra_de_linha():
    linhas = _despesas()
    assert len(linhas) == 8
    assert linhas[-1]["fornecedor"] == "ELDORADO COMUNICACAO E JORNALISMO LTDA"


def test_despesas_converte_tipos_e_normaliza_cnpj():
    d = _despesas()[1]
    assert d["id_deputado"] == 62881
    assert d["nome_parlamentar"] == "Danilo Forte"
    assert (d["ano"], d["mes"], d["ano_arquivo"]) == (2026, 8, 2026)
    assert d["valor_liquido"] == Decimal("117.72")
    assert d["cnpj_cpf_fornecedor"] == "02952192000757"
    assert d["data_emissao"] == datetime(2026, 8, 29)
    assert d["id_documento"] == 8158134


def test_despesas_nunca_guarda_cpf_nem_passageiro():
    assert "cpf" not in despesas.COLUNAS
    assert "passageiro" not in despesas.COLUNAS
    for linha in _despesas():
        assert "00000000000" not in [str(v) for v in linha.values()]
        assert "NOME DO PASSAGEIRO" not in [str(v) for v in linha.values()]


def test_despesas_lideranca_fica_sem_deputado_e_ids_zero_viram_nulo():
    linhas = _despesas()
    assert linhas[0]["id_deputado"] is None
    sem_documento = linhas[4]
    assert sem_documento["id_documento"] is None
    assert sem_documento["lote"] is None
    assert sem_documento["data_emissao"] is None


def test_despesas_mantem_credito_negativo():
    credito = _despesas()[6]
    assert credito["valor_liquido"] == Decimal("-380.12")
    assert credito["trecho"] == "BSB/JPA"


def test_deputados_cadastro_descarta_cpf():
    dados = json.loads((FIXTURES / "deputados_amostra.json").read_text(encoding="utf-8"))
    linhas = list(deputados.linhas_cadastro(dados))
    assert linhas[0][0] == 170
    assert linhas[0][5] == date(1838, 4, 23)
    abilio = linhas[1]
    assert abilio[:2] == (220593, "Abilio Brunini")
    assert abilio[5] is None
    assert "00000000000" not in abilio


def test_deputados_em_exercicio():
    pagina = json.loads((FIXTURES / "deputados_api_pagina.json").read_text(encoding="utf-8"))
    linhas = list(deputados.linhas_exercicio([pagina], date(2026, 11, 28)))
    assert linhas == [
        (date(2026, 11, 28), 204379, "Acácio Favacho", "MDB", "AP", 57, "dep.acaciofavacho@camara.leg.br")
    ]
