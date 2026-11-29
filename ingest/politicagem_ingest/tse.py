"""Bens declarados ao TSE pelos candidatos, ligados aos deputados da Câmara.

O TSE publica, por eleição, um arquivo de candidatos e um de bens declarados (CSV dentro de .zip).
Para saber qual candidato é qual deputado, usamos o CPF que a API da Câmara informa. O CPF só é
usado em memória, durante a carga: nunca é gravado no banco, nem embaralhado, nem aparece em log.
Quando o TSE esconde o CPF (como em 2018), usamos o título de eleitor achado nas outras eleições e,
por último, nome civil e data de nascimento.

Também não guardamos a descrição de cada bem (pode trazer endereço ou dados bancários): só o tipo
e o valor.
"""

from __future__ import annotations

import csv
import io
import re
import time
import unicodedata
import zipfile
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Iterable, Iterator

from . import fontes

# Eleições gerais (presidente, governador, senador e deputados).
ELEICOES_GERAIS = (2006, 2010, 2014, 2018, 2022, 2026)

PAUSA_ENTRE_CHAMADAS = 0.1


def url_candidatos(ano: int) -> str:
    return f"https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_{ano}.zip"


def url_bens(ano: int) -> str:
    return f"https://cdn.tse.jus.br/estatistica/sead/odsele/bem_candidato/bem_candidato_{ano}.zip"


def ler_csv_do_zip(conteudo: bytes) -> Iterator[dict]:
    """Lê as linhas do CSV do TSE (latin-1, separado por ';').

    O zip traz um arquivo por estado e, nos anos mais recentes, um arquivo "BRASIL" com todos.
    Usamos o BRASIL quando existe; senão, juntamos os estados.
    """
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        csvs = [n for n in z.namelist() if n.lower().endswith(".csv")]
        brasil = [n for n in csvs if n.upper().endswith("_BRASIL.CSV")]
        for nome in brasil or sorted(csvs):
            texto = z.read(nome).decode("latin-1")
            yield from csv.DictReader(io.StringIO(texto, newline=""), delimiter=";", quotechar='"')


def _texto(v: str | None) -> str | None:
    v = (v or "").strip()
    if v in ("", "#NULO#", "#NE#", "-1", "-3", "-4"):
        return None
    return re.sub(r"\s+", " ", v)


def _digitos(v: str | None, tamanho: int) -> str | None:
    d = re.sub(r"\D", "", v or "")
    # O TSE usa códigos curtos como -4 para "não divulgável"; zeros à esquerda às vezes somem.
    return d.zfill(tamanho) if len(d) >= 6 else None


def _valor(v: str | None) -> Decimal | None:
    v = (v or "").strip()
    if "," in v:  # formato brasileiro: 1.234,56
        v = v.replace(".", "").replace(",", ".")
    try:
        d = Decimal(v)
    except InvalidOperation:
        return None
    return d if d >= 0 else None


def _data(v: str | None) -> date | None:
    m = re.match(r"(\d{2})/(\d{2})/(\d{4})", (v or "").strip())
    if not m:
        return None
    try:
        return date(int(m[3]), int(m[2]), int(m[1]))
    except ValueError:  # o TSE tem datas impossíveis em alguns anos (ex.: mês 00)
        return None


def normalizar_nome(nome: str | None) -> str:
    sem_acento = unicodedata.normalize("NFKD", nome or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Z ]", "", sem_acento.upper()).strip()


@dataclass
class Candidatura:
    ano: int
    sq_candidato: int
    sigla_uf: str | None
    cargo: str | None
    sigla_partido: str | None
    situacao: str | None
    # Só para ligar ao deputado; nunca vão para o banco.
    cpf: str | None = field(repr=False, default=None)
    titulo: str | None = field(repr=False, default=None)
    nome: str = field(repr=False, default="")
    nascimento: date | None = field(repr=False, default=None)


def candidaturas(linhas: Iterable[dict], ano: int) -> list[Candidatura]:
    """Uma candidatura por SQ_CANDIDATO (o arquivo repete a linha no segundo turno)."""
    por_sq: dict[int, Candidatura] = {}
    for r in linhas:
        try:
            sq = int(r["SQ_CANDIDATO"])
        except (KeyError, ValueError):
            continue
        c = Candidatura(
            ano=ano,
            sq_candidato=sq,
            sigla_uf=_texto(r.get("SG_UF")),
            cargo=_texto(r.get("DS_CARGO")),
            sigla_partido=_texto(r.get("SG_PARTIDO")),
            situacao=_texto(r.get("DS_SIT_TOT_TURNO")),
            cpf=_digitos(r.get("NR_CPF_CANDIDATO"), 11),
            titulo=_digitos(r.get("NR_TITULO_ELEITORAL_CANDIDATO"), 12),
            nome=normalizar_nome(r.get("NM_CANDIDATO")),
            nascimento=_data(r.get("DT_NASCIMENTO")),
        )
        anterior = por_sq.get(sq)
        # No segundo turno a situação final é a que vale.
        if anterior is None or (c.situacao and c.situacao not in ("2º TURNO",)):
            por_sq[sq] = c
    return list(por_sq.values())


@dataclass
class Pessoa:
    """O que sabemos de um deputado para achá-lo no TSE (só em memória)."""

    id_deputado: int
    cpf: str | None
    nome_civil: str
    nascimento: date | None


def ligar(pessoas: list[Pessoa], todas: dict[int, list[Candidatura]]) -> dict[tuple[int, int], Candidatura]:
    """Liga cada deputado à sua candidatura em cada eleição: {(id_deputado, ano): candidatura}.

    1. CPF igual. 2. Título de eleitor achado numa eleição já ligada. 3. Nome civil e nascimento.
    """
    ligadas: dict[tuple[int, int], Candidatura] = {}
    por_cpf: dict[str, int] = {p.cpf: p.id_deputado for p in pessoas if p.cpf}
    titulos: dict[str, int] = {}
    for ano, lista in todas.items():
        for c in lista:
            if c.cpf and c.cpf in por_cpf:
                ligadas.setdefault((por_cpf[c.cpf], ano), c)
                if c.titulo:
                    titulos[c.titulo] = por_cpf[c.cpf]

    por_nome = {(normalizar_nome(p.nome_civil), p.nascimento): p.id_deputado for p in pessoas if p.nascimento}
    for ano, lista in todas.items():
        for c in lista:
            id_dep = titulos.get(c.titulo) if c.titulo else None
            if id_dep is None and not c.cpf and c.nascimento:
                id_dep = por_nome.get((c.nome, c.nascimento))
            if id_dep is not None:
                ligadas.setdefault((id_dep, ano), c)
    return ligadas


def bens(linhas: Iterable[dict], sq_procurados: set[int]) -> dict[int, list[tuple[int, str | None, Decimal]]]:
    """Bens de cada candidato procurado: {sq_candidato: [(ordem, tipo, valor)]}. Sem a descrição."""
    saida: dict[int, list[tuple[int, str | None, Decimal]]] = {}
    for r in linhas:
        try:
            sq = int(r["SQ_CANDIDATO"])
        except (KeyError, ValueError):
            continue
        if sq not in sq_procurados:
            continue
        valor = _valor(r.get("VR_BEM_CANDIDATO"))
        if valor is None:
            continue
        ordem_txt = r.get("NR_ORDEM_BEM_CANDIDATO") or r.get("NR_ORDEM_CANDIDATO") or "0"
        try:
            ordem = int(ordem_txt)
        except ValueError:
            ordem = 0
        lista = saida.setdefault(sq, [])
        if any(o == ordem for o, _, _ in lista):
            ordem = max(o for o, _, _ in lista) + 1
        lista.append((ordem, _texto(r.get("DS_TIPO_BEM_CANDIDATO")), valor))
    return saida


def cpf_do_deputado(id_deputado: int) -> str | None:
    """CPF informado pela API da Câmara. Usado só para ligar ao TSE; não é gravado."""
    dados = fontes.baixar_json(f"{fontes.API}/deputados/{id_deputado}")["dados"]
    time.sleep(PAUSA_ENTRE_CHAMADAS)
    return _digitos(dados.get("cpf"), 11)
