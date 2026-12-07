# Conto da Regra — referência (todo campo, com unidade e padrão)

Unidades: metros, segundos, ângulos em radianos. Eixos: y para cima; a câmera "de frente" fica em +z olhando para −z.
Os arquivos do projeto são carregados nesta ordem: `kit/vendor/three.min.js`, `kit/motor.js`, `work/roteiro.js`,
`work/tempos.js`, `elenco.js`, `cenas.js`. Tudo que o motor oferece está em `window.CR` (e `THREE` é global).

## 1. roteiro.txt
- Texto puro, uma frase por linha. Linha começando com `#` é comentário.
- `# voz: <nome> <rate> <pitch>` — padrão `pt-BR-FranciscaNeural +42% +15Hz`. Outras vozes pt-BR do edge-tts:
  `pt-BR-ThalitaMultilingualNeural`, `pt-BR-AntonioNeural`.
- A pontuação vai para a legenda ("CIDADE,"). Travessão solto gruda na palavra anterior.
- Cada linha vira uma fala com uma respiração de 0,28 s depois; linha terminando em ` /` ganha pausa de 0,6 s (use nas
  viradas: "Menos eu. /"). As barras não aparecem na legenda nem mudam os índices.
- Depois de `conto.py voz`, `work/palavras.json` = `{voz, dur, palavras: [{t, ini, fim}, ...]}`. O índice da palavra
  é a posição em `palavras`, começando em 0. É esse índice que vai no `em` dos planos.
- Salve o roteiro em UTF-8 (com ou sem BOM, os dois funcionam).

## 2. elenco.js
`CR.elenco = { <chave>: def, ..., figurantes: {...} }`. Cada `def`:
| campo | o que é | padrão |
|---|---|---|
| `nome` | nome (aparece nos avisos) | "boneco" |
| `altura` | altura total em m (criança 1,0–1,3; adulto 1,5–1,85; bebê 0,6–0,7) | 1,6 |
| `tipo` | `'bebe'` = sem pernas e corpo menor | — |
| `semente` | número; muda o ritmo do piscar e do balanço | 1 |
| `pele` | cor da cabeça | `#fbf5e8` |
| `cabelo.tipo` | `franja`, `coque`, `gorro`, `curto`, `careca`, `bebe`, `rabo`, `espetado`, `cacheado` | — |
| `cabelo.cor` | cor do cabelo (no `gorro`, cor do gorro) | `#3a2a20` |
| `cabelo.lados` | `gorro`/`careca`: cor do cabelo que aparece dos lados | = `cor` |
| `cabelo.faixa`, `cabelo.pompom` | cores do gorro | azul / branco |
| `roupa.cor` | cor do corpo de pote | `#c0392b` |
| `roupa.cor2` | faixa de outra cor embaixo | — |
| `roupa.gola` | cor da gola (null = sem) | — |
| `roupa.fecho`, `roupa.botoes` | `true` desenha zíper / 3 botões | — |
| `roupa.padrao` | estampa: `listras`, `xadrez`, `losangos`, `trico`, `avental` (cor da estampa = `cor2`) | lisa |
| `bochecha` | `false` tira o rosado | true |
`figurantes: { cabelos: [cores], tipos: [tipos de cabelo], roupas: [cores] }` — sorteio da multidão.

## 3. cenas.js — cenários
`CR.cenario('nome', (S) => { ... })` monta o cenário uma vez. `S.grupo` é a cena three.js; `S.nome` o nome.
Campos de `S` que o motor lê: `S.expo` (exposição, 1), `S.forcaLanternas` (multiplica a luz das lanternas, 1),
`S.manhaBase` (0 noite, ~0,25 fim de tarde, 1 dia: o valor de `S.manha` em todo quadro), `S.noiteBonecos` (o `noite` padrão dos bonecos),
`S.reinicia()` (chamado a cada quadro antes do `prep`: devolva o cenário ao normal), `S.atualiza(t, cam)`,
`S.animar` (lista já criada de funções `(t, cam)` chamadas todo quadro: faça `S.animar.push(...)`),
Exposição final = `S.expo` × `cam.expo`; de dia/tarde fique entre 0,7 e 1,1 (a folha avisa acima de 185 de brilho). `S.manha` (0..1, amanhecer; volta a 0 a cada quadro).

Peças (todas devolvem o objeto three.js; `pai` padrão = nenhum, use `S.grupo`):
- `CR.ceu(S, {topo, horizonte, estrelas: 900, topoDia, horizonteDia, solDir: [x,y,z]})` — céu de noite em degradê,
  estrelas e um sol que só aparece com `S.manha > 0`.
- `CR.luzes(S, {ceu, chao, forcaHemi: 1, lua, forcaLua: 0.55, dirLua: [x,y,z], area: 26, neblina, densidade: 0.035,
  corBonecos})` — luz de céu + luz direcional com sombra (`area` = meia largura da sombra em m) + neblina + 6 luzes
  pontuais para as lanternas dos bonecos. Obrigatória em todo cenário.
- `CR.caixa(w,h,d,cor,x,y,z,pai)`, `CR.esfera(r,cor,x,y,z,pai)`, `CR.cilindro(r1,r2,h,cor,x,y,z,pai)`,
  `CR.malha(geometria, material, x,y,z, pai)` — peças toon com sombra. `cor` = número `0xRRGGBB`, texto `'#rrggbb'` ou
  um material pronto (ex.: `new THREE.MeshToonMaterial({ map: CR.texPedra(...) })`).
- `CR.contorno(obj, 'normal'|'fino'|'grosso')` — contorno preto em tudo dentro de `obj` (menos `userData.semContorno`).
- `CR.tex(w,h,(g,w,h)=>{...}, [repX,repY])` — textura desenhada em canvas. Prontas: `CR.texPedra(base, junta, rep)`,
  `CR.texTabua(base, rep)`, `CR.texReboco(base, rep)` e `CR.texBrilho` (já é uma textura pronta: um brilho redondo para
  `SpriteMaterial({ map: CR.texBrilho, blending: THREE.AdditiveBlending })`). `CR.cilindro` com `r1` ~0 vira cone.
  Material pronto pode ter `emissive` (brilho próprio).
- `CR.casa(S, {x, z, w: 4, h: 5, d: 5, cor, telhado, girar: 0, janelasAcesas: 0.4, semente})` — casa com telhado,
  porta e janelas (a frente olha para +z antes de `girar`).
- `CR.multidao(S, {n: 60, x: [a,b], z: [a,b], semente, lanternas: true, alturas: [1.15, 1.75], noite: 0.55,
  luz: 0.7, exprs: [...], variantes: 32, vazio: (x,z) => bool})` — gente parada que respira e balança, cada uma
  com sua lanterna. `vazio` deixa um buraco (para os planos de perto). Some com `.visible = false` no `prep`.
- `CR.luzinhas(S, {n: 1500, x, y, z: [a,b], tamanho: 0.5, cor, semente, ponto: (r) => [x,y,z]})` — milhares de
  luzes num objeto só. `.junta(x 0..1, [ax,ay,az], raio)` as faz subir e se juntar num ponto (o "sol").
- `CR.lanterna(pai, {escala: 1, luz: false, semente, brilho: 1})` — `.forca(0..3, t)` (0 apagada, >1 cresce),
  `.abre(0..1)` (tampa).
- `CR.neve(S, {n: 1500, centro, area: 12, altura: 8})` — flocos caindo; `.visible`.
- `CR.chuva(S, {n: 900, centro, area: 10, altura: 7, comp: 0.35, cor, opacidade})` — chuva em riscos; `.visible`.
- `CR.fluxo(S, {n: 90, tamanho, cor})` — fumaça de luz. `.mostra(de, para, k 0..1, t, arco)` a cada quadro
  (de/para = Vector3 ou [x,y,z]); some sozinha no quadro seguinte.
- `CR.boneco(def, S, {res: 1024})` — boneco do elenco (use `res` 640–768 para os secundários). Fica guardado
  em `S.<chave>` por costume.

### Cenário de DIA (o padrão é noite)
```js
CR.ceu(S, { estrelas: 0, topoDia: 0x5f9ae0, horizonteDia: 0xcfe6ff, solDir: [0.3, 0.5, -1] });
CR.luzes(S, { forcaLua: 1.3, dirLua: [6, 14, 8], neblina: 0xcfe0f0, densidade: 0.012 }); // a "lua" vira o sol
S.manhaBase = 1; S.noiteBonecos = 0;
CR.multidao(S, { ..., lanternas: false, noite: 0, luz: 0 });
```

### Objeto preso a um boneco (placa sobre a cabeça, guarda-chuva na mão)
`b.topo()` (logo acima da cabeça), `b.cabeca()` (centro da cabeça) e `b.ponto(ux, uy)` (qualquer ponto em unidades
de boneco; para a mão use `b.ponto(...b.e.maoD)`) devolvem um `THREE.Vector3` no mundo — chame no `prep` depois do `b.em(...)`. Crie o objeto (ex.: `THREE.Sprite`
com `CR.tex`) no cenário, esconda no `S.reinicia` e posicione no `prep`.

## 4. cenas.js — planos
`CR.planos = [ {...}, ... ]`, em ordem. Campos:
| campo | o que é | padrão |
|---|---|---|
| `em` | índice da palavra onde o plano começa (ou o texto da palavra, procurado depois do plano anterior) | o seguinte |
| `cenario` | nome do cenário | obrigatório |
| `cam.de`, `cam.para` | posição da câmera no começo/fim do plano | sem `para`: empurra 10% |
| `cam.olha`, `cam.olhaPara` | ponto que a câmera olha no começo/fim | [0,1.2,0] |
| `cam.fov` | abertura vertical em graus | 40 |
| `cam.desfoque` | força do fundo desfocado (0 = nítido; 1–2 = close) | 1 |
| `cam.foco` | distância de foco em m | até `olha` |
| `cam.curva` | `'linear'` = velocidade constante | suave |
| `cam.tremor` | câmera na mão (m) | 0,012 |
| `cam.expo` | exposição só deste plano | 1 |
| `cam.rolar` | inclinação (rad) | 0 |
| `chicote` | `1` ou `-1`: entra com chicote (borrão de movimento) | 0 |
| `cartao` | `{titulo, a, b, balao, emA, emB, emBalao, cores}`: cartão de votação; `em*` = palavra que acende | — |
| `prep(S, q)` | posiciona e anima os bonecos | — |
`q`: `q.t` (tempo do vídeo), `q.tl` (s desde o corte), `q.k` (0..1 no plano), `q.dur`, `q.cam`,
`q.T(i)` (s desde o corte até a palavra `i`, índice ou texto), `q.palavra` (índice da palavra sendo dita agora; −1 antes da 1ª).

## 5. Estado do boneco (`b.e`, zerado a cada quadro)
`b.em(x, z, y=0)` liga o boneco. `b.girar` (rad) gira além de olhar a câmera (ex.: `Math.PI` = de costas).
| campo | o que é | padrão |
|---|---|---|
| `expr` | `neutro`, `sorriso`, `triste`, `medo`, `choro`, `grito`, `espanto`, `bravo`, `apagado` | neutro |
| `fala` | 0..1 boca aberta (use `CR.boca(q.t)` só em quem fala) | 0 |
| `olhar` | [x, y] −1..1 | [0,0] |
| `vira` | −1..1 rosto de 3/4 (+ = para a direita da tela) | 0 |
| `passo` | fase do andar (ex.: `q.tl * 8`); null = parado | null |
| `maoD`, `maoE` | posição da mão em unidades de boneco (altura 3,3; ombro em ±0,3/1,62) | ao lado |
| `lanterna` | `{mao: 'd'|'e', forca 0..3, abre 0..1, escala, luzForca: 1, balanca: 1}` ou null | null |
| `luz` | 0..1,1 brilho quente de baixo (lanterna no rosto) | 0 |
| `noite` | 0..1 tom azul da noite | 0,55 |
| `cinza` | 0..1 desbota (apagou) | 0 |
| `vivo` | 0..1 respiração e balanço | 1 |
| `piscar` | pisca sozinho | true |
| `lagrima` | 0..1 | 0 |
| `semAviso` | não acusa corte (close de propósito) | false |
`maoD`/`maoE` são `[x, y]`. Poses prontas são FUNÇÕES que devolvem `[x, y]`: `CR.MAOS.frente(1)` (mão direita), `CR.MAOS.frente(-1)` (esquerda). Existem:
`lado`, `frente`, `peito`, `alto`, `acima`, `rosto`, `noPeito`, `apontar`, `abraco`, `cintura`. `CR.pose(a, b, x)` mistura duas poses. Ajudas: `CR.seg(t,a,b)`, `CR.lerp`, `CR.suave`,
`CR.easeOut`, `CR.easeInOut`, `CR.ruido(x, s)`, `CR.sorteio(semente)`.

Os avisos do `confere` contam os planos a partir de 1 (plano 1 = o primeiro da lista). Objeto alto acima da cabeça
(guarda-chuva, placa): afaste a câmera ou mire mais alto; a regra de 0,4 da altura vale só para o boneco.

## 6. CR.config
Pode ser mudado no `cenas.js`. `duracao` (mínimo do vídeo, s), `cauda` (s depois da última palavra, 0,8), `legenda: {px: 66, y: 960, fonte}`
(o formato pede y 960; mude só se o enquadramento não deixar),
`faixas: {blur: 26, escuro: 0.45}`.
- `formato`: `'tela'` (padrão, o 3D ocupa a tela 9:16 inteira, 1080x1920) ou `'moldura'` (3D em 4:5 no meio, faixas
  desfocadas em cima e embaixo). Ex.: `CR.config.formato = 'moldura';` no começo do `cenas.js`.
- `telaLargura` (só na tela cheia, padrão 1): a largura vista é a mesma do 4:5 e a tela ganha céu e chão em cima e
  embaixo, então os mesmos planos servem nos dois formatos (o `fov` dos planos é sempre o do 4:5). 0,9 = 10% mais
  perto, cortando os lados (rode o `confere`).

## 7. sons.json
```json
{"trilha": {"estilo": "noite", "db": -18, "bpm": 68, "semente": 3, "partes": [{"em": "palavra", "estilo": "amanhecer"}]},
 "cortes": {"som": "sopro", "db": -32},
 "efeitos": [{"em": "palavra,", "som": "acende", "db": -18, "atraso": 0.0}]}
```
Estilos: `noite`, `tensao`, `amanhecer`. Sons: `sopro`, `acende`, `apaga`, `vento`, `tremula`, `sino`, `batida`,
`brilho`. `db` é relativo à voz. A 2ª vez da mesma palavra: `"apaga,#2"`. A mistura final sai em −14 LUFS.

## 8. Comandos (`python -X utf8 kit/conto.py <sub> <projeto>`)
`novo`, `voz [--refaz]`, `quadros [t ...]`, `confere`, `teste [s]`, `previa`, `final`. Render direto:
`node kit/render.js <projeto> tempos|quadros|video <de> <ate> <saida> [larg]|confere`.
Precisa: Python 3 com `edge-tts numpy pillow`, Node 18+, FFmpeg no PATH, Edge ou Chrome. O `conto.py` instala
o `playwright-core` do kit na primeira vez. Outro navegador: variável `CR_NAVEGADOR` com o caminho do executável.

## 9. Modo cinema (Blender)
Fluxo: `render.js exporta` grava `work/cinema/` (cenario_<nome>.json com a geometria marcada por tipo, quadros/qNNNNN.json
com câmera/bonecos/lanternas/fluxos/amanhecer, img/ com os desenhos dos bonecos em PNG 512) → `cinema.py` (Blender) troca
cada tipo por material de verdade e renderiza `work/cinema/render[720]/qNNNNN.png` → `render.js compoe` põe faixas,
legenda e cartão → som em −14 LUFS → `renders/cinema[720].mp4`.
- Tipos de peça → material: `pedra` (Voronoi com junta), `tijolo` e `telha` (Brick), `madeira` (veio), `reboco` (ruído),
  `emissor` (luz própria; com opacidade < 0,6 vira vidro), `cor` (cor com ruído leve). Peça nova feita com `CR.caixa` etc.
  sai como `cor`; para outro material, marque `obj.userData.tipo = 'tijolo'` (ou outro) no `cenas.js`.
- Lanterna dos heróis = luz pontual de verdade (até 8 por quadro); multidão com luz nas mais perto da rua.
- `--ate=30`: só os primeiros 30 s (amostra), com o som saindo em fade. Tela cheia renderiza 1080x1920 (~40% mais lento que a moldura).
- `--retoma` (no `conto.py cinema`): não exporta de novo e pula os quadros já prontos. Blocos de 500 quadros, 3 tentativas.
- Limites: 1 Blender por vez; RAM livre ≥ 8 GB; disco ≥ 30 GB livres.
