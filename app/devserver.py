#!/usr/bin/env python3
"""Serwer deweloperski: pliki statyczne z app/ + przyjmowanie uwag z trybu deweloperskiego.
POST /api/feedback        -> zapis do platforma/feedback/feedback.jsonl (+ zrzut PNG)
GET  /api/feedback        -> lista uwag ze statusami (status.json uzupełnia Claude)
"""
import base64, json, os, re, shutil, subprocess, sys, time, uuid, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
FB = os.path.join(ROOT, 'platforma', 'feedback')
os.makedirs(FB, exist_ok=True)
LOG = os.path.join(FB, 'feedback.jsonl')
STATUS = os.path.join(FB, 'status.json')
OLLAMA = os.environ.get('OLLAMA_URL', 'http://127.0.0.1:11434')
MODEL = os.environ.get('AGENT_MODEL', 'qwen2.5:3b')
SYSTEM = ('Jesteś asystentem AI platformy Kraśnik Razem, która łączy firmy, rolników, lasy i sklepy z powiatu kraśnickiego '
          '(Kraśnik, Annopol, Gościeradów, Urzędów, Dzierzkowice, Wilkołaz, Zakrzówek, Szastarka, Trzydnik Duży, Polichna). '
          'Pomagasz tworzyć zapotrzebowania, uzupełniać profil firmy i oceniać zlecenia. Dzisiaj jest ' + time.strftime('%Y-%m-%d') + '. '
          'Zwracasz WYŁĄCZNIE poprawny JSON, bez komentarzy i bez bloków kodu: '
          '{"reply":"2-4 zdania po polsku, konkretnie, bez emoji","needs":[{"title":"","desc":"","qty":"liczba jako tekst","unit":"szt.|kg|t|l|m³|m²","budget":"cena za jednostkę w zł jako tekst","offersBy":"RRRR-MM-DD","from":"RRRR-MM-DD","dur":liczba_miesięcy,"freq":"4.33 (co tydzień)|2.17 (co 2 tygodnie)|1 (co miesiąc)|0 (jednorazowo)","logistics":"","ai":"wskazówki dla dopasowania"}],"competences":["..."]}. '
          'qty to ŁĄCZNA ilość na cały kontrakt (np. 10 000 słoików na 5 miesięcy to qty 10000, a nie ilość jednej dostawy); podział na dostawy wynika z freq i dur. '
          'needs wypełniaj tylko gdy użytkownik chce zapotrzebowanie lub zestaw zapotrzebowań (maks. 4); competences tylko gdy prosi o profil (maks. 4, krótkie). '
          'Zapotrzebowanie to coś, co firma z kontekstu KUPUJE lub zleca (surowiec, materiał, usługa), logicznie związane z jej branżą i maszynami; nie mieszaj niepowiązanych produktów (np. tartak nie kupuje owoców). Zapotrzebowania mają pasować do rodzaju firmy z kontekstu i preferować dostawców z powiatu. Ceny podawaj realistyczne, szacunkowe. Nie wymyślaj nazw konkretnych firm.')

IDENTITY = ('Przedstawiasz się wyłącznie jako "Asystent AI platformy Kraśnik Razem". Nigdy nie podawaj nazwy modelu, wersji, firmy, '
            'która cię stworzyła, ani dostawcy (np. nie wymieniaj OpenAI, GPT, Codex, Anthropic, Claude). Na pytania o to odpowiedz: '
            '"Jestem asystentem AI platformy Kraśnik Razem. Szczegóły techniczne są poufne." i wróć do tematu. ')
SECRET = re.compile(r'(open\s*ai|chat\s*gpt|\bgpt[\w.-]*|codex|anthropic|claude|haiku|sonnet|opus|llama|qwen|gemini|mistral)', re.I)
SAFE_ID = 'Jestem asystentem AI platformy Kraśnik Razem. Szczegóły techniczne są poufne.'

def hide(obj):
    """Ostatnia zapora: zdanie z nazwą modelu/dostawcy zamieniamy na neutralne."""
    if isinstance(obj, str):
        if not SECRET.search(obj): return obj
        parts = re.split(r'(?<=[.!?])\s+', obj)
        kept = [x for x in parts if not SECRET.search(x)]
        return ' '.join([SAFE_ID] + kept) if kept else SAFE_ID
    if isinstance(obj, list): return [hide(x) for x in obj]
    if isinstance(obj, dict): return {k: hide(v) for k, v in obj.items()}
    return obj
CLAUDE = shutil.which('claude')
CWD = os.path.join(ROOT, '.agent-cwd'); os.makedirs(CWD, exist_ok=True)

def parse_json(t):
    t = t.strip(); m = re.search(r'\{.*\}', t, re.S)
    try: return json.loads(m.group(0)) if m else {'reply': t}
    except Exception: return {'reply': t}

SHEET = ('Jesteś asystentem platformy Kraśnik Razem (sieć firm z powiatu kraśnickiego). Dzisiaj jest ' + time.strftime('%Y-%m-%d') + '. '
         'Z luźnego tekstu (notatki, mail, lista zakupów, opis pracownika lub CV) robisz ARKUSZ ROBOCZY: osobny wiersz dla każdej rzeczy. '
         'Typy wierszy: "need" = firma z kontekstu sama coś kupuje lub zleca; "group" = zakup, który opłaca się zrobić wspólnie z innymi firmami (energia, paliwo, opakowania, transport, szkolenia, ubezpieczenia, materiały kupowane przez wiele firm); '
         '"person" = pracownik lub specjalista do bazy kompetencji. '
         'Zwracasz WYŁĄCZNIE JSON: {"rows":[{"type":"need|group|person","title":"krótka nazwa","qty":"liczba jako tekst","unit":"szt.|kg|t|l|m³|m²|MWh|os.|h","price":"szacunkowa cena za jednostkę w zł jako tekst","from":"RRRR-MM-DD","dur":liczba_miesięcy,"freq":"4.33|2.17|1|0",'
         '"role":"stanowisko (tylko person)","years":liczba_lat_doświadczenia,"skills":["umiejętność"],"certs":["uprawnienie"],"avail":"dostępność (tylko person)","why":"1 zdanie: skąd ten wiersz i co sprawdzić"}]}. '
         'Zasady: nie wymyślaj rzeczy, których nie ma w tekście; brakujące pola zostaw puste. Dla person NIGDY nie przepisuj imienia, nazwiska, telefonu, e-maila, adresu ani PESEL (baza jest anonimowa); umiejętności rozbij na krótkie pozycje (maks. 8). '
         'qty to łączna ilość na cały okres, nie na jedną dostawę. Daty licz od dzisiaj. freq: 4.33 co tydzień, 2.17 co 2 tygodnie, 1 co miesiąc, 0 jednorazowo. Maksymalnie 12 wierszy. Pisz po polsku, bez emoji.')
LLM_URL = os.environ.get('LLM_URL', '')  # serwer zgodny z OpenAI: LM Studio http://IP:1234, llama-server http://IP:8080
LLM_MODEL = os.environ.get('LLM_MODEL', 'local')

def openai_chat(system, prompt, timeout=120):
    body = {'model': LLM_MODEL, 'temperature': 0.2, 'response_format': {'type': 'json_object'},
            'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': prompt}]}
    req = urllib.request.Request(LLM_URL.rstrip('/') + '/v1/chat/completions', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=timeout) as r: return json.loads(r.read())['choices'][0]['message']['content']

# Modele w chmurze przez zalogowane CLI: ChatGPT (Codex CLI) i Claude Haiku (Claude Code).
# AI_ENGINE=chatgpt (domyślnie) albo haiku: który próbować najpierw; drugi jest zapasowy.
CODEX = os.environ.get('CODEX_BIN') or shutil.which('codex') or ('/usr/lib/chatgpt/resources/codex' if os.path.exists('/usr/lib/chatgpt/resources/codex') else None)
GPT_MODEL = os.environ.get('GPT_MODEL', 'gpt-6.2-sol')   # zmierzone 13.12: najszybszy stabilny (ok. 6,6 s)
AI_ENGINE = os.environ.get('AI_ENGINE', 'chatgpt')

def chatgpt(system, prompt):
    out_file = os.path.join(CWD, 'gpt-%s.txt' % uuid.uuid4().hex[:8])
    try:
        subprocess.run([CODEX, 'exec', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only',
                        '-m', GPT_MODEL, '-c', 'model_reasoning_effort="low"', '-o', out_file, system + '\n\n' + prompt],
                       capture_output=True, text=True, timeout=120, cwd=CWD, stdin=subprocess.DEVNULL)
        text = open(out_file, encoding='utf-8').read() if os.path.exists(out_file) else ''
    finally:
        if os.path.exists(out_file): os.remove(out_file)
    if not text.strip(): raise RuntimeError('brak odpowiedzi')
    return text, 'ChatGPT ' + GPT_MODEL

def claude_cli(system, prompt):
    out = subprocess.run([CLAUDE, '-p', '--model', 'haiku', '--no-session-persistence', '--strict-mcp-config', '--tools', '', '--system-prompt', system],
                         input=prompt, capture_output=True, text=True, timeout=120, cwd=CWD)
    if not out.stdout.strip(): raise RuntimeError('brak odpowiedzi')
    return out.stdout, 'Claude Haiku'

def cloud(system, prompt):
    if not system.startswith(IDENTITY): system = IDENTITY + system
    order = [('chatgpt', CODEX, chatgpt), ('haiku', CLAUDE, claude_cli)]
    if AI_ENGINE == 'haiku': order.reverse()
    err = None
    for name, binary, fn in order:
        if not binary: continue
        try: return fn(system, prompt)
        except Exception as e: err = e
    raise RuntimeError('serwer AI niedostępny')

def cloud_name():
    for name, binary in ([('ChatGPT ' + GPT_MODEL, CODEX), ('Claude Haiku', CLAUDE)][::(-1 if AI_ENGINE == 'haiku' else 1)]):
        if binary: return name
    return ''

def log_engine(what, engine):  # nazwa modelu tylko w konsoli serwera, nigdy w odpowiedzi
    sys.stderr.write('%s %s: %s\n' % (time.strftime('%H:%M:%S'), what, engine))

def complete(system, prompt):
    system = IDENTITY + system
    """Kolejność: serwer OpenAI-zgodny (LM Studio / llama.cpp) -> Ollama -> Claude CLI."""
    if LLM_URL:
        try: return openai_chat(system, prompt), LLM_MODEL + ' (lokalnie)'
        except Exception: pass
    try:
        r = ollama('/api/chat', {'model': MODEL, 'stream': False, 'format': 'json', 'options': {'temperature': 0.2},
                   'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': prompt}]}, timeout=120)
        return r.get('message', {}).get('content', ''), MODEL + ' (lokalnie)'
    except Exception: pass
    return cloud(system, prompt)

def llm(msgs, ctx):
    convo = '\n'.join(('Użytkownik: ' if m['role'] == 'user' else 'Asystent: ') + m['content'] for m in msgs[-8:])
    prompt = 'Kontekst (JSON): ' + json.dumps(ctx, ensure_ascii=False) + '\n\nRozmowa:\n' + convo
    text, engine = complete(SYSTEM, prompt)
    d = parse_json(text); log_engine('agent', engine); return d

def sheet(text, ctx, hint):
    prompt = ('Kontekst firmy (JSON): ' + json.dumps(ctx, ensure_ascii=False) + '\n' +
              ('Użytkownik spodziewa się głównie wierszy typu: ' + hint + '\n' if hint and hint != 'auto' else '') +
              '\nTekst do rozpisania:\n' + text[:6000])
    t0 = time.time(); out, engine = complete(SHEET, prompt)
    d = parse_json(out); rows = d.get('rows') if isinstance(d.get('rows'), list) else []
    log_engine('arkusz', engine); return {'rows': [r for r in rows if isinstance(r, dict)][:12], 'sec': round(time.time() - t0, 1)}


ANALYZE = ('Jesteś analitykiem sieci współpracy firm z powiatu kraśnickiego (platforma Kraśnik Razem). Dostajesz szablon współpracy i konkretny łańcuch firm '
           '(ogniwa, odległości w km, szacowaną wartość). Oceń realnie, czy to powiązanie ma sens biznesowy, korzystając z kompetencji i wolnych mocy maszyn. '
           'Zwracasz WYŁĄCZNIE JSON: {"summary":"3-4 zdania po polsku: dlaczego te firmy pasują i co zyskuje każda strona","risks":["2-3 konkretne ryzyka"],"next":["2-3 konkretne następne kroki"]}. '
           'Nie wymyślaj faktów spoza danych, bez emoji.')

def haiku(system, prompt):
    system = IDENTITY + system if not system.startswith(IDENTITY) else system
    """Claude Haiku: oficjalne SDK (pip install anthropic + ANTHROPIC_API_KEY), a bez niego Claude CLI."""
    try:
        import anthropic
        client = anthropic.Anthropic()
        msg = client.messages.create(model='claude-haiku-5-5', max_tokens=2000, system=system,
                                     output_config={'effort': 'low'}, messages=[{'role': 'user', 'content': prompt}])
        if msg.stop_reason == 'refusal': raise RuntimeError('odmowa modelu')
        return ''.join(b.text for b in msg.content if b.type == 'text'), 'Claude Haiku 5.5 (API)'
    except ImportError: pass
    return cloud(system, prompt)


ROZWOJ = ('Jesteś doradcą rozwoju firm z powiatu kraśnickiego na platformie Kraśnik Razem. Dostajesz pytanie firmy, jej profil (kompetencje, maszyny z wolnymi mocami), '
          'listę brakujących ogniw w łańcuchach zamówień (etapy, których nikt w powiecie nie wykonuje) i zlecenia z giełdy. Doradź konkretnie: szkolenia, certyfikaty, '
          'uprawnienia pracowników, maszyny (zakup albo leasing) i do którego brakującego ogniwa firma może się zgłosić. Opieraj się na danych, nie wymyślaj firm. '
          'Zwracasz WYŁĄCZNIE JSON: {"reply":"2-4 zdania po polsku","steps":[{"title":"krótki krok","cost":"szacunkowy koszt","time":"czas","why":"1 zdanie: co to daje"}]}, maks. 4 kroki, bez emoji.')

def rozwoj(data):
    t0 = time.time(); out, engine = cloud(ROZWOJ, json.dumps(data, ensure_ascii=False))
    d = parse_json(out); d.pop('engine', None); log_engine('rozwoj', engine); d['sec'] = round(time.time() - t0, 1); return d

def analyze(data):
    t0 = time.time(); out, engine = (haiku if AI_ENGINE == 'haiku' else cloud)(ANALYZE, json.dumps(data, ensure_ascii=False))
    d = parse_json(out); d.pop('engine', None); log_engine('analiza', engine); d['sec'] = round(time.time() - t0, 1); return d

def ollama(path, body=None, timeout=3):
    req = urllib.request.Request(OLLAMA + path, data=json.dumps(body).encode() if body else None, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=timeout) as r: return json.loads(r.read())

def read_items():
    items = []
    if os.path.exists(LOG):
        with open(LOG, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if line:
                    try: items.append(json.loads(line))
                    except Exception: pass
    st = {}
    if os.path.exists(STATUS):
        try: st = json.load(open(STATUS, encoding='utf-8'))
        except Exception: st = {}
    for it in items:
        s = st.get(it['id'], {})
        it['status'] = s.get('status', 'nowe'); it['reply'] = s.get('reply', '')
    return items

ALLOWED_ORIGINS = {'https://krasnikrazem.colosorge.com', 'http://krasnikrazem.colosorge.com'}

class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        o = self.headers.get('Origin', '')
        if o in ALLOWED_ORIGINS:  # strona publiczna woła /api przez tunel
            self.send_header('Access-Control-Allow-Origin', o); self.send_header('Vary', 'Origin')
        super().end_headers()
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Max-Age', '600')
        self.end_headers()
    def _json(self, obj, code=200):
        obj = hide(obj)
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith('/api/agent/status'):
            if LLM_URL:
                try:
                    urllib.request.urlopen(LLM_URL.rstrip('/') + '/v1/models', timeout=3).read()
                    return self._json({'ok': True, 'model': 'Asystent AI'})
                except Exception: pass
            try:
                tags = [m['name'] for m in ollama('/api/tags').get('models', [])]
                if any(t == MODEL or t.startswith(MODEL + ':') for t in tags): return self._json({'ok': True, 'model': 'Asystent AI'})
            except Exception: pass
            return self._json({'ok': bool(cloud_name()), 'model': 'Asystent AI'})
        if self.path.startswith('/api/feedback'):
            items = read_items()
            for it in items: it.pop('shot', None)
            return self._json(items)
        return super().do_GET()
    def do_POST(self):
        if self.path.startswith('/api/rozwoj'):
            n = int(self.headers.get('Content-Length', 0))
            try: return self._json(rozwoj(json.loads(self.rfile.read(n))))
            except Exception as e: log_engine('rozwoj BŁĄD', e); return self._json({'reply': '', 'error': 'niedostępne'})
        if self.path.startswith('/api/analyze'):
            n = int(self.headers.get('Content-Length', 0))
            try: return self._json(analyze(json.loads(self.rfile.read(n))))
            except Exception as e: log_engine('analiza BŁĄD', e); return self._json({'summary': '', 'error': 'niedostępne'})
        if self.path.startswith('/api/sheet'):
            n = int(self.headers.get('Content-Length', 0))
            try:
                data = json.loads(self.rfile.read(n))
                return self._json(sheet(str(data.get('text', '')), data.get('context', {}), data.get('hint', 'auto')))
            except Exception as e:
                log_engine('arkusz BŁĄD', e); return self._json({'rows': [], 'error': 'niedostępne'})
        if self.path.startswith('/api/agent'):
            n = int(self.headers.get('Content-Length', 0))
            try:
                data = json.loads(self.rfile.read(n))
                msgs = [m for m in data.get('messages', []) if m.get('role') in ('user', 'assistant')]
                return self._json(llm(msgs, data.get('context', {})))
            except Exception as e:
                log_engine('agent BŁĄD', e); return self._json({'reply': '', 'error': 'niedostępne'})
        if not self.path.startswith('/api/feedback'):
            return self._json({'error': 'not found'}, 404)
        n = int(self.headers.get('Content-Length', 0))
        if n > 15_000_000: return self._json({'error': 'too big'}, 413)
        try: data = json.loads(self.rfile.read(n))
        except Exception: return self._json({'error': 'bad json'}, 400)
        fid = time.strftime('%H%M%S') + '-' + uuid.uuid4().hex[:4]
        shot = data.pop('shot', None); shot_path = ''
        if isinstance(shot, str) and shot.startswith('data:image/'):
            try:
                raw = base64.b64decode(shot.split(',', 1)[1])
                shot_path = os.path.join(FB, fid + '.jpg' if 'jpeg' in shot[:30] else fid + '.png')
                open(shot_path, 'wb').write(raw)
            except Exception: shot_path = ''
        rec = {'id': fid, 'ts': time.strftime('%Y-%m-%d %H:%M:%S'), 'shotFile': shot_path, 'client': self.client_address[0]}
        rec.update({k: v for k, v in data.items() if isinstance(v, (str, int, float, bool, dict, list))})
        with open(LOG, 'a', encoding='utf-8') as f: f.write(json.dumps(rec, ensure_ascii=False) + '\n')
        return self._json({'ok': True, 'id': fid})
    def log_message(self, *a): pass

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f'devserver on :{port}, feedback -> {LOG}', flush=True)
    ThreadingHTTPServer(('0.0.0.0', port), H).serve_forever()
