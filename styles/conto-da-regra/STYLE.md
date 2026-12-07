# Conto da Regra — Style Prompt

Default size: 1080×1920 (9:16). Estilo com kit próprio: o motor fica em `kit/` (não usa `core/`); um exemplo completo em `exemplo/`. Campos, funções e unidades: `REFERENCIA.md`.

Rodar sempre com o caminho da biblioteca: `python -X utf8 "$LIB/styles/conto-da-regra/kit/conto.py" <subcomando> "<projeto>"`. Na primeira vez, `cd "$LIB/styles/conto-da-regra/kit" && npm install` (playwright-core) e `pip install edge-tts`.


## O que sai
- MP4 1080x1920, 30 fps, de 2 a 3 min, com o desenho ocupando a tela 9:16 inteira. Opcional: moldura 4:5 no
  meio com faixas desfocadas em cima e embaixo (`CR.config.formato = 'moldura'` no `cenas.js`).
- Bonecos 2D (cabeça branca grande, olho de bolinha, corpo de pote, braço de palito) dentro de cenários 3D com luz,
  sombra, neblina e fundo desfocado. Câmera sempre andando, corte a cada ~1,1–1,3 s, sempre no início de uma palavra.
- Legenda de UMA palavra por vez, maiúscula, no centro da tela. Fecho com cartão "E VOCÊ?" de dois botões.
- Motor: three.js no navegador (Edge ou Chrome do PC) + Python. Custo: R$ 0 com a voz grátis (edge-tts).

## Antes de gastar qualquer coisa
Uma pergunta por vez: (1) qual é a regra do mundo e quem conta (criança, idade); (2) qual voz grátis (ofereça
ouvir 2 ou 3). Depois mostre o roteiro inteiro, a lista de cenários e de planos e o custo. Espere o "pode".

## Roteiro (as medidas do formato)
- 1ª frase = a regra do mundo, dita em 2–4 s, sobre um plano geral cheio de gente. Nada de "oi", título ou intro.
- Estrutura: regra → exemplos da regra (2–4 personagens) → "menos eu" → alguém próximo planta uma frase → perda →
  a coisa piora → a criança quebra a regra → o que acontece é o contrário do medo → a cidade inteira muda →
  frase-espelho + pergunta "E você? …ou…? Comenta aqui!".
- 520–620 palavras, ~4,1 palavras/s, a fala começa em 0,00 s e quase não para. Frases curtas, 1ª pessoa.
- Um **elemento da regra** que se vê em todo plano e cresce até o fim (lanternas, corações, números...).
- Texto na tela só dentro da cena (placa, lousa, bilhete) até o cartão final.
- Verdade: história inventada é inventada; nenhum fato real ou número de verdade sem fonte.
- Prompt, post ou vídeo de outra pessoa: levar só o formato; personagens, falas e mundo são novos.

## Vídeo novo é dado, não código
Cada vídeo é uma pasta com 4 arquivos. O `kit/` não muda.
```
python -X utf8 "$LIB/styles/conto-da-regra/kit/conto.py" novo "<projeto>"
```
- `roteiro.txt` — o texto da narração (linha `# voz:` escolhe a voz).
- `elenco.js` — os personagens (cor, cabelo, roupa, altura). Separado do resto: troque à vontade.
- `cenas.js` — os cenários (`CR.cenario`) e a lista de planos (`CR.planos`), cada um começando numa palavra.
- `sons.json` — trilha, sopro nos cortes e efeitos presos a palavras.
Campos, funções e unidades: `REFERENCIA.md`. Coisa que o motor não tem (um objeto novo) entra no `cenas.js`,
montada com as peças do motor (`CR.caixa`, `CR.cilindro`, `CR.tex`...).

## Passo a passo
1. `conto.py voz "<projeto>"` → `audio/voz.wav` e o tempo de cada palavra (`work/palavras.json`, índice de cada
   palavra). Confira as palavras/s (3,9–4,4) e as pausas impressas (15–30 em 2,5 min). Termine as linhas de
   virada com ` /` para uma pausa maior.
2. Escreva os planos em `cenas.js` usando o índice da palavra em `em` (média 1,1–1,3 s, nenhum abaixo de 0,7 s).
3. `conto.py quadros "<projeto>"` → `work/folha.jpg` (o meio de cada plano). OLHE a folha: rosto cortado, legenda no
   rosto, quadro escuro (o `folha.py` avisa abaixo de 38) ou estourado, plano vazio.
4. `conto.py confere "<projeto>"` → `AVISO:` de cabeça cortada, legenda no rosto e câmera parada. Corte de
   propósito (close na lanterna): `semAviso: true` no estado do boneco.
5. `conto.py teste "<projeto>"` → `renders/teste.mp4` (10 s com som). Mostre ao membro.
6. `conto.py previa "<projeto>"` → `renders/previa720.mp4` (inteiro, 720p, com som). Mande e espere o "aprovado".
7. `conto.py final "<projeto>"` → `renders/final.mp4` (1080x1920, som em −14 LUFS).
Render leva ~3 s por segundo de vídeo numa placa de vídeo boa; rode a prévia e o final em segundo plano.

## Modo cinema (Blender, opcional, mais bonito)
O mesmo projeto, sem mudar nada, renderizado no Blender: pedra, tijolo, telha e madeira com relevo, luz de verdade
nas lanternas, neblina e desfoque real. Legenda e cartão saem iguais. `--ate=30` faz só os primeiros 30 s (amostra).
```
python -X utf8 "$LIB/styles/conto-da-regra/kit/conto.py" cinema "<projeto>" previa      (720p)
python -X utf8 "$LIB/styles/conto-da-regra/kit/conto.py" cinema "<projeto>"             (1080p)
```
- Precisa do Blender 4.2+ (variável `BLENDER` aponta o `blender.exe` se não achar sozinho).
- Leva ~15 s por segundo de vídeo (1080p) ou ~9 s (720p). Rode em segundo plano.
- **Memória e disco (obrigatório):** um Blender por vez no PC (nada de outro render pesado junto); ele roda em
  blocos de 500 quadros, cada bloco num Blender novo, e retoma de onde parou com `--retoma` se cair ou o PC reiniciar.
  Antes de começar: ≥ 8 GB de RAM livres e ≥ 30 GB livres no disco (os quadros PNG ocupam ~1 GB por minuto em 720p).
  Se o PC tiver uma fila de render, rode o comando por ela.

## Voz
- Padrão grátis: `pt-BR-FranciscaNeural`, rate +42%, pitch +15 Hz, uma fala por linha com respiração entre elas
  (~4,1 palavras/s, timbre de criança). Troque na
  linha `# voz: <voz> <rate> <pitch>` do `roteiro.txt`. O `voz.py` tenta de novo sozinho quando o edge-tts devolve
  áudio cortado.
- Só voz grátis por enquanto (sem conta e sem chave). A skill nunca pede chave no chat.

## Entrega
MP4 final, capa (o quadro mais forte do elemento da regra, com a 1ª frase em cima) e 3 títulos no formato
"Na minha cidade, …" / "E se …" / pergunta. Mais o texto do comentário fixado com a pergunta do cartão.

## Erros comuns
- **Cenário de dia**: o padrão é noite. Veja "Cenário de DIA" no `REFERENCIA.md` (`S.manhaBase = 1`).
- **Objeto sobre a cabeça** (número, placa): `b.topo()` no `prep` (`REFERENCIA.md`).
- **Palavra errada no `em`**: os índices mudam quando o roteiro muda. Depois de mexer no texto, rode `voz` e
  confira `work/palavras.json` antes dos planos.
- **Legenda no rosto / cabeça cortada**: a cabeça ocupa o terço de cima do boneco. Em plano médio mire `olha` em
  ~0,4 da altura do boneco; em close, a ~1,7 m com fov 34–38, mire em ~0,55. O rosto fica acima do meio da tela.
- **Quadro estourado**: lanterna com força > 1,5 perto da câmera. Baixe `luzForca` ou `S.forcaLanternas`.
- **Quadro preto** (cena de noite, personagem apagado): `cam.expo` 1,5–2,2 nesse plano. De dia ou fim de tarde é o
  contrário: `S.expo` 0,7–1,0 (a folha avisa escuro abaixo de 38 e estourado acima de 185).
- **Plano curto demais**: o render mostra o "menor"; junte com o vizinho (mude o `em` ou apague um plano).
