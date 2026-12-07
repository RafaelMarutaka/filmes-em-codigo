"""Conto da Regra — um comando só.
uso: python -X utf8 conto.py <subcomando> <pasta do projeto> [opções]
  novo    <pasta>            cria o projeto com o exemplo (roteiro.txt, elenco.js, cenas.js, sons.json)
  voz     <pasta> [--refaz]  narração grátis (edge-tts) + tempo de cada palavra -> audio/voz.wav, work/tempos.js
  quadros <pasta> [t ...]    quadros soltos + folha de miniaturas -> work/folha.jpg (sem t: o meio de cada plano)
  confere <pasta>            procura cabeça cortada, legenda no rosto e câmera parada -> work/confere.txt
  teste   <pasta> [seg]      cena de teste (padrão 10 s), 1080x1920 com som -> renders/teste.mp4
  previa  <pasta>            vídeo inteiro em 720x1280 com som -> renders/previa720.mp4
  final   <pasta>            vídeo inteiro em 1080x1920 com som -> renders/final.mp4
  cinema  <pasta> [previa] [--ate=30]  modo cinema: o mesmo vídeo renderizado no Blender (luz e desfoque de verdade)
                             -> renders/cinema.mp4 (ou cinema720.mp4). Precisa do Blender 4.2+ (variável BLENDER).
                             --ate=30: só os primeiros 30 s (amostra), com o som saindo em fade.
"""
import sys, os, shutil, subprocess, json, time

KIT = os.path.dirname(os.path.abspath(__file__))
EXEMPLO = os.path.join(os.path.dirname(KIT), 'exemplo')
ARQS = ['roteiro.txt', 'elenco.js', 'cenas.js', 'sons.json']


def para(msg):
    print('ERRO: ' + msg); sys.exit(1)


def roda(cmd, **kw):
    r = subprocess.run(cmd, **kw)
    if r.returncode: sys.exit(r.returncode)


def py(script, *args):
    roda([sys.executable, '-X', 'utf8', os.path.join(KIT, script), *args])


def node(*args):
    if not os.path.isdir(os.path.join(KIT, 'node_modules', 'playwright-core')):
        print('instalando playwright-core (uma vez só)...'); roda('npm install --silent', cwd=KIT, shell=True)
    roda(['node', os.path.join(KIT, 'render.js'), *args])


def html(pasta):
    falta = [a for a in ARQS if not os.path.exists(os.path.join(pasta, a)) and a != 'sons.json']
    if falta: para(f'faltam no projeto: {", ".join(falta)}. Crie com: python conto.py novo "{pasta}"')
    os.makedirs(os.path.join(pasta, 'work'), exist_ok=True)
    txt = ' '.join(l.strip().replace('/', ' ') for l in open(os.path.join(pasta, 'roteiro.txt'), encoding='utf-8-sig') if l.strip() and not l.strip().startswith('#'))
    open(os.path.join(pasta, 'work', 'roteiro.js'), 'w', encoding='utf8').write('window.ROTEIRO = ' + json.dumps(txt, ensure_ascii=False) + ';\n')
    k = os.path.relpath(KIT, pasta).replace('\\', '/')
    fonte = f'{k}/fonts/ArchivoBlack-Regular.ttf'
    open(os.path.join(pasta, 'conto.html'), 'w', encoding='utf8').write(f'''<!doctype html><html><head><meta charset="utf-8">
<style>@font-face{{font-family:"Archivo Black";src:url("{fonte}")}} html,body{{margin:0;background:#000;overflow:hidden}} #saida{{display:block}}</style>
</head><body><canvas id="saida" width="1080" height="1920"></canvas>
<script src="{k}/vendor/three.min.js"></script><script src="{k}/motor.js"></script>
<script src="work/roteiro.js"></script><script src="work/tempos.js" onerror="0"></script>
<script src="elenco.js"></script><script src="cenas.js"></script>
<script>CR.iniciar();</script></body></html>''')


def tem_voz(pasta):
    return os.path.exists(os.path.join(pasta, 'work', 'tempos.js')) and os.path.exists(os.path.join(pasta, 'audio', 'voz.wav'))


def voz_atualizada(pasta):
    r, v = os.path.join(pasta, 'roteiro.txt'), os.path.join(pasta, 'work', 'tempos.js')
    return tem_voz(pasta) and os.path.getmtime(v) >= os.path.getmtime(r)


def lufs(ent, sai, alvo=-14.0):
    """Normaliza a mistura para -14 LUFS (padrão de Reels/Shorts/TikTok), em duas passadas, pico máx. -1,5 dBTP."""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', ent, '-af', f'loudnorm=I={alvo}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                       capture_output=True, text=True, encoding='utf8', errors='replace')
    m = json.loads(r.stderr[r.stderr.rindex('{'):r.stderr.rindex('}') + 1])
    filtro = (f"loudnorm=I={alvo}:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
              f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    roda(['ffmpeg', '-y', '-loglevel', 'error', '-i', ent, '-af', filtro, '-ar', '48000', sai])
    print(f"som: {float(m['input_i']):.1f} LUFS -> {alvo:.0f} LUFS")
    return sai


def video(pasta, de, ate, nome, larg):
    html(pasta)
    if not voz_atualizada(pasta): py('voz.py', pasta)
    html(pasta)
    node(pasta, 'tempos')
    py('sons.py', pasta)
    ren = os.path.join(pasta, 'renders'); os.makedirs(ren, exist_ok=True)
    mudo = os.path.join(pasta, 'work', 'mudo.mp4'); saida = os.path.join(ren, nome)
    node(pasta, 'video', str(de), str(ate), mudo, str(larg))
    L = json.load(open(os.path.join(pasta, 'work', 'linha.json'), encoding='utf8'))
    ate = min(ate, L['total'])
    mix = lufs(os.path.join(pasta, 'audio', 'mix.wav'), os.path.join(pasta, 'audio', 'mix_-14lufs.wav'))
    roda(['ffmpeg', '-y', '-loglevel', 'error', '-i', mudo, '-ss', str(de), '-t', str(ate - de), '-i', mix,
          '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', saida])
    print('PRONTO:', saida)
    return saida


def acha_blender():
    for c in [os.environ.get('BLENDER'), shutil.which('blender'),
              r'C:\Program Files\Blender Foundation\Blender 4.2lender.exe', r'C:\Program Files\Blender Foundation\Blender 4.3lender.exe']:
        if c and os.path.exists(c): return c
    para('não achei o Blender. Instale o Blender 4.2 ou mais novo e aponte a variável BLENDER para o blender.exe.')


def cinema(pasta, previa):
    html(pasta)
    if not voz_atualizada(pasta): py('voz.py', pasta)
    html(pasta); node(pasta, 'tempos'); py('sons.py', pasta)
    ver = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--versao=')), '')  # --versao=2 -> pasta nova, sem apagar a antiga
    ate = next((float(a.split('=', 1)[1]) for a in sys.argv if a.startswith('--ate=')), 0)  # só os primeiros N s
    if ate: os.environ['CR_ATE'] = str(ate)
    exp = os.path.join(pasta, 'work', 'cinema' + (f'_v{ver}' if ver else '')); qd = os.path.join(exp, 'render' + ('720' if previa else ''))
    if '--retoma' not in sys.argv or not os.path.isdir(os.path.join(exp, 'quadros')):
        if os.path.isdir(os.path.join(exp, 'quadros')): shutil.rmtree(os.path.join(exp, 'quadros'))
        node(pasta, 'exporta', exp)
    t0 = time.time()
    nq = len(os.listdir(os.path.join(exp, 'quadros')))
    for de in range(0, nq, 500):  # em blocos: um Blender novo a cada 500 quadros (memória limpa; retoma de onde parou)
        for tent in range(3):
            r = subprocess.run([acha_blender(), '-b', '-P', os.path.join(KIT, 'cinema.py'), '--', exp, qd, '--escala', '0.667' if previa else '1',
                                '--amostras', '16' if previa else '32', '--de', str(de), '--ate', str(de + 499)], capture_output=True, text=True, errors='replace')
            if 'CINEMA_PRONTO' in r.stdout: print(f'  quadros {de}-{min(nq, de + 500) - 1} prontos'); break
            print(f'  bloco {de} caiu (tentativa {tent + 1}); retomando de onde parou...')
        else:
            para(f'o Blender caiu 3 vezes no bloco {de}. Veja %TEMP%/blender.crash.txt.')
    print(f'Blender: {time.time() - t0:.0f} s')
    ren = os.path.join(pasta, 'renders'); os.makedirs(ren, exist_ok=True)
    mudo = os.path.join(pasta, 'work', 'cinema_mudo.mp4'); node(pasta, 'compoe', qd, mudo, '720' if previa else '1080')
    mix = lufs(os.path.join(pasta, 'audio', 'mix.wav'), os.path.join(pasta, 'audio', 'mix_-14lufs.wav'))
    saida = os.path.join(ren, 'cinema720.mp4' if previa else 'cinema.mp4')
    fade = ['-af', f'afade=t=out:st={max(0, ate - 0.8):.2f}:d=0.8', '-t', str(ate)] if ate else []
    roda(['ffmpeg', '-y', '-loglevel', 'error', '-i', mudo, '-i', mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', *fade, '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', saida])
    print('PRONTO:', saida)


def main():
    if len(sys.argv) < 3: print(__doc__); sys.exit(1)
    flags = [a for a in sys.argv[1:] if a.startswith('--')]; args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) < 2: print(__doc__); sys.exit(1)
    cmd, pasta = args[0], os.path.abspath(args[1]); resto = args[2:] + flags
    if cmd == 'novo':
        if os.path.exists(os.path.join(pasta, 'cenas.js')): para(f'já existe um projeto em {pasta}.')
        os.makedirs(pasta, exist_ok=True)
        for a in ARQS: shutil.copy(os.path.join(EXEMPLO, a), pasta)
        html(pasta); print('projeto criado:', pasta); print('troque roteiro.txt, elenco.js, cenas.js e sons.json; depois: conto.py voz')
    elif cmd == 'voz':
        py('voz.py', pasta, *resto); html(pasta)
    elif cmd == 'quadros':
        html(pasta); node(pasta, 'quadros', *resto)
    elif cmd == 'confere':
        html(pasta); node(pasta, 'confere', *resto)
    elif cmd == 'teste':
        video(pasta, 0, float(resto[0]) if resto else 10.0, 'teste.mp4', 1080)
    elif cmd == 'previa':
        video(pasta, 0, 99999, 'previa720.mp4', 720)
    elif cmd == 'final':
        video(pasta, 0, 99999, 'final.mp4', 1080)
    elif cmd == 'cinema':
        cinema(pasta, 'previa' in resto)
    else:
        print(__doc__); sys.exit(1)


if __name__ == '__main__':
    main()
