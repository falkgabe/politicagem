"""Despesas da cota parlamentar (CEAP), a partir dos arquivos anuais da Câmara."""

from __future__ import annotations

import csv
import io
import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Iterator

COLUNAS = (
    "ano_arquivo", "ano", "mes", "id_deputado", "nome_parlamentar", "sigla_uf",
    "sigla_partido", "id_legislatura", "num_subcota", "tipo_despesa", "especificacao",
    "fornecedor", "cnpj_cpf_fornecedor", "numero_documento", "tipo_documento",
    "data_emissao", "valor_documento", "valor_glosa", "valor_liquido",
    "valor_restituicao", "parcela", "trecho", "lote", "ressarcimento",
    "id_documento", "url_documento",
)


def _texto(v: str | None) -> str | None:
    v = (v or "").strip()
    return re.sub(r"\s+", " ", v) or None


def _inteiro(v: str | None) -> int | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        return int(v)
    except ValueError:
        return None


def _id(v: str | None) -> int | None:
    """Identificadores da Câmara: vazio ou 0 significa 'sem identificador'."""
    n = _inteiro(v)
    return n or None


def _valor(v: str | None) -> Decimal | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        return Decimal(v)
    except InvalidOperation:
        return None


def _data_hora(v: str | None) -> datetime | None:
    v = (v or "").strip()
    return datetime.fromisoformat(v) if v else None


def _digitos(v: str | None) -> str | None:
    d = re.sub(r"\D", "", v or "")
    return d or None


def linhas(conteudo_csv: bytes, ano_arquivo: int) -> Iterator[tuple]:
    """Converte o CSV anual (separado por ';') em linhas da tabela `despesas`.

    Descarta de propósito o CPF do parlamentar e o nome do passageiro.
    """
    texto = conteudo_csv.decode("utf-8-sig")
    leitor = csv.DictReader(io.StringIO(texto, newline=""), delimiter=";", quotechar='"')
    for r in leitor:
        yield (
            ano_arquivo,
            _inteiro(r["numAno"]),
            _inteiro(r["numMes"]),
            _id(r["ideCadastro"]),
            _texto(r["txNomeParlamentar"]) or "",
            _texto(r["sgUF"]),
            _texto(r["sgPartido"]),
            _inteiro(r["codLegislatura"]),
            _inteiro(r["numSubCota"]),
            _texto(r["txtDescricao"]),
            _texto(r["txtDescricaoEspecificacao"]),
            _texto(r["txtFornecedor"]),
            _digitos(r["txtCNPJCPF"]),
            _texto(r["txtNumero"]),
            _inteiro(r["indTipoDocumento"]),
            _data_hora(r["datEmissao"]),
            _valor(r["vlrDocumento"]),
            _valor(r["vlrGlosa"]),
            _valor(r["vlrLiquido"]),
            _valor(r["vlrRestituicao"]),
            _inteiro(r["numParcela"]),
            _texto(r["txtTrecho"]),
            _id(r["numLote"]),
            _texto(r["numRessarcimento"]),
            _id(r["ideDocumento"]),
            _texto(r["urlDocumento"]),
        )
