"""Linha de comando da ingestão.

Exemplos:
    python -m politicagem_ingest migrar
    python -m politicagem_ingest deputados
    python -m politicagem_ingest despesas --anos 2025-2026
    python -m politicagem_ingest diario          # o que roda toda noite
"""

from __future__ import annotations

import argparse
from datetime import date, datetime, timezone

from . import banco, deputados, despesas, fontes

PRIMEIRO_ANO_DESPESAS = 2008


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


def cmd_despesas(con, anos: list[int]) -> None:
    for ano in anos:
        with banco.execucao(con, f"despesas_{ano}") as info:
            csv_bytes = fontes.ler_zip_unico(fontes.baixar(fontes.url_despesas(ano), timeout=300))
            info["linhas"] = banco.substituir_despesas_do_ano(
                con, ano, despesas.linhas(csv_bytes, ano), despesas.COLUNAS
            )
        print(f"despesas {ano}: {info['linhas']} linhas")


def main() -> None:
    p = argparse.ArgumentParser(prog="politicagem_ingest")
    sub = p.add_subparsers(dest="comando", required=True)
    sub.add_parser("migrar", help="cria ou atualiza as tabelas")
    sub.add_parser("deputados", help="cadastro de deputados + foto do dia de quem está em exercício")
    d = sub.add_parser("despesas", help="despesas da cota parlamentar")
    d.add_argument("--anos", default=None, help="ex.: 2008-2026 ou 2025,2026 (padrão: ano passado e atual)")
    sub.add_parser("diario", help="migrar + deputados + despesas do ano passado e do atual")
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
        elif args.comando == "diario":
            cmd_migrar(con)
            cmd_deputados(con)
            cmd_despesas(con, recentes)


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
