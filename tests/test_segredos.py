"""A senha do banco nunca pode aparecer em logs nem na tabela execucoes_ingestao."""

import pytest

from politicagem_ingest import banco

URL_RUIM = "postgresql://postgres.abcd:Ab12cd34%Ef56gh78@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
URL_BOA = "postgresql://postgres.abcd:Ab12cd34Ef56gh78@127.0.0.1:1/postgres"


def test_url_mal_formatada_nao_vaza_senha(monkeypatch, capsys):
    monkeypatch.setenv("SUPABASE_DB_URL", URL_RUIM)
    with pytest.raises(SystemExit) as erro:
        banco.conectar()
    mensagem = str(erro.value)
    assert "mal formatada" in mensagem
    for trecho in ("Ab12cd34", "Ef56gh78"):
        assert trecho not in mensagem


def test_falha_de_conexao_nao_vaza_senha(monkeypatch):
    monkeypatch.setenv("SUPABASE_DB_URL", URL_BOA)
    with pytest.raises(SystemExit) as erro:
        banco.conectar()
    assert "Ab12cd34Ef56gh78" not in str(erro.value)


def test_ocultar_remove_senha_inteira_e_pedacos():
    texto = f'invalid percent-encoded token: "34%Ef56gh78" in {URL_RUIM} senha Ab12cd34%Ef56gh78'
    limpo = banco.ocultar(texto, URL_RUIM)
    assert "Ab12cd34" not in limpo and "Ef56gh78" not in limpo


def test_ocultar_sem_url_nao_muda_texto():
    assert banco.ocultar("nada a esconder", "") == "nada a esconder"
