"""Deputados: cadastro histórico (arquivo em lote) e quem está em exercício (API)."""

from __future__ import annotations

from datetime import date
from typing import Iterable, Iterator

from . import fontes


def _data(valor: str | None) -> date | None:
    return date.fromisoformat(valor) if valor else None


def _id_da_uri(uri: str) -> int:
    return int(uri.rstrip("/").rsplit("/", 1)[-1])


def linhas_cadastro(dados: dict) -> Iterator[tuple]:
    """Converte o arquivo deputados.json em linhas da tabela `deputados`.

    O CPF existe no arquivo, mas é descartado de propósito.
    """
    for d in dados["dados"]:
        yield (
            _id_da_uri(d["uri"]),
            d["nome"],
            d.get("nomeCivil") or None,
            d.get("siglaSexo") or None,
            _data(d.get("dataNascimento")),
            _data(d.get("dataFalecimento")),
            d.get("ufNascimento") or None,
            d.get("municipioNascimento") or None,
            d.get("idLegislaturaInicial"),
            d.get("idLegislaturaFinal"),
        )


def paginas_em_exercicio(itens: int = 100) -> Iterator[dict]:
    """Percorre /deputados (sem filtro de data = quem está em exercício hoje)."""
    url: str | None = f"{fontes.API}/deputados?itens={itens}&pagina=1&ordem=ASC&ordenarPor=nome"
    while url:
        pagina = fontes.baixar_json(url)
        yield pagina
        url = next((l["href"] for l in pagina.get("links", []) if l["rel"] == "next"), None)


def linhas_exercicio(paginas: Iterable[dict], hoje: date) -> Iterator[tuple]:
    for pagina in paginas:
        for d in pagina["dados"]:
            yield (
                hoje,
                d["id"],
                d["nome"],
                d.get("siglaPartido") or None,
                d.get("siglaUf") or None,
                d.get("idLegislatura"),
                d.get("email") or None,
            )
