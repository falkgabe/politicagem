"""Robô do Instagram: sorteia a ordem dos deputados, gera o carrossel e publica.

Como funciona:
1. A fila (`instagram_fila`): a cada rodada, todos os deputados em exercício entram em ordem
   aleatória, sem dois do mesmo partido seguidos. Ninguém se repete até a rodada acabar.
2. As imagens: o robô abre a página /instagram/<id> do site e fotografa cada um dos 6 slides.
   Os JPEGs ficam em `instagram_imagens` e o site os serve em /instagram/imagem/<nome>.
3. A publicação: a API do Instagram baixa as imagens por esses links e monta o carrossel.
   O token vem do segredo INSTAGRAM_TOKEN do GitHub e pode ser de dois tipos:
   - de usuário do sistema (login unificado da Meta): não expira; API em graph.facebook.com;
   - de login com Instagram (começa com "IG"): vale 60 dias; API em graph.instagram.com.
     O robô renova esse toda semana e guarda o novo em `instagram_credencial` (sem leitura pública).

O token do Instagram nunca aparece no log: os erros da API mostram só a mensagem da Meta.
"""

from __future__ import annotations

import os
import random
from collections import Counter
import time
from dataclasses import dataclass
from datetime import datetime, timezone

import httpx
import psycopg

# Login unificado (Facebook Login for Business): a API fica no graph.facebook.com, com versão.
API = "https://graph.facebook.com/" + (os.environ.get("META_API_VERSAO", "").strip() or "v23.0")
API_INSTAGRAM = "https://graph.instagram.com"
SLIDES_PADRAO = (1, 2, 3, 4, 5, 6)
# O token de login com Instagram vale 60 dias e pode ser renovado depois de 24 h: renovamos por semana.
RENOVAR_TOKEN_APOS_DIAS = 7


def _token_do_instagram(token: str) -> bool:
    return token.startswith("IG")
# Depois de publicado, o Instagram guarda a própria cópia; apagamos as nossas depois de alguns dias.
GUARDAR_IMAGENS_DIAS = 7


# ---------- Fila do sorteio ----------


@dataclass(frozen=True)
class Candidato:
    id_deputado: int
    sigla_partido: str | None


def ordenar_sem_partido_seguido(candidatos: list[Candidato], rng: random.Random) -> list[Candidato]:
    """Embaralha e depois ajusta a ordem para que dois do mesmo partido não fiquem seguidos.

    Quando não há como evitar (por exemplo, sobra só um partido no fim), aceita a repetição.
    """
    restantes = candidatos[:]
    rng.shuffle(restantes)
    ordem: list[Candidato] = []
    while restantes:
        anterior = ordem[-1].sigla_partido if ordem else None
        contagem = Counter(c.sigla_partido for c in restantes if c.sigla_partido is not None)
        maior, qtd = contagem.most_common(1)[0] if contagem else (None, 0)
        # Se um partido ocupa mais da metade do que falta, ele precisa sair agora (se puder),
        # senão sobrariam só deputados dele no fim, um atrás do outro.
        if maior is not None and maior != anterior and qtd * 2 > len(restantes):
            escolha = next(i for i, c in enumerate(restantes) if c.sigla_partido == maior)
        else:
            # Senão, o primeiro da lista embaralhada que não repete o partido anterior.
            escolha = next((i for i, c in enumerate(restantes) if c.sigla_partido != anterior or c.sigla_partido is None), 0)
        ordem.append(restantes.pop(escolha))
    return ordem


def _em_exercicio(con: psycopg.Connection) -> list[Candidato]:
    with con.cursor() as cur:
        cur.execute("select id, sigla_partido from deputados_atuais order by id")
        return [Candidato(i, p) for i, p in cur.fetchall()]


def preparar_fila(con: psycopg.Connection, rng: random.Random | None = None) -> int:
    """Garante uma rodada em andamento e devolve o número dela.

    - Quem saiu do mandato e ainda estava na fila é marcado como "pulado".
    - Quem entrou no mandato depois do sorteio vai para o fim da fila.
    - Se ninguém mais estiver na fila, sorteia uma rodada nova.
    """
    rng = rng or random.SystemRandom()
    atuais = _em_exercicio(con)
    ids_atuais = {c.id_deputado for c in atuais}
    with con.cursor() as cur:
        cur.execute("select coalesce(max(ciclo), 0) from instagram_fila")
        (ciclo,) = cur.fetchone()
        if ciclo:
            cur.execute(
                "update instagram_fila set situacao = 'pulado'"
                " where ciclo = %s and situacao = 'na_fila' and not (id_deputado = any(%s))",
                (ciclo, list(ids_atuais)),
            )
            cur.execute("select id_deputado from instagram_fila where ciclo = %s", (ciclo,))
            ja_na_rodada = {i for (i,) in cur.fetchall()}
            novos = [c for c in atuais if c.id_deputado not in ja_na_rodada]
            if novos:
                cur.execute("select max(posicao) from instagram_fila where ciclo = %s", (ciclo,))
                (ultima,) = cur.fetchone()
                _inserir(cur, ciclo, ultima + 1, ordenar_sem_partido_seguido(novos, rng))
            cur.execute("select count(*) from instagram_fila where ciclo = %s and situacao = 'na_fila'", (ciclo,))
            (faltam,) = cur.fetchone()
            if faltam:
                con.commit()
                return ciclo
        ciclo += 1
        _inserir(cur, ciclo, 1, ordenar_sem_partido_seguido(atuais, rng))
    con.commit()
    return ciclo


def _inserir(cur: psycopg.Cursor, ciclo: int, inicio: int, ordem: list[Candidato]) -> None:
    cur.executemany(
        "insert into instagram_fila (ciclo, posicao, id_deputado, sigla_partido) values (%s, %s, %s, %s)",
        [(ciclo, inicio + i, c.id_deputado, c.sigla_partido) for i, c in enumerate(ordem)],
    )


def proximo_da_fila(con: psycopg.Connection) -> tuple[int, int, int]:
    """(ciclo, posição, id do deputado) do próximo a ser publicado."""
    ciclo = preparar_fila(con)
    with con.cursor() as cur:
        cur.execute(
            "select ciclo, posicao, id_deputado from instagram_fila"
            " where ciclo = %s and situacao = 'na_fila' order by posicao limit 1",
            (ciclo,),
        )
        return cur.fetchone()


def marcar_publicado(con: psycopg.Connection, ciclo: int, posicao: int, id_publicacao: str) -> None:
    with con.cursor() as cur:
        cur.execute(
            "update instagram_fila set situacao = 'publicado', publicado_em = now(), id_publicacao = %s"
            " where ciclo = %s and posicao = %s",
            (id_publicacao, ciclo, posicao),
        )
    con.commit()


# ---------- Imagens ----------


def capturar_slides(site: str, id_deputado: int, slides: tuple[int, ...] = SLIDES_PADRAO) -> list[bytes]:
    """Abre a página do carrossel no site e fotografa cada slide em JPEG (1080×1350)."""
    from playwright.sync_api import sync_playwright

    url = f"{site.rstrip('/')}/instagram/{id_deputado}"
    imagens = []
    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1200, "height": 1400}, device_scale_factor=1)
        resposta = pagina.goto(url, wait_until="networkidle", timeout=120_000)
        if not resposta or resposta.status != 200:
            raise RuntimeError(f"A página {url} respondeu {resposta.status if resposta else 'nada'}")
        pagina.evaluate("document.fonts.ready")
        for n in slides:
            elemento = pagina.query_selector(f"#slide-{n}")
            if elemento is None:
                raise RuntimeError(f"Slide {n} não encontrado em {url}")
            imagens.append(elemento.screenshot(type="jpeg", quality=90))
        navegador.close()
    return imagens


def gravar_imagens(con: psycopg.Connection, id_deputado: int, imagens: list[bytes], slides: tuple[int, ...]) -> list[str]:
    carimbo = datetime.now(timezone.utc).strftime("%Y%m%d%H%M")
    nomes = [f"{id_deputado}-{carimbo}-{n}.jpg" for n in slides]
    with con.cursor() as cur:
        cur.executemany(
            "insert into instagram_imagens (nome, dados) values (%s, %s)"
            " on conflict (nome) do update set dados = excluded.dados, criado_em = now()",
            list(zip(nomes, imagens)),
        )
        cur.execute("delete from instagram_imagens where criado_em < now() - make_interval(days => %s)", (GUARDAR_IMAGENS_DIAS,))
    con.commit()
    return nomes


def url_imagem(site: str, nome: str) -> str:
    return f"{site.rstrip('/')}/instagram/imagem/{nome}"


# ---------- Legenda ----------


def legenda(nome: str, sexo: str | None, partido: str | None, uf: str | None, id_deputado: int, site: str) -> str:
    ela = sexo == "F"
    quem = f"{'a deputada' if ela else 'o deputado'} federal {nome}"
    sigla = "-".join(p for p in (partido, uf) if p)
    return "\n".join(
        [
            f"Conheça {quem}{f' ({sigla})' if sigla else ''}.",
            "",
            "Neste carrossel: presença no plenário, como vota, gastos da cota parlamentar, projetos de lei"
            " e bens declarados à Justiça Eleitoral, sempre comparados com a média.",
            "",
            "Todos os números vêm dos dados abertos da Câmara dos Deputados e do TSE."
            f" Página completa: {site.rstrip('/').removeprefix('https://')}/deputado/{id_deputado}",
            "",
            "O Brasilidados é gratuito e apartidário: todos os deputados aparecem aqui, em ordem sorteada.",
            "",
            f"#CamaraDosDeputados #DeputadoFederal #DadosAbertos #Brasilidados{f' #{uf}' if uf else ''}",
        ]
    )


# ---------- API do Instagram ----------


class ErroInstagram(RuntimeError):
    pass


class Instagram:
    """Cliente mínimo da API do Instagram, com token de usuário do sistema (login unificado da Meta)."""

    def __init__(self, token: str, cliente: httpx.Client | None = None):
        self._token = token
        self._http = cliente or httpx.Client(timeout=60)
        self.login_instagram = _token_do_instagram(token)
        self._api = API_INSTAGRAM if self.login_instagram else API

    def _pedir(self, metodo: str, caminho: str, **params) -> dict:
        params["access_token"] = self._token
        try:
            r = self._http.request(metodo, f"{self._api}/{caminho}", params=params if metodo == "GET" else None,
                                   data=params if metodo != "GET" else None)
        except httpx.HTTPError as erro:
            # A mensagem do httpx pode repetir a URL com o token: mostramos só o tipo do erro.
            raise ErroInstagram(f"Falha de rede ao chamar a API do Instagram ({type(erro).__name__})") from None
        try:
            corpo = r.json()
        except ValueError:
            corpo = {}
        if r.status_code >= 400 or "error" in corpo:
            msg = (corpo.get("error") or {}).get("message", "sem detalhe")
            raise ErroInstagram(f"API do Instagram respondeu {r.status_code} em {caminho.split('/')[-1] or caminho}: {msg}")
        return corpo

    def conta(self, id_conta: str) -> dict:
        """Confere que o token enxerga a conta do Instagram (id e @)."""
        if self.login_instagram:
            eu = self._pedir("GET", "me", fields="user_id,username")
            return {"id": str(eu["user_id"]), "username": eu.get("username")}
        return self._pedir("GET", id_conta, fields="id,username")

    def renovar_token(self) -> str:
        return self._pedir("GET", "refresh_access_token", grant_type="ig_refresh_token")["access_token"]

    def procurar_contas(self) -> list[dict]:
        """Lista as contas do Instagram que o token enxerga, para descobrir o id (que não é segredo)."""
        achadas: dict[str, dict] = {}
        if self.login_instagram:
            eu = self._pedir("GET", "me", fields="user_id,username")
            return [{"id": str(eu["user_id"]), "username": eu.get("username")}]
        tentativas = [
            ("me/accounts", {"fields": "instagram_business_account{id,username}"}, "instagram_business_account"),
        ]
        for caminho, params, campo in tentativas:
            try:
                for item in self._pedir("GET", caminho, **params).get("data", []):
                    conta = item.get(campo) if campo else item
                    if conta and conta.get("id"):
                        achadas[conta["id"]] = conta
            except ErroInstagram:
                pass
        try:
            empresas = self._pedir("GET", "me/businesses", fields="id,name").get("data", [])
        except ErroInstagram:
            empresas = []
        for empresa in empresas:
            for borda in ("owned_instagram_accounts", "instagram_accounts"):
                try:
                    for conta in self._pedir("GET", f"{empresa['id']}/{borda}", fields="id,username").get("data", []):
                        achadas.setdefault(conta["id"], conta)
                except ErroInstagram:
                    pass
        return list(achadas.values())

    def publicar_carrossel(self, id_conta: str, urls: list[str], texto: str) -> str:
        itens = [self._pedir("POST", f"{id_conta}/media", image_url=u, is_carousel_item="true")["id"] for u in urls]
        for item in itens:
            self._esperar(item)
        caixa = self._pedir("POST", f"{id_conta}/media", media_type="CAROUSEL", children=",".join(itens), caption=texto)["id"]
        self._esperar(caixa)
        return self._pedir("POST", f"{id_conta}/media_publish", creation_id=caixa)["id"]

    def _esperar(self, id_container: str, tentativas: int = 30) -> None:
        """O Instagram processa cada imagem antes de deixar publicar."""
        for _ in range(tentativas):
            situacao = self._pedir("GET", id_container, fields="status_code").get("status_code")
            if situacao == "FINISHED":
                return
            if situacao in ("ERROR", "EXPIRED"):
                raise ErroInstagram(f"O Instagram não aceitou uma das imagens (situação {situacao})")
            time.sleep(5)
        raise ErroInstagram("O Instagram demorou demais para processar as imagens")


def token_atual(con: psycopg.Connection | None = None) -> str:
    """O token do segredo INSTAGRAM_TOKEN. Se for de login com Instagram (60 dias), usa e renova a cópia do banco."""
    secreto = os.environ.get("INSTAGRAM_TOKEN", "").strip()
    if not secreto:
        raise SystemExit(
            "Falta o token do Instagram: crie o segredo INSTAGRAM_TOKEN no GitHub"
            " (Settings → Secrets and variables → Actions)."
        )
    if not _token_do_instagram(secreto) or con is None:
        return secreto
    with con.cursor() as cur:
        cur.execute("select token, atualizado_em from instagram_credencial where id = 1")
        linha = cur.fetchone()
    token, atualizado = linha if linha and _token_do_instagram(linha[0]) else (secreto, None)
    if atualizado is not None and (datetime.now(timezone.utc) - atualizado).days < RENOVAR_TOKEN_APOS_DIAS:
        return token
    for candidato in dict.fromkeys([token, secreto]):
        try:
            novo = Instagram(candidato).renovar_token()
        except ErroInstagram:
            continue
        _guardar_token(con, novo)
        return novo
    # Não deu para renovar (ex.: token criado há menos de 24 h): segue com o que temos.
    return token


def _guardar_token(con: psycopg.Connection, token: str) -> None:
    with con.cursor() as cur:
        cur.execute(
            "insert into instagram_credencial (id, token) values (1, %s)"
            " on conflict (id) do update set token = excluded.token, atualizado_em = now()",
            (token,),
        )
    con.commit()


def id_da_conta(api: Instagram) -> str:
    """O id da conta do Instagram: da variável INSTAGRAM_ID ou, se houver só uma, a que o token enxerga."""
    fixo = os.environ.get("INSTAGRAM_ID", "").strip()
    if fixo:
        return fixo
    contas = api.procurar_contas()
    if len(contas) == 1:
        return contas[0]["id"]
    nomes = ", ".join(f"@{c.get('username')} ({c['id']})" for c in contas) or "nenhuma"
    raise SystemExit(f"Defina a variável INSTAGRAM_ID no GitHub. Contas que o token enxerga: {nomes}.")


def dados_do_deputado(con: psycopg.Connection, id_deputado: int) -> tuple[str, str | None, str | None, str | None]:
    with con.cursor() as cur:
        cur.execute("select nome, sexo, sigla_partido, sigla_uf from deputados_atuais where id = %s", (id_deputado,))
        linha = cur.fetchone()
    if not linha:
        raise SystemExit(f"O deputado {id_deputado} não está em exercício hoje.")
    return linha
