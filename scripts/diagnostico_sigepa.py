"""Diagnóstico temporário (só leitura): SIGEPA por mês no arquivo anual x API."""
import collections, csv, io, sys, time
from decimal import Decimal
from politicagem_ingest import fontes

ano = int(sys.argv[1]); ids = sys.argv[2:]
raw = fontes.ler_zip_unico(fontes.baixar(fontes.url_despesas(ano), timeout=300)).decode("utf-8-sig")
rows = [r for r in csv.DictReader(io.StringIO(raw, newline=""), delimiter=";") if "SIGEPA" in (r["txtDescricao"] or "")]
m = collections.defaultdict(lambda: [0, Decimal(0)])
for r in rows:
    x = m[int(r["numMes"])]; x[0] += 1; x[1] += Decimal(r["vlrLiquido"] or 0)
print(f"=== {ano} CSV SIGEPA por mês:", {k: (v[0], str(v[1])) for k, v in sorted(m.items())})
for id_ in ids:
    csvm = collections.defaultdict(Decimal)
    for r in rows:
        if r["ideCadastro"] == id_: csvm[int(r["numMes"])] += Decimal(r["vlrLiquido"] or 0)
    apim = collections.defaultdict(Decimal); pag = 1; n = 0
    while True:
        d = fontes.baixar_json(f"{fontes.API}/deputados/{id_}/despesas?ano={ano}&itens=100&pagina={pag}")["dados"]
        for x in d:
            n += 1
            if "SIGEPA" in x["tipoDespesa"]: apim[x["mes"]] += Decimal(str(x["valorLiquido"]))
        if len(d) < 100: break
        pag += 1; time.sleep(0.3)
    print(f"--- {id_} ({n} itens API) mês: CSV | API")
    for k in sorted(set(csvm) | set(apim)):
        print(f"   {k}: {csvm[k]} | {apim[k]}")
