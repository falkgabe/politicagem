"""Robô do Instagram: sorteio justo, legenda e token fora das mensagens de erro."""

import random
from collections import Counter

import httpx
import pytest

from politicagem_ingest import instagram
from politicagem_ingest.instagram import Candidato, ordenar_sem_partido_seguido


def _camara(rng: random.Random) -> list[Candidato]:
    # Partidos de tamanhos bem diferentes, como na Câmara.
    tamanhos = {"PL": 90, "PT": 68, "UNIÃO": 59, "PP": 50, "PSD": 45, "MDB": 44, "REP": 41, "PSB": 15, "PSOL": 13, "NOVO": 4}
    ids = iter(range(1000, 2000))
    return [Candidato(next(ids), p) for p, n in tamanhos.items() for _ in range(n)]


def test_sorteio_tem_todos_uma_vez_e_sem_partido_seguido():
    rng = random.Random(42)
    candidatos = _camara(rng)
    ordem = ordenar_sem_partido_seguido(candidatos, rng)
    assert sorted(c.id_deputado for c in ordem) == sorted(c.id_deputado for c in candidatos)
    seguidos = sum(1 for a, b in zip(ordem, ordem[1:]) if a.sigla_partido == b.sigla_partido)
    assert seguidos == 0


def test_sorteio_muda_a_cada_rodada():
    candidatos = _camara(random.Random(0))
    a = ordenar_sem_partido_seguido(candidatos, random.Random(1))
    b = ordenar_sem_partido_seguido(candidatos, random.Random(2))
    assert [c.id_deputado for c in a] != [c.id_deputado for c in b]


def test_sorteio_nao_favorece_partido_no_comeco():
    # Em muitos sorteios, a primeira posição deve sair de cada partido mais ou menos na proporção do tamanho.
    candidatos = _camara(random.Random(0))
    primeiros = Counter(ordenar_sem_partido_seguido(candidatos, random.Random(s))[0].sigla_partido for s in range(2000))
    assert primeiros["PL"] > primeiros["NOVO"] * 5


def test_sorteio_aceita_repeticao_quando_nao_ha_escolha():
    ordem = ordenar_sem_partido_seguido([Candidato(1, "A"), Candidato(2, "A")], random.Random(0))
    assert len(ordem) == 2


def test_legenda_neutra_e_com_link():
    texto = instagram.legenda("Erika Hilton", "F", "PSOL", "SP", 220645, "https://brasilidados.com.br")
    assert "a deputada federal Erika Hilton (PSOL-SP)" in texto
    assert "brasilidados.com.br/deputado/220645" in texto
    assert "apartidário" in texto


def test_erro_da_api_nao_mostra_token():
    token = "IGAAsegredo123456789"

    def responder(pedido: httpx.Request) -> httpx.Response:
        return httpx.Response(400, json={"error": {"message": "Invalid OAuth access token"}})

    api = instagram.Instagram(token, httpx.Client(transport=httpx.MockTransport(responder)))
    with pytest.raises(instagram.ErroInstagram) as erro:
        api.conta("17841400000000000")
    assert token not in str(erro.value)
    assert "Invalid OAuth access token" in str(erro.value)


def test_falha_de_rede_nao_mostra_token():
    token = "IGAAsegredo123456789"

    def responder(pedido: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError(f"falhou {pedido.url}")

    api = instagram.Instagram(token, httpx.Client(transport=httpx.MockTransport(responder)))
    with pytest.raises(instagram.ErroInstagram) as erro:
        api.conta("17841400000000000")
    assert token not in str(erro.value)


def test_procurar_contas_acha_pelo_portfolio():
    def responder(pedido: httpx.Request) -> httpx.Response:
        caminho = pedido.url.path
        if caminho.endswith("/me/accounts"):
            return httpx.Response(200, json={"data": []})
        if caminho.endswith("/me/businesses"):
            return httpx.Response(200, json={"data": [{"id": "111", "name": "Brasilidados"}]})
        if caminho.endswith("/111/owned_instagram_accounts"):
            return httpx.Response(200, json={"data": [{"id": "1784", "username": "brasilidados.br"}]})
        return httpx.Response(400, json={"error": {"message": "nope"}})

    api = instagram.Instagram("t", httpx.Client(transport=httpx.MockTransport(responder)))
    assert instagram.id_da_conta(api) == "1784"


def test_falta_token_para_com_instrucao(monkeypatch):
    monkeypatch.delenv("INSTAGRAM_TOKEN", raising=False)
    with pytest.raises(SystemExit) as saida:
        instagram.token_atual()
    assert "INSTAGRAM_TOKEN" in str(saida.value)


def test_token_do_instagram_usa_graph_instagram_e_acha_a_conta():
    vistos = []

    def responder(pedido: httpx.Request) -> httpx.Response:
        vistos.append(pedido.url.host)
        return httpx.Response(200, json={"user_id": 1784, "username": "brasilidados.br"})

    api = instagram.Instagram("IGAAteste", httpx.Client(transport=httpx.MockTransport(responder)))
    assert instagram.id_da_conta(api) == "1784"
    assert vistos == ["graph.instagram.com"]


def test_token_de_sistema_usa_graph_facebook():
    vistos = []

    def responder(pedido: httpx.Request) -> httpx.Response:
        vistos.append(pedido.url.host)
        return httpx.Response(200, json={"id": "1784", "username": "brasilidados.br"})

    instagram.Instagram("EAAteste", httpx.Client(transport=httpx.MockTransport(responder))).conta("1784")
    assert vistos == ["graph.facebook.com"]
