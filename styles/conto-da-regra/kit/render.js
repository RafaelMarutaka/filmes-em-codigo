#!/usr/bin/env node
/* Conto da Regra — render pelo navegador (playwright-core + o Edge ou o Chrome do PC, com placa de vídeo).
 * node render.js <pasta> tempos                 -> work/linha.json (planos e palavras; sons.py lê)
 * node render.js <pasta> quadros [t ...]        -> work/quadros/*.jpg + work/folha.jpg (sem t: meio de cada plano)
 * node render.js <pasta> video <de> <ate> <saida.mp4> [larg]  -> vídeo sem som (H.264, yuv420p)
 * node render.js <pasta> confere [passo]        -> work/confere.txt (cabeça cortada, legenda no rosto, câmera parada)
 */
const path = require('path'), fs = require('fs'), { spawn, spawnSync } = require('child_process'), { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

const [, , pastaArg, modo = 'quadros', ...resto] = process.argv;
if (!pastaArg) { console.log('uso: node render.js <pasta> tempos|quadros|video|confere'); process.exit(1); }
const pasta = path.resolve(pastaArg), work = path.join(pasta, 'work');
fs.mkdirSync(work, { recursive: true });

async function abre() {
  const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-background-timer-throttling', '--force-color-profile=srgb', '--allow-file-access-from-files'];
  if (process.platform !== 'win32') args.splice(0, 1, '--use-angle=default');
  let browser, ult;
  for (const ch of [process.env.CR_CANAL, 'msedge', 'chrome', undefined]) {
    try { browser = await chromium.launch(Object.assign({ headless: true, args }, ch ? { channel: ch } : {}, process.env.CR_NAVEGADOR ? { executablePath: process.env.CR_NAVEGADOR } : {})); break; } catch (e) { ult = e; }
  }
  if (!browser) throw new Error('Não achei o Edge nem o Chrome. Instale um deles ou aponte CR_NAVEGADOR para o executável.\n' + ult);
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto(pathToFileURL(path.join(pasta, 'conto.html')).href);
  await page.waitForFunction(() => window.pronto || window.erro, null, { timeout: 180000 });
  const erro = await page.evaluate(() => window.erro);
  if (erro) throw new Error('Erro na página:\n' + erro);
  const gpu = await page.evaluate(() => { const gl = CR.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; });
  console.log('GPU:', gpu); if (/swiftshader|llvmpipe|software/i.test(gpu)) console.log('AVISO: sem placa de vídeo (render lento).');
  return { browser, page, erros };
}
const quadro = (page) => page.locator('#saida').screenshot({ type: 'jpeg', quality: 93, timeout: 180000 });

(async () => {
  const t0 = Date.now();
  const { browser, page, erros } = await abre();
  const linha = await page.evaluate(() => window.linhaDoTempo());
  fs.writeFileSync(path.join(work, 'linha.json'), JSON.stringify(linha, null, 1));
  console.log(`duração ${linha.total.toFixed(2)} s · ${linha.planos.length} planos · plano médio ${(linha.total / linha.planos.length).toFixed(2)} s · menor ${Math.min(...linha.planos.map((p) => p.fim - p.ini)).toFixed(2)} s`);

  if (modo === 'quadros') {
    let ts = resto.map(Number).filter((x) => !isNaN(x));
    if (!ts.length) ts = linha.planos.map((p) => +(p.ini + (p.fim - p.ini) * 0.55).toFixed(2));
    const dir = path.join(work, 'quadros'); fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { force: true });
    let i = 0;
    for (const t of ts) { await page.evaluate((t) => seek(t), t); fs.writeFileSync(path.join(dir, `q${String(i++).padStart(3, '0')}_${t.toFixed(2)}.jpg`), await quadro(page)); }
    const py = process.platform === 'win32' ? 'python' : 'python3';
    const r = spawnSync(py, ['-X', 'utf8', path.join(__dirname, 'folha.py'), dir, path.join(work, 'folha.jpg')], { stdio: 'inherit' });
    if (r.status !== 0) console.log('(folha não montada: precisa de Python com Pillow)');
  }

  if (modo === 'exporta') { // node render.js <pasta> exporta <dir> [t ...]  (sem t: todos os quadros)
    const dir = path.resolve(resto[0]), dq = path.join(dir, 'quadros'), di = path.join(dir, 'img'); for (const d of [dir, dq, di]) fs.mkdirSync(d, { recursive: true });
    const salva = (url, nome) => fs.writeFileSync(nome, Buffer.from(url.split(',')[1], 'base64'));
    const nomes = await page.evaluate(() => Object.keys(CR.cenarios));
    for (const n of nomes) {
      const c = await page.evaluate((n) => CR.exportaCenario(n), n);
      c.variantes = c.variantes.map((u, i) => { const f = `var_${n}_${i}.png`; salva(u, path.join(di, f)); return f; });
      c.objs.forEach((o, i) => { if (o.img) { const f = `tex_${n}_${i}.png`; salva(o.img, path.join(di, f)); o.img = f; } });
      fs.writeFileSync(path.join(dir, `cenario_${n}.json`), JSON.stringify(c)); console.log('cenário', n, c.objs.length, 'objetos', c.pessoas.length, 'pessoas');
    }
    let ts = resto.slice(1).map(Number).filter((x) => !isNaN(x)); if (!ts.length) ts = Array.from({ length: Math.round(Math.min(linha.total, +(process.env.CR_ATE || 1e9)) * linha.fps) }, (_, f) => f / linha.fps); // CR_ATE: só os primeiros N s
    let i = 0;
    for (const t of ts) {
      const q = await page.evaluate((t) => CR.exportaQuadro(t), t);
      for (const [id, url] of Object.entries(q.imagens)) salva(url, path.join(di, id + '.png')); delete q.imagens;
      fs.writeFileSync(path.join(dq, `q${String(Math.round(t * linha.fps)).padStart(5, '0')}.json`), JSON.stringify(q));
      if (++i % 300 === 0) console.log(`exportado ${i}/${ts.length}`);
    }
    fs.writeFileSync(path.join(dir, 'linha.json'), JSON.stringify(linha)); console.log('exportado:', dir);
  }

  if (modo === 'compoe') { // node render.js <pasta> compoe <dir dos quadros do Blender> <saida.mp4> [larg]
    const dir = path.resolve(resto[0]), saida = path.resolve(resto[1]), larg = +(resto[2] || 1080);
    const fs_ = fs.readdirSync(dir).filter((f) => /^q\d{5}\.png$/.test(f)).sort();
    const vf = (larg !== 1080 ? `scale=${larg}:-2:flags=lanczos,` : '') + 'scale=in_range=full:out_range=tv,format=yuv420p';
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(linha.fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', larg !== 1080 ? '20' : '17', '-vf', vf, '-r', String(linha.fps), '-movflags', '+faststart', saida], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (const [i, f] of fs_.entries()) {
      const t = +f.slice(1, 6) / linha.fps, url = 'data:image/png;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
      await page.evaluate(async ([t, url]) => { await CR.compoeExterno(t, url); }, [t, url]);
      const buf = await quadro(page); if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 300 === 0) console.log(`compondo ${i}/${fs_.length}`);
    }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log('vídeo sem som:', saida);
  }

    if (modo === 'bonecos') { // node render.js <pasta> bonecos <saida> chave[:json] ...
    const dir = path.resolve(resto[0]); fs.mkdirSync(dir, { recursive: true });
    for (const item of resto.slice(1)) {
      const [k, js] = item.split(/:(.*)/s); const est = js ? JSON.parse(js) : {};
      const url = await page.evaluate(([k, est]) => CR.imagemBoneco(CR.elenco[k] || CR.elenco.figurantes, est), [k, est]);
      const nome = path.join(dir, `${k}${js ? '_' + Object.keys(est).length : ''}.png`); fs.writeFileSync(nome, Buffer.from(url.split(',')[1], 'base64')); console.log(nome);
    }
  }

  if (modo === 'confere') {
    const passo = +(resto[0] || 0.2), achados = new Map();
    for (let t = 0.02; t < linha.total; t += passo) {
      const av = await page.evaluate((t) => confere(t), +t.toFixed(3));
      const pl = linha.planos.find((p) => t >= p.ini && t < p.fim) || linha.planos[linha.planos.length - 1];
      for (const x of av) { const k = `plano ${pl.i + 1}: ${x}`; if (!achados.has(k)) achados.set(k, t.toFixed(2) + ' s'); }
    }
    const txt = [...achados].map(([k, v]) => `AVISO: ${k} (a partir de ${v})`);
    fs.writeFileSync(path.join(work, 'confere.txt'), txt.join('\n') + '\n');
    console.log(txt.length ? txt.join('\n') : 'conferência: nada encontrado (cabeças inteiras, legenda fora dos rostos)');
  }

  if (modo === 'video') {
    const de = +resto[0], ate = Math.min(+resto[1], linha.total), saida = path.resolve(resto[2]), larg = +(resto[3] || 1080);
    const f0 = Math.round(de * linha.fps), f1 = Math.round(ate * linha.fps);
    const vf = (larg !== 1080 ? `scale=${larg}:-2:flags=lanczos,` : '') + 'scale=in_range=full:out_range=tv,format=yuv420p';
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(linha.fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', larg !== 1080 ? '21' : '17', '-vf', vf, '-color_range', 'tv', '-r', String(linha.fps), '-movflags', '+faststart', saida], { stdio: ['pipe', 'inherit', 'inherit'] });
    const tq = Date.now();
    for (let f = f0; f < f1; f++) {
      await page.evaluate((t) => seek(t), f / linha.fps);
      const buf = await quadro(page);
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if ((f - f0) % 90 === 0) console.log(`quadro ${f}/${f1}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
    const seg = (Date.now() - tq) / 1000, vid = (f1 - f0) / linha.fps;
    console.log(`vídeo sem som: ${saida}  ·  ${seg.toFixed(1)} s de render para ${vid.toFixed(1)} s de vídeo (${(seg / vid).toFixed(1)} s por segundo)`);
  }
  if (erros.length) console.log('ERROS DO CONSOLE:\n' + [...new Set(erros)].slice(0, 12).join('\n'));
  await browser.close();
  console.log(`pronto em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
})().catch((e) => { console.error('ERRO: ' + (e.message || e)); process.exit(1); });
