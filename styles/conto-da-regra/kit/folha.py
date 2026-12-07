"""Folha de miniaturas dos quadros + aviso de quadro escuro demais.
uso: python -X utf8 folha.py <pasta com .jpg> <saida.jpg> [colunas]"""
import sys, os
from PIL import Image, ImageDraw, ImageStat

pasta, saida = sys.argv[1], sys.argv[2]
cols = int(sys.argv[3]) if len(sys.argv) > 3 else None
arqs = sorted(f for f in os.listdir(pasta) if f.lower().endswith('.jpg'))
if not arqs: print('ERRO: nenhum quadro em', pasta); sys.exit(1)
cols = cols or (5 if len(arqs) <= 20 else 12)
tw = 300 if len(arqs) <= 20 else 150; th = int(tw * 1920 / 1080)
linhas = (len(arqs) + cols - 1) // cols
folha = Image.new('RGB', (cols * tw + (cols + 1) * 8, linhas * (th + 30) + 8), (30, 30, 34))
d = ImageDraw.Draw(folha)
for i, f in enumerate(arqs):
    im = Image.open(os.path.join(pasta, f)).convert('RGB')
    meio = im.crop((0, 285, 1080, 1635))
    lum = ImageStat.Stat(meio.convert('L')).mean[0]
    if lum < 38: print(f'AVISO: {f} escuro demais (brilho médio {lum:.0f} de 255; o mínimo é ~38)')
    if lum > 185: print(f'AVISO: {f} claro/estourado demais (brilho médio {lum:.0f} de 255; o máximo é ~185). Baixe S.expo, cam.expo ou a luz.')
    x, y = 8 + (i % cols) * (tw + 8), 8 + (i // cols) * (th + 30)
    folha.paste(im.resize((tw, th), Image.LANCZOS), (x, y))
    d.text((x + 4, y + th + 6), f'{f[:-4]}  lum {lum:.0f}', fill=(230, 230, 230))
folha.save(saida, quality=88)
print('folha:', saida)
