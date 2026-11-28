"""Endereços dos dados da Câmara e funções para baixá-los."""

from __future__ import annotations

import io
import time
import zipfile

import httpx

API = "https://dadosabertos.camara.leg.br/api/v2"
ARQUIVOS = "https://dadosabertos.camara.leg.br/arquivos"
URL_DEPUTADOS = f"{ARQUIVOS}/deputados/json/deputados.json"


def url_despesas(ano: int) -> str:
    return f"https://www.camara.leg.br/cotas/Ano-{ano}.csv.zip"


# Identifica o projeto para a Câmara, sem dados pessoais.
CABECALHOS = {
    "User-Agent": "politicagem-ingest (+https://github.com/falkgabe/politicagem)",
    "Accept": "application/json",
}


def baixar(url: str, tentativas: int = 4, timeout: float = 120.0) -> bytes:
    """Baixa uma URL, tentando de novo com espera crescente se falhar."""
    for tentativa in range(1, tentativas + 1):
        try:
            with httpx.Client(headers=CABECALHOS, timeout=timeout, follow_redirects=True) as cliente:
                resposta = cliente.get(url)
                resposta.raise_for_status()
                return resposta.content
        except httpx.HTTPError:
            if tentativa == tentativas:
                raise
            time.sleep(2**tentativa)
    raise RuntimeError("inalcançável")


def baixar_json(url: str, **kw) -> dict:
    import json

    return json.loads(baixar(url, **kw))


def ler_zip_unico(conteudo: bytes) -> bytes:
    """Devolve o conteúdo do único arquivo dentro de um .zip."""
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        nomes = z.namelist()
        if len(nomes) != 1:
            raise ValueError(f"esperava 1 arquivo no zip, achei {nomes}")
        return z.read(nomes[0])
