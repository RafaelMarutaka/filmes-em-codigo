"""Narração do conto (edge-tts, grátis) com o tempo de cada palavra.
uso: python -X utf8 voz.py <pasta do projeto> [--refaz]
Lê <pasta>/roteiro.txt. Linhas com "#" no começo são comentário; "# voz: <nome> <rate> <pitch>" escolhe a voz
(padrão: pt-BR-FranciscaNeural +38% +15Hz, ~4 palavras/s, timbre de criança).
Cada linha é gerada separada e ganha uma respiração de 0,22 s depois; linha terminando em "/" = pausa de 0,6 s.
Saída: audio/voz.wav (48 kHz mono, a fala começa em 0,00 s), work/palavras.json e work/tempos.js
(window.PALAVRAS = [{t, ini, fim}], que o motor usa para os cortes e a legenda).
"""
import sys, os, re, json, asyncio, hashlib, subprocess, time, wave
import numpy as np

SR = 48000
PADRAO = ('pt-BR-FranciscaNeural', '+38%', '+15Hz')
PAUSA, PAUSA_LONGA = 0.22, 0.6  # respiração entre linhas do roteiro / linha que termina com "/"
LINHAS = []


def para(msg):
    print('ERRO: ' + msg); sys.exit(1)


def le_roteiro(pasta):
    p = os.path.join(pasta, 'roteiro.txt')
    if not os.path.exists(p): para(f'não achei {p}. Escreva o texto da narração nele (uma frase por linha).')
    voz, linhas = list(PADRAO), []
    for l in open(p, encoding='utf-8-sig').read().splitlines():
        s = l.strip()
        if s.startswith('#'):
            m = re.match(r'#\s*voz\s*:\s*(\S+)(?:\s+(\S+))?(?:\s+(\S+))?', s, re.I)
            if m: voz = [m.group(1), m.group(2) or PADRAO[1], m.group(3) or PADRAO[2]]
            continue
        if s: linhas.append(s)
    LINHAS[:] = linhas
    texto = ' '.join(linhas)
    if not texto: para('roteiro.txt está vazio.')
    return texto, voz


def norm(s):
    s = s.lower()
    s = re.sub(r"[^\wáàâãéêíóôõúüç]", '', s)
    return s


async def fala(texto, voz, rate, pitch, dst):
    import edge_tts
    c = edge_tts.Communicate(texto, voz, rate=rate, pitch=pitch, boundary='WordBoundary')
    wb = []
    with open(dst, 'wb') as f:
        async for ch in c.stream():
            if ch['type'] == 'audio': f.write(ch['data'])
            elif ch['type'] == 'WordBoundary': wb.append([ch['offset'] / 1e7, ch['duration'] / 1e7, ch['text']])
    return wb


def ff(args):
    r = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + args, capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr[-1500:])


def duracao(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], capture_output=True, text=True)
    try: return float(r.stdout.strip())
    except ValueError: return 0.0


def le_wav(p):
    with wave.open(p) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768


def grava_wav(p, a):
    a = np.clip(a, -1, 1)
    with wave.open(p, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype(np.int16).tobytes())


def alinha(tokens, wb):
    """Casa as palavras do roteiro (com pontuação) com as do edge-tts (sem pontuação)."""
    out, j = [], 0
    for tk in tokens:
        alvo = norm(tk)
        if not alvo:  # travessão, reticências soltas: junta na palavra anterior
            if out: out[-1]['t'] += ' ' + tk
            continue
        if j >= len(wb): para(f'a voz acabou antes do texto (palavra "{tk}"). Rode de novo com --refaz.')
        ini, dur, txt = wb[j]; acum = norm(txt); fim = ini + dur; j += 1
        while acum != alvo and len(acum) < len(alvo) and j < len(wb) and alvo.startswith(acum):
            acum += norm(wb[j][2]); fim = wb[j][0] + wb[j][1]; j += 1
        out.append({'t': tk, 'ini': ini, 'fim': fim})
    return out


def gera_linha(txt, voz, rate, pitch, work, refaz):
    """Uma linha do roteiro -> (áudio 48 kHz sem silêncio nas pontas, palavras com tempo relativo)."""
    chave = hashlib.md5(f'{txt}|{voz}|{rate}|{pitch}'.encode()).hexdigest()[:12]
    cache = os.path.join(work, 'voz_cache'); os.makedirs(cache, exist_ok=True)
    mp3, jwb = os.path.join(cache, chave + '.mp3'), os.path.join(cache, chave + '.json')
    if os.path.exists(jwb) and len(json.load(open(jwb, encoding='utf8'))) < len([x for x in txt.split() if norm(x)]): refaz = True
    if refaz or not (os.path.exists(mp3) and os.path.exists(jwb)):
        ult = None
        for k in range(6):
            try:
                wb = asyncio.run(fala(txt, voz, rate, pitch, mp3))
                if not wb or os.path.getsize(mp3) < 1500: raise RuntimeError('áudio vazio')
                if duracao(mp3) < wb[-1][0] + wb[-1][1] - 0.05: raise RuntimeError('áudio cortado')
                if len(wb) < len([x for x in txt.split() if norm(x)]): raise RuntimeError('fala cortada no meio (faltaram palavras)')
                json.dump(wb, open(jwb, 'w', encoding='utf8')); break
            except Exception as e:
                ult = e; print(f'  edge-tts falhou ({e}), tentando de novo...'); time.sleep(2 + 2 * k)
        else:
            para(f'o edge-tts não respondeu depois de 6 tentativas ({ult}). Confira a internet e rode de novo.')
    wb = json.load(open(jwb, encoding='utf8'))
    wav = os.path.join(cache, chave + '.wav')
    ff(['-i', mp3, '-ac', '1', '-ar', str(SR), wav])
    a = le_wav(wav)
    env = np.convolve(np.abs(a), np.ones(480) / 480, mode='same')
    idx = np.where(env > env.max() * 0.04)[0]
    i0 = max(0, idx[0] - int(0.01 * SR)) if len(idx) else 0
    i1 = min(len(a), idx[-1] + int(0.06 * SR)) if len(idx) else len(a)
    fim_fala = wb[-1][0] + wb[-1][1]
    i1 = max(i1, min(len(a), int((fim_fala + 0.04) * SR)))
    d = i0 / SR
    for w in wb: w[0] = max(0.0, w[0] - d)
    return a[i0:i1], wb


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args: para('uso: python voz.py <pasta do projeto> [--refaz]')
    pasta = os.path.abspath(args[0]); refaz = '--refaz' in sys.argv
    work, aud = os.path.join(pasta, 'work'), os.path.join(pasta, 'audio')
    os.makedirs(work, exist_ok=True); os.makedirs(aud, exist_ok=True)
    texto, (voz, rate, pitch) = le_roteiro(pasta)
    linhas = LINHAS
    # cada linha do roteiro vira uma fala; entre linhas, uma respiração (PAUSA). "/" no fim da linha = pausa longa.
    partes, wb, cursor = [], [], 0.0
    for n, l in enumerate(linhas):
        longa = l.rstrip().endswith('/')
        txt = l.replace('/', ' ').strip()
        a, w = gera_linha(txt, voz, rate, pitch, work, refaz)
        for x in w: wb.append([x[0] + cursor, x[1], x[2]])
        pausa = (PAUSA_LONGA if longa else PAUSA) if n < len(linhas) - 1 else 0.0
        partes.append(a); partes.append(np.zeros(int(pausa * SR), np.float32))
        cursor += len(a) / SR + pausa
    a = np.concatenate(partes)
    bruto = os.path.join(work, 'voz_bruta.wav'); grava_wav(bruto, a)
    final = os.path.join(work, 'voz_tratada.wav')
    ff(['-i', bruto, '-af', 'highpass=f=90,acompressor=threshold=-20dB:ratio=3:attack=5:release=80:makeup=3,alimiter=limit=0.95', final])
    a = le_wav(final); dur = len(a) / SR
    a = a / max(np.abs(a).max(), 1e-6) * 0.89
    grava_wav(os.path.join(aud, 'voz.wav'), a)
    tokens = texto.replace('/', ' ').split()
    pal = alinha(tokens, wb)
    pal[0]['ini'] = 0.0
    for p in pal: p['ini'] = round(p['ini'], 3); p['fim'] = round(p['fim'], 3)
    json.dump({'voz': [voz, rate, pitch], 'dur': round(dur, 3), 'palavras': pal},
              open(os.path.join(work, 'palavras.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    open(os.path.join(work, 'tempos.js'), 'w', encoding='utf8').write(
        'window.PALAVRAS = ' + json.dumps(pal, ensure_ascii=False) + ';\nwindow.DUR_VOZ = ' + str(round(dur, 3)) + ';\n')
    fala_s = pal[-1]['fim'] - pal[0]['ini']
    pausas = sum(1 for i in range(len(pal) - 1) if pal[i + 1]['ini'] - pal[i]['fim'] > 0.35)
    print(f'voz: {voz} {rate} {pitch}')
    print(f'{len(pal)} palavras em {fala_s:.2f} s = {len(pal) / fala_s:.2f} palavras/s · {pausas} pausas > 0,35 s · 1ª palavra em {pal[0]["ini"]:.2f} s')
    if not 3.7 <= len(pal) / fala_s <= 4.6:
        print('AVISO: o formato pede ~4,1 palavras/s. Ajuste o rate na linha "# voz:" do roteiro.txt.')
    print('arquivos:', os.path.join(aud, 'voz.wav'), '·', os.path.join(work, 'tempos.js'))


if __name__ == '__main__':
    main()
