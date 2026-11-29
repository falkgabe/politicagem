"""Bens declarados ao TSE: leitura dos arquivos, ligação com os deputados e gravação sem CPF."""

import io
import os
import zipfile
from datetime import date
from decimal import Decimal

import psycopg
import pytest

from politicagem_ingest import banco, tse

CAB_CAND = (
    "ANO_ELEICAO;SG_UF;DS_CARGO;SQ_CANDIDATO;NM_CANDIDATO;NR_CPF_CANDIDATO;"
    "NR_TITULO_ELEITORAL_CANDIDATO;SG_PARTIDO;DT_NASCIMENTO;DS_SIT_TOT_TURNO"
)
CAB_BENS = "ANO_ELEICAO;SG_UF;SQ_CANDIDATO;NR_ORDEM_BEM_CANDIDATO;DS_TIPO_BEM_CANDIDATO;DS_BEM_CANDIDATO;VR_BEM_CANDIDATO"

# CPFs e títulos inventados.
CPF_ANA = "11122233344"
CPF_BRUNO = "55566677788"


def _zip(arquivos: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for nome, texto in arquivos.items():
            z.writestr(nome, texto.encode("latin-1"))
    return buf.getvalue()


def _cand(ano, linhas):
    texto = CAB_CAND + "\r\n" + "\r\n".join(linhas) + "\r\n"
    return list(tse.candidaturas(tse.ler_csv_do_zip(_zip({f"consulta_cand_{ano}_BRASIL.csv": texto, "leiame.pdf": ""})), ano))


def _todas():
    return {
        2022: _cand(2022, [
            f'2022;"SP";"DEPUTADO FEDERAL";100;"ANA DA SILVA";"{CPF_ANA}";"000111222333";"PA";"01/02/1970";"ELEITO POR QP"',
            f'2022;"RJ";"DEPUTADO FEDERAL";101;"BRUNO SOUZA";"{CPF_BRUNO}";"000444555666";"PB";"03/04/1980";"ELEITO POR MÉDIA"',
            '2022;"RJ";"DEPUTADO FEDERAL";102;"OUTRA PESSOA";"99999999999";"000777888999";"PC";"05/06/1990";"NÃO ELEITO"',
        ]),
        # Em 2018 o TSE esconde o CPF (-4): Ana é achada pelo título, José por nome e nascimento.
        2018: _cand(2018, [
            '2018;"SP";"DEPUTADO ESTADUAL";200;"ANA DA SILVA";"-4";"000111222333";"PA";"01/02/1970";"ELEITO"',
            '2018;"MG";"GOVERNADOR";201;"JOSÉ ÁLVARES";"-4";"-4";"PD";"07/08/1960";"2º TURNO"',
            '2018;"MG";"GOVERNADOR";201;"JOSÉ ÁLVARES";"-4";"-4";"PD";"07/08/1960";"ELEITO"',
        ]),
    }


def _pessoas():
    return [
        tse.Pessoa(1, CPF_ANA, "Ana da Silva", date(1970, 2, 1)),
        tse.Pessoa(2, CPF_BRUNO, "Bruno Souza", date(1980, 4, 3)),
        tse.Pessoa(3, None, "José Álvares", date(1960, 8, 7)),
    ]


def test_le_o_arquivo_brasil_e_uma_candidatura_por_candidato():
    todas = _todas()
    assert len(todas[2022]) == 3
    jose = [c for c in todas[2018] if c.sq_candidato == 201]
    assert len(jose) == 1 and jose[0].situacao == "ELEITO"
    assert todas[2018][0].cpf is None  # "-4" não vira CPF


def test_data_impossivel_vira_vazio():
    assert tse._data("31/00/1970") is None
    assert tse._data("01/02/1970") == date(1970, 2, 1)


def test_liga_por_cpf_titulo_e_nome_com_nascimento():
    ligadas = tse.ligar(_pessoas(), _todas())
    assert {k: c.sq_candidato for k, c in ligadas.items()} == {
        (1, 2022): 100,
        (2, 2022): 101,
        (1, 2018): 200,
        (3, 2018): 201,
    }


def test_bens_guardam_tipo_e_valor_sem_descricao():
    texto = CAB_BENS + "\r\n" + "\r\n".join([
        '2022;"SP";100;1;"Apartamento";"APTO RUA DAS FLORES 10";"350.000,50"',
        '2022;"SP";100;2;"Caderneta de poupança";"BANCO X AG 1 CC 2";"1000,00"',
        '2022;"RJ";102;1;"Terreno";"TERRENO";"5000,00"',
    ]) + "\r\n"
    bens = tse.bens(tse.ler_csv_do_zip(_zip({"bem_candidato_2022_BRASIL.csv": texto})), {100})
    assert bens == {100: [(1, "Apartamento", Decimal("350000.50")), (2, "Caderneta de poupança", Decimal("1000.00"))]}


URL = os.environ.get("TEST_DATABASE_URL")


@pytest.mark.skipif(not URL, reason="sem TEST_DATABASE_URL")
def test_grava_patrimonio_sem_cpf_nem_titulo():
    ligadas = tse.ligar(_pessoas(), _todas())
    bens = {100: [(1, "Apartamento", Decimal("350000.50")), (2, "Poupança", Decimal("1000"))]}
    with psycopg.connect(URL) as con:
        with con.cursor() as cur:
            cur.execute("drop schema public cascade; create schema public;")
        con.commit()
        banco.migrar(con)
        for _ in range(2):  # regravar não duplica
            n = banco.substituir_patrimonio(con, 2022, ligadas, bens)
        con.commit()
        assert n == 2
        with con.cursor() as cur:
            cur.execute("select id_deputado, total_bens, quantidade_bens from patrimonio_candidaturas order by 1")
            assert cur.fetchall() == [(1, Decimal("351000.50"), 2), (2, Decimal("0.00"), 0)]
            cur.execute("select count(*) from patrimonio_bens")
            assert cur.fetchone()[0] == 2
            cur.execute("select row_to_json(t)::text from patrimonio_candidaturas t union all "
                        "select row_to_json(b)::text from patrimonio_bens b")
            tudo = " ".join(r[0] for r in cur.fetchall())
            for segredo in (CPF_ANA, CPF_BRUNO, "000111222333", "FLORES"):
                assert segredo not in tudo
