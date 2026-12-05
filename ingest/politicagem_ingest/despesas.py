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


# Tipos que o arquivo anual traz com o valor líquido negativo, embora sejam gastos da cota
# (o valor do documento vem positivo e a API da Câmara mostra o mesmo item como positivo).
TIPOS_COM_SINAL_INVERTIDO = frozenset({
    "COMPLEMENTAÇÃO DO AUXÍLIO-MORADIA",
    "PASSAGEM AÉREA - MISSÃO OFICIAL",
})

# Passagens compradas pela própria Câmara. Saíram do arquivo anual em agosto de 2025
# (o de 2026 não tem nenhuma), mas continuam na API, com os mesmos valores.
TIPO_SIGEPA = "PASSAGEM AÉREA - SIGEPA"
PRIMEIRO_ANO_SIGEPA_DA_API = 2025


def _liquido(tipo: str | None, documento: Decimal | None, liquido: Decimal | None) -> Decimal | None:
    """Corrige o sinal dos tipos que o arquivo anual traz invertidos.

    Créditos de verdade (passagem cancelada) têm também o valor do documento negativo e ficam como estão.
    """
    if tipo in TIPOS_COM_SINAL_INVERTIDO and liquido is not None and liquido < 0 and (documento or 0) > 0:
        return -liquido
    return liquido


def linhas(conteudo_csv: bytes, ano_arquivo: int, sem_sigepa: bool = False) -> Iterator[tuple]:
    """Converte o CSV anual (separado por ';') em linhas da tabela `despesas`.

    Descarta de propósito o CPF do parlamentar e o nome do passageiro.
    Com `sem_sigepa`, pula as passagens SIGEPA (que então vêm da API).
    """
    texto = conteudo_csv.decode("utf-8-sig")
    leitor = csv.DictReader(io.StringIO(texto, newline=""), delimiter=";", quotechar='"')
    for r in leitor:
        tipo = _texto(r["txtDescricao"])
        if sem_sigepa and tipo == TIPO_SIGEPA:
            continue
        documento = _valor(r["vlrDocumento"])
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
            tipo,
            _texto(r["txtDescricaoEspecificacao"]),
            _texto(r["txtFornecedor"]),
            _digitos(r["txtCNPJCPF"]),
            _texto(r["txtNumero"]),
            _inteiro(r["indTipoDocumento"]),
            _data_hora(r["datEmissao"]),
            documento,
            _valor(r["vlrGlosa"]),
            _liquido(tipo, documento, _valor(r["vlrLiquido"])),
            _valor(r["vlrRestituicao"]),
            _inteiro(r["numParcela"]),
            _texto(r["txtTrecho"]),
            _id(r["numLote"]),
            _texto(r["numRessarcimento"]),
            _id(r["ideDocumento"]),
            _texto(r["urlDocumento"]),
        )


def _decimal(v) -> Decimal | None:
    return None if v is None else Decimal(str(v))


def linhas_sigepa_api(itens: list[dict], ano_arquivo: int, id_deputado: int, ficha: dict) -> Iterator[tuple]:
    """Converte os itens da API /deputados/{id}/despesas em linhas, só as passagens SIGEPA.

    `ficha` traz nome, UF, partido e legislatura do deputado, tirados do arquivo anual.
    Na API o valor líquido das passagens SIGEPA já vem com o sinal certo (cancelamentos negativos).
    """
    for x in itens:
        if _texto(x.get("tipoDespesa")) != TIPO_SIGEPA:
            continue
        yield (
            ano_arquivo,
            _inteiro(str(x.get("ano") or "")),
            _inteiro(str(x.get("mes") or "")),
            id_deputado,
            ficha["nome_parlamentar"],
            ficha.get("sigla_uf"),
            ficha.get("sigla_partido"),
            ficha.get("id_legislatura"),
            None,
            TIPO_SIGEPA,
            None,
            _texto(x.get("nomeFornecedor")),
            _digitos(x.get("cnpjCpfFornecedor")),
            _texto(x.get("numDocumento")),
            _inteiro(str(x.get("codTipoDocumento") or "")),
            _data_hora(x.get("dataDocumento")),
            _decimal(x.get("valorDocumento")),
            _decimal(x.get("valorGlosa")),
            _decimal(x.get("valorLiquido")),
            None,
            _id(str(x.get("parcela") or "")),
            None,
            _id(str(x.get("codLote") or "")),
            _texto(x.get("numRessarcimento")),
            None,  # na API o código das passagens SIGEPA não é numérico
            _texto(x.get("urlDocumento")),
        )
