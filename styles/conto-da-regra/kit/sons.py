"""Trilha e efeitos por código (numpy) + mistura com a voz.
uso: python -X utf8 sons.py <pasta do projeto>
Lê audio/voz.wav, work/linha.json (de `node render.js <pasta> tempos`) e sons.json:
  {"trilha": {"estilo": "noite"|"tensao"|"amanhecer", "db": -18, "bpm": 70, "semente": 1,
              "partes": [{"em": "palavra", "estilo": "amanhecer"}]},   (troca a trilha nessa palavra)
   "cortes": {"som": "sopro", "db": -32},                 (um sopro baixinho em cada corte; "som": null desliga)
   "efeitos": [{"em": "lanterna,", "som": "acende", "db": -16, "atraso": 0.0}, ...]}
"em" = a palavra do roteiro (a 1ª vez que aparece; use "em": "apaga,#2" para a 2ª vez). "db" é relativo à voz.
Sons: sopro, acende, apaga, vento, tremula, sino, batida, brilho.
Saída: audio/mix.wav (48 kHz estéreo) e o nível medido de cada camada.
"""
import sys, os, json, re, wave
import numpy as np

SR = 48000


def para(msg):
    print('ERRO: ' + msg); sys.exit(1)


def le_wav(p):
    with wave.open(p) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2: a = a.reshape(-1, 2).mean(1)
    return a


def grava(p, l, r):
    st = np.clip(np.stack([l, r], 1), -1, 1)
    with wave.open(p, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype(np.int16).tobytes())


def rms(a):
    return float(np.sqrt(np.mean(a.astype(np.float64) ** 2)) + 1e-9)


def filtra(a, lo=None, hi=None):
    F = np.fft.rfft(a); f = np.fft.rfftfreq(len(a), 1 / SR); g = np.ones_like(f)
    if lo: g *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: g *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(F * g, len(a)).astype(np.float32)


def env(n, at, rel):
    t = np.arange(n) / SR
    return (np.minimum(1, t / max(at, 1e-3)) * np.exp(-np.maximum(0, t - at) / max(rel, 1e-3))).astype(np.float32)


def nota(f, dur, rng, dec=0.9, harm=(1, 0.35, 0.12)):
    n = int(dur * SR); t = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * (k + 1) * t + rng.random() * 6) for k, a in enumerate(harm))
    return (s * env(n, 0.005, dec)).astype(np.float32)


def ruido(n, rng):
    return rng.standard_normal(n).astype(np.float32)


def efeito(nome, rng):
    if nome == 'sopro':
        n = int(0.32 * SR); a = filtra(ruido(n, rng), 500, 3500); e = np.sin(np.linspace(0, np.pi, n)) ** 2
        return a * e
    if nome == 'vento':
        n = int(1.8 * SR); a = filtra(ruido(n, rng), 120, 700); e = np.sin(np.linspace(0, np.pi, n)) ** 1.5
        return a * e * (1 + 0.4 * np.sin(np.linspace(0, 9, n)))
    if nome == 'acende':
        n = int(1.2 * SR); a = filtra(ruido(n, rng), 300, 4000) * env(n, 0.12, 0.12) * 0.6
        for f, d in ((1318.5, 1.0), (1975.5, 0.8), (2637, 0.6)): b = nota(f, 1.2, rng, d); a[:len(b)] += b * 0.5
        return a
    if nome == 'apaga':
        n = int(0.7 * SR); t = np.arange(n) / SR
        puf = filtra(ruido(n, rng), 150, 2200) * env(n, 0.01, 0.12)
        f = 260 * np.exp(-t * 7) + 60; baque = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.003, 0.18)
        return puf * 0.8 + baque * 0.7
    if nome == 'tremula':
        n = int(0.9 * SR); a = np.zeros(n, np.float32)
        for k in range(7):
            i = int(rng.random() * (n - 3000)); c = filtra(ruido(2400, rng), 800, 6000) * env(2400, 0.001, 0.008); a[i:i + 2400] += c
        return a
    if nome in ('sino', 'brilho'):
        fs = (1760, 2217, 2637) if nome == 'brilho' else (880, 1318.5)
        n = int(1.6 * SR); a = np.zeros(n, np.float32)
        for k, f in enumerate(fs): b = nota(f, 1.6 - k * 0.08, rng, 0.7); i = int(k * 0.07 * SR); a[i:i + len(b)] += b[:n - i]
        return a
    if nome == 'batida':
        n = int(0.5 * SR); t = np.arange(n) / SR; f = 110 * np.exp(-t * 12) + 45
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.15)
    para(f'som "{nome}" não existe. Existem: sopro, acende, apaga, vento, tremula, sino, batida, brilho.')


ESCALAS = {'noite': ([57, 53, 48, 55], [69, 72, 74, 76, 79, 81]),        # lá menor: Am F C G
           'tensao': ([50, 50, 46, 45], [62, 63, 65, 66, 69, 70]),
           'amanhecer': ([48, 55, 57, 53], [72, 74, 76, 79, 81, 84])}


def trilha(dur, cfg):
    rng = np.random.default_rng(cfg.get('semente', 1))
    est = cfg.get('estilo', 'noite')
    if est not in ESCALAS: para(f'estilo de trilha "{est}" não existe. Existem: {", ".join(ESCALAS)}.')
    raizes, mel = ESCALAS[est]
    bpm = cfg.get('bpm', 70); bat = 60 / bpm; compasso = 4 * bat
    n = int((dur + 2) * SR); out = np.zeros(n, np.float32); hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    # pad: acorde menor/maior suave, um por compasso
    k = 0; t = 0.0
    while t < dur + 1:
        r = raizes[k % len(raizes)]; terça = 3 if (r % 12) in (9, 2, 4) or est == 'tensao' else 4
        for m in (r, r + terça, r + 7, r + 12):
            nn = int((compasso + 1.2) * SR); tt = np.arange(nn) / SR
            s = (np.sin(2 * np.pi * hz(m) * tt) + 0.3 * np.sin(2 * np.pi * hz(m) * 2.003 * tt)) * np.minimum(1, tt / 0.8) * np.exp(-np.maximum(0, tt - compasso) / 0.5)
            i = int(t * SR); out[i:i + nn] += s[:max(0, min(nn, n - i))] * 0.12
        k += 1; t += compasso
    # caixinha de música: colcheias com pausas, padrão fixo pela semente
    t = 0.0; j = 0
    while t < dur + 0.5:
        if rng.random() < 0.62:
            m = mel[int(rng.random() * len(mel))]; b = nota(hz(m), 1.4, rng, 0.55, (1, 0.25, 0.05)); i = int(t * SR)
            out[i:i + len(b)] += b[:max(0, min(len(b), n - i))] * 0.22
        t += bat / 2; j += 1
    out += filtra(ruido(n, rng), 100, 600) * 0.05  # ar da noite
    out = filtra(out, 60, 6000)
    f = np.minimum(1, np.arange(n) / (0.4 * SR)); out *= f
    return out[:int(dur * SR)]


def tempo_da_palavra(alvo, P):
    m = re.match(r'(.*?)(?:#(\d+))?$', alvo); txt, vez = m.group(1), int(m.group(2) or 1)
    norm = lambda s: re.sub(r"[^\wáàâãéêíóôõúüç]", '', s.lower())
    achou = [p for p in P if norm(p['t']) == norm(txt)]
    if len(achou) < vez: para(f'sons.json: não achei a palavra "{alvo}" no roteiro.')
    return achou[vez - 1]['ini']


def main():
    if len(sys.argv) < 2: para('uso: python sons.py <pasta do projeto>')
    pasta = os.path.abspath(sys.argv[1])
    L = json.load(open(os.path.join(pasta, 'work', 'linha.json'), encoding='utf8'))
    cfg = json.load(open(os.path.join(pasta, 'sons.json'), encoding='utf8')) if os.path.exists(os.path.join(pasta, 'sons.json')) else {}
    voz = le_wav(os.path.join(pasta, 'audio', 'voz.wav'))
    dur = L['total']; n = int(dur * SR)
    v = np.zeros(n, np.float32); v[:min(n, len(voz))] = voz[:n]
    falando = np.abs(v) > 0.02; rv = rms(v[falando]) if falando.any() else 0.1
    db = lambda x: 10 ** (x / 20)
    tc = cfg.get('trilha', {})
    tr = trilha(dur, tc) if tc.get('estilo', 'noite') else np.zeros(n, np.float32)
    tr = tr / rms(tr) * rv * db(tc.get('db', -18))
    # partes: troca o estilo da trilha numa palavra, com 1,5 s de cruzamento
    for parte in tc.get('partes', []):
        t0 = tempo_da_palavra(parte['em'], L['palavras']); nova = trilha(dur, dict(tc, estilo=parte['estilo'], semente=tc.get('semente', 1) + 7))
        nova = nova / rms(nova) * rv * db(parte.get('db', tc.get('db', -18)))
        x = np.clip((np.arange(n) / SR - t0) / 1.5, 0, 1).astype(np.float32); tr = tr * (1 - x) + nova * x
    fx = np.zeros(n, np.float32); rng = np.random.default_rng(7)
    def poe(nome, t, d):
        a = efeito(nome, rng); a = a / (np.abs(a).max() + 1e-6); a = a / rms(a[np.abs(a) > 0.01]) * rv * db(d) if (np.abs(a) > 0.01).any() else a
        i = max(0, int(t * SR)); fx[i:i + len(a)] += a[:max(0, min(len(a), n - i))]
    cc = cfg.get('cortes', {'som': 'sopro', 'db': -32})
    if cc.get('som'):
        for p in L['planos'][1:]: poe(cc['som'], p['ini'] - 0.12, cc.get('db', -32))
    for e in cfg.get('efeitos', []):
        poe(e['som'], tempo_da_palavra(e['em'], L['palavras']) + e.get('atraso', 0.0), e.get('db', -18))
    fim = np.ones(n, np.float32); k = int(0.4 * SR); fim[-k:] = np.linspace(1, 0, k)
    l = (v + tr * 0.95 + fx) * fim; r = (v + tr * 1.0 + fx * 0.9) * fim
    pico = max(np.abs(l).max(), np.abs(r).max())
    if pico > 0.97: l, r = l / pico * 0.97, r / pico * 0.97
    os.makedirs(os.path.join(pasta, 'audio'), exist_ok=True)
    grava(os.path.join(pasta, 'audio', 'mix.wav'), l, r)
    print(f'trilha {20 * np.log10(rms(tr) / rv):+.1f} dB em relação à voz · {len(cfg.get("efeitos", []))} efeitos · '
          f'{len(L["planos"]) - 1 if cc.get("som") else 0} sopros de corte')
    print('mistura:', os.path.join(pasta, 'audio', 'mix.wav'))


if __name__ == '__main__':
    main()
