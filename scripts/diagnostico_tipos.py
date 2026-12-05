"""Diagnóstico temporário (só leitura): tipos de despesa de passagem aérea em cada arquivo anual."""
import collections, csv, io, sys
from decimal import Decimal
from politicagem_ingest import fontes

ini, fim = (int(x) for x in sys.argv[1].split("-"))
for ano in range(ini, fim + 1):
    raw = fontes.ler_zip_unico(fontes.baixar(fontes.url_despesas(ano), timeout=300)).decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(raw, newline=""), delimiter=";"))
    c = collections.defaultdict(lambda: [0, Decimal(0), Decimal(0), 0])
    ids = set()
    for r in rows:
        ids.add(r["ideCadastro"])
        t = r["txtDescricao"] or ""
        if "PASSA" in t.upper() or "AUX" in t.upper() or "BILHETE" in t.upper() or "AÉRE" in t.upper():
            x = c[t]; x[0] += 1
            try:
                x[1] += Decimal(r["vlrDocumento"] or 0); x[2] += Decimal(r["vlrLiquido"] or 0)
                if Decimal(r["vlrLiquido"] or 0) < 0: x[3] += 1
            except Exception:
                pass
    print(f"=== {ano}: {len(rows)} linhas, {len(ids)} ideCadastro distintos")
    for k, x in sorted(c.items()):
        print(f"   {k}: n={x[0]} doc={x[1]} liq={x[2]} liq<0={x[3]}")
