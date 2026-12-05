"""Linha de comando da ingestão.

Exemplos:
    python -m politicagem_ingest migrar
    python -m politicagem_ingest deputados
    python -m politicagem_ingest despesas --anos 2025-2026
    python -m politicagem_ingest perfis
    python -m politicagem_ingest presencas --anos 2023-2026
    python -m politicagem_ingest proposicoes --anos 2019-2026
    python -m politicagem_ingest patrimonio --anos 2018,2022
    python -m politicagem_ingest votacoes --anos 2023-2026
    python -m politicagem_ingest resumos         # recalcula os resumos que o site lê
    python -m politicagem_ingest diario          # o que roda toda noite
"""

from __future__ import annotations

import argparse
from datetime import date, datetime, timezone

from . import arquivos_anuais, banco, deputados, despesas, fontes, perfil, tse

PRIMEIRO_ANO_DESPESAS = 2008
# Início da legislatura atual (57ª, 2023-2027): proposições apresentadas desde então mudam de
# situação com frequência, então são recarregadas toda noite.
INICIO_LEGISLATURA_ATUAL = 2023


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
    for ano in anos:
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
    a = arquivos_anuais
    for ano in anos:
        with banco.execucao(con, f"presencas_{ano}") as info:
            n_ev = banco.substituir_ano(con, "eventos", ano, a.COLUNAS_EVENTOS,
                                        a.linhas_eventos(a.baixar("eventos", ano), ano), chave="id")
            banco.substituir_ano(con, "eventos_orgaos", ano, a.COLUNAS_EVENTOS_ORGAOS,
                                 a.linhas_eventos_orgaos(a.baixar("eventosOrgaos", ano), ano))
            n_pr = banco.substituir_ano(con, "eventos_presencas", ano, a.COLUNAS_PRESENCAS,
                                        a.linhas_presencas(a.baixar("eventosPresencaDeputados", ano), ano))
            info["linhas"] = n_ev + n_pr
        print(f"presenças {ano}: {n_ev} eventos, {n_pr} presenças")


def cmd_proposicoes(con, anos: list[int]) -> None:
    a = arquivos_anuais
    for ano in anos:
        with banco.execucao(con, f"proposicoes_{ano}") as info:
            n_p = banco.substituir_ano(con, "proposicoes", ano, a.COLUNAS_PROPOSICOES,
                                       a.linhas_proposicoes(a.baixar("proposicoes", ano), ano), chave="id")
            n_a = banco.substituir_ano(con, "proposicoes_autores", ano, a.COLUNAS_AUTORES,
                                       a.linhas_autores(a.baixar("proposicoesAutores", ano), ano))
            info["linhas"] = n_p + n_a
        print(f"proposições {ano}: {n_p} proposições, {n_a} autorias")


def cmd_votacoes(con, anos: list[int]) -> None:
    """Votações nominais do plenário: votos de cada deputado e orientação das bancadas."""
    a = arquivos_anuais
    for ano in anos:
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
    with con.cursor() as cur:
        cur.execute("select pg_size_pretty(pg_database_size(current_database()))")
        print("tamanho do banco:", cur.fetchone()[0])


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


def main() -> None:
    p = argparse.ArgumentParser(prog="politicagem_ingest")
    sub = p.add_subparsers(dest="comando", required=True)
    sub.add_parser("migrar", help="cria ou atualiza as tabelas")
    sub.add_parser("deputados", help="cadastro de deputados + foto do dia de quem está em exercício")
    d = sub.add_parser("despesas", help="despesas da cota parlamentar")
    d.add_argument("--anos", default=None, help="ex.: 2008-2026 ou 2025,2026 (padrão: ano passado e atual)")
    sub.add_parser("perfis", help="perfil, trajetória e redes sociais de quem está em exercício")
    for nome, ajuda in (("presencas", "eventos e presenças"), ("proposicoes", "proposições e autores")):
        c = sub.add_parser(nome, help=ajuda)
        c.add_argument("--anos", default=None, help="ex.: 2023-2026 (padrão: ano passado e atual)")
    t = sub.add_parser("patrimonio", help="bens declarados ao TSE pelos deputados em exercício")
    t.add_argument("--anos", default=None, help="eleições gerais, ex.: 2018,2022 (padrão: 2006 a 2026)")
    v = sub.add_parser("votacoes", help="votações nominais do plenário")
    v.add_argument("--anos", default=None, help="ex.: 2023-2026 (padrão: ano passado e atual)")
    sub.add_parser("resumos", help="recalcula os resumos que o site lê")
    sub.add_parser("diario", help="tudo o que roda toda noite")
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
        elif args.comando == "proposicoes":
            cmd_proposicoes(con, _anos(args.anos) if args.anos else recentes)
        elif args.comando == "votacoes":
            cmd_votacoes(con, _anos(args.anos) if args.anos else recentes)
        elif args.comando == "resumos":
            cmd_resumos(con)
        elif args.comando == "patrimonio":
            pedidos = _anos(args.anos) if args.anos else list(tse.ELEICOES_GERAIS)
            cmd_patrimonio(con, [a for a in pedidos if a in tse.ELEICOES_GERAIS])
        elif args.comando == "diario":
            cmd_migrar(con)
            cmd_deputados(con)
            cmd_despesas(con, recentes)
            cmd_presencas(con, recentes)
            cmd_proposicoes(con, list(range(INICIO_LEGISLATURA_ATUAL, ano_atual + 1)))
            cmd_perfis(con)
            cmd_votacoes(con, recentes)
            cmd_resumos(con)
            # Aos domingos, atualiza os bens da eleição geral mais recente (o TSE ainda corrige os arquivos).
            if datetime.now(timezone.utc).weekday() == 6:
                cmd_patrimonio(con, [max(a for a in tse.ELEICOES_GERAIS if a <= ano_atual)])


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
