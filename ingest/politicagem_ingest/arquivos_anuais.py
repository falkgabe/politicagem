"""Arquivos anuais da Câmara: eventos, presenças e proposições (formato JSON)."""

from __future__ import annotations

from datetime import datetime
from typing import Iterator

from . import fontes


def url(conjunto: str, ano: int) -> str:
    return f"{fontes.ARQUIVOS}/{conjunto}/json/{conjunto}-{ano}.json"


def baixar(conjunto: str, ano: int) -> list[dict]:
    return fontes.baixar_json(url(conjunto, ano), timeout=300)["dados"]


def _data_hora(v) -> datetime | None:
    return datetime.fromisoformat(v) if v else None


def _int(v) -> int | None:
    try:
        return int(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _id_da_uri(uri: str | None) -> int | None:
    if not uri:
        return None
    return _int(uri.rstrip("/").rsplit("/", 1)[-1])


def _texto(v) -> str | None:
    v = (v or "").strip() if isinstance(v, str) else v
    return v or None


COLUNAS_EVENTOS = ("id", "ano_arquivo", "data_hora_inicio", "data_hora_fim", "situacao", "tipo", "local")


def linhas_eventos(dados: list[dict], ano: int) -> Iterator[tuple]:
    for e in dados:
        local = (e.get("localCamara") or {}).get("nome") or e.get("localExterno")
        yield (
            int(e["id"]),
            ano,
            _data_hora(e.get("dataHoraInicio")),
            _data_hora(e.get("dataHoraFim")),
            _texto(e.get("situacao")),
            _texto(e.get("descricaoTipo")),
            _texto(local),
        )


COLUNAS_EVENTOS_ORGAOS = ("id_evento", "ano_arquivo", "id_orgao", "sigla_orgao")


def linhas_eventos_orgaos(dados: list[dict], ano: int) -> Iterator[tuple]:
    vistos = set()
    for r in dados:
        chave = (int(r["idEvento"]), int(r["idOrgao"]))
        if chave in vistos:
            continue
        vistos.add(chave)
        yield (*chave[:1], ano, chave[1], _texto(r.get("siglaOrgao")))


COLUNAS_PRESENCAS = ("id_evento", "ano_arquivo", "id_deputado")


def linhas_presencas(dados: list[dict], ano: int) -> Iterator[tuple]:
    vistos = set()
    for r in dados:
        chave = (int(r["idEvento"]), int(r["idDeputado"]))
        if chave in vistos:
            continue
        vistos.add(chave)
        yield (chave[0], ano, chave[1])


COLUNAS_PROPOSICOES = (
    "id", "ano_arquivo", "sigla_tipo", "descricao_tipo", "numero", "ano", "ementa",
    "data_apresentacao", "situacao", "id_situacao", "data_ultimo_status", "url_inteiro_teor",
)


def linhas_proposicoes(dados: list[dict], ano: int) -> Iterator[tuple]:
    for p in dados:
        status = p.get("ultimoStatus") or {}
        yield (
            int(p["id"]),
            ano,
            _texto(p.get("siglaTipo")),
            _texto(p.get("descricaoTipo")),
            _int(p.get("numero")),
            _int(p.get("ano")),
            _texto(p.get("ementa")),
            _data_hora(p.get("dataApresentacao")),
            _texto(status.get("descricaoSituacao")),
            _int(status.get("idSituacao")),
            _data_hora(status.get("data")),
            _texto(p.get("urlInteiroTeor")),
        )


COLUNAS_AUTORES = (
    "id_proposicao", "ano_arquivo", "id_deputado", "nome_autor", "tipo_autor", "ordem_assinatura", "proponente",
)


def linhas_autores(dados: list[dict], ano: int) -> Iterator[tuple]:
    for a in dados:
        yield (
            int(a["idProposicao"]),
            ano,
            _int(a.get("idDeputadoAutor")) or _id_da_uri(a.get("uriAutor") if "deputados" in (a.get("uriAutor") or "") else None),
            _texto(a.get("nomeAutor")),
            _texto(a.get("tipoAutor")),
            _int(a.get("ordemAssinatura")),
            str(a.get("proponente")) == "1",
        )


# Votações do plenário ------------------------------------------------------------------------
# Os arquivos trazem também as votações das comissões; guardamos só as do plenário (PLEN).

COLUNAS_VOTACOES = (
    "id", "ano_arquivo", "data", "data_hora_registro", "aprovacao", "votos_sim", "votos_nao", "votos_outros",
    "descricao", "id_proposicao", "titulo_proposicao", "ementa_proposicao",
)


def ids_votacoes_plenario(votacoes: list[dict]) -> set[str]:
    return {str(v["id"]) for v in votacoes if v.get("siglaOrgao") == "PLEN" and v.get("id")}


def linhas_votacoes(votacoes: list[dict], proposicoes: list[dict], ano: int) -> Iterator[tuple]:
    # Uma votação pode tratar de mais de uma proposição; ficamos com a primeira do arquivo.
    prop: dict[str, dict] = {}
    for r in proposicoes:
        prop.setdefault(str(r.get("idVotacao")), r.get("proposicao_") or {})
    vistos = set()
    for v in votacoes:
        vid = str(v.get("id") or "")
        if v.get("siglaOrgao") != "PLEN" or not vid or vid in vistos:
            continue
        vistos.add(vid)
        p = prop.get(vid, {})
        data = _texto(v.get("data"))
        yield (
            vid,
            ano,
            datetime.fromisoformat(data).date() if data else None,
            _data_hora(v.get("dataHoraRegistro")),
            _int(v.get("aprovacao")),
            _int(v.get("votosSim")),
            _int(v.get("votosNao")),
            _int(v.get("votosOutros")),
            _texto(v.get("descricao")),
            _int(p.get("id")),
            _texto(p.get("titulo")),
            _texto(p.get("ementa")),
        )


COLUNAS_VOTOS = ("id_votacao", "ano_arquivo", "id_deputado", "sigla_partido", "voto")


def linhas_votos(dados: list[dict], plenario: set[str], ano: int) -> Iterator[tuple]:
    vistos = set()
    for r in dados:
        vid = str(r.get("idVotacao") or "")
        dep = r.get("deputado_") or {}
        id_dep = _int(dep.get("id"))
        voto = _texto(r.get("voto"))
        if vid not in plenario or id_dep is None or not voto or (vid, id_dep) in vistos:
            continue
        vistos.add((vid, id_dep))
        yield (vid, ano, id_dep, _texto(dep.get("siglaPartido")), voto)


COLUNAS_ORIENTACOES = ("id_votacao", "ano_arquivo", "sigla_bancada", "orientacao")


def linhas_orientacoes(dados: list[dict], plenario: set[str], ano: int) -> Iterator[tuple]:
    vistos = set()
    for r in dados:
        vid = str(r.get("idVotacao") or "")
        bancada = _texto(r.get("siglaBancada"))
        if vid not in plenario or not bancada or (vid, bancada) in vistos:
            continue
        vistos.add((vid, bancada))
        yield (vid, ano, bancada, _texto(r.get("orientacao")))
