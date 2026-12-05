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


CABECALHO_CSV = (FIXTURES / "despesas_amostra.csv").read_text(encoding="utf-8-sig").splitlines()[0]


def _csv_com(*linhas_tipo_doc_liq: tuple[str, str, str]) -> bytes:
    """CSV mínimo de um deputado, com (tipo, vlrDocumento, vlrLiquido) em cada linha."""
    colunas = [c.strip('"') for c in CABECALHO_CSV.split(";")]
    saida = [CABECALHO_CSV]
    for tipo, doc, liq in linhas_tipo_doc_liq:
        r = dict.fromkeys(colunas, "")
        r.update(txNomeParlamentar="Fulana", ideCadastro="220645", sgUF="SP", sgPartido="PSOL",
                 codLegislatura="57", txtDescricao=tipo, vlrDocumento=doc, vlrLiquido=liq,
                 numMes="1", numAno="2026")
        saida.append(";".join(f'"{r[c]}"' for c in colunas))
    return "\n".join(saida).encode()


def test_despesas_corrige_sinal_do_auxilio_moradia_e_missao_oficial():
    conteudo = _csv_com(
        ("COMPLEMENTAÇÃO DO AUXÍLIO-MORADIA", "3247", "-3247"),
        ("PASSAGEM AÉREA - MISSÃO OFICIAL", "61932.8", "-61932.8"),
        ("PASSAGEM AÉREA - RPA", "-380.12", "-380.12"),
    )
    liq = [dict(zip(despesas.COLUNAS, l))["valor_liquido"] for l in despesas.linhas(conteudo, 2026)]
    assert liq == [Decimal("3247"), Decimal("61932.8"), Decimal("-380.12")]


def test_despesas_pode_pular_sigepa_do_arquivo():
    conteudo = _csv_com(("PASSAGEM AÉREA - SIGEPA", "100", "100"), ("TELEFONIA", "10", "10"))
    assert len(list(despesas.linhas(conteudo, 2025))) == 2
    tipos = [dict(zip(despesas.COLUNAS, l))["tipo_despesa"] for l in despesas.linhas(conteudo, 2025, sem_sigepa=True)]
    assert tipos == ["TELEFONIA"]


def test_sigepa_da_api_vira_linha_de_despesa():
    itens = [
        {"ano": 2026, "mes": 4, "tipoDespesa": "PASSAGEM AÉREA - SIGEPA", "codDocumento": "7723886A-2A5C",
         "codTipoDocumento": 0, "dataDocumento": "2026-04-02T00:00:00", "numDocumento": "957",
         "valorDocumento": -2801.66, "urlDocumento": None, "nomeFornecedor": "LATAM",
         "cnpjCpfFornecedor": "02.012.862/0001-60", "valorLiquido": -2801.66, "valorGlosa": 0.0,
         "numRessarcimento": "0", "codLote": 0, "parcela": 0},
        {"ano": 2026, "mes": 4, "tipoDespesa": "COMBUSTÍVEIS E LUBRIFICANTES.", "valorDocumento": 150.0,
         "valorLiquido": -150.0},
    ]
    ficha = {"nome_parlamentar": "Fulana", "sigla_uf": "SP", "sigla_partido": "PSOL", "id_legislatura": 57}
    linhas = [dict(zip(despesas.COLUNAS, l)) for l in despesas.linhas_sigepa_api(itens, 2026, 220645, ficha)]
    assert len(linhas) == 1
    d = linhas[0]
    assert len(despesas.COLUNAS) == len(list(despesas.linhas_sigepa_api(itens, 2026, 220645, ficha))[0])
    assert (d["ano"], d["mes"], d["id_deputado"], d["sigla_uf"]) == (2026, 4, 220645, "SP")
    assert d["valor_liquido"] == Decimal("-2801.66")
    assert d["cnpj_cpf_fornecedor"] == "02012862000160"
    assert d["id_documento"] is None and d["lote"] is None
