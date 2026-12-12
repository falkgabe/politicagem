"""Linha de comando da ingestão.

Exemplos:
    python -m politicagem_ingest migrar
    python -m politicagem_ingest deputados
    python -m politicagem_ingest despesas --anos 2025-2026
    python -m politicagem_ingest perfis
    python -m politicagem_ingest presencas --anos 2023-2026
    python -m politicagem_ingest frequencia --anos 2019-2026   # presença oficial com faltas justificadas
    python -m politicagem_ingest proposicoes --anos 2019-2026
    python -m politicagem_ingest patrimonio --anos 2018,2022
    python -m politicagem_ingest votacoes --anos 2023-2026
    python -m politicagem_ingest resumos         # recalcula os resumos que o site lê
    python -m politicagem_ingest diario          # o que roda toda noite
    python -m politicagem_ingest instagram fila      # mostra os próximos da fila do sorteio
    python -m politicagem_ingest instagram teste     # gera as imagens do próximo, sem publicar
    python -m politicagem_ingest instagram publicar  # publica o próximo da fila
"""

from __future__ import annotations

import argparse
import zipfile
from datetime import date, datetime, timezone

import httpx

from . import arquivos_anuais, banco, deputados, despesas, fontes, instagram, perfil, presenca_oficial, tse

PRIMEIRO_ANO_DESPESAS = 2008
# Início da legislatura atual (57ª, 2023-2027): proposições apresentadas desde então mudam de
# situação com frequência, então são recarregadas toda noite.
INICIO_LEGISLATURA_ATUAL = 2023


def _ainda_nao_publicado(erro: BaseException, ano: int) -> bool:
    """Arquivo do ano corrente que a Câmara ainda não publicou (comum nos primeiros dias do ano).

    Só vale para o ano corrente: um arquivo de ano passado sumido é erro de verdade.
    """
    if ano != date.today().year:
        return False
    if isinstance(erro, httpx.HTTPStatusError):
        return erro.response.status_code == 404
    # Sem o arquivo, o endereço das cotas pode devolver uma página em vez do .zip.
    return isinstance(erro, zipfile.BadZipFile)


def _por_ano(nome: str, anos: list[int], carregar) -> None:
    """Roda `carregar(ano)` para cada ano, pulando o ano corrente se o arquivo ainda não existir."""
    for ano in anos:
        try:
            carregar(ano)
        except Exception as erro:
            if not _ainda_nao_publicado(erro, ano):
                raise
            print(f"{nome} {ano}: a Câmara ainda não publicou o arquivo deste ano; pulado")


def _anos(texto: str) -> list[int]:
    if "-" in texto:
        inicio, fim = (int(p) for p in texto.split("-", 1))
        return list(range(inicio, fim + 1))
    return [int(p) for p in texto.split(",")]


def cmd_migrar(con) -> None:
    aplicadas = banco.migrar(con)
    print("migrações aplicadas:", ", ".join(aplicadas) or "nenhuma (já estava em dia)")


def cmd_deputados(con) -> None:
    with banco.execucao(con, "deputados") as info:
        dados = fontes.baixar_json(fontes.URL_DEPUTADOS)
        info["linhas"] = banco.gravar_deputados(con, deputados.linhas_cadastro(dados))
    print(f"deputados (cadastro): {info['linhas']} linhas")

    hoje = datetime.now(timezone.utc).date()
    with banco.execucao(con, "deputados_exercicio") as info:
        paginas = deputados.paginas_em_exercicio()
        info["linhas"] = banco.gravar_exercicio(con, deputados.linhas_exercicio(paginas, hoje))
    print(f"deputados em exercício hoje: {info['linhas']}")


def _sigepa_da_api(ano: int, linhas_csv: list[tuple]) -> list[tuple]:
    """Busca na API as passagens SIGEPA de cada deputado que aparece no arquivo do ano."""
    from concurrent.futures import ThreadPoolExecutor

    col = {c: i for i, c in enumerate(despesas.COLUNAS)}
    fichas: dict[int, dict] = {}
    for l in linhas_csv:
        if l[col["id_deputado"]] is not None:
            fichas[l[col["id_deputado"]]] = {
                c: l[col[c]] for c in ("nome_parlamentar", "sigla_uf", "sigla_partido", "id_legislatura")
            }

    def um(id_dep: int) -> list[tuple]:
        itens, pagina = [], 1
        while True:
            url = f"{fontes.API}/deputados/{id_dep}/despesas?ano={ano}&itens=100&pagina={pagina}"
            dados = fontes.baixar_json(url)["dados"]
            itens += dados
            if len(dados) < 100:
                break
            pagina += 1
        return list(despesas.linhas_sigepa_api(itens, ano, id_dep, fichas[id_dep]))

    with ThreadPoolExecutor(max_workers=6) as ex:
        return [l for parte in ex.map(um, sorted(fichas)) for l in parte]


def cmd_despesas(con, anos: list[int]) -> None:
    _por_ano("despesas", anos, lambda ano: _despesas_do_ano(con, ano))


def _despesas_do_ano(con, ano: int) -> None:
    with banco.execucao(con, f"despesas_{ano}") as info:
        csv_bytes = fontes.ler_zip_unico(fontes.baixar(fontes.url_despesas(ano), timeout=300))
        sigepa_da_api = ano >= despesas.PRIMEIRO_ANO_SIGEPA_DA_API
        linhas = list(despesas.linhas(csv_bytes, ano, sem_sigepa=sigepa_da_api))
        if sigepa_da_api:
            extras = _sigepa_da_api(ano, linhas)
            print(f"despesas {ano}: {len(extras)} passagens SIGEPA vindas da API")
            linhas += extras
        info["linhas"] = banco.substituir_despesas_do_ano(con, ano, linhas, despesas.COLUNAS)
    print(f"despesas {ano}: {info['linhas']} linhas")


def cmd_perfis(con) -> None:
    with con.cursor() as cur:
        cur.execute(
            "select id_deputado from deputados_exercicio_diario"
            " where data = (select max(data) from deputados_exercicio_diario) order by id_deputado"
        )
        ids = [i for (i,) in cur.fetchall()]
    with banco.execucao(con, "perfis") as info:
        falhas = []
        for id_deputado in ids:
            try:
                partes = perfil.baixar_deputado(id_deputado)
                banco.substituir_perfil(con, id_deputado, partes, perfil)
                con.commit()
                info["linhas"] += 1
            except Exception as erro:  # um deputado com problema não derruba os outros
                con.rollback()
                falhas.append(f"{id_deputado}: {banco.ocultar(repr(erro))[:200]}")
        if falhas:
            print(f"perfis com erro ({len(falhas)}):", *falhas[:20], sep="\n  ")
        if len(falhas) > len(ids) // 10:
            raise RuntimeError(f"{len(falhas)} de {len(ids)} perfis falharam")
    print(f"perfis: {info['linhas']} de {len(ids)} deputados")


def cmd_presencas(con, anos: list[int]) -> None:
    _por_ano("presenças", anos, lambda ano: _presencas_do_ano(con, ano))


def _presencas_do_ano(con, ano: int) -> None:
    a = arquivos_anuais
    with banco.execucao(con, f"presencas_{ano}") as info:
        n_ev = banco.substituir_ano(con, "eventos", ano, a.COLUNAS_EVENTOS,
                                    a.linhas_eventos(a.baixar("eventos", ano), ano), chave="id")
        banco.substituir_ano(con, "eventos_orgaos", ano, a.COLUNAS_EVENTOS_ORGAOS,
                             a.linhas_eventos_orgaos(a.baixar("eventosOrgaos", ano), ano))
        n_pr = banco.substituir_ano(con, "eventos_presencas", ano, a.COLUNAS_PRESENCAS,
                                    a.linhas_presencas(a.baixar("eventosPresencaDeputados", ano), ano))
        info["linhas"] = n_ev + n_pr
    print(f"presenças {ano}: {n_ev} eventos, {n_pr} presenças")


# A frequência oficial (com as faltas justificadas) começa na 56ª legislatura, como as presenças do site.
PRIMEIRO_ANO_FREQUENCIA = 2019


def cmd_frequencia(con, anos: list[int]) -> None:
    """Frequência oficial no plenário, dia a dia, com o motivo das ausências justificadas."""
    # Garante a tabela nova mesmo quando roda sozinho, antes do diário ter aplicado a migração.
    banco.migrar(con)
    faltando = []
    for ano in anos:
        faltando += _frequencia_do_ano(con, ano)  # cada ano é gravado ao terminar
    if faltando:
        print(f"\n{len(faltando)} dias ficaram sem resposta da Câmara. Rode o mesmo comando de novo:"
              " os dias já carregados de anos passados são pulados, então a nova carga é bem mais curta.")


def _frequencia_do_ano(con, ano: int) -> list:
    """Carrega a frequência de um ano. Devolve os dias que o serviço da Câmara não respondeu."""
    from concurrent.futures import ThreadPoolExecutor

    po = presenca_oficial
    # Só os dias com sessão deliberativa do plenário (das presenças já carregadas): o serviço da
    # Câmara chega a levar 30 s por consulta.
    with con.cursor() as cur:
        cur.execute("select dia from sessoes_plenario_dias where ano = %s order by dia", (ano,))
        dias = [d for (d,) in cur.fetchall()]
        # Anos passados não mudam mais: pula os dias já carregados. O ano corrente é sempre
        # consultado de novo, porque as justificativas chegam dias depois da falta.
        if ano < date.today().year:
            cur.execute("select distinct dia from presenca_plenario_dia where ano = %s", (ano,))
            prontos = {d for (d,) in cur.fetchall()}
            dias = [d for d in dias if d not in prontos]
    if not dias:
        print(f"frequência {ano}: nada a consultar", flush=True)
        return []
    with banco.execucao(con, f"frequencia_{ano}") as info:
        def baixar(dia):
            try:
                return po.baixar_dia(dia)
            except Exception:  # o serviço às vezes não responde; o dia fica para a próxima carga
                return None

        # Poucas consultas ao mesmo tempo: com mais, o serviço da Câmara para de responder.
        with ThreadPoolExecutor(max_workers=3) as ex:
            por_dia = dict(zip(dias, ex.map(baixar, dias)))
        falharam = [d for d in dias if por_dia[d] is None]
        respondidos = [d for d in dias if por_dia[d] is not None]
        com_sessao = [d for d in respondidos if por_dia[d]]
        # Quem passou pela Câmara em cada legislatura do ano (uma consulta por legislatura, não por dia).
        legislaturas = {po.legislatura(d) for d in com_sessao}
        deputados = {leg: po.baixar_legislatura(leg) for leg in legislaturas}
        conhecidos: dict[int, dict[str, int]] = {leg: {} for leg in legislaturas}
        linhas, sem_ligar = [], set()
        for dia in com_sessao:
            leg = po.legislatura(dia)
            ligados, faltou = po.ligar(por_dia[dia], deputados[leg], conhecidos[leg])
            linhas += po.linhas_do_dia(dia, por_dia[dia], ligados)
            sem_ligar |= {f"{r.nome}/{r.uf}" for r in faltou}
        # Regrava só os dias que responderam: os outros ficam como estavam.
        info["linhas"] = banco.substituir_frequencia(con, respondidos, linhas)
    print(f"frequência {ano}: {len(dias)} dias consultados, {len(com_sessao)} com registro,"
          f" {info['linhas']} registros", flush=True)
    if falharam:
        print(f"  {len(falharam)} dias sem resposta da Câmara:", ", ".join(d.isoformat() for d in falharam), flush=True)
    if sem_ligar:
        print(f"  sem ligar ao id da API ({len(sem_ligar)}):", ", ".join(sorted(sem_ligar))[:500], flush=True)
    return falharam


def cmd_proposicoes(con, anos: list[int]) -> None:
    _por_ano("proposições", anos, lambda ano: _proposicoes_do_ano(con, ano))


def _proposicoes_do_ano(con, ano: int) -> None:
    a = arquivos_anuais
    with banco.execucao(con, f"proposicoes_{ano}") as info:
        n_p = banco.substituir_ano(con, "proposicoes", ano, a.COLUNAS_PROPOSICOES,
                                   a.linhas_proposicoes(a.baixar("proposicoes", ano), ano), chave="id")
        n_a = banco.substituir_ano(con, "proposicoes_autores", ano, a.COLUNAS_AUTORES,
                                   a.linhas_autores(a.baixar("proposicoesAutores", ano), ano))
        info["linhas"] = n_p + n_a
    print(f"proposições {ano}: {n_p} proposições, {n_a} autorias")


def cmd_votacoes(con, anos: list[int]) -> None:
    """Votações nominais do plenário: votos de cada deputado e orientação das bancadas."""
    _por_ano("votações", anos, lambda ano: _votacoes_do_ano(con, ano))
    with con.cursor() as cur:
        cur.execute("select pg_size_pretty(pg_database_size(current_database()))")
        print("tamanho do banco:", cur.fetchone()[0])


def _votacoes_do_ano(con, ano: int) -> None:
    a = arquivos_anuais
    with banco.execucao(con, f"votacoes_{ano}") as info:
        votacoes = a.baixar("votacoes", ano)
        plenario = a.ids_votacoes_plenario(votacoes)
        n_v = banco.substituir_ano(con, "votacoes", ano, a.COLUNAS_VOTACOES,
                                   a.linhas_votacoes(votacoes, a.baixar("votacoesProposicoes", ano), ano), chave="id")
        del votacoes
        n_o = banco.substituir_ano(con, "votacoes_orientacoes", ano, a.COLUNAS_ORIENTACOES,
                                   a.linhas_orientacoes(a.baixar("votacoesOrientacoes", ano), plenario, ano))
        n_d = banco.substituir_ano(con, "votacoes_votos", ano, a.COLUNAS_VOTOS,
                                   a.linhas_votos(a.baixar("votacoesVotos", ano), plenario, ano))
        info["linhas"] = n_v + n_o + n_d
    print(f"votações {ano}: {n_v} do plenário, {n_d} votos, {n_o} orientações")


def cmd_patrimonio(con, anos: list[int]) -> None:
    """Bens declarados ao TSE pelos deputados em exercício, em cada eleição geral."""
    with con.cursor() as cur:
        cur.execute("select id, nome_civil, data_nascimento from deputados_atuais order by id")
        atuais = cur.fetchall()
    # O CPF vem da API da Câmara e fica só nesta lista, em memória, durante a carga.
    pessoas = []
    for id_deputado, nome_civil, nascimento in atuais:
        try:
            cpf = tse.cpf_do_deputado(id_deputado)
        except Exception:
            cpf = None
        pessoas.append(tse.Pessoa(id_deputado, cpf, nome_civil or "", nascimento))
    sem_cpf = sum(1 for p in pessoas if not p.cpf)

    todas = {}
    for ano in anos:
        try:
            todas[ano] = tse.candidaturas(tse.ler_csv_do_zip(fontes.baixar(tse.url_candidatos(ano), timeout=300)), ano)
        except Exception as erro:  # um ano com arquivo problemático não derruba os outros
            print(f"candidatos {ano}: erro, ano pulado ({type(erro).__name__})")  # sem a mensagem: pode trazer dados da linha
            continue
        print(f"candidatos {ano}: {len(todas[ano])}")
    anos = [a for a in anos if a in todas]
    ligadas = tse.ligar(pessoas, todas)
    del pessoas, todas  # some com os CPFs assim que não precisa mais deles

    for ano in anos:
        with banco.execucao(con, f"patrimonio_{ano}") as info:
            procurados = {c.sq_candidato for (_, a), c in ligadas.items() if a == ano}
            bens = tse.bens(tse.ler_csv_do_zip(fontes.baixar(tse.url_bens(ano), timeout=300)), procurados)
            info["linhas"] = banco.substituir_patrimonio(con, ano, ligadas, bens)
        print(f"patrimônio {ano}: {info['linhas']} deputados encontrados entre os candidatos")
    print(f"deputados em exercício: {len(atuais)} (sem CPF na API da Câmara: {sem_cpf})")


def cmd_resumos(con) -> None:
    with banco.execucao(con, "resumos") as info:
        contagens = banco.atualizar_resumos(con)
        info["linhas"] = sum(contagens.values())
    for tabela, n in contagens.items():
        print(f"{tabela}: {n} linhas")


def cmd_instagram(con, modo: str, id_deputado: int | None) -> None:
    import os

    site = os.environ.get("SITE_URL", "").strip() or "https://politicagem-iota.vercel.app"
    # No GitHub, uma variável não definida chega como texto vazio: nesse caso, usa os 6 slides.
    slides = tuple(int(n) for n in (os.environ.get("INSTAGRAM_SLIDES", "").strip() or "1,2,3,4,5,6").split(",") if n.strip())
    if not slides:
        raise SystemExit("INSTAGRAM_SLIDES não tem nenhum slide válido (ex.: 1,2,5,6).")
    # Garante as tabelas do robô sem esperar a ingestão diária (que pode estar na fila).
    banco.migrar(con)

    if modo == "conta":
        # Confere o token e mostra a conta do Instagram que ele enxerga (o id não é segredo).
        api = instagram.Instagram(instagram.token_atual(con))
        id_conta = instagram.id_da_conta(api)
        dados = api.conta(id_conta)
        print(f"token ok: conta do Instagram @{dados.get('username')} (INSTAGRAM_ID = {dados.get('id')})")
        return

    ciclo, posicao, proximo = instagram.proximo_da_fila(con)

    if modo == "fila":
        with con.cursor() as cur:
            cur.execute(
                "select f.posicao, a.nome, f.sigla_partido, a.sigla_uf from instagram_fila f"
                " left join deputados_atuais a on a.id = f.id_deputado"
                " where f.ciclo = %s and f.situacao = 'na_fila' order by f.posicao limit 10",
                (ciclo,),
            )
            print(f"rodada {ciclo}, próximos da fila:")
            for pos, nome, partido, uf in cur.fetchall():
                print(f"  {pos:>3}. {nome} ({partido}-{uf})")
        return

    if modo == "publicar" and id_deputado and id_deputado != proximo:
        raise SystemExit("Para publicar, use a fila: o deputado pedido não é o próximo do sorteio.")
    alvo = id_deputado or proximo
    nome, sexo, partido, uf = instagram.dados_do_deputado(con, alvo)
    with banco.execucao(con, f"instagram_{modo}") as info:
        imagens = instagram.capturar_slides(site, alvo, slides)
        nomes = instagram.gravar_imagens(con, alvo, imagens, slides)
        urls = [instagram.url_imagem(site, n) for n in nomes]
        texto = instagram.legenda(nome, sexo, partido, uf, alvo, site)
        info["linhas"] = len(urls)
        if modo == "teste":
            print(f"TESTE (nada foi publicado): {nome} ({partido}-{uf})")
            for u in urls:
                print("  ", u)
            print("legenda:\n" + texto)
            return
        api = instagram.Instagram(instagram.token_atual(con))
        id_post = api.publicar_carrossel(instagram.id_da_conta(api), urls, texto)
        instagram.marcar_publicado(con, ciclo, posicao, id_post)
    print(f"publicado: {nome} ({partido}-{uf}), rodada {ciclo}, posição {posicao}")


def rodar_etapas(con, etapas) -> list[str]:
    """Roda cada etapa do diário por conta própria: uma que falha não impede as seguintes.

    Devolve o nome das que falharam (o erro de cada uma fica no log, sem a senha do banco).
    """
    import sys
    import traceback

    falhas = []
    for nome, etapa in etapas:
        try:
            etapa()
        except Exception:
            try:
                con.rollback()
            except Exception:
                pass  # conexão perdida: as próximas etapas vão falhar e aparecer no log também
            falhas.append(nome)
            print(f"ERRO na etapa {nome}; seguindo para a próxima.", file=sys.stderr)
            print(banco.ocultar(traceback.format_exc()), file=sys.stderr)
    return falhas


def main() -> None:
    p = argparse.ArgumentParser(prog="politicagem_ingest")
    sub = p.add_subparsers(dest="comando", required=True)
    sub.add_parser("migrar", help="cria ou atualiza as tabelas")
    sub.add_parser("deputados", help="cadastro de deputados + foto do dia de quem está em exercício")
    d = sub.add_parser("despesas", help="despesas da cota parlamentar")
    d.add_argument("--anos", default=None, help="ex.: 2008-2026 ou 2025,2026 (padrão: ano passado e atual)")
    sub.add_parser("perfis", help="perfil, trajetória e redes sociais de quem está em exercício")
    fr = sub.add_parser("frequencia", help="frequência oficial no plenário, com as faltas justificadas")
    fr.add_argument("--anos", default=None, help="ex.: 2019-2026 (padrão: ano passado e atual)")
    for nome, ajuda in (("presencas", "eventos e presenças"), ("proposicoes", "proposições e autores")):
        c = sub.add_parser(nome, help=ajuda)
        c.add_argument("--anos", default=None, help="ex.: 2023-2026 (padrão: ano passado e atual)")
    t = sub.add_parser("patrimonio", help="bens declarados ao TSE pelos deputados em exercício")
    t.add_argument("--anos", default=None, help="eleições gerais, ex.: 2018,2022 (padrão: 2006 a 2026)")
    v = sub.add_parser("votacoes", help="votações nominais do plenário")
    v.add_argument("--anos", default=None, help="ex.: 2023-2026 (padrão: ano passado e atual)")
    sub.add_parser("resumos", help="recalcula os resumos que o site lê")
    sub.add_parser("diario", help="tudo o que roda toda noite")
    ig = sub.add_parser("instagram", help="robô do Instagram")
    ig.add_argument("modo", choices=["fila", "teste", "conta", "publicar"])
    ig.add_argument("--deputado", type=int, default=None, help="só no teste: id de um deputado específico")
    args = p.parse_args()

    ano_atual = date.today().year
    recentes = [ano_atual - 1, ano_atual]

    with banco.conectar() as con:
        if args.comando == "migrar":
            cmd_migrar(con)
        elif args.comando == "deputados":
            cmd_deputados(con)
        elif args.comando == "despesas":
            anos = _anos(args.anos) if args.anos else recentes
            if min(anos) < PRIMEIRO_ANO_DESPESAS:
                p.error(f"as despesas começam em {PRIMEIRO_ANO_DESPESAS}")
            cmd_despesas(con, anos)
        elif args.comando == "perfis":
            cmd_perfis(con)
        elif args.comando == "presencas":
            cmd_presencas(con, _anos(args.anos) if args.anos else recentes)
        elif args.comando == "frequencia":
            anos = _anos(args.anos) if args.anos else recentes
            if min(anos) < PRIMEIRO_ANO_FREQUENCIA:
                p.error(f"a frequência oficial começa em {PRIMEIRO_ANO_FREQUENCIA}")
            cmd_frequencia(con, anos)
        elif args.comando == "proposicoes":
            cmd_proposicoes(con, _anos(args.anos) if args.anos else recentes)
        elif args.comando == "votacoes":
            cmd_votacoes(con, _anos(args.anos) if args.anos else recentes)
        elif args.comando == "resumos":
            cmd_resumos(con)
        elif args.comando == "patrimonio":
            pedidos = _anos(args.anos) if args.anos else list(tse.ELEICOES_GERAIS)
            cmd_patrimonio(con, [a for a in pedidos if a in tse.ELEICOES_GERAIS])
        elif args.comando == "instagram":
            cmd_instagram(con, args.modo, args.deputado)
        elif args.comando == "diario":
            cmd_migrar(con)
            etapas = [
                ("deputados", lambda: cmd_deputados(con)),
                ("despesas", lambda: cmd_despesas(con, recentes)),
                ("presenças", lambda: cmd_presencas(con, recentes)),
                # Só o ano corrente: as justificativas de faltas recentes ainda chegam dias depois.
                ("frequência", lambda: cmd_frequencia(con, [ano_atual])),
                ("proposições", lambda: cmd_proposicoes(con, list(range(INICIO_LEGISLATURA_ATUAL, ano_atual + 1)))),
                ("perfis", lambda: cmd_perfis(con)),
                ("votações", lambda: cmd_votacoes(con, recentes)),
                # Os resumos rodam mesmo se algo acima falhou: recalculam com o que já está no banco.
                ("resumos", lambda: cmd_resumos(con)),
            ]
            # Aos domingos, atualiza os bens da eleição geral mais recente (o TSE ainda corrige os arquivos).
            if datetime.now(timezone.utc).weekday() == 6:
                eleicao = max(a for a in tse.ELEICOES_GERAIS if a <= ano_atual)
                etapas.append(("patrimônio", lambda: cmd_patrimonio(con, [eleicao])))
            falhas = rodar_etapas(con, etapas)
            if falhas:
                raise SystemExit(f"o diário terminou com {len(falhas)} etapa(s) com erro: {', '.join(falhas)}")


def executar() -> None:
    """Roda main() e garante que nenhum erro impresso no log mostre a senha do banco."""
    import sys
    import traceback

    try:
        main()
    except SystemExit:
        raise
    except BaseException:
        print(banco.ocultar(traceback.format_exc()), file=sys.stderr)
        raise SystemExit(1) from None


if __name__ == "__main__":
    executar()
