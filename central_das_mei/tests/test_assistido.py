"""Sessão assistida contra um PGMEI FALSO local (o captcha é 'resolvido' pelo próprio site de teste)."""
import os
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest

from dasmei.assistido import SessaoAssistida
from dasmei.cnpj import formatar
from dasmei.motor import Motor
from tests.apoio import CNPJ_A, CNPJ_B, CNPJ_C, pdf_das, pdf_texto
from tests.conftest import HOJE

pytest.importorskip("playwright")
EXE = os.environ.get("DASMEI_TEST_CHROMIUM", "/opt/pw-browsers/chromium")
CANAL = os.environ.get("DASMEI_TEST_CANAL")     # "chrome" ou "msedge": usa o navegador instalado no computador


SEM_TELA = sys.platform.startswith("linux") and not os.environ.get("DISPLAY")


def abrir(pw):
    """Com janela, como no PC do escritório (no Linux, use xvfb-run); sem tela disponível, roda sem janela."""
    if CANAL:
        return pw.chromium.launch(headless=SEM_TELA, channel=CANAL)
    return pw.chromium.launch(headless=SEM_TELA, **({"executable_path": EXE} if Path(EXE).exists() else {}))


# Espera o CNPJ ser preenchido, como a pessoa faria: no Windows, a primeira abertura do navegador é lenta.
IDENT = """<html><body><h1>PGMEI (falso)</h1><input id="cnpj" name="cnpj"><div id="captcha">captcha</div>
<script>const t=setInterval(()=>{const v=document.getElementById('cnpj').value.replace(/\\D/g,'');
 if(v.length===14){clearInterval(t);location.href='/emitir?cnpj='+v}},600)</script></body></html>"""


# como o PGMEI falso entrega o DAS depois de "emitir" (CNPJ é trocado pelo do cliente)
MODOS = {
    "inline": "location.href='/das.pdf?cnpj=CNPJ'",
    "nova_aba": "window.open('/das.pdf?cnpj=CNPJ')",
    "post": "envia('')",
    "post_nova_aba": "envia('_blank')",
    "redireciona": "location.href='/ir?cnpj=CNPJ'",
    "download": "const a=document.createElement('a');a.href='/das.pdf?d=1&cnpj=CNPJ';a.download='das.pdf';document.body.appendChild(a);a.click()",
    "outro": "location.href='/das.pdf?outro=1&cnpj=CNPJ'",
    "sem_cnpj": "location.href='/das.pdf?tipo=sem_cnpj&cnpj=CNPJ'",
    "sem_texto": "location.href='/das.pdf?tipo=sem_texto&cnpj=CNPJ'",
    "nada": "",
}
# PDFs que não identificam o cliente: um legível (com período e valor, mas sem CNPJ) e um só com imagem, sem texto
PDFS_SEM_DONO = {
    "sem_cnpj": pdf_texto(["Comprovante de Arrecadacao do Simples Nacional", "Periodo de Apuracao Outubro/2026",
                           "Pagar este documento ate 20/11/2026", "Valor Total do Documento 81,05"]),
    "sem_texto": pdf_texto([""]),
}
ENVIA = """function envia(alvo){const f=document.createElement('form');f.method='post';f.action='/das.pdf';f.target=alvo;
 f.innerHTML='<input name="cnpj" value="CNPJ">';document.body.appendChild(f);f.submit()}"""


class _Site:
    """PGMEI falso servido por HTTP de verdade em 127.0.0.1 (downloads reais)."""
    def __init__(self):
        import http.server
        import threading
        self.modo = {}
        self.pedidos = []     # (método, caminho) de cada pedido que chegou
        site = self

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _env(self, ct, corpo, extra=None):
                self.send_response(200)
                self.send_header("Content-Type", ct)
                for k, v in (extra or {}).items():
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(corpo)))
                self.end_headers()
                self.wfile.write(corpo)

            def do_POST(self):
                self._responder(self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode())

            def do_GET(self):
                self._responder("")

            def _responder(self, formulario):
                u = urlparse(self.path)
                q = {k: v[0] for k, v in parse_qs(formulario or u.query).items()}
                site.pedidos.append((self.command, u.path))
                if u.path == "/ir":
                    self.send_response(302)
                    self.send_header("Location", "/das.pdf?cnpj=" + q["cnpj"])
                    self.send_header("Content-Length", "0")
                    return self.end_headers()
                if u.path == "/ir-pagina":
                    self.send_response(303)
                    self.send_header("Location", "/pagina")
                    self.send_header("Content-Length", "0")
                    return self.end_headers()
                if u.path == "/pagina":
                    return self._env("text/html; charset=utf-8", "<h1>Situação</h1>".encode(),
                                     {"X-Teste": "intacto", "Set-Cookie": "sessao=1; Path=/"})
                if u.path == "/cai":
                    self.close_connection = True      # fecha sem responder: erro de rede no navegador
                    return None
                if u.path == "/Identificacao":
                    return self._env("text/html", IDENT.encode())
                if u.path == "/emitir":
                    js = MODOS[site.modo.get(q["cnpj"], "inline")]
                    pg = f"<html><body>Emitir<script>{ENVIA};setTimeout(()=>{{{js}}},300)</script></body></html>"
                    return self._env("text/html", pg.replace("CNPJ", q["cnpj"]).encode())
                if u.path == "/das.pdf":
                    c = CNPJ_C if q.get("outro") else q["cnpj"]
                    h = {"Content-Disposition": "attachment; filename=das.pdf"} if q.get("d") else {}
                    if q.get("tipo"):
                        return self._env("application/pdf", PDFS_SEM_DONO[q["tipo"]], h)
                    return self._env("application/pdf", pdf_das(c, 2026, 10, "2026-11-20", 81.05, "07202" + c[:12]), h)
                corpo = b"nao existe"      # sem corpo, o proprio Chrome troca o 404 por uma pagina de erro
                self.send_response(404)
                self.send_header("Content-Length", str(len(corpo)))
                self.end_headers()
                self.wfile.write(corpo)

        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.srv.server_address[1]}"
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()


@pytest.fixture(scope="module")
def pgmei():
    s = _Site()
    yield s
    s.srv.shutdown()


def sessao(cfg, banco, gestor, pgmei, modo, **kw):
    pgmei.modo = modo
    pgmei.pedidos.clear()
    return SessaoAssistida(cfg, banco, gestor, url=pgmei.url + "/Identificacao", abrir=abrir,
                           preparar_contexto=lambda ctx: None, hoje=lambda: HOJE, espera_proximo=0.5,
                           timeout_cliente=kw.pop("timeout", 20), **kw)


def test_sessao_captura_pdf_visualizado_e_baixado(cfg, banco, gestor, pgmei):
    cfg.serpro_ambiente = "nenhum"
    r = sessao(cfg, banco, gestor, pgmei, {CNPJ_A: "inline", CNPJ_B: "download"}).executar()
    assert r["estado"] == "concluida" and r["processados"] == 2 and r["pdfs_baixados"] == 2
    for c in (CNPJ_A, CNPJ_B):
        g = banco.guias(c, "202610")
        assert len(g) == 1 and g[0]["status"] == "guia_baixada" and g[0]["vencimento"] == "2026-11-20"
        p = Path(g[0]["arquivo"])
        assert p.exists() and p.parts[-4:-1] == (c, "2026", "OUTUBRO")
        assert banco.competencia(c, "202610")["status"] == "pendente"      # baixada ≠ paga
    d = gestor.ler_doc("dasmei_clientes", "e1")
    assert d["ultimaConsulta"] and d["guiasBaixadas"] == 1 and d["precisaGuia"] == []
    assert gestor.ler_doc("das", "e1_2026-10")["emitida"]
    assert gestor.ler_doc("dasmei_execucoes", r["id"])["origem"] == "assistida"
    assert r["revisao_n"] == 1     # e4 com CNPJ inválido no cadastro


def test_pdf_de_outro_cnpj_e_recusado(cfg, banco, gestor, pgmei):
    s = sessao(cfg, banco, gestor, pgmei, {CNPJ_A: "outro"}, timeout=4)
    registros = anotar_registros(s)
    r = s.executar(somente=["e1"])
    # o PDF chegou de verdade e foi recusado pelo CNPJ, não por ter se perdido no caminho
    assert len(registros) == 1 and not registros[0][0] and formatar(CNPJ_C) in registros[0][1]
    assert not banco.guias(CNPJ_A) and not banco.guias(CNPJ_C)
    assert not list(Path(cfg.pasta_documentos).rglob("*.pdf"))
    assert r["processados"] == 0 and {f["estado"] for f in banco.fila_total(r["id"])} == {"pulado"}


def test_pdf_legivel_sem_cnpj_e_recusado(cfg, banco, gestor, pgmei):
    s = sessao(cfg, banco, gestor, pgmei, {CNPJ_A: "sem_cnpj"}, timeout=4)
    registros = anotar_registros(s)
    r = s.executar(somente=["e1"])
    assert len(registros) == 1                       # chegou ao registro uma vez; não se perdeu no caminho
    ok, msg = registros[0]
    assert not ok and "não traz o CNPJ" in msg and "Nada foi salvo" in msg
    assert not banco.guias(CNPJ_A)
    assert not list(Path(cfg.pasta_documentos).rglob("*.pdf"))
    assert r["pdfs_baixados"] == 0 and r["guias_emitidas"] == 0
    assert r["processados"] == 0 and {f["estado"] for f in banco.fila_total(r["id"])} == {"pulado"}


def test_pdf_sem_texto_legivel_e_aceito_com_revisao(cfg, banco, gestor, pgmei):
    s = sessao(cfg, banco, gestor, pgmei, {CNPJ_A: "sem_texto"}, timeout=8)
    registros = anotar_registros(s)
    r = s.executar(somente=["e1"])
    assert len(registros) == 1
    ok, msg = registros[0]
    assert ok and "Conferir" in msg and "sem texto legível" in msg
    guia, = banco.guias(CNPJ_A, "202610")            # sem período no PDF, fica no mês pedido
    assert Path(guia["arquivo"]).read_bytes() == PDFS_SEM_DONO["sem_texto"]
    assert r["pdfs_baixados"] == 1
    assert any("sem texto legível" in str(x) for x in r["revisao"])


def anotar_registros(s):
    """Guarda o resultado (ok, mensagem) de cada PDF que chegou ao registro."""
    original, registros = s.registrar_pdf, []

    def registrar(item, dados):
        registros.append(original(item, dados))
        return registros[-1]
    s.registrar_pdf = registrar
    return registros


@pytest.mark.parametrize("modo,metodo", [("inline", "GET"), ("nova_aba", "GET"), ("post", "POST"),
                                         ("post_nova_aba", "POST"), ("redireciona", "GET")])
def test_pdf_aberto_na_tela_e_salvo_com_um_pedido_so(cfg, banco, gestor, pgmei, modo, metodo):
    s = sessao(cfg, banco, gestor, pgmei, {CNPJ_A: modo}, timeout=8)
    registros = anotar_registros(s)
    r = s.executar(somente=["e1"])
    assert [ok for ok, _ in registros] == [True] and r["pdfs_baixados"] == 1
    assert Path(banco.guias(CNPJ_A, "202610")[0]["arquivo"]).read_bytes() == pdf_das(
        CNPJ_A, 2026, 10, "2026-11-20", 81.05, "07202" + CNPJ_A[:12])
    assert [p for p in pgmei.pedidos if p[1] == "/das.pdf"] == [(metodo, "/das.pdf")]
    assert pgmei.pedidos.count(("GET", "/ir")) == (1 if modo == "redireciona" else 0)


def test_cliente_que_nao_gera_pdf_fica_pulado(cfg, banco, gestor, pgmei):
    r = sessao(cfg, banco, gestor, pgmei, {CNPJ_A: "nada"}, timeout=2).executar(somente=["e1"])
    assert ("GET", "/emitir") in pgmei.pedidos and ("GET", "/das.pdf") not in pgmei.pedidos
    assert r["processados"] == 0 and {f["estado"] for f in banco.fila_total(r["id"])} == {"pulado"}


def test_o_que_nao_e_pdf_passa_intacto(cfg, banco, gestor, pgmei):
    from playwright.sync_api import Error, sync_playwright
    s = sessao(cfg, banco, gestor, pgmei, {})
    with sync_playwright() as pw:
        nav = abrir(pw)
        pausas, original = [], s._ao_pausar
        s._ao_pausar = lambda cdp, ev: (pausas.append(ev), original(cdp, ev))
        assert s._ligar_download_de_pdf(nav)
        pg = nav.new_page()
        for caminho in ("/pagina", "/ir-pagina"):
            resp = pg.goto(pgmei.url + caminho, timeout=5000)
            assert resp.status == 200 and pg.url == pgmei.url + "/pagina" and pg.inner_text("h1") == "Situação"
            assert resp.headers["x-teste"] == "intacto" and "content-disposition" not in resp.headers
        assert [c["name"] for c in pg.context.cookies()] == ["sessao"]
        assert pg.goto(pgmei.url + "/nao-existe", timeout=5000).status == 404
        with pytest.raises(Error, match="ERR_EMPTY_RESPONSE"):      # erro de rede: aparece logo, sem travar
            pg.goto(pgmei.url + "/cai", timeout=5000)
        pg.wait_for_url("chrome-error://**", timeout=5000)          # o Chrome mostra a página de erro dele (igual sem CDP)
        assert pg.goto(pgmei.url + "/pagina", timeout=5000).status == 200
        assert 303 in [ev.get("responseStatusCode") for ev in pausas]
        assert any(ev.get("responseErrorReason") for ev in pausas)
        nav.close()


class _CdpFalso:
    def __init__(self, falhas):
        self.falhas, self.enviados = falhas, []

    def send(self, metodo, params):
        self.enviados.append((metodo, params))
        if len(self.enviados) <= self.falhas:
            raise RuntimeError("falhou")


def test_resposta_pausada_e_sempre_liberada(cfg, banco, gestor, pgmei):
    s = sessao(cfg, banco, gestor, pgmei, {})
    pdf = {"requestId": "r1", "responseStatusCode": 200, "responseHeaders": [
        {"name": "content-type", "value": "Application/PDF;charset=x"}, {"name": "content-disposition", "value": "inline"}]}
    cdp = _CdpFalso(0)
    s._ao_pausar(cdp, pdf)
    (metodo, params), = cdp.enviados
    assert metodo == "Fetch.continueResponse" and params["responseCode"] == 200
    assert [h["value"] for h in params["responseHeaders"] if h["name"].lower() == "content-disposition"] == [
        'attachment; filename="das.pdf"']
    cdp = _CdpFalso(2)                                              # as duas primeiras tentativas falham
    s._ao_pausar(cdp, pdf)
    assert cdp.enviados[1:] == [("Fetch.continueResponse", {"requestId": "r1"}), ("Fetch.continueRequest", {"requestId": "r1"})]
    for ev in ({"responseHeaders": [{"nome": "quebrado"}]}, {"responseErrorReason": "Failed"},
               {"responseStatusCode": 302, "responseHeaders": [{"name": "Location", "value": "/x"}]},
               {**pdf, "responseStatusCode": 500},
               {**pdf, "responseHeaders": [pdf["responseHeaders"][0], {"name": "Content-Disposition", "value": "Attachment"}]}):
        cdp = _CdpFalso(0)
        s._ao_pausar(cdp, {**ev, "requestId": "r2"})
        assert cdp.enviados == [("Fetch.continueResponse", {"requestId": "r2"})]


def test_sem_cdp_a_sessao_segue_com_download(cfg, banco, gestor, pgmei):
    def abrir_sem_cdp(pw):
        nav = abrir(pw)

        def recusa():
            raise RuntimeError("sem CDP")
        nav.new_browser_cdp_session = recusa
        return nav
    s = sessao(cfg, banco, gestor, pgmei, {CNPJ_A: "download"}, timeout=8)
    s._abrir = abrir_sem_cdp
    r = s.executar(somente=["e1"])
    assert r["pdfs_baixados"] == 1 and "clique no botão de baixar" in s._ui["instrucao"]


def test_reserva_so_aceita_pdf_de_verdade(cfg, banco, gestor, pgmei):
    class Resp:
        headers = {"content-type": "application/pdf"}

        def __init__(self, corpo):
            self.corpo = corpo

        def body(self):
            return self.corpo
    s = sessao(cfg, banco, gestor, pgmei, {})
    s._ao_responder(Resp(b"<!doctype html><embed type='application/pdf'>"))
    assert s._capturas == []
    s._ao_responder(Resp(b"%PDF-1.4 x"))
    assert s._capturas == [b"%PDF-1.4 x"]


def test_fila_pula_quem_ja_tem_guia_ou_pagou(cfg, banco, gestor, pgmei):
    s = sessao(cfg, banco, gestor, pgmei, {})
    s.executar(somente=["e1"])
    gestor.gravar("dasmei_pagamentos", "e2_2026-10", {"data": "2026-11-10", "por": "Thais", "em": "2026-11-19T09:00"})
    fila, _, _ = sessao(cfg, banco, gestor, pgmei, {}).montar_fila()
    assert fila == []


def test_barra_de_instrucoes_aparece(cfg, banco, gestor, pgmei):
    from playwright.sync_api import sync_playwright
    s = sessao(cfg, banco, gestor, pgmei, {})
    s._ui = {"titulo": "cliente 1 de 1", "nome": "Alfa <Doces>", "cnpj": "11.222.333/0001-81", "instrucao": "faça X",
             "botoes": ["pular", "parar"]}
    with sync_playwright() as pw:
        nav = abrir(pw)
        ctx = nav.new_context()
        from dasmei.assistido import BARRA_JS
        ctx.expose_binding("dasmeiEstado", s._estado)
        ctx.expose_binding("dasmeiAcao", s._set_acao)
        ctx.add_init_script(BARRA_JS)
        pg = ctx.new_page()
        pg.goto(pgmei.url + "/Identificacao")
        pg.wait_for_selector("#dasmei-barra")
        txt = pg.inner_text("#dasmei-barra")
        assert "Alfa <Doces>" in txt and "11.222.333/0001-81" in txt and "Pular cliente" in txt
        pg.click("#dasmei-barra button[data-a=pular]")
        pg.wait_for_timeout(200)
        assert s._acao == "pular"
        assert pg.input_value("#cnpj") == ""       # a barra não mexe no formulário do PGMEI
        nav.close()


# ---------- rotina diária sem SERPRO ----------
def test_rotina_sem_serpro(cfg, banco, gestor):
    cfg.serpro_ambiente = "nenhum"
    m = Motor(cfg, banco, gestor, lambda: None, hoje=lambda: HOJE, dormir=lambda s: None, aleatorio=lambda a, b: a)
    r = m.executar("agendada")
    assert r["estado"] == "concluida" and r["guias_emitidas"] == 0 and r["guias_para_sessao_assistida"] == 2
    cs = {x["pa"]: x["status"] for x in banco.competencias(CNPJ_A)}
    assert cs == {"202608": "nao_consultado", "202609": "nao_consultado", "202610": "pendente"}
    d = gestor.ler_doc("dasmei_clientes", "e1")
    assert d["situacao"] == "pendente" and d["precisaGuia"] == ["2026-10"] and not d["ultimaConsulta"]


def test_pagamento_informado_na_tela_e_desfeito(cfg, banco, gestor):
    cfg.serpro_ambiente = "nenhum"
    mk = lambda: Motor(cfg, banco, gestor, lambda: None, hoje=lambda: HOJE, dormir=lambda s: None, aleatorio=lambda a, b: a)
    gestor.gravar("dasmei_pagamentos", "e1_2026-10", {"data": "2026-11-15", "valor": 81.05, "por": "Thais",
                                                     "em": "2026-11-19T10:00", "obs": "comprovante no WhatsApp"})
    mk().executar("manual")
    c = banco.competencia(CNPJ_A, "202610")
    assert c["status"] == "pago_confirmado" and c["pago_em"] == "2026-11-15" and "Thais" in c["pago_evidencia"]
    d = gestor.ler_doc("dasmei_clientes", "e1")
    assert d["situacao"] == "consultado" and d["precisaGuia"] == []
    del gestor.docs["dasmei_pagamentos"]["e1_2026-10"]
    mk().executar("manual")
    c = banco.competencia(CNPJ_A, "202610")
    assert c["status"] == "pendente" and not c["pago_em"]
