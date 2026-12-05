"""Diagnóstico temporário (só leitura): compara o arquivo anual de cotas com a API da Câmara.

Não usa o banco. Não imprime CPF nem nome de passageiro.
"""
import collections, csv, io, json, sys, time
from decimal import Decimal
from politicagem_ingest import fontes

args = sys.argv[1:]
ANO = int(args[0]) if args else 2026
IDS = [int(x) for x in args[1:]] or [220645]

def D(v):
    v = (v or "").strip()
    try: return Decimal(v) if v else Decimal(0)
    except Exception: return Decimal(0)

def sem_id(r):
    return (r["ideCadastro"] or "").strip() in ("", "0")

raw = fontes.ler_zip_unico(fontes.baixar(fontes.url_despesas(ANO), timeout=300)).decode("utf-8-sig")
rows = list(csv.DictReader(io.StringIO(raw, newline=""), delimiter=";"))
print("COLUNAS:", list(rows[0].keys()))
print("LINHAS:", len(rows))

def resumo(titulo, rs, chave):
    c = collections.defaultdict(lambda: [0, Decimal(0), Decimal(0), Decimal(0), Decimal(0)])
    for r in rs:
        x = c[chave(r)]
        x[0] += 1; x[1] += D(r["vlrDocumento"]); x[2] += D(r["vlrGlosa"]); x[3] += D(r["vlrLiquido"]); x[4] += D(r["vlrRestituicao"])
    print(f"--- {titulo} (n, documento, glosa, liquido, restituicao)")
    for k, x in sorted(c.items(), key=lambda kv: str(kv[0])):
        print("  ", k, *x)

resumo("todas, por tipo", rows, lambda r: r["txtDescricao"])
resumo("sem ideCadastro, por tipo e legislatura", [r for r in rows if sem_id(r)], lambda r: (r["txtDescricao"], r["codLegislatura"]))
resumo("liquido < 0, por tipo e indTipoDocumento", [r for r in rows if D(r["vlrLiquido"]) < 0], lambda r: (r["txtDescricao"], r["indTipoDocumento"]))
resumo("documento < 0, por tipo", [r for r in rows if D(r["vlrDocumento"]) < 0], lambda r: r["txtDescricao"])
resumo("mes vazio ou 0, por tipo", [r for r in rows if (r["numMes"] or "").strip() in ("", "0")], lambda r: r["txtDescricao"])
resumo("ano diferente do arquivo, por numAno", [r for r in rows if (r["numAno"] or "").strip() != str(ANO)], lambda r: r["numAno"])
print("exemplos sem ideCadastro (campos não pessoais):")
for r in [r for r in rows if sem_id(r)][:8]:
    print("  ", {k: r[k] for k in ("txNomeParlamentar", "nuDeputadoId", "sgUF", "codLegislatura", "txtDescricao", "numMes", "ideDocumento", "vlrDocumento", "vlrLiquido") if k in r})

def api(id_):
    out, pag = [], 1
    while True:
        d = fontes.baixar_json(f"{fontes.API}/deputados/{id_}/despesas?ano={ANO}&itens=100&pagina={pag}")["dados"]
        out += d
        if len(d) < 100:
            return out
        pag += 1; time.sleep(0.3)

for id_ in IDS:
    mine = [r for r in rows if (r["ideCadastro"] or "").strip() == str(id_)]
    nome = mine[0]["txNomeParlamentar"] if mine else None
    resumo(f"CSV {id_} (ideCadastro), por tipo", mine, lambda r: r["txtDescricao"])
    if nome:
        resumo(f"CSV {id_} pelo nome {nome}, por (tipo, ideCadastro, nuDeputadoId)",
               [r for r in rows if r["txNomeParlamentar"] == nome],
               lambda r: (r["txtDescricao"], r["ideCadastro"], r.get("nuDeputadoId")))
    a = api(id_)
    c = collections.defaultdict(lambda: [0, Decimal(0), Decimal(0), Decimal(0)])
    for x in a:
        k = c[x["tipoDespesa"]]; k[0] += 1
        k[1] += Decimal(str(x["valorDocumento"] or 0)); k[2] += Decimal(str(x["valorGlosa"] or 0)); k[3] += Decimal(str(x["valorLiquido"] or 0))
    print(f"--- API {id_}: {len(a)} itens, por tipo (n, documento, glosa, liquido)")
    for k, v in sorted(c.items()):
        print("  ", k, *v)
    api_ids = {str(x["codDocumento"]) for x in a}
    csv_ids = {r["ideDocumento"] for r in mine}
    print(f"   codDocumento só na API: {len(api_ids - csv_ids)}; só no CSV: {len(csv_ids - api_ids)}")
    todos_ids = collections.Counter(r["ideDocumento"] for r in rows)
    print(f"   dos só-na-API, quantos existem no CSV com outro ideCadastro: {sum(1 for i in api_ids - csv_ids if todos_ids[i])}")
    for r in mine[:3] + [r for r in mine if D(r["vlrLiquido"]) < 0][:5]:
        print("   CSV item:", {k: r[k] for k in ("txtDescricao", "numMes", "ideDocumento", "indTipoDocumento", "vlrDocumento", "vlrGlosa", "vlrLiquido", "vlrRestituicao")})
