"""Usa o app de verdade no navegador, com banco e mapa simulados. Rode: python3 radar/testes/tela.test.py [pasta das capturas]"""
import json, re, sys, threading, http.server, functools, pathlib, urllib.parse
from playwright.sync_api import sync_playwright
RAIZ = pathlib.Path(__file__).resolve().parents[1]; OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(RAIZ))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'
LA, LO = -16.3286, -48.9534
def no(i, dla, dlo, nome, **t): return {'type': 'node', 'id': i, 'lat': LA + dla, 'lon': LO + dlo, 'tags': {'name': nome, **{k.replace('__', ':'): v for k, v in t.items()}}}
MAPA = [no(1, .0012, .0008, 'Forno da Vila', shop='bakery', phone='+55 62 99999-1111', addr__street='Rua das Acácias', addr__housenumber='120', addr__suburb='Jundiaí'),
 no(2, -.0021, .0031, 'Clínica Bem Viver', amenity='clinic', phone='+55 62 3321-0000', website='https://bemviver.exemplo.br'), no(3, .0043, -.0027, 'Oficina do Tadeu', shop='car_repair'),
 no(4, -.0046, -.0034, 'Padaria Sol', shop='bakery', phone='(62) 3333-1111'), no(5, .0028, .0052, 'Studio Corte Certo', shop='hairdresser', contact__whatsapp='+5562988887777'),
 no(6, -.0012, -.0049, 'Pet Amigo', shop='pet', phone='62 99123-4567'), no(7, .0061, .0019, 'Ateliê Linha Fina', shop='tailor'), no(8, .0005, .0065, 'Prefeitura', office='government'),
 no(9, -.0062, .0041, 'Academia Pulso', leisure='fitness_centre', phone='62 98111-2222'), no(10, .0017, -.0061, 'Martins Advocacia', office='lawyer'), no(11, -.0033, .0008, 'Mercado Três Irmãos', shop='supermarket', phone='62 3311-9090'),
 no(12, .0035, .0011, 'Tintas Cerrado', shop='paint', phone='62 99555-1212'), no(13, -.0007, .0022, "<img src=x onerror=window.xss=1>", shop='gift')]
def novo_banco():
    return {'leads': {'L1': {'nome': 'Boutique Aurora', 'telefone': '(62) 99777-0000', 'etapa': 'qualif', 'criadoEm': '2026-12-10T10:00', 'ultimoContato': '2026-12-14T16:20', 'nicho': 'moda', 'conversa': [{'de': 'rb', 'txt': 'Olá, Boutique Aurora! Posso te mandar uma proposta?', 'em': '2026-12-14T16:20'}, {'de': 'cli', 'txt': 'Bom dia! Quanto custa por mês?', 'em': '2026-12-15T09:05'}]},
        'L2': {'nome': 'Pet Amigo', 'telefone': '(62) 99123-4567', 'etapa': 'novo', 'criadoEm': '2026-12-01T10:00', 'ultimoContato': '2026-12-01T10:00', 'seqPasso': 1, 'seqProx': '2026-12-04', 'conversa': [{'de': 'rb', 'txt': 'Oi, Pet Amigo!', 'em': '2026-12-01T10:00'}]}}, 'empresas': {'E1': {'razao': 'PADARIA SOL LTDA', 'fantasia': 'Padaria Sol', 'telefone': '', 'whatsapp': ''}}}
def simula(ctx, banco, papel='gestor', dono=True, mapa_ok=True):
    st = {'mapa': mapa_ok, 'negar': False, 'wa': [], 'q': []}
    CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
    js = lambda r, d, s=200: r.fulfill(status=s, headers={**CORS, 'content-type': 'application/json'}, body=json.dumps(d))
    U = {'id': 'u1', 'aud': 'authenticated', 'role': 'authenticated', 'email': 'a@b.c', 'app_metadata': {}, 'user_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}
    def base(r):
        q = r.request; u = urllib.parse.urlparse(q.url); p = dict(urllib.parse.parse_qsl(u.query))
        if q.method == 'OPTIONS': return r.fulfill(status=204, headers=CORS)
        if '/token' in u.path:
            if q.post_data_json.get('password') != 'certa': return js(r, {'error': 'invalid_grant', 'error_description': 'Invalid login credentials'}, 400)
            return js(r, {'access_token': 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSIsImV4cCI6NDEwMjQ0NDgwMH0.x', 'token_type': 'bearer', 'expires_in': 360000, 'expires_at': 4102444800, 'refresh_token': 'r', 'user': U})
        if '/auth/' in u.path: return js(r, U)
        if '/membros' in u.path: return js(r, {'user_id': 'u1', 'org_id': 'o1', 'nome': 'Lucas' if dono else 'Outra', 'papel': papel, 'ativo': True, 'trocar_senha': False, 'dono': dono} if 'object' in q.headers.get('accept', '') else [{'user_id': 'u1', 'org_id': 'o1', 'nome': 'Lucas' if dono else 'Outra', 'papel': papel, 'ativo': True, 'trocar_senha': False, 'dono': dono}])
        if '/functions/' in u.path:
            b = q.post_data_json
            return js(r, {'emails': ['contato@bemviver.exemplo.br'], 'was': ['62996660000'], 'redes': {'instagram': 'https://instagram.com/bemviver'}, 'cnpj': {'cnpj': '11222333000181', 'situacao': 'ATIVA', 'porte': 'ME', 'simples': True, 'mei': False, 'abertura': '2015-02-01', 'socios': ['MARIA SOUZA'], 'telefones': []}})
        if '/docs' in u.path:
            if q.method == 'POST':
                if st['negar']: return js(r, {'code': '42501', 'message': 'new row violates row-level security policy'}, 403)
                for x in q.post_data_json: assert x['org_id'] == 'o1' and 'id' not in x['data']; banco.setdefault(x['col'], {})[x['id']] = x['data']
                return r.fulfill(status=201, headers=CORS)
            c = banco.get(p['col'][3:], {})
            if 'id' in p: i = p['id'][3:]; return js(r, [{'data': c[i]}] if i in c else [])
            return js(r, [{'id': k, **v} if p['col'] == 'eq.empresas' else {'id': k, 'data': v} for k, v in sorted(c.items())])
        return js(r, {}, 404)
    def mapa(r):
        st['q'].append(urllib.parse.unquote(r.request.post_data or '')); return js(r, {'elements': MAPA}) if st['mapa'] else r.fulfill(status=504, headers=CORS)
    ctx.route(re.compile(r'supabase\.co'), base); ctx.route(re.compile(r'/api/interpreter'), mapa)
    ctx.route(re.compile(r'nominatim'), lambda r: js(r, [{'lat': '-16.34', 'lon': '-48.95', 'display_name': 'Avenida Brasil, Jundiaí, Anápolis, Goiás, Brasil'}]))
    ctx.route(re.compile(r'wa\.me'), lambda r: (st['wa'].append(urllib.parse.unquote(r.request.url)), r.fulfill(body='wa'))[1]); return st
feitos = []
def ok(nome, c): feitos.append((nome, bool(c))); print(('ok    ' if c else 'FALHA ') + nome)
def foto(p, n):
    if OUT: OUT.mkdir(parents=True, exist_ok=True); p.wait_for_timeout(450); p.screenshot(path=str(OUT / (n + '.png')))
def entra(p, s='certa'): p.fill('#eE', 'a@b.c'); p.fill('#eS', s); p.click('form button')
with sync_playwright() as pw:
    b = pw.chromium.launch(); cel = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='pt-BR', timezone_id='America/Sao_Paulo')
    banco = novo_banco(); cx = b.new_context(**cel, geolocation={'latitude': LA, 'longitude': LO}, permissions=['geolocation', 'clipboard-read', 'clipboard-write']); st = simula(cx, banco); p = cx.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e))); p.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '400' not in m.text and '403' not in m.text and '504' not in m.text and '42501' not in m.text else None)
    p.goto(URL); p.wait_for_selector('#fE'); foto(p, '01-entrada'); entra(p, 'errada'); p.wait_for_function("document.querySelector('.erro').textContent.includes('conferem')"); ok('senha errada mostra aviso', True)
    entra(p); p.wait_for_selector('.lista li'); foto(p, '02-radar'); t = p.inner_text('#lsR')
    ok('GPS abre o radar sozinho', 'Minha localização' in p.inner_text('#lcN')); ok('esconde órgão público, cliente e quem já está no funil', all(x not in t for x in ['Prefeitura', 'Padaria Sol', 'Pet Amigo'])); ok('nome malicioso não executa', p.evaluate('window.xss') is None)
    p.click('[data-a=raio][data-v="300"]'); p.wait_for_function("document.querySelectorAll('.lista li').length<4 && document.querySelector('.lista li')"); ok('raio muda a consulta e a lista', 'around:300' in st['q'][-1]); p.click('[data-a=raio][data-v="1000"]'); p.wait_for_function("document.querySelectorAll('.lista li').length>5")
    n = len(st['q']); p.click('[data-a=raio][data-v="300"]'); p.click('[data-a=raio][data-v="1000"]'); ok('busca repetida não gasta internet', len(st['q']) == n)
    p.click('[data-a=nicho][data-v=saude]'); ok('filtro de ramo', p.locator('.lista li').count() == 1); p.click('[data-a=nicho][data-v=saude]')
    p.click('[data-a=novos]'); ok('mostra clientes e funil marcados', 'Cliente' in p.inner_text('#lsR') and 'No funil' in p.inner_text('#lsR')); p.click('[data-a=novos]')
    bx = p.locator('#cv').bounding_box(); w = bx['width']; R = w / 2 - 14; import math; d = 6371000 * math.radians(1); y = .0012 * d / 1000 * R; x = .0008 * d * math.cos(math.radians(LA)) / 1000 * R
    p.mouse.click(bx['x'] + w / 2 + x, bx['y'] + w / 2 - y); p.wait_for_selector('.fl h2'); ok('tocar no ponto do radar abre a empresa certa', p.inner_text('.fl h2') == 'Forno da Vila'); foto(p, '03-ficha')
    p.go_back(); p.wait_for_selector('#folha', state='hidden'); ok('voltar do celular fecha a ficha', True)
    p.click('text=Clínica Bem Viver'); p.wait_for_selector('text=MARIA SOUZA'); tx = p.input_value('#fTx'); ok('completa dados pelo site e troca fixo por WhatsApp', '(62) 99666-0000' in p.inner_text('.dados')); ok('bot escolhe a mensagem de saúde', 'clínicas' in tx and '[[' not in tx and '{' not in tx); foto(p, '04-ficha-completa')
    with cx.expect_page() as ab: p.click('[data-a=coletaChama]')
    ab.value.wait_for_load_state(); ab.value.close(); p.bring_to_front(); p.wait_for_selector('[data-a=pendSim]'); ok('coletar abre o WhatsApp certo com a mensagem', 'wa.me/5562996660000?text=' in st['wa'][-1] and 'Bem Viver' in st['wa'][-1]); foto(p, '05-confirmar')
    lead = lambda nome: next((v for v in banco['leads'].values() if v.get('nome') == nome), None)
    ok('contato gravado no funil do Gestor', lead('Clínica Bem Viver')['origem'] == 'Prospecção' and lead('Clínica Bem Viver')['cnpj'] == '11222333000181'); ok('não marca como enviado antes de confirmar', not lead('Clínica Bem Viver').get('seqPasso'))
    p.click('[data-a=pendSim]'); p.wait_for_function("document.querySelector('#aviso').textContent.includes('Lembro')"); ok('confirmar agenda lembrete e conta no limite', lead('Clínica Bem Viver')['seqPasso'] == 1 and lead('Clínica Bem Viver')['seqProx'] and len(banco['leads']['_campanha']['log']) == 1)
    p.click('text=Oficina do Tadeu'); p.wait_for_selector('#ffN'); ok('sem telefone não oferece envio', p.locator('[data-a=coletaChama]').count() == 0); p.fill('#ffN', '123'); p.click('#fF button'); ok('telefone inválido é recusado', p.locator('#ffN').count() == 1); p.fill('#ffN', '62 98765-4321'); p.click('#fF button'); p.wait_for_selector('[data-a=coletaChama]'); ok('telefone digitado libera o envio', True)
    p.fill('#fcN', '11.222.333/0001-80'); p.click('#fC button'); ok('CNPJ inválido é recusado', 'não confere' in p.inner_text('#aviso')); p.click('[data-a=descarta]'); p.wait_for_selector('#folha', state='hidden'); ok('descartar tira da lista e grava', 'Oficina do Tadeu' not in p.inner_text('#lsR') and banco['leads']['_descartados']['lista'][0]['n'] == 'oficinadotadeu')
    p.click('[aria-label="Coletar Ateliê Linha Fina"]'); p.wait_for_function("!document.querySelector('#lsR').innerText.includes('Ateliê')"); ok('coleta rápida pelo +', lead('Ateliê Linha Fina'))
    p.click('[data-a=lote]'); p.click('[data-a=loteOk]'); p.wait_for_selector('#folha', state='hidden'); ok('coleta várias de uma vez', all(lead(x) for x in ['Forno da Vila', 'Studio Corte Certo', 'Academia Pulso']) and len([v for v in banco['leads'].values() if v.get('nome') == 'Forno da Vila']) == 1)
    p.click('[data-a=aba][data-v=conversas]'); p.wait_for_selector('#lsC li'); ok('quem espera resposta vem primeiro', 'Boutique Aurora' in p.locator('#lsC li').first.inner_text()); foto(p, '06-conversas')
    p.fill('#cvQ', 'aurora'); ok('busca de contato', p.locator('#lsC li').count() == 1); p.fill('#cvQ', ''); p.click('text=Boutique Aurora'); p.click('[data-a=botResp]'); ok('bot responde sobre preço', 'proposta certinha' in p.input_value('#sgT')); foto(p, '07-bot')
    banco['leads']['L1']['valor'] = 350
    with cx.expect_page() as ab: p.click('[data-a=sugEnv]')
    ab.value.close(); p.bring_to_front(); p.click('[data-a=pendSim]'); p.wait_for_function("document.querySelectorAll('.b').length===3"); ok('resposta gravada sem apagar o que mudou no Gestor', banco['leads']['L1']['valor'] == 350 and banco['leads']['L1']['conversa'][-1]['de'] == 'rb')
    p.click('[data-a=lado][data-v=cli]'); p.evaluate("navigator.clipboard.writeText('Não tenho interesse, obrigada')"); p.click('[data-a=cola]'); p.wait_for_function("document.querySelector('#mTx').value.length>5"); p.click('#fM .on'); p.wait_for_selector('#sgT'); ok('cola a resposta do cliente e entende a recusa', 'Não vou mais enviar' in p.input_value('#sgT'))
    with cx.expect_page() as ab: p.click('[data-a=sugEnv]')
    ab.value.close(); p.bring_to_front(); p.click('[data-a=pendSim]'); p.wait_for_function("document.querySelector('#cvE').value==='perdido'"); p.wait_for_timeout(200); ok('recusa encerra e não volta no radar', any(x['n'] == 'boutiqueaurora' for x in banco['leads']['_descartados']['lista']))
    p.click('[data-a=sairConv]'); p.wait_for_selector('#lsC li'); p.click('#lsC >> text=Pet Amigo'); p.click('[data-a=toque]'); ok('2º toque sugerido na data', 'retomar' in p.input_value('#sgT')); p.click('[data-a=sugX]')
    p.fill('#mTx', 'Teste à mão')
    with cx.expect_page() as ab: p.click('#fM .on')
    ab.value.close(); p.bring_to_front(); p.click('[data-a=pendNao]'); p.wait_for_timeout(300); ok('"Não enviei" não grava nada', len(banco['leads']['L2']['conversa']) == 1)
    p.click('[data-a=dados]'); p.fill('#d_contato', 'Ana'); p.click('#fD .pri'); p.wait_for_selector('#folha', state='hidden'); ok('edita os dados do contato', banco['leads']['L2']['contato'] == 'Ana')
    p.select_option('#cvE', 'proposta'); p.wait_for_function("document.querySelector('#aviso').textContent.includes('Proposta')"); ok('muda a etapa', banco['leads']['L2']['etapa'] == 'proposta')
    st['negar'] = True; p.select_option('#cvE', 'ganho'); p.wait_for_function("document.querySelector('#aviso').textContent.includes('não pode')"); ok('falha ao gravar avisa e desfaz', p.input_value('#cvE') == 'proposta'); st['negar'] = False
    p.go_back(); p.wait_for_selector('.abas'); p.click('[data-a=aba][data-v=ajustes]'); foto(p, '08-ajustes'); ok('ajustes mostra o uso do dia', '1 de 10' in p.inner_text('#tela')); p.click('[data-a=bot]'); ok('desliga o bot', p.get_attribute('[data-a=bot]', 'aria-checked') == 'false')
    p.click('[data-a=aba][data-v=radar]'); p.click('[data-a=local]'); p.fill('#lcQ', 'Av Brasil'); p.click('#fL button'); p.click('[data-a=usaLocal]'); p.wait_for_function("document.querySelector('#lcN').textContent.includes('Avenida Brasil')"); ok('busca por endereço', '-16.340000' in st['q'][-1])
    st['mapa'] = False; p.click('[data-a=raio][data-v="5000"]'); p.wait_for_selector('[data-a=repete]'); ok('mapa fora do ar mostra erro com saída', True); st['mapa'] = True; p.click('[data-a=repete]'); p.wait_for_selector('.resumo'); ok('tentar de novo funciona', True)
    for W in (320, 360, 390):
        p.set_viewport_size({'width': W, 'height': 700}); ok(f'sem rolagem lateral em {W}px', p.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("#tela").scrollWidth<=innerWidth'))
    ok('toques com 44px ou mais', p.evaluate("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<43.5).length") == 0); p.click('[data-a=aba][data-v=ajustes]'); p.click('[data-a=sairP]'); p.click('[data-a=sair]'); p.wait_for_selector('#fE'); ok('sair', True); ok('nenhum erro no navegador', not errs); print(errs[:5])
    # app pausado pelo celular antes de gravar
    bk = novo_banco(); c5 = b.new_context(**cel, geolocation={'latitude': LA, 'longitude': LO}, permissions=['geolocation']); s5 = simula(c5, bk); p5 = c5.new_page(); p5.goto(URL); entra(p5); p5.wait_for_selector('.lista li'); s5['negar'] = True; p5.click('text=Forno da Vila')
    with c5.expect_page() as ab: p5.click('[data-a=coletaChama]')
    ab.value.close(); s5['negar'] = False; p5.reload(); p5.wait_for_selector('[data-a=pendSim]'); ok('contato não se perde se o app for pausado', any(v.get('nome') == 'Forno da Vila' for v in bk['leads'].values()))
    c2 = b.new_context(**cel); simula(c2, novo_banco()); p2 = c2.new_page(); p2.goto(URL); entra(p2); p2.wait_for_selector('text=De onde começar?'); foto(p2, '09-sem-gps'); p2.click('#lsR [data-a=gps]'); p2.wait_for_selector('#lcQ'); ok('GPS bloqueado leva ao endereço', 'bloqueada' in p2.inner_text('.fl')); p2.click('[data-a=centroP]'); p2.wait_for_selector('.lista li'); ok('começa pelo centro da cidade', True)
    for pa, d in (('colaborador', True), ('gestor', False)):
        c3 = b.new_context(**cel); simula(c3, novo_banco(), pa, d); p3 = c3.new_page(); p3.goto(URL); entra(p3); p3.wait_for_selector('text=Sem acesso'); ok(f'bloqueia {pa}{"" if d else " que não é o dono"}', True)
    c4 = b.new_context(viewport={'width': 1366, 'height': 820}, locale='pt-BR', timezone_id='America/Sao_Paulo', geolocation={'latitude': LA, 'longitude': LO}, permissions=['geolocation']); simula(c4, novo_banco()); p4 = c4.new_page(); p4.goto(URL); entra(p4); p4.wait_for_selector('.lista li'); foto(p4, '10-pc-radar'); p4.click('[data-a=aba][data-v=conversas]'); p4.click('text=Boutique Aurora'); p4.click('[data-a=botResp]'); foto(p4, '11-pc-conversas'); ok('no computador, lista e conversa lado a lado', p4.locator('#lsC').is_visible() and p4.locator('#sgT').is_visible()); b.close()
f = [n for n, c in feitos if not c]; print(f'\n{len(feitos) - len(f)} de {len(feitos)} passaram'); sys.exit(bool(f))
