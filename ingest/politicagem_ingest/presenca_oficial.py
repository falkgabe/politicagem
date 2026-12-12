"""Frequência oficial no plenário, dia a dia: presença, ausência justificada (e o motivo) e ausência.

Os Dados Abertos (API v2) só dizem quem registrou presença. A justificativa das faltas (licença
médica, missão autorizada, decisão da Mesa...) só existe no serviço antigo da Câmara, o SitCamaraWS:
https://www.camara.leg.br/SitCamaraWS/sessoesReunioes.asmx (ListarPresencasDia).

Esse serviço identifica o deputado pela "carteira parlamentar", e não pelo id da API v2. Para ligar
os dois, comparamos nome parlamentar e estado com a lista de quem estava em exercício naquele dia,
pela API v2 (/deputados?idLegislatura=N).

O serviço lista só quem estava em exercício no dia: quem estava fora do mandato (por exemplo,
licenciado para ser ministro) não aparece, e esses dias não contam para ele.
"""

from __future__ import annotations

import re
import unicodedata
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date

from . import fontes

SITCAMARA = "https://www.camara.leg.br/SitCamaraWS/sessoesReunioes.asmx"

PRESENCA = "presenca"
JUSTIFICADA = "justificada"
AUSENCIA = "ausencia"

COLUNAS = ("ano", "dia", "id_deputado", "frequencia", "justificativa")


def url_dia(dia: date) -> str:
    return (
        f"{SITCAMARA}/ListarPresencasDia?data={dia:%d/%m/%Y}"
        "&numLegislatura=&numMatriculaParlamentar=&siglaPartido=&siglaUF="
    )


@dataclass(frozen=True)
class Registro:
    carteira: str
    nome: str
    uf: str
    frequencia: str  # presenca | justificada | ausencia
    justificativa: str | None


def _texto(no: ET.Element, tag: str) -> str:
    achado = no.find(tag)
    return (achado.text or "").strip() if achado is not None else ""


def classificar(descricao: str) -> str:
    d = normalizar(descricao)
    if d.startswith("presen"):
        return PRESENCA
    if "justificad" in d:
        return JUSTIFICADA
    return AUSENCIA


def ler_dia(xml: bytes) -> list[Registro]:
    """Lê a resposta do ListarPresencasDia. Dia sem sessão deliberativa vem como <dia />: lista vazia."""
    raiz = ET.fromstring(xml)
    registros = []
    for p in raiz.iter("parlamentar"):
        nome_completo = _texto(p, "nomeParlamentar")  # ex.: "Acácio Favacho-MDB/AP"
        nome = nome_completo.rsplit("-", 1)[0].strip() if "-" in nome_completo else nome_completo
        uf = _texto(p, "siglaUF") or nome_completo[-2:]
        frequencia = classificar(_texto(p, "descricaoFrequenciaDia"))
        justificativa = _texto(p, "justificativa") or None
        registros.append(Registro(_texto(p, "carteiraParlamentar"), nome, uf.upper(), frequencia,
                                  justificativa if frequencia == JUSTIFICADA else None))
    return registros


def normalizar(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFD", texto)
    sem_acento = "".join(c for c in sem_acento if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", sem_acento.lower())).strip()


def ligar(registros: list[Registro], em_exercicio: list[tuple[int, str, str]], conhecidos: dict[str, int]
          ) -> tuple[dict[str, int], list[Registro]]:
    """Liga cada registro (carteira) ao id da API v2.

    `em_exercicio`: (id, nome parlamentar, UF) de quem estava em exercício no dia.
    `conhecidos`: carteira -> id já ligados em outros dias da mesma legislatura (é atualizado aqui).
    Devolve {carteira: id} do dia e os registros que não deu para ligar.
    """
    por_chave: dict[tuple[str, str], list[int]] = {}
    for id_dep, nome, uf in em_exercicio:
        por_chave.setdefault((normalizar(nome), (uf or "").upper()), []).append(id_dep)
    ids_do_dia = {id_dep for id_dep, _, _ in em_exercicio}

    ligados: dict[str, int] = {}
    pendentes = []
    for r in registros:
        candidatos = list(dict.fromkeys(por_chave.get((normalizar(r.nome), r.uf), [])))
        if len(candidatos) == 1:
            ligados[r.carteira] = candidatos[0]
        elif r.carteira in conhecidos and conhecidos[r.carteira] in ids_do_dia:
            ligados[r.carteira] = conhecidos[r.carteira]
        else:
            pendentes.append(r)

    # Nome escrito diferente nos dois sistemas: tenta quem sobrou do mesmo estado com uma palavra em comum.
    usados = set(ligados.values())
    sobrando = [(i, n, u) for i, n, u in em_exercicio if i not in usados]
    sem_ligar = []
    for r in pendentes:
        palavras = {p for p in normalizar(r.nome).split() if len(p) >= 4}
        parecidos = [i for i, n, u in sobrando
                     if (u or "").upper() == r.uf and palavras & set(normalizar(n).split())]
        if len(parecidos) == 1 and parecidos[0] not in usados:
            ligados[r.carteira] = parecidos[0]
            usados.add(parecidos[0])
        else:
            sem_ligar.append(r)

    conhecidos.update(ligados)
    return ligados, sem_ligar


def linhas_do_dia(dia: date, registros: list[Registro], ligados: dict[str, int]) -> list[tuple]:
    linhas = {}
    for r in registros:
        id_dep = ligados.get(r.carteira)
        if id_dep is not None:
            linhas[id_dep] = (dia.year, dia, id_dep, r.frequencia, r.justificativa)
    return list(linhas.values())


def baixar_dia(dia: date) -> list[Registro]:
    # O SitCamaraWS chega a levar 30 segundos por dia; damos folga antes de tentar de novo.
    return ler_dia(fontes.baixar(url_dia(dia), tentativas=3, timeout=150))


def legislatura(dia: date) -> int:
    """Legislatura do dia: a 56ª começou em 1º/2/2019, e cada uma dura 4 anos."""
    inicio = dia.year if dia.month >= 2 else dia.year - 1
    return 56 + (inicio - 2019) // 4


def baixar_legislatura(leg: int) -> list[tuple[int, str, str]]:
    """(id, nome parlamentar, UF) de todos que exerceram mandato na legislatura (titulares e suplentes)."""
    url: str | None = f"{fontes.API}/deputados?idLegislatura={leg}&itens=100&pagina=1&ordem=ASC&ordenarPor=nome"
    vistos: dict[tuple[int, str, str], None] = {}
    while url:
        pagina = fontes.baixar_json(url, timeout=60)
        for d in pagina["dados"]:
            vistos[(d["id"], d["nome"], d.get("siglaUf") or "")] = None
        url = next((l["href"] for l in pagina.get("links", []) if l["rel"] == "next"), None)
    return list(vistos)
