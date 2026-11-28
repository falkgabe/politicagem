"""Perfil detalhado e trajetória de cada deputado em exercício (API, um deputado por vez)."""

from __future__ import annotations

import time
from datetime import datetime
from typing import Iterator
from urllib.parse import urlparse

from . import fontes

PAUSA_ENTRE_CHAMADAS = 0.1  # segundos; gentileza com o servidor da Câmara


def _texto(v) -> str | None:
    v = (v or "").strip() if isinstance(v, str) else v
    return v or None


def _ano(v) -> int | None:
    try:
        return int(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def limpar_redes(urls: list[str] | None) -> list[str]:
    """Mantém só endereços válidos (a Câmara tem casos como 'https://twitter.com/https:')."""
    limpas = []
    for u in urls or []:
        u = (u or "").strip()
        partes = urlparse(u)
        caminho = partes.path.strip("/")
        if partes.scheme in ("http", "https") and partes.netloc and caminho and caminho not in ("https:", "http:"):
            if u not in limpas:
                limpas.append(u)
    return limpas


def linha_perfil(d: dict) -> tuple:
    status = d.get("ultimoStatus") or {}
    gabinete = status.get("gabinete") or {}
    return (
        d["id"],
        _texto(status.get("nomeEleitoral")),
        _texto(status.get("siglaPartido")),
        _texto(status.get("siglaUf")),
        _texto(status.get("situacao")),
        _texto(status.get("condicaoEleitoral")),
        _texto(d.get("escolaridade")),
        _texto(gabinete.get("email") or status.get("email")),
        _texto(gabinete.get("telefone")),
        _texto(gabinete.get("sala")),
        _texto(gabinete.get("predio")),
        _texto(d.get("urlWebsite")),
        limpar_redes(d.get("redeSocial")),
    )


def linhas_historico(id_deputado: int, dados: list[dict]) -> list[tuple]:
    vistas = set()
    linhas = []
    for h in dados:
        chave = (h.get("dataHora"), h.get("descricaoStatus") or "")
        if not h.get("dataHora") or chave in vistas:
            continue
        vistas.add(chave)
        linhas.append(
            (
                id_deputado,
                datetime.fromisoformat(h["dataHora"]),
                h.get("idLegislatura"),
                _texto(h.get("siglaPartido")),
                _texto(h.get("siglaUf")),
                _texto(h.get("situacao")),
                _texto(h.get("condicaoEleitoral")),
                h.get("descricaoStatus") or "",
            )
        )
    return linhas


def linhas_mandatos_externos(id_deputado: int, dados: list[dict]) -> list[tuple]:
    return [
        (
            id_deputado,
            m.get("cargo") or "",
            _texto(m.get("siglaUf")),
            _texto(m.get("municipio")),
            _ano(m.get("anoInicio")),
            _ano(m.get("anoFim")),
            _texto(m.get("siglaPartidoEleicao")),
        )
        for m in dados
        if m.get("cargo")
    ]


def linhas_profissoes(id_deputado: int, dados: list[dict]) -> list[tuple]:
    titulos = {(_texto(p.get("titulo"))) for p in dados}
    return [(id_deputado, t) for t in sorted(t for t in titulos if t)]


def linhas_ocupacoes(id_deputado: int, dados: list[dict]) -> list[tuple]:
    return [
        (id_deputado, _texto(o.get("titulo")), _texto(o.get("entidade")), _ano(o.get("anoInicio")), _ano(o.get("anoFim")))
        for o in dados
        if _texto(o.get("titulo")) or _texto(o.get("entidade"))
    ]


def baixar_deputado(id_deputado: int) -> dict:
    """Busca as cinco partes do perfil de um deputado."""
    partes = {}
    for nome, caminho in (
        ("detalhe", ""),
        ("historico", "/historico"),
        ("mandatos", "/mandatosExternos"),
        ("profissoes", "/profissoes"),
        ("ocupacoes", "/ocupacoes"),
    ):
        partes[nome] = fontes.baixar_json(f"{fontes.API}/deputados/{id_deputado}{caminho}")["dados"]
        time.sleep(PAUSA_ENTRE_CHAMADAS)
    return partes


def perfis(ids: list[int]) -> Iterator[tuple[int, dict]]:
    for id_deputado in ids:
        yield id_deputado, baixar_deputado(id_deputado)
