/* Cenários e planos do exemplo "A cidade das lanternas" (conto inteiro, ~2:25).
 * Cada plano começa na palavra de índice "em" (o corte cai no início dela, pelo tempo da voz; veja work/palavras.json).
 * Atalhos deste arquivo (não são do motor):
 *   mira(alvo, {d, a, h, push, gira, sobe, fov, desf}) -> câmera olhando "alvo" a d metros, ângulo a (rad, 0 = de frente,
 *     +z), altura h acima do alvo; push = quanto empurra (0..1), gira = quanto roda em volta durante o plano.
 *   ator(S, 'lia', x, z, {estado}, y) -> liga o boneco do elenco nesse lugar com o estado (expr, vira, maoD, lanterna...).
 *   L(forca, {...}) -> lanterna na mão direita.
 */
const E = CR.elenco;
const tremeLuz = (t, s) => 0.5 + 0.5 * CR.ruido(t * 7, s);
const mira = (alvo, o = {}) => {
  const d0 = o.d || 2.5, d = (o.desf || 0) >= 1.4 ? d0 : Math.max(d0 * 1.3, 2.0), a = o.a || 0, h = o.h == null ? 0.25 : o.h, push = o.push == null ? 0.18 : o.push;
  const pos = (dd, aa, hh) => [alvo[0] + Math.sin(aa) * dd, alvo[1] + hh, alvo[2] + Math.cos(aa) * dd];
  return { de: pos(d, a, h), para: pos(d * (1 - push), a + (o.gira || 0), h + (o.sobe || 0)), olha: alvo, olhaPara: o.olhaPara,
    fov: o.fov || 38, desfoque: o.desf == null ? 0.9 : o.desf, foco: o.foco, curva: o.curva };
};
const ator = (S, k, x, z, e = {}, y = 0) => { const b = S[k]; if (!b) throw new Error(`o boneco "${k}" não existe no cenário ${S.nome}`); b.em(x, z, y); Object.assign(b.e, e); return b; };
const L = (forca, extra) => Object.assign({ mao: 'd', forca }, extra || {});
const LIA = 0.25; // a lanterna fraquinha da Lia
const heroi = (S, nomes, res = 1024) => { for (const k of nomes) S[k] = CR.boneco(E[k], S, { res }); };

// ---------- pedaços de cenário reaproveitados ----------
function chaoPedra(S, w, d, z = 0, cor = '#4a4858') {
  const c = CR.malha(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map: CR.texPedra(cor, '#211f29', [w / 3.5, d / 3.5]) }), 0, 0, z, S.grupo);
  c.rotation.x = -Math.PI / 2; c.castShadow = false; c.userData.semContorno = true; return c;
}
function fileiraCasas(S, { x, z0, z1, girar, semente }) {
  const R = CR.sorteio(semente), cores = [0x6d5d73, 0x4f6a78, 0x7a5a48, 0x5d6d52, 0x84706a, 0x4c5470], telh = [0x5a2a2a, 0x3b2f4a, 0x6a3b22, 0x2f3d4a];
  let z = z0;
  while (z > z1) { const w = 3.4 + R() * 2.2; CR.casa(S, { x, z: z - w / 2, w, h: 4 + R() * 4.5, d: 5, cor: cores[(R() * 6) | 0], telhado: telh[(R() * 4) | 0], girar, janelasAcesas: 0.35, semente: (R() * 999) | 0 }); z -= w + 0.15; }
}
function interior(S, o) {
  CR.ceu(S, { topo: 0x060a1c, horizonte: 0x2a3466, estrelas: 0 });
  CR.luzes(S, Object.assign({ forcaHemi: 0.75, ceu: 0x5a6aa8, chao: 0x2a1c18, forcaLua: 0.35, dirLua: [3, 6, -6], area: 6, neblina: 0x1b1a2a, densidade: 0.02 }, o.luzes || {}));
  const chao = CR.malha(new THREE.PlaneGeometry(9, 9), new THREE.MeshToonMaterial({ map: CR.texTabua(o.chao || '#6b442c', [3, 3]) }), 0, 0, 0, S.grupo);
  chao.rotation.x = -Math.PI / 2; chao.castShadow = false; chao.userData.semContorno = true;
  const parede = new THREE.MeshToonMaterial({ map: CR.texReboco(o.parede || '#3f4766', [2, 1]) });
  const fundo = CR.malha(new THREE.PlaneGeometry(9, 4), parede, 0, 2, -1.6, S.grupo); fundo.userData.semContorno = true; fundo.castShadow = false;
  const lado = CR.malha(new THREE.PlaneGeometry(9, 4), parede, -2.4, 2, 0, S.grupo); lado.rotation.y = Math.PI / 2; lado.userData.semContorno = true; lado.castShadow = false;
  const jan = new THREE.Group(); jan.position.set(o.janelaX == null ? 0.9 : o.janelaX, 1.75, -1.58); S.grupo.add(jan);
  const vista = CR.malha(new THREE.PlaneGeometry(1.1, 1.3), new THREE.MeshBasicMaterial({ map: CR.tex(256, 300, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#070b20'); gr.addColorStop(1, '#2b3568'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const R = CR.sorteio(3); g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) g.fillRect(R() * w, R() * h * 0.7, 2, 2);
    g.fillStyle = '#ffb04a'; for (let i = 0; i < 80; i++) { g.globalAlpha = 0.5 + R() * 0.5; g.beginPath(); g.arc(R() * w, h * 0.72 + R() * h * 0.28, 1.5 + R() * 2, 0, 7); g.fill(); }
  }) }), 0, 0, 0.01, jan);
  vista.userData.semContorno = true; vista.castShadow = false;
  const mold = o.moldura || 0x3a2618;
  for (const [w, h, x, y] of [[1.3, 0.1, 0, 0.7], [1.3, 0.1, 0, -0.7], [0.1, 1.5, -0.6, 0], [0.1, 1.5, 0.6, 0], [0.06, 1.3, 0, 0], [1.2, 0.06, 0, 0]]) CR.caixa(w, h, 0.08, mold, x, y, 0.03, jan);
  CR.contorno(jan, 'fino');
  // lambri de madeira na parede, quadros, cortinas e um vaso (casa vivida, não caixa vazia)
  const lam = new THREE.MeshToonMaterial({ map: CR.texTabua(o.lambri || '#5a3a26', [6, 1]) });
  CR.malha(new THREE.PlaneGeometry(9, 0.9), lam, 0, 0.45, -1.585, S.grupo).userData.semContorno = true;
  const lmL = CR.malha(new THREE.PlaneGeometry(9, 0.9), lam, -2.385, 0.45, 0, S.grupo); lmL.rotation.y = Math.PI / 2; lmL.userData.semContorno = true;
  CR.caixa(9, 0.06, 0.05, 0x2e1c12, 0, 0.92, -1.56, S.grupo).userData.semContorno = true;
  const R = CR.sorteio(o.semente || 5), artes = o.quadros || ['#c85a3a', '#3a7a9a', '#d9a13a'];
  artes.forEach((cor, i) => { const q = new THREE.Group(); q.position.set(-1.7 + i * 0.75 - (o.janelaX > 0.5 ? 0.3 : -1.5), 1.75 + (i % 2) * 0.2, -1.55); S.grupo.add(q);
    CR.caixa(0.5, 0.42, 0.04, 0x3a2414, 0, 0, 0, q); const tela = CR.malha(new THREE.PlaneGeometry(0.4, 0.32), new THREE.MeshToonMaterial({ map: CR.tex(128, 100, (g, w, h) => { g.fillStyle = '#efe2c4'; g.fillRect(0, 0, w, h); g.fillStyle = cor; g.beginPath(); g.arc(w * (0.3 + R() * 0.4), h * 0.5, 22 + R() * 14, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h * 0.7, w, h * 0.3); }) }), 0, 0, 0.025, q); tela.userData.semContorno = true; CR.contorno(q, 'fino'); });
  for (const sx of [-1, 1]) { const c = CR.malha(new THREE.CylinderGeometry(0.1, 0.16, 1.6, 10, 1, true, 0, Math.PI), CR.toon(o.cortina || 0x8a2a3a, { side: THREE.DoubleSide }), (o.janelaX == null ? 0.9 : o.janelaX) + sx * 0.78, 1.7, -1.5); c.rotation.y = Math.PI; S.grupo.add(c); CR.contorno(c, 'fino'); }
  const vaso = new THREE.Group(); vaso.position.set(o.vasoX == null ? 1.9 : o.vasoX, 0, -1.1); S.grupo.add(vaso);
  CR.cilindro(0.16, 0.12, 0.32, 0xb4603a, 0, 0.16, 0, vaso, 12); for (let i = 0; i < 5; i++) CR.esfera(0.16 + R() * 0.06, 0x3f7a3a, (R() - 0.5) * 0.25, 0.45 + R() * 0.25, (R() - 0.5) * 0.2, vaso, 10); CR.contorno(vaso, 'fino');
  if (o.tapete) { const tap = CR.malha(new THREE.CircleGeometry(1.2, 32), CR.toon(o.tapete), 0.2, 0.01, 0.4, S.grupo); tap.rotation.x = -Math.PI / 2; tap.userData.semContorno = true; tap.castShadow = false; }
  S.expo = 1.0; S.forcaLanternas = 0.5;
}
function cadeiraDeBalanco(S, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); S.grupo.add(g); const m = 0x7a4a2a;
  CR.caixa(0.6, 0.06, 0.55, m, 0, 0.45, 0, g); CR.caixa(0.6, 0.75, 0.06, m, 0, 0.85, -0.26, g);
  for (const sx of [-1, 1]) { CR.caixa(0.05, 0.45, 0.05, m, sx * 0.27, 0.22, 0.22, g); CR.caixa(0.05, 0.45, 0.05, m, sx * 0.27, 0.22, -0.22, g);
    const arco = CR.malha(new THREE.TorusGeometry(0.9, 0.025, 6, 20, 0.75), CR.toon(m), sx * 0.27, 0.92, 0, g); arco.rotation.y = Math.PI / 2; arco.rotation.z = -Math.PI / 2 - 0.375; }
  CR.contorno(g, 'fino'); return g;
}

// ---------- rua das lanternas ----------
CR.cenario('rua', (S) => {
  CR.ceu(S, { topo: 0x060a1c, horizonte: 0x2a3466, solDir: [0, 0.1, -1] });
  CR.luzes(S, { forcaHemi: 1.05, forcaLua: 0.6, dirLua: [-9, 16, 5], neblina: 0x1b2246, densidade: 0.028 });
  chaoPedra(S, 30, 220, -80);
  for (const sx of [-1, 1]) { const c = CR.caixa(1.2, 0.14, 220, 0x3c3a4a, sx * 4.4, 0.07, -80, S.grupo); c.userData.semContorno = true; }
  fileiraCasas(S, { x: -7.5, z0: 8, z1: -110, girar: Math.PI / 2, semente: 4 });
  fileiraCasas(S, { x: 7.5, z0: 8, z1: -110, girar: -Math.PI / 2, semente: 5 });
  S.povo = CR.multidao(S, { n: 140, x: [-3.6, 3.6], z: [-48, 6], semente: 5, vazio: (x, z) => Math.abs(x) < 1.9 && z > -2.2 && z < 4.5 });
  CR.luzinhas(S, { n: 900, x: [-3.6, 3.6], z: [-130, -48], y: [0.55, 1.0], tamanho: 0.55 });
  S.cidade = CR.luzinhas(S, { n: 2600, semente: 11, tamanho: 0.9, ponto: (r) => { const x = (r() - 0.5) * 160, z = -150 - r() * 60; return [x, 2 + Math.abs(x) * 0.18 + r() * 14, z]; } });
  { const torre = new THREE.Group(); torre.position.set(0, 0, -40); S.grupo.add(torre);
    CR.caixa(4, 18, 4, new THREE.MeshToonMaterial({ map: CR.texPedra('#7a7280', '#3a3540', [1.5, 6]) }), 0, 9, 0, torre); CR.caixa(4.6, 0.6, 4.6, 0x3b2f4a, 0, 18.3, 0, torre);
    const tl = CR.malha(new THREE.ConeGeometry(3.4, 4, 4), CR.toon(0x3b2f4a), 0, 20.6, 0, torre); tl.rotation.y = Math.PI / 4; CR.contorno(torre);
    const mo = CR.malha(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ color: 0xd8c89a, fog: false }), 0, 14.5, 2.03, torre); mo.userData.semContorno = true;
    for (const [c, l, a] of [[1.0, 0.12, -1.3], [1.35, 0.08, 2.6]]) { const pv = CR.caixa(l, c, 0.04, 0x1b1511, 0, 14.5, 2.06, torre); pv.geometry.translate(0, c / 2 - 0.1, 0); pv.rotation.z = a; pv.userData.semContorno = true; } }
  S.neve = CR.neve(S, { centro: [0, 0, 0], area: 10, altura: 5 });
  heroi(S, ['lia', 'tito', 'dita']); heroi(S, ['velho', 'rosto1', 'rosto2', 'rosto3', 'padeiro', 'filho1', 'filho2', 'menino', 'aluno1', 'aluno2', 'aluno3'], 640);
  S.fluxo = CR.fluxo(S);
  S.reinicia = () => { S.neve.visible = false; S.povo.visible = true; };
  S.expo = 1.15;
});

// ---------- praça com a torre do relógio ----------
CR.cenario('praca', (S) => {
  CR.ceu(S, { topo: 0x060a1c, horizonte: 0x2a3466, solDir: [0.3, 0.12, -1] });
  CR.luzes(S, { forcaHemi: 1.0, forcaLua: 0.6, dirLua: [-8, 15, 9], neblina: 0x1b2246, densidade: 0.024, area: 30 });
  chaoPedra(S, 70, 70, -10, '#4d4a5a');
  const torre = new THREE.Group(); torre.position.set(0, 0, -11); S.grupo.add(torre);
  const pedra = new THREE.MeshToonMaterial({ map: CR.texPedra('#7a7280', '#3a3540', [1.5, 5]) });
  CR.caixa(3.2, 13, 3.2, pedra, 0, 6.5, 0, torre); CR.caixa(3.8, 0.5, 3.8, 0x3b2f4a, 0, 13.2, 0, torre); CR.caixa(4.2, 1.0, 4.2, 0x4a4250, 0, 0.5, 0, torre);
  const tel = CR.malha(new THREE.ConeGeometry(2.9, 3.4, 4), CR.toon(0x3b2f4a), 0, 15.1, 0, torre); tel.rotation.y = Math.PI / 4;
  CR.contorno(torre);
  const mostr = CR.malha(new THREE.CircleGeometry(1.15, 40), new THREE.MeshBasicMaterial({ map: CR.tex(512, 512, (g) => {
    g.fillStyle = '#8f8468'; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill(); g.lineWidth = 16; g.strokeStyle = '#2b2118'; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineWidth = i % 3 ? 6 : 14; g.beginPath(); g.moveTo(256 + Math.sin(a) * 200, 256 - Math.cos(a) * 200); g.lineTo(256 + Math.sin(a) * 232, 256 - Math.cos(a) * 232); g.stroke(); }
  }) }), 0, 10.6, -11 + 1.62, S.grupo);
  mostr.userData.semContorno = true; mostr.castShadow = false;
  S.ponteiros = [];
  for (const [comp, larg] of [[0.62, 0.09], [0.9, 0.06]]) { const pv = new THREE.Group(); pv.position.set(0, 10.6, -11 + 1.66); S.grupo.add(pv); CR.caixa(larg, comp, 0.03, 0x1b1511, 0, comp / 2 - 0.08, 0, pv); S.ponteiros.push(pv); }
  S.relogio = (min) => { S.ponteiros[0].rotation.z = -(min / 720) * Math.PI * 2; S.ponteiros[1].rotation.z = -(min / 60) * Math.PI * 2; };
  const placa = CR.malha(new THREE.PlaneGeometry(2.6, 0.9), new THREE.MeshToonMaterial({ map: CR.tex(1024, 360, (g, w, h) => {
    g.fillStyle = '#c9a54a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5a4316'; g.lineWidth = 18; g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = '#3a2a0c'; g.font = '92px "Archivo Black"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NUNCA ABRA', w / 2, h * 0.34); g.fillText('A SUA LANTERNA', w / 2, h * 0.7);
  }) }), 0, 2.2, -11 + 1.62, S.grupo);
  placa.userData.semContorno = true;
  for (let i = 0; i < 14; i++) { const a = Math.PI * (0.15 + i / 14 * 1.7); const x = Math.cos(a + Math.PI) * 22, z = -10 + Math.sin(a + Math.PI) * 22;
    if (z > -4 && Math.abs(x) < 10) continue;
    CR.casa(S, { x, z, w: 4 + (i % 3), h: 4 + (i * 7 % 5), d: 5, cor: [0x6d5d73, 0x4f6a78, 0x7a5a48, 0x5d6d52][i % 4], telhado: [0x5a2a2a, 0x3b2f4a][i % 2], girar: Math.atan2(-x, -(z + 10)), semente: i + 40 }); }
  S.povo = CR.multidao(S, { n: 160, x: [-14, 14], z: [-24, 8], semente: 12, vazio: (x, z) => Math.hypot(x, z + 11) < 3.4 || (Math.abs(x) < 2.5 && z > -3 && z < 6) });
  S.cidade = CR.luzinhas(S, { n: 2400, semente: 13, tamanho: 0.9, ponto: (r) => { const x = (r() - 0.5) * 200, z = -70 - r() * 80; return [x, 2 + Math.abs(x) * 0.15 + r() * 16, z]; } });
  heroi(S, ['lia']); heroi(S, ['rosto1', 'rosto3'], 640);
  S.reinicia = () => S.relogio(5 * 60 + 47);
  S.expo = 1.15; S.tom = [0.97, 0.9, 1.12];
});

// ---------- escola ----------
CR.cenario('escola', (S) => {
  interior(S, { parede: '#5a7a62', chao: '#7a5536', janelaX: 1.4, lambri: '#6a4a2a', cortina: 0x2f5a46, quadros: ['#3a7a9a', '#d9a13a'], vasoX: 2.0, luzes: { ceu: 0x8ab8a0, chao: 0x2a3a2a, forcaHemi: 1.05 } });
  S.expo = 1.15; S.tom = [0.95, 1.06, 0.96];
  const lousa = CR.malha(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshToonMaterial({ map: CR.tex(1024, 512, (g, w, h) => {
    g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6b4a2a'; g.lineWidth = 30; g.strokeRect(0, 0, w, h);
    g.fillStyle = 'rgba(240,240,230,0.85)'; g.font = '84px "Archivo Black"'; g.textAlign = 'center'; g.fillText('LUZ = VIDA', w / 2, h * 0.42); g.font = '52px "Archivo Black"'; g.fillText('nunca abra a sua', w / 2, h * 0.72);
  }) }), -0.6, 1.6, -1.57, S.grupo); lousa.userData.semContorno = true;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const g = new THREE.Group(); g.position.set(-1.4 + c * 1.1, 0, -0.6 + r * 1.15); S.grupo.add(g); CR.caixa(0.8, 0.05, 0.5, 0x9a6a3e, 0, 0.62, 0, g); for (const sx of [-1, 1]) CR.caixa(0.05, 0.6, 0.45, 0x5a3a22, sx * 0.36, 0.3, 0, g); CR.contorno(g, 'fino'); }
  const cad = CR.malha(new THREE.PlaneGeometry(0.3, 0.22), CR.toon(0xf3eedd), -0.3, 0.655, 1.7, S.grupo); cad.rotation.x = -Math.PI / 2; cad.userData.semContorno = true;
  heroi(S, ['lia']); heroi(S, ['professora', 'aluno1', 'aluno2', 'aluno3'], 768);
});

// ---------- casa da avó ----------
CR.cenario('casaAvo', (S) => {
  interior(S, { parede: '#8a5a3a', chao: '#5a3a24', tapete: 0x8a3a2a, janelaX: 1.2, cortina: 0xa0522d, quadros: ['#c85a3a', '#d9a13a', '#5a8a3a'], vasoX: 0.6, luzes: { ceu: 0xc09060, chao: 0x4a2a18, forcaHemi: 1.0, corBonecos: 0xfff0e0 } });
  cadeiraDeBalanco(S, -0.6, -0.5);
  const est = new THREE.Group(); est.position.set(1.6, 0, -1.3); S.grupo.add(est);
  for (let i = 0; i < 4; i++) CR.caixa(1.2, 0.05, 0.35, 0x6b4426, 0, 0.4 + i * 0.45, 0, est);
  for (const sx of [-1, 1]) CR.caixa(0.05, 1.9, 0.35, 0x6b4426, sx * 0.6, 0.95, 0, est);
  for (let i = 0; i < 9; i++) CR.cilindro(0.06, 0.06, 0.18, [0xc8a050, 0x8a6a4a, 0xb85a3a][i % 3], -0.4 + (i % 3) * 0.4, 0.52 + ((i / 3) | 0) * 0.45, 0, est, 10);
  CR.contorno(est, 'fino');
  heroi(S, ['dita', 'lia', 'tito', 'bebe']);
  S.fluxoAvo = CR.fluxo(S, { n: 50 });
  S.expo = 1.2; S.forcaLanternas = 0.55; S.tom = [1.08, 1.0, 0.86];
});

// ---------- janela azul da dona Celina ----------
CR.cenario('celina', (S) => {
  interior(S, { parede: '#3d5a78', chao: '#5a3a24', moldura: 0x2a5aa8, janelaX: -0.6, cortina: 0x2a4a8a, quadros: ['#e0c060'], vasoX: 1.4, luzes: { ceu: 0x7a9ad8, chao: 0x1a2a3a } });
  S.expo = 1.1; S.tom = [0.9, 0.98, 1.12];
  const mesa = new THREE.Group(); mesa.position.set(0.5, 0, -0.2); S.grupo.add(mesa);
  CR.caixa(1.0, 0.06, 0.7, 0x7a4a2a, 0, 0.75, 0, mesa); for (const [x, z] of [[-0.45, -0.3], [0.45, -0.3], [-0.45, 0.3], [0.45, 0.3]]) CR.caixa(0.05, 0.75, 0.05, 0x5a3a22, x, 0.375, z, mesa);
  CR.contorno(mesa, 'fino');
  S.caixa = new THREE.Group(); S.caixa.position.set(0.5, 0.78, -0.2); S.grupo.add(S.caixa);
  const vid = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.4), new THREE.MeshBasicMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.18, depthWrite: false }));
  vid.position.y = 0.24; vid.userData.semContorno = true; S.caixa.add(vid);
  const ar = new THREE.LineSegments(new THREE.EdgesGeometry(vid.geometry), new THREE.LineBasicMaterial({ color: 0xdff2ff })); ar.position.y = 0.24; S.caixa.add(ar);
  S.lantCaixa = CR.lanterna(S.caixa, { escala: 1.0, semente: 77 }); S.lantCaixa.position.set(0, 0.36, 0);
  S.cacos = []; const R = CR.sorteio(4);
  for (let i = 0; i < 14; i++) { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.06 + R() * 0.06, 0.05 + R() * 0.06), vid.material.clone()); c.material.opacity = 0.5; c.userData = { v: [R() - 0.5, R() * 0.8 + 0.2, R() - 0.5], r: R() * 6, semContorno: true }; S.caixa.add(c); S.cacos.push(c); }
  S.quebra = (x) => { vid.visible = ar.visible = x <= 0; for (const c of S.cacos) { c.visible = x > 0; const v = c.userData.v, k = x * 0.6; c.position.set(v[0] * k, 0.24 + v[1] * k - 1.2 * k * k, v[2] * k); c.rotation.set(c.userData.r * x * 3, c.userData.r, x * 4); } };
  heroi(S, ['celina']);
  S.reinicia = () => S.quebra(0);
});

// ---------- telhado: a cidade inteira lá embaixo ----------
CR.cenario('telhado', (S) => {
  CR.ceu(S, { topo: 0x060a1c, horizonte: 0x2a3466, solDir: [0, 0.07, -1] });
  CR.luzes(S, { forcaHemi: 0.95, forcaLua: 0.55, dirLua: [-6, 12, 8], neblina: 0x1b2246, densidade: 0.012, area: 14 });
  const laje = CR.caixa(7, 0.3, 6, new THREE.MeshToonMaterial({ map: CR.texPedra('#6a4a44', '#2a1c1a', [3, 3]) }), 0, -0.15, 0, S.grupo); laje.userData.semContorno = true;
  for (const [w, x, z] of [[7, 0, -3], [6, -3.5, 0], [6, 3.5, 0]]) { const p = CR.caixa(z === -3 ? w : 0.25, 0.5, z === -3 ? 0.25 : w, 0x5a3a34, x, 0.25, z, S.grupo); CR.contorno(p, 'fino'); }
  CR.contorno(CR.caixa(0.6, 1.4, 0.6, 0x5a2a2a, 2.4, 0.7, 1.6, S.grupo), 'fino');
  const R = CR.sorteio(21);
  for (let i = 0; i < 60; i++) { const x = (R() - 0.5) * 90, z = -10 - R() * 70; CR.casa(S, { x, z, w: 3 + R() * 3, h: 3 + R() * 5, d: 4 + R() * 2, cor: [0x6d5d73, 0x4f6a78, 0x7a5a48, 0x5d6d52][i % 4], telhado: [0x5a2a2a, 0x3b2f4a, 0x6a3b22][i % 3], girar: (R() - 0.5) * 0.6, semente: i + 100 }).position.y = -5; }
  S.ruas = CR.luzinhas(S, { n: 3000, semente: 31, tamanho: 0.9, ponto: (r) => { const z = -12 - r() * 90, x = (r() - 0.5) * 100; return [Math.round(x / 9) * 9 + (r() - 0.5) * 2.6, -4.2, z]; } });
  S.cidade = CR.luzinhas(S, { n: 2600, semente: 32, tamanho: 0.9, ponto: (r) => { const x = (r() - 0.5) * 220, z = -100 - r() * 80; return [x, -6 + Math.abs(x) * 0.12 + r() * 16, z]; } });
  heroi(S, ['lia', 'tito']);
  S.fluxo = CR.fluxo(S);
  S.expo = 1.1; S.forcaLanternas = 0.8;
});

// ---------- ponte sobre o rio ----------
CR.cenario('ponte', (S) => {
  CR.ceu(S, { topo: 0x060a1c, horizonte: 0x2a3466, solDir: [-0.4, 0.1, -1] });
  CR.luzes(S, { forcaHemi: 1.0, forcaLua: 0.55, dirLua: [-6, 14, 10], neblina: 0x1b2246, densidade: 0.02, area: 24 });
  const rio = CR.malha(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x0b1730 }), 0, -3, 0, S.grupo); rio.rotation.x = -Math.PI / 2; rio.userData.semContorno = true; rio.castShadow = false;
  const tab = new THREE.MeshToonMaterial({ map: CR.texTabua('#6b4a32', [8, 1]) });
  CR.caixa(30, 0.35, 4, tab, 0, -0.18, 0, S.grupo).userData.semContorno = true;
  for (const sz of [-1, 1]) { const g = new THREE.Group(); S.grupo.add(g); CR.caixa(30, 0.08, 0.08, 0x3a2618, 0, 0.9, sz * 1.95, g); for (let i = 0; i <= 30; i++) CR.caixa(0.08, 0.9, 0.08, 0x3a2618, -15 + i, 0.45, sz * 1.95, g); CR.contorno(g, 'fino'); }
  for (let i = 0; i < 5; i++) { const arco = CR.malha(new THREE.TorusGeometry(2.6, 0.35, 8, 20, Math.PI), CR.toon(0x6a6070), -12 + i * 6, -3, 0, S.grupo); arco.scale.z = 4; CR.contorno(arco, 'fino'); }
  for (const sx of [-1, 1]) { const m = CR.malha(new THREE.BoxGeometry(60, 3, 80), CR.toon(0x3a3a46), sx * 45, -1.5, -20, S.grupo); m.userData.semContorno = true; fileiraCasas(S, { x: sx * 20, z0: -6, z1: -60, girar: sx < 0 ? Math.PI / 2 : -Math.PI / 2, semente: 50 + sx }); }
  S.povo = CR.multidao(S, { n: 70, x: [-13, 13], z: [-1.5, 1.5], semente: 22 });
  S.tom = [0.85, 1.0, 1.08];
  S.reflexo = CR.luzinhas(S, { n: 400, semente: 23, tamanho: 0.5, cor: 0xc8803a, x: [-13, 13], z: [-6, 8], y: [-2.98, -2.97] });
  S.cidade = CR.luzinhas(S, { n: 2000, semente: 24, tamanho: 0.9, ponto: (r) => { const x = (r() - 0.5) * 200, z = -60 - r() * 80; return [x, 2 + Math.abs(x) * 0.12 + r() * 14, z]; } });
  S.expo = 1.15;
});

// ---------- quarto onde o Tito nasceu ----------
CR.cenario('quarto', (S) => {
  interior(S, { parede: '#5a4a7a', tapete: 0x5a2f3e, cortina: 0x6a4a9a, quadros: ['#e0a0c0', '#a0c0e0'], vasoX: -1.8, luzes: { ceu: 0x8a7ab8, forcaHemi: 0.9 } });
  const b = new THREE.Group(); S.grupo.add(b); const mad = 0xc58a52;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) CR.cilindro(0.035, 0.035, 0.95, mad, sx * 0.55, 0.475, sz * 0.33, b, 8);
  for (const sz of [-1, 1]) { CR.caixa(1.14, 0.05, 0.05, mad, 0, 0.9, sz * 0.33, b); CR.caixa(1.14, 0.05, 0.05, mad, 0, 0.3, sz * 0.33, b); for (let i = 0; i < 9; i++) CR.cilindro(0.015, 0.015, 0.6, mad, -0.48 + i * 0.12, 0.6, sz * 0.33, b, 6); }
  for (const sx of [-1, 1]) CR.caixa(0.05, 0.65, 0.68, mad, sx * 0.55, 0.6, 0, b);
  CR.caixa(1.06, 0.12, 0.62, 0xeee3cf, 0, 0.34, 0, b);
  CR.contorno(b, 'fino');
  CR.contorno(CR.cilindro(0.22, 0.2, 0.42, 0x8b5a3a, 1.35, 0.21, -0.6, S.grupo, 12), 'fino');
  heroi(S, ['mae', 'bebe', 'dita', 'lia']);
  S.forcaLanternas = 0.45;
});

// ================= planos =================
const lia = (S, e) => ator(S, 'lia', 0, 0, Object.assign({ expr: 'neutro', noite: 0.6, luz: 0.5, lanterna: L(LIA), maoD: CR.MAOS.frente(1) }, e));
const sobeLuz = (S, x, alvo) => { for (const c of [S.cidade, S.ruas, S.reflexo]) if (c) c.junta(x, alvo, 60); };
const brilhoDe = (b) => b.lant.userData.brilho.getWorldPosition(new THREE.Vector3());

CR.planos = [
  // --- a regra ---
  { em: 0, cenario: 'rua', cam: { de: [0.35, 0.8, 2.1], para: [0.2, 0.82, 1.6], olha: [0.0, 1.25, -2], fov: 44, desfoque: 0.9, foco: 2.0, expo: 1.15 },
    prep(S, q) { lia(S, { expr: 'neutro', olhar: [0.3, -0.4], luz: 1, noite: 0.4, lanterna: L(0.55 * (0.8 + 0.4 * tremeLuz(q.t, 8)), { luzForca: 1.5 }), maoD: CR.MAOS.rosto(1) }); } },
  { em: 4, cenario: 'praca', cam: { de: [3.5, 1.6, 12], para: [2.6, 2.2, 9.5], olha: [0, 7, -11], olhaPara: [0, 9, -11], fov: 54, desfoque: 0.25, expo: 1.2 } },
  { em: 6, cenario: 'quarto', chicote: 1, cam: { de: [1.15, 1.6, 1.85], para: [0.9, 1.45, 1.45], olha: [-0.25, 0.85, -0.1], fov: 46, desfoque: 0.6 },
    prep(S, q) { ator(S, 'mae', -0.95, -0.55, { expr: 'sorriso', olhar: [0.8, -0.8], vira: 0.35, noite: 0.3, luz: 0.8, lanterna: L(0.8, { mao: 'e' }), maoE: CR.MAOS.frente(-1), maoD: CR.pose(CR.MAOS.lado(1), CR.MAOS.abraco(1), q.k * 1.6) });
      ator(S, 'bebe', 0, 0, { expr: 'sorriso', olhar: [0, 0.5], noite: 0.25, luz: 1, maoD: [0.95, 2.15], maoE: [-0.75, 1.9 + 0.18 * Math.sin(q.t * 9)], lanterna: L(0.6 + 0.2 * q.k, { escala: 0.62 }) }, 0.5); } },
  { em: 9, cenario: 'quarto', cam: { de: [0.5, 1.25, 1.05], para: [0.36, 1.15, 0.8], olha: [0.12, 0.8, 0], fov: 40, desfoque: 1.1 },
    prep(S, q) { ator(S, 'mae', -0.95, -0.55, { expr: 'sorriso', noite: 0.3, luz: 0.8, lanterna: L(0.8, { mao: 'e' }), maoE: CR.MAOS.frente(-1), maoD: CR.MAOS.abraco(1) });
      const a = CR.easeOut(CR.seg(q.tl, q.T(10) - 0.05, q.T(10) + 0.3));
      ator(S, 'bebe', 0, 0, { expr: a > 0.5 ? 'espanto' : 'sorriso', olhar: [0.8, 0.6], vira: 0.25 * a, noite: 0.25, luz: 0.5 + 0.5 * a, maoD: [0.95, 2.15 + 0.1 * a], maoE: [-0.75, 1.9], lanterna: L(0.45 + 0.55 * a, { luzForca: 1.3, escala: 0.62 }) }, 0.5); } },
  { em: 13, cenario: 'rua', cam: { de: [0.42, 0.62, 1.55], para: [0.28, 0.55, 1.22], olha: [0.11, 0.46, 0.06], fov: 30, desfoque: 1.6 },
    prep(S, q) { ator(S, 'rosto1', 0, 0, { expr: 'sorriso', luz: 1, lanterna: L(1, { luzForca: 0.7, balanca: 0.4 }), maoD: CR.MAOS.peito(1), semAviso: true }); } },
  { em: 18, cenario: 'rua', cam: { de: [-1.4, 1.0, 3.4], para: [0.6, 1.0, 3.1], olha: [-0.7, 0.66, 0], olhaPara: [0.5, 0.66, 0], fov: 40, desfoque: 0.8, curva: 'linear' },
    prep(S, q) { [['rosto1', -1.1, 0.1, 0.35], ['rosto2', 0.05, -0.25, 0], ['rosto3', 1.05, 0.15, -0.35]].forEach(([k, x, z, v], i) => { const s = CR.seg(q.tl, 0.1 + i * 0.12, 0.6 + i * 0.12);
      ator(S, k, x, z, { expr: i === 1 ? 'neutro' : 'sorriso', vira: v, olhar: [0, -0.3 + 0.4 * s], noite: 0.7, luz: 0.7 + 0.3 * s, lanterna: L(0.85 + 0.15 * tremeLuz(q.t, i)), maoD: CR.pose(CR.MAOS.frente(1), CR.MAOS.rosto(1), s) }); }); } },
  { em: 22, cenario: 'rua', chicote: -1, cam: Object.assign({ tom: [0.9, 0.95, 1.1], sat: 0.8 }, { de: [0.5, 1.0, 2.1], para: [-0.05, 1.08, 3.3], olha: [0.05, 0.72, 0], olhaPara: [0, 0.74, 0], fov: 40, desfoque: 0.8 }),
    prep(S, q) { const ta = q.T(24) + 0.1, f = q.tl < ta ? 0.55 * tremeLuz(q.t * 2, 4) + 0.1 : Math.max(0, 0.3 * (1 - (q.tl - ta) / 0.12)), c = CR.easeInOut(CR.seg(q.tl, q.T(25), q.T(27) + 0.2)), viz = CR.seg(q.tl, ta, ta + 0.3);
      ator(S, 'velho', 0, 0, { expr: c > 0.5 ? 'apagado' : q.tl < ta ? 'medo' : 'espanto', olhar: q.tl < ta ? [0.4, -0.9] : [0, 0], vira: q.tl < ta ? 0.3 : 0, luz: f, cinza: c, vivo: 1 - c, noite: 0.75, lanterna: L(f), maoD: CR.MAOS.peito(1), maoE: CR.pose(CR.MAOS.lado(-1), CR.MAOS.noPeito(-1), viz), piscar: c < 0.5 });
      ator(S, 'rosto1', -1.05, 0.3, { expr: viz > 0.5 ? 'medo' : 'neutro', vira: 0.45, olhar: [1, 0], luz: 1, lanterna: L(0.9), maoD: CR.MAOS.peito(1), maoE: CR.pose(CR.MAOS.lado(-1), CR.MAOS.noPeito(-1), viz) });
      ator(S, 'rosto2', 1.1, 0.2, { expr: viz > 0.5 ? 'espanto' : 'neutro', vira: -0.45, olhar: [-1, 0], luz: 1, lanterna: L(0.9), maoD: CR.MAOS.frente(1), maoE: CR.pose(CR.MAOS.lado(-1), CR.MAOS.apontar(-1), viz) }); } },
  { em: 28, cenario: 'rua', cam: mira([0, 0.62, 0], { d: 2.6, h: 0.3, push: 0.3, fov: 38, desf: 1.0 }),
    prep(S, q) { const f = 0.2 + 0.12 * tremeLuz(q.t * 1.5, 8); lia(S, { expr: q.tl > q.T(31) - q.T(28) * 0 ? 'triste' : 'neutro', olhar: [0.3, -0.8 * q.k], luz: f * 1.6, lanterna: L(f), fala: CR.boca(q.t) }); } },
  // --- exemplos da regra ---
  { em: 32, cenario: 'rua', cam: mira([0, 0.8, 0], { d: 3.2, a: 0.3, h: 0.3, gira: -0.25, fov: 40 }),
    prep(S, q) { ator(S, 'rosto1', -0.6, 0, { expr: 'sorriso', vira: 0.5, olhar: [1, 0], luz: 1, lanterna: L(0.9), maoD: CR.MAOS.peito(1) });
      ator(S, 'rosto2', 0.6, 0, { expr: 'sorriso', vira: -0.5, olhar: [-1, 0], luz: 1, lanterna: L(1.0 + 0.3 * q.k), maoD: CR.pose(CR.MAOS.frente(1), CR.MAOS.alto(1), q.k) }); } },
  { em: 38, cenario: 'rua', cam: mira([0.6, 0.85, 0], { d: 1.8, a: -0.2, h: -0.1, push: 0.2, fov: 36 }),
    prep(S, q) { ator(S, 'rosto2', 0.6, 0, { expr: 'deboche', vira: -0.3, olhar: [-0.5, 0.3], luz: 1.2, lanterna: L(1.3), maoD: CR.MAOS.alto(1) }); } },
  { em: 44, cenario: 'rua', cam: mira([0, 1.0, 0], { d: 3.0, h: -0.65, push: 0.2, fov: 42 }),
    prep(S, q) { ator(S, 'padeiro', 0, 0, { expr: 'deboche', luz: 1.3, lanterna: L(1.6, { escala: 2.0, luzForca: 1.3 }), maoD: CR.MAOS.frente(1), maoE: CR.MAOS.cintura(-1) }); } },
  { em: 54, cenario: 'rua', cam: mira([0, 1.0, 0], { d: 4.2, h: 0.2, push: 0.1, fov: 40, desf: 0.6 }),
    prep(S, q) { ator(S, 'padeiro', CR.lerp(-1.6, 0.4, q.k), 0, { expr: 'deboche', vira: 0.6, passo: q.tl * 8, luz: 1.3, lanterna: L(1.6, { escala: 2.0 }), maoD: CR.MAOS.frente(1) }); } },
  { em: 63, cenario: 'rua', cam: mira([0, 0.7, 0], { d: 3.6, a: 0.15, h: 0.2, push: 0.12, gira: -0.1, fov: 42 }),
    prep(S, q) { const x = CR.lerp(-1.2, 0.6, q.k);
      ator(S, 'padeiro', x + 0.9, -0.3, { expr: 'sorriso', vira: 0.6, passo: q.tl * 8, luz: 1.3, lanterna: L(1.6, { escala: 2.0 }), maoD: CR.MAOS.frente(1) });
      ator(S, 'filho1', x, 0.1, { expr: 'sorriso', vira: 0.6, passo: q.tl * 10 + 1, luz: 0.4, lanterna: L(0.5), maoD: CR.MAOS.frente(1) });
      ator(S, 'filho2', x - 0.7, 0.3, { expr: 'neutro', vira: 0.6, passo: q.tl * 11 + 2, luz: 0.3, lanterna: L(0.4), maoD: CR.MAOS.frente(1) }); } },
  { em: 70, cenario: 'rua', cam: mira([0, 0.75, 0], { d: 2.0, a: -0.2, h: 0.1, push: 0.2, fov: 38 }),
    prep(S, q) { ator(S, 'padeiro', 0.5, -0.4, { expr: 'sorriso', luz: 1.3, lanterna: L(1.6, { escala: 2.0 }), maoD: CR.MAOS.frente(1) });
      ator(S, 'filho1', -0.35, 0.15, { expr: 'sorriso', vira: 0.4, luz: 1, lanterna: L(0.5, { mao: 'e' }), maoE: CR.MAOS.lado(-1), maoD: CR.MAOS.abraco(1) });
      ator(S, 'filho2', 0.05, 0.4, { expr: 'sorriso', vira: 0.3, luz: 1, maoD: CR.MAOS.abraco(1), maoE: CR.MAOS.abraco(-1) }); } },
  // dona Celina
  { em: 75, cenario: 'celina', chicote: 1, cam: mira([0.1, 1.0, -0.3], { d: 3.0, a: 0.35, h: 0.3, push: 0.2, fov: 42 }),
    prep(S, q) { ator(S, 'celina', -0.3, -0.5, { expr: 'medo', vira: 0.4, olhar: [1, -0.5], luz: 0.6, noite: 0.6 }); S.lantCaixa.forca(1.1, q.t); } },
  { em: 81, cenario: 'celina', cam: mira([0.5, 1.0, -0.2], { d: 1.2, a: 0.1, h: 0.15, push: 0.2, fov: 34, desf: 1.4 }),
    prep(S, q) { ator(S, 'celina', -0.3, -0.6, { expr: 'medo', vira: 0.5, olhar: [1, -0.5], luz: 0.4 }); S.lantCaixa.forca(1.1, q.t); } },
  { em: 89, cenario: 'celina', cam: mira([-0.3, 1.0, -0.5], { d: 2.0, a: -0.3, h: 0.0, push: 0.25, fov: 36 }),
    prep(S, q) { ator(S, 'celina', -0.3, -0.5, { expr: 'triste', vira: -0.3, olhar: [-1, 0.2], luz: 0.5 }); S.lantCaixa.forca(1.1, q.t); } },
  // a lei na torre
  { em: 94, cenario: 'praca', chicote: -1, cam: { de: [3, 2.2, 14], para: [2, 2.8, 10], olha: [0, 6, -11], fov: 52, desfoque: 0.3 } },
  { em: 100, cenario: 'praca', cam: { de: [0.8, 1.6, -4], para: [0.6, 1.8, -5], olha: [0, 6, -11], olhaPara: [0, 9.5, -11], fov: 46, desfoque: 0.3 } },
  { em: 105, cenario: 'praca', cam: { de: [0.4, 10.4, -6.5], para: [0.3, 10.5, -7.2], olha: [0, 10.6, -9.4], fov: 40, desfoque: 0.5 } },
  { em: 109, cenario: 'praca', cam: { de: [1.2, 0.75, 3.0], para: [0.9, 0.9, 2.4], olha: [0, 3.5, -11], olhaPara: [0, 5, -11], fov: 50, desfoque: 0.3 },
    prep(S, q) { lia(S, { olhar: [0, 1], vira: 0.2 }).em(0.2, 0.6); } },
  { em: 113, cenario: 'praca', cam: { de: [0.5, 2.3, -7.6], para: [0.3, 2.25, -8.3], olha: [0, 2.2, -9.4], fov: 40, desfoque: 0.7 } },
  { em: 118, cenario: 'rua', cam: mira([0, 0.85, 0], { d: 2.2, a: 0.2, h: 0.1, push: 0.2, gira: -0.15, fov: 38 }),
    prep(S, q) { ator(S, 'rosto1', -0.45, 0, { expr: 'medo', vira: 0.6, olhar: [1, 0], luz: 1, lanterna: L(0.9), maoE: CR.MAOS.noPeito(-1), maoD: CR.MAOS.peito(1), fala: CR.boca(q.t) * 0.6 });
      ator(S, 'rosto3', 0.45, 0, { expr: 'espanto', vira: -0.6, olhar: [-1, 0], luz: 1, lanterna: L(0.9), maoD: CR.MAOS.peito(1) }); } },
  { em: 124, cenario: 'rua', cam: mira([0.15, 0.75, 0], { d: 1.6, h: 0.15, push: 0.1, fov: 38, desf: 1.2, olhaPara: [0.15, 1.6, 0] }),
    prep(S, q) { const b = ator(S, 'rosto2', 0, 0, { expr: 'medo', olhar: [0.3, 1], luz: 0.9 - 0.5 * q.k, lanterna: L(0.9 - 0.6 * q.k, { abre: 1 }), maoD: CR.MAOS.peito(1), semAviso: true });
      S.grupo.updateMatrixWorld(true); b.atualiza(q.t, q.cam); const p = brilhoDe(b); S.fluxo.mostra(p, [p.x + 0.3, p.y + 2.5, p.z - 0.5], CR.easeOut(q.k * 1.5), q.t, 0.6); } },
  // --- "menos eu" ---
  { em: 130, cenario: 'rua', cam: { de: [0.5, 24, 4], para: [0.2, 19, 1], olha: [0, 0, -10], fov: 50, desfoque: 0.15, rolar: 0.15 } },
  { em: 136, cenario: 'rua', chicote: 1, cam: mira([0, 0.62, 0], { d: 2.3, h: 0.25, push: 0.25, fov: 38, desf: 1.4 }),
    prep(S, q) { lia(S, { expr: 'triste', olhar: [0, -0.5] }); } },
  { em: 138, cenario: 'escola', cam: mira([-0.3, 0.9, 0.6], { d: 3.4, a: 0.5, h: 0.9, push: 0.15, fov: 46 }),
    prep(S, q) { ator(S, 'professora', -0.6, -1.1, { expr: 'neutro', vira: 0.3, maoD: CR.MAOS.apontar(1), luz: 0.8, lanterna: L(1.0, { mao: 'e' }), maoE: CR.MAOS.frente(-1) });
      ator(S, 'aluno1', -1.4, -0.3, { expr: 'sorriso', luz: 1, lanterna: L(1.0) }); ator(S, 'aluno2', -0.3, -0.3, { expr: 'neutro', luz: 1, lanterna: L(1.0) }); ator(S, 'aluno3', 0.8, 0.85, { expr: 'sorriso', luz: 1, lanterna: L(1.1) });
      lia(S, { expr: 'triste' }).em(-0.3, 1.75); } },
  { em: 144, cenario: 'escola', cam: mira([-0.25, 0.68, 1.72], { d: 0.9, a: 0.4, h: 0.4, push: 0.15, fov: 38, desf: 1.4 }),
    prep(S, q) { lia(S, { expr: 'triste', olhar: [0.2, -1], lanterna: L(LIA * 0.8), maoD: CR.MAOS.frente(1), semAviso: true }).em(-0.3, 1.75); } },
  { em: 152, cenario: 'escola', cam: mira([-0.6, 1.0, -1.1], { d: 2.2, a: 0.2, h: 0.1, push: 0.2, fov: 38 }),
    prep(S, q) { ator(S, 'professora', -0.6, -1.1, { expr: 'bravo', vira: 0.25, fala: CR.boca(q.t) * 0.7, maoD: CR.pose(CR.MAOS.lado(1), CR.MAOS.apontar(1), q.k * 2), luz: 0.8, lanterna: L(1.0, { mao: 'e' }), maoE: CR.MAOS.frente(-1) }); } },
  { em: 160, cenario: 'escola', cam: mira([-0.6, 0.8, -0.3], { d: 2.4, a: 0.7, h: 0.3, push: 0.15, gira: -0.2, fov: 42 }),
    prep(S, q) { const v = CR.seg(q.tl, 0, 0.4); ator(S, 'aluno1', -1.4, -0.3, { expr: 'neutro', vira: -0.6 * v, luz: 1, lanterna: L(1.0) }); ator(S, 'aluno2', -0.3, -0.3, { expr: 'neutro', vira: -0.6 * v, luz: 1, lanterna: L(1.0) });
      lia(S, { expr: 'triste' }).em(-0.3, 1.75); } },
  { em: 165, cenario: 'rua', chicote: -1, cam: mira([0, 0.7, 0], { d: 2.8, a: 0.2, h: 0.2, push: 0.15, fov: 40 }),
    prep(S, q) { const c = CR.seg(q.tl, 0.1, 0.5); for (const [k, x] of [['aluno1', -0.8], ['aluno2', 0], ['aluno3', 0.8]]) ator(S, k, x, 0, { expr: 'medo', vira: -0.4, olhar: [-1, 0], luz: 1 - 0.5 * c, lanterna: L(1.0), maoD: CR.MAOS.frente(1), maoE: CR.pose(CR.MAOS.lado(-1), [0.3, 1.0], c) }); } },
  { em: 174, cenario: 'rua', cam: mira([0, 0.7, 0], { d: 3.8, h: 0.2, push: 0.1, fov: 40, desf: 0.6 }),
    prep(S, q) { lia(S, { expr: 'triste', vira: 0.6, passo: q.tl * 8 }).em(CR.lerp(-1.4, 0.2, q.k), 0.4);
      for (const [k, x] of [['aluno1', -0.3], ['aluno2', 0.5]]) ator(S, k, x, -0.6, { expr: 'medo', vira: -0.5, luz: 0.5, lanterna: L(1.0), maoE: [0.3, 1.0] }); } },
  // --- a avó Dita ---
  { em: 184, cenario: 'casaAvo', chicote: 1, cam: mira([-0.6, 0.85, -0.5], { d: 2.8, a: 0.35, h: 0.3, push: 0.2, fov: 42 }),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', luz: 1.2, lanterna: L(1.4, { luzForca: 1.3 }), maoD: CR.MAOS.frente(1) }, 0.12 + 0.03 * Math.sin(q.t * 2)); } },
  { em: 192, cenario: 'casaAvo', cam: mira([-0.2, 0.8, -0.3], { d: 2.4, a: 0.1, h: 0.2, push: 0.18, gira: 0.1, fov: 40 }),
    prep(S, q) { const j = CR.seg(q.tl, 0.2, 0.8);
      ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', vira: 0.5, olhar: [1, -0.3], luz: 1.2, lanterna: L(1.4), maoD: CR.pose(CR.MAOS.frente(1), CR.MAOS.abraco(1), j) }, 0.12);
      lia(S, { vira: -0.5, olhar: [-1, 0], luz: 0.4 + 0.6 * j, lanterna: L(LIA + 0.2 * j, { mao: 'e' }), maoE: CR.pose(CR.MAOS.frente(-1), CR.MAOS.abraco(-1), j), maoD: CR.MAOS.lado(1) }).em(0.35, -0.2); } },
  { em: 203, cenario: 'casaAvo', cam: mira([-0.6, 0.85, -0.45], { d: 1.4, a: 0.15, h: 0.15, push: 0.2, fov: 36 }),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', vira: 0.25, fala: CR.boca(q.t), luz: 1.2, lanterna: L(1.4), maoD: CR.MAOS.peito(1) }, 0.12); } },
  { em: 208, cenario: 'casaAvo', cam: Object.assign({ tom: [1.15, 1.0, 0.8], sat: 1.3, expo: 1.15 }, mira([-0.12, 0.62, -0.3], { d: 1.0, a: -0.6, h: 0.25, push: 0.1, gira: 1.0, fov: 36, desf: 1.4 })),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', vira: 0.5, luz: 1.2, lanterna: L(1.4), maoD: CR.MAOS.abraco(1), semAviso: true }, 0.12);
      lia(S, { vira: -0.5, luz: 1, lanterna: L(LIA + 0.3, { mao: 'e' }), maoE: CR.MAOS.abraco(-1), semAviso: true }).em(0.35, -0.2);
      S.grupo.updateMatrixWorld(true); S.dita.atualiza(q.t, q.cam); S.lia.atualiza(q.t, q.cam); S.fluxoAvo.mostra(brilhoDe(S.dita), brilhoDe(S.lia), CR.easeOut(q.k * 1.4), q.t, 0.35); } },
  { em: 211, cenario: 'casaAvo', cam: mira([0.35, 0.65, -0.2], { d: 1.7, a: -0.3, h: 0.1, push: 0.2, fov: 36 }),
    prep(S, q) { lia(S, { vira: CR.lerp(-0.2, 0.5, q.k), olhar: [0.6, 0.6], luz: 0.6 }).em(0.35, -0.2); } },
  { em: 218, cenario: 'casaAvo', cam: mira([0.35, 0.65, -0.2], { d: 1.3, a: 0.2, h: 0.0, push: 0.2, fov: 36 }),
    prep(S, q) { lia(S, { expr: 'medo', vira: -0.2, olhar: [-0.4, 0.9], luz: 0.6, maoE: CR.MAOS.noPeito(-1) }).em(0.35, -0.2); } },
  { em: 222, cenario: 'casaAvo', cam: mira([-0.6, 0.8, -0.45], { d: 2.0, a: 0.4, h: 0.2, push: 0.2, gira: -0.15, fov: 38 }),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', vira: 0.2, luz: 1.2, lanterna: L(1.4), maoD: CR.MAOS.peito(1), maoE: CR.MAOS.noPeito(-1) }, 0.12); } },
  { em: 232, cenario: 'casaAvo', cam: mira([-0.42, 0.55, -0.4], { d: 0.9, a: 0.3, h: 0.1, push: 0.15, fov: 34, desf: 1.5 }),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', luz: 1.2, lanterna: L(1.5, { luzForca: 1.2 }), maoD: CR.MAOS.peito(1), semAviso: true }, 0.12); } },
  { em: 241, cenario: 'rua', cam: mira([0, 0.8, 0], { d: 3.0, a: -0.3, h: 0.2, push: 0.1, gira: 0.3, fov: 40 }),
    prep(S, q) { ator(S, 'dita', CR.lerp(-0.8, 0.5, q.k), 0, { expr: 'sorriso', vira: 0.6, passo: q.tl * 7, luz: 1.3, lanterna: L(2.2, { luzForca: 1.6 }), maoD: CR.MAOS.alto(1) });
      ator(S, 'rosto3', 1.2, -0.6, { expr: 'espanto', vira: -0.5, luz: 1, lanterna: L(0.8) }); } },
  // --- o Tito ---
  { em: 250, cenario: 'quarto', chicote: -1, cam: { de: [1.15, 1.6, 1.85], para: [0.9, 1.45, 1.45], olha: [-0.25, 0.85, -0.1], fov: 46, desfoque: 0.6 },
    prep(S, q) { ator(S, 'bebe', 0, 0, { expr: 'neutro', olhar: [0, 0.5], noite: 0.25, luz: 0.6, maoD: [0.95, 2.15], maoE: [-0.75, 1.9], lanterna: L(LIA, { escala: 0.62 }) }, 0.5);
      ator(S, 'lia', 1.0, -0.6, { expr: 'sorriso', vira: -0.4, olhar: [-1, -0.5], luz: 0.4, lanterna: L(LIA) }); ator(S, 'dita', -1.0, -0.5, { expr: 'sorriso', vira: 0.4, olhar: [1, -0.5], luz: 1, lanterna: L(1.4) }); } },
  { em: 256, cenario: 'quarto', cam: { de: [0.5, 1.25, 1.05], para: [0.36, 1.15, 0.8], olha: [0.12, 0.8, 0], fov: 40, desfoque: 1.1 },
    prep(S, q) { ator(S, 'bebe', 0, 0, { olhar: [0.8, 0.6], vira: 0.25, noite: 0.25, luz: 0.4, maoD: [0.95, 2.15], maoE: [-0.75, 1.9], lanterna: L(LIA * (0.8 + 0.4 * tremeLuz(q.t * 2, 3)), { escala: 0.62 }) }, 0.5); } },
  { em: 264, cenario: 'quarto', cam: { de: [0.48, 1.04, 0.62], para: [0.42, 1.0, 0.5], olha: [0.19, 0.83, 0], fov: 30, desfoque: 1.8 },
    prep(S, q) { ator(S, 'bebe', 0, 0, { noite: 0.25, luz: 0.4, maoD: [0.95, 2.15], lanterna: L(LIA * (0.6 + 0.8 * tremeLuz(q.t * 3, 3)), { escala: 0.62, luzForca: 1.4 }), semAviso: true }, 0.5); } },
  { em: 266, cenario: 'casaAvo', chicote: 1, cam: mira([-0.6, 0.8, -0.45], { d: 2.2, a: 0.25, h: 0.3, push: 0.2, fov: 40 }),
    prep(S, q) { const y = 0.03 * Math.sin(q.t * 1.5); ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', vira: 0.3, olhar: [0.5, -0.8], luz: 1.2, lanterna: L(1.4, { mao: 'e' }), maoE: CR.MAOS.frente(-1), maoD: CR.MAOS.abraco(1) }, 0.12 + y);
      ator(S, 'bebe', -0.25, -0.2, { expr: 'neutro', piscar: false, luz: 1, noite: 0.3, maoE: [-0.6, 1.8], maoD: [0.6, 1.8] }, 0.45 + y); } },
  { em: 272, cenario: 'casaAvo', cam: mira([0.3, 1.3, -1.3], { d: 2.6, a: 0.6, h: 0.1, push: 0.12, gira: -0.2, fov: 40, desf: 0.6, olhaPara: [-0.4, 0.8, -0.5] }),
    prep(S, q) { const y = 0.03 * Math.sin(q.t * 1.5); ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', luz: 1.2, lanterna: L(1.4, { mao: 'e' }), maoE: CR.MAOS.frente(-1), maoD: CR.MAOS.abraco(1) }, 0.12 + y);
      ator(S, 'bebe', -0.25, -0.2, { expr: 'apagado', vivo: 0.5, luz: 1, maoE: [-0.6, 1.8], maoD: [0.6, 1.8] }, 0.45 + y); } },
  // --- o inverno: a avó apaga ---
  { em: 275, cenario: 'casaAvo', cam: mira([-0.42, 0.6, -0.4], { d: 1.4, a: 0.3, h: 0.2, push: 0.2, fov: 36, desf: 1.2 }),
    prep(S, q) { S.neve && (S.neve.visible = true); ator(S, 'dita', -0.6, -0.45, { luz: 1.0 - 0.4 * q.k, lanterna: L(1.3 - 0.6 * q.k), maoD: CR.MAOS.peito(1) }, 0.12); } },
  { em: 284, cenario: 'rua', cam: mira([0, 0.85, 0], { d: 2.6, a: -0.25, h: 0.2, push: 0.15, fov: 40 }),
    prep(S, q) { S.neve.visible = true; for (const [k, x, v] of [['rosto1', -0.7, 0.4], ['rosto2', 0, 0], ['rosto3', 0.7, -0.4]]) ator(S, k, x, 0, { expr: 'espanto', vira: v, luz: 1, lanterna: L(0.9) }); } },
  { em: 286, cenario: 'casaAvo', cam: mira([-0.6, 0.85, -0.45], { d: 1.6, h: 0.1, push: 0.2, fov: 36 }),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', luz: 0.7, lanterna: L(0.6), maoD: CR.MAOS.peito(1) }, 0.12); } },
  { em: 293, cenario: 'casaAvo', cam: mira([0, 0.75, -0.2], { d: 3.2, a: 0.3, h: 0.4, push: 0.15, fov: 42 }),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'sorriso', luz: 0.7, lanterna: L(0.5), maoD: CR.MAOS.peito(1) }, 0.12);
      lia(S, { vira: -0.4, olhar: [-1, 0] }).em(0.4, 0.1); ator(S, 'tito', 0.9, 0.2, { vira: -0.4, luz: 0.3, lanterna: L(0.2) }); } },
  { em: 296, cenario: 'casaAvo', cam: mira([-0.55, 0.75, -0.45], { d: 1.9, a: 0.3, h: 0.15, push: 0.2, fov: 36 }),
    prep(S, q) { const olha = CR.seg(q.tl, q.T(299) - 0.1, q.T(299) + 0.3), ta = q.T(303), f = q.tl < ta ? 0.45 : Math.max(0, 0.45 * (1 - (q.tl - ta) / 0.25));
      ator(S, 'dita', -0.6, -0.45, { expr: q.tl > ta + 0.1 ? 'apagado' : 'sorriso', vira: CR.lerp(0.4, 0.75, olha), olhar: [1, -0.6 * olha], luz: f * 1.5, lanterna: L(f), maoD: CR.MAOS.peito(1), vivo: q.tl > ta ? 0.3 : 1 }, 0.12); } },
  { em: 304, cenario: 'casaAvo', cam: Object.assign({ tom: [0.85, 0.9, 1.08], sat: 0.55 }, Object.assign({ expo: 1.6 }, mira([-0.6, 0.75, -0.45], { d: 2.4, a: 0.25, h: 0.2, push: 0.2, fov: 40 }))),
    prep(S, q) { const c = CR.easeInOut(CR.seg(q.tl, 0, 0.9)); ator(S, 'dita', -0.6, -0.45, { expr: 'apagado', cinza: c, vivo: 1 - c, piscar: false, luz: 0, lanterna: L(0), maoD: CR.MAOS.frente(1) }, 0.12); } },
  { em: 310, cenario: 'casaAvo', cam: Object.assign({ tom: [0.85, 0.9, 1.08], sat: 0.6, expo: 1.4 }, mira([-0.6, 0.7, -0.45], { d: 2.2, a: 0.35, h: 0.25, push: 0.15, fov: 40, desf: 0.7 })),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'apagado', cinza: 1, vivo: 0, piscar: false, luz: 0, lanterna: L(0), maoD: CR.MAOS.frente(1), semAviso: true }, 0.12); } },
  // --- o Tito enfraquece ---
  { em: 316, cenario: 'casaAvo', chicote: -1, cam: mira([0.6, 0.6, 0], { d: 2.0, a: -0.2, h: 0.1, push: 0.2, fov: 38 }),
    prep(S, q) { ator(S, 'tito', 0.6, 0, { expr: 'triste', luz: 0.5, lanterna: L(0.45 - 0.15 * q.k), maoD: CR.MAOS.frente(1) }); } },
  { em: 325, cenario: 'casaAvo', cam: mira([0.62, 0.5, 0.05], { d: 1.5, a: 0.1, h: 0.1, push: 0.2, fov: 36, desf: 1.0 }),
    prep(S, q) { ator(S, 'tito', 0.6, 0, { expr: 'triste', luz: 0.4, lanterna: L(0.3), maoD: CR.MAOS.frente(1), semAviso: true }); } },
  { em: 331, cenario: 'casaAvo', cam: mira([0.62, 0.5, 0.05], { d: 1.5, a: -0.15, h: 0.1, push: 0.2, fov: 36, desf: 1.0 }),
    prep(S, q) { ator(S, 'tito', 0.6, 0, { expr: 'triste', luz: 0.2, lanterna: L(0.14 + 0.06 * tremeLuz(q.t * 3, 5)), maoD: CR.MAOS.frente(1), semAviso: true }); } },
  { em: 337, cenario: 'casaAvo', cam: mira([0.4, 0.6, 0], { d: 2.4, a: 0.4, h: 0.3, push: 0.25, fov: 40, desf: 1.0 }),
    prep(S, q) { ator(S, 'tito', 0.8, 0, { expr: 'apagado', vivo: 0.4, luz: 0.2, lanterna: L(0.15), maoD: CR.MAOS.frente(1) }); lia(S, { expr: 'triste', vira: 0.5, olhar: [1, -0.6], luz: 0.4 }).em(0.05, 0.25); } },
  { em: 344, cenario: 'casaAvo', cam: mira([0.05, 0.85, 0.25], { d: 1.1, a: 0.2, h: 0.05, push: 0.18, fov: 34 }),
    prep(S, q) { lia(S, { expr: 'triste', vira: 0.4, olhar: [1, -0.7], luz: 0.3 + 0.2 * tremeLuz(q.t * 3, 5) }).em(0.05, 0.25); } },
  { em: 347, cenario: 'rua', chicote: 1, cam: Object.assign({ tom: [0.82, 0.95, 1.12], sat: 0.75 }, mira([0, 0.7, 0], { d: 4.0, h: 0.4, push: 0.1, fov: 42, desf: 0.6 })),
    prep(S, q) { S.povo.visible = false; lia(S, { expr: 'triste', vira: 0.6, passo: q.tl * 7 }).em(CR.lerp(-1.2, 0.2, q.k), 0.3); ator(S, 'tito', CR.lerp(-1.9, -0.5, q.k), 0.5, { expr: 'triste', vira: 0.6, passo: q.tl * 8 + 1, luz: 0.2, lanterna: L(0.12) });
      ator(S, 'rosto1', CR.lerp(0.8, 2.6, q.k), -1.2, { expr: 'medo', vira: 0.6, passo: q.tl * 8, luz: 1, lanterna: L(0.9) }); ator(S, 'rosto2', CR.lerp(1.4, 3.2, q.k), -1.6, { expr: 'medo', vira: 0.6, passo: q.tl * 9, luz: 1, lanterna: L(0.9) }); } },
  { em: 356, cenario: 'rua', cam: Object.assign({ tom: [0.82, 0.95, 1.12], sat: 0.75 }, mira([0, 0.85, 0], { d: 1.8, a: 0.3, h: 0.1, push: 0.2, fov: 36 })),
    prep(S, q) { ator(S, 'rosto2', 0, 0, { expr: 'medo', vira: CR.lerp(0.6, -0.4, q.k), olhar: [-1, 0], luz: 1, lanterna: L(0.9), maoE: [0.3, 1.0] }); } },
  { em: 364, cenario: 'casaAvo', cam: Object.assign({ tom: [0.82, 0.95, 1.12], sat: 0.75 }, mira([0.62, 0.5, 0.05], { d: 1.5, a: 0, h: 0.1, push: 0.2, fov: 36, desf: 1.0 })),
    prep(S, q) { ator(S, 'tito', 0.6, 0, { expr: 'apagado', luz: 0.1, lanterna: L(0.07 + 0.03 * tremeLuz(q.t * 3, 5)), maoD: CR.MAOS.frente(1), semAviso: true }); } },
  // --- o telhado ---
  { em: 373, cenario: 'telhado', chicote: -1, cam: mira([0, 0.7, 0], { d: 3.4, a: 2.7, h: 0.6, push: 0.15, gira: 0.2, fov: 46, desf: 0.4 }),
    prep(S, q) { lia(S, { expr: 'triste', vira: 0.3, olhar: [0, 0.5], luz: 0.4, maoE: CR.MAOS.abraco(-1) }); ator(S, 'tito', -0.35, 0.15, { expr: 'apagado', vivo: 0.3, luz: 0.3, lanterna: L(0.07) }, 0.35); } },
  { em: 382, cenario: 'telhado', cam: mira([-0.3, 0.85, 0.15], { d: 1.1, a: 0.3, h: 0.05, push: 0.18, fov: 34 }),
    prep(S, q) { lia(S, { expr: 'triste', vira: -0.4, olhar: [-1, -0.5], luz: 0.4, maoE: CR.MAOS.abraco(-1) }); ator(S, 'tito', -0.35, 0.15, { expr: 'apagado', vivo: 0.3, luz: 0.3, lanterna: L(0.07) }, 0.35); } },
  { em: 386, cenario: 'telhado', cam: { de: [1.0, 2.4, 4.5], para: [0.6, 2.6, 3.4], olha: [0, -6, -50], fov: 52, desfoque: 0.2 },
    prep(S, q) { lia(S, { luz: 0.4, maoE: CR.MAOS.abraco(-1) }); ator(S, 'tito', -0.35, 0.15, { expr: 'apagado', vivo: 0.3, lanterna: L(0.07) }, 0.35); S.lia.girar = Math.PI; S.tito.girar = Math.PI; } },
  { em: 395, cenario: 'telhado', cam: { de: [0, 1.4, -1.5], para: [0.3, 1.4, -2.0], olha: [8, -5, -40], olhaPara: [-6, -5, -40], fov: 40, desfoque: 2.2, foco: 3 } },
  { em: 398, cenario: 'rua', cam: { de: [0, 9, 8], para: [0, 8, 5], olha: [0, 0, -6], fov: 44, desfoque: 0.3 } },
  { em: 403, cenario: 'telhado', chicote: 1, cam: mira([0, 0.62, 0], { d: 1.6, a: 0.2, h: 0.2, push: 0.25, fov: 36 }),
    prep(S, q) { lia(S, { expr: 'triste', vira: 0.3, olhar: [0.3, 0.8], luz: 0.4, maoE: CR.MAOS.abraco(-1), lagrima: q.k }); } },
  { em: 408, cenario: 'telhado', cam: mira([0, 0.62, 0], { d: 1.2, a: -0.1, h: 0.1, push: 0.25, fov: 34 }),
    prep(S, q) { lia(S, { expr: 'bravo', luz: 0.4, lagrima: 1 - q.k }); } },
  { em: 412, cenario: 'telhado', cam: mira([0.05, 0.72, 0.05], { d: 1.4, a: 0.2, h: 0.1, push: 0.2, fov: 36, desf: 1.0 }),
    prep(S, q) { const a = CR.easeInOut(CR.seg(q.tl, q.T(413), q.T(416) + 0.3)); lia(S, { expr: 'bravo', luz: 0.4 + 0.4 * a, lanterna: L(LIA + 0.3 * a, { abre: a, luzForca: 1.5 }), maoD: CR.MAOS.rosto(1), maoE: CR.pose(CR.MAOS.lado(-1), [0.3, 1.95], a) }); } },
  // --- abrir a lanterna ---
  { em: 417, cenario: 'telhado', cam: mira([0, 0.62, 0], { d: 1.3, a: 0.1, h: 0.15, push: 0.2, fov: 34 }),
    prep(S, q) { lia(S, { expr: 'apagado', luz: 0.8, lanterna: L(0.6, { abre: 1 }) }); } },
  { em: 422, cenario: 'telhado', cam: mira([0, 0.62, 0], { d: 1.3, a: -0.1, h: 0.1, push: 0.2, fov: 34 }),
    prep(S, q) { lia(S, { expr: q.tl > 0.25 ? 'sorriso' : 'espanto', luz: 1, lanterna: L(0.8, { abre: 1 }) }); } },
  { em: 424, cenario: 'telhado', cam: Object.assign({ tom: [1.12, 1.0, 0.85], sat: 1.25 }, mira([-0.15, 0.6, 0.1], { d: 2.0, a: 0.25, h: 0.25, push: 0.2, gira: -0.15, fov: 38 })),
    prep(S, q) { lia(S, { expr: 'sorriso', vira: -0.4, olhar: [-1, -0.6], luz: 1, lanterna: L(0.9, { abre: 1 }) }).em(0.15, 0);
      const k = CR.easeOut(CR.seg(q.tl, 0, 1.6)); ator(S, 'tito', -0.5, 0.25, { expr: 'apagado', luz: 0.3 + 0.7 * k, lanterna: L(0.07 + 0.7 * k, { mao: 'e' }), maoE: CR.MAOS.frente(-1) });
      S.grupo.updateMatrixWorld(true); S.lia.atualiza(q.t, q.cam); S.tito.atualiza(q.t, q.cam); S.fluxo.mostra(brilhoDe(S.lia), brilhoDe(S.tito), k, q.t, 0.35); } },
  { em: 431, cenario: 'telhado', cam: Object.assign({ tom: [1.12, 1.0, 0.85], sat: 1.25 }, mira([-0.5, 0.42, 0.25], { d: 0.9, a: 0.1, h: 0.1, push: 0.15, fov: 34, desf: 1.4 })),
    prep(S, q) { ator(S, 'tito', -0.5, 0.25, { expr: 'apagado', luz: 1, lanterna: L(0.8 + 0.5 * q.k, { mao: 'e', luzForca: 1.3 }), maoE: CR.MAOS.frente(-1), semAviso: true });
      S.grupo.updateMatrixWorld(true); S.tito.atualiza(q.t, q.cam); const b = brilhoDe(S.tito); S.fluxo.mostra([b.x + 0.7, b.y + 0.3, b.z], b, 1, q.t, 0.2); } },
  { em: 437, cenario: 'telhado', cam: Object.assign({ tom: [1.12, 1.0, 0.85], sat: 1.25 }, mira([-0.5, 0.55, 0.25], { d: 1.2, h: 0.1, push: 0.2, fov: 34 })),
    prep(S, q) { ator(S, 'tito', -0.5, 0.25, { expr: q.tl > 0.2 ? 'sorriso' : 'apagado', olhar: [0.5, 0.3], luz: 1.2, lanterna: L(1.3, { mao: 'e' }), maoE: CR.MAOS.frente(-1) }); } },
  { em: 441, cenario: 'telhado', cam: Object.assign({ tom: [1.12, 1.0, 0.85], sat: 1.25 }, mira([0.15, 0.5, 0], { d: 1.2, a: 0.3, h: 0.1, push: 0.15, fov: 36, desf: 1.2 })),
    prep(S, q) { lia(S, { expr: 'espanto', olhar: [0.3, -1], luz: 1.2, lanterna: L(1.0 + 0.3 * q.k, { abre: 1, luzForca: 1.2 }), maoD: CR.MAOS.peito(1) }).em(0.15, 0); } },
  { em: 447, cenario: 'telhado', cam: Object.assign({ tom: [1.12, 1.0, 0.85], sat: 1.25 }, mira([0.15, 0.7, 0], { d: 1.6, a: -0.1, h: 0.2, push: 0.25, fov: 36 })),
    prep(S, q) { lia(S, { expr: 'feliz', luz: 1.5, lanterna: L(1.4 + 0.8 * q.k, { abre: 1, luzForca: 1.4 }), maoD: CR.pose(CR.MAOS.peito(1), CR.MAOS.alto(1), q.k) }).em(0.15, 0); } },
  { em: 449, cenario: 'telhado', cam: Object.assign({ tom: [1.12, 1.0, 0.85], sat: 1.25 }, { de: [0.4, 0.9, 1.3], para: [0.35, 0.7, 1.1], olha: [0.15, 0.08, 0.05], fov: 40, desfoque: 1.0 }),
    prep(S, q) { lia(S, { expr: 'sorriso', luz: 1.5, lanterna: L(2.0, { abre: 1 }), semAviso: true }).em(0.15, 0); } },
  { em: 457, cenario: 'telhado', cam: Object.assign({ tom: [1.12, 1.0, 0.85], sat: 1.25 }, mira([0.15, 0.65, 0], { d: 2.2, a: 0.3, h: 0.2, push: 0.2, gira: -0.2, fov: 38 })),
    prep(S, q) { lia(S, { expr: 'sorriso', vira: -0.4, olhar: [-1, 0], luz: 1.5, lanterna: L(2.0, { abre: 1 }), maoD: CR.MAOS.peito(1) }).em(0.15, 0); ator(S, 'tito', -0.5, 0.25, { expr: 'sorriso', vira: 0.4, olhar: [1, 0.2], luz: 1.2, lanterna: L(1.3, { mao: 'e' }), maoE: CR.MAOS.frente(-1) }); } },
  // --- a cidade abre as lanternas ---
  { em: 461, cenario: 'rua', chicote: 1, cam: mira([0, 1.1, 0], { d: 2.6, a: 0.2, h: -0.5, push: 0.15, fov: 40 }),
    prep(S, q) { ator(S, 'padeiro', 0, 0, { expr: 'espanto', olhar: [0.3, 1], luz: 1.3, lanterna: L(1.6, { escala: 2.0 }), maoD: CR.MAOS.frente(1) }); } },
  { em: 468, cenario: 'rua', cam: mira([0, 1.25, 0], { d: 1.5, a: -0.1, h: 0.0, push: 0.15, fov: 34 }),
    prep(S, q) { ator(S, 'padeiro', 0, 0, { olhar: [0.2, 0.9], luz: 1.3, lanterna: L(1.6, { escala: 2.0 }), maoD: CR.MAOS.frente(1) }); } },
  { em: 472, cenario: 'rua', cam: mira([0.2, 0.9, 0.05], { d: 1.4, a: 0.25, h: 0.1, push: 0.18, fov: 34, desf: 1.3 }),
    prep(S, q) { const a = CR.seg(q.tl, 0.2, 0.7); ator(S, 'padeiro', 0, 0, { expr: 'sorriso', luz: 1.3, lanterna: L(1.6, { escala: 2.0, abre: a }), maoD: CR.MAOS.frente(1), maoE: CR.pose(CR.MAOS.lado(-1), [0.2, 1.5], a), semAviso: true }); } },
  { em: 476, cenario: 'rua', cam: mira([0, 0.8, 0], { d: 2.4, a: 0.1, h: 0.2, push: 0.18, fov: 38 }),
    prep(S, q) { ator(S, 'padeiro', -0.55, -0.1, { expr: 'sorriso', vira: 0.5, olhar: [1, -0.6], luz: 1.3, lanterna: L(1.6, { escala: 2.0, abre: 1 }), maoD: CR.MAOS.abraco(1) });
      const k = CR.easeOut(CR.seg(q.tl, 0.2, 1.4)); ator(S, 'menino', 0.5, 0.15, { expr: k > 0.6 ? 'sorriso' : 'triste', vira: -0.4, luz: 0.3 + 0.8 * k, lanterna: L(0.12 + 0.9 * k, { mao: 'e' }), maoE: CR.MAOS.abraco(-1) });
      S.grupo.updateMatrixWorld(true); S.padeiro.atualiza(q.t, q.cam); S.menino.atualiza(q.t, q.cam); S.fluxo.mostra(brilhoDe(S.padeiro), brilhoDe(S.menino), k, q.t, 0.25); } },
  { em: 483, cenario: 'rua', cam: mira([0.5, 0.6, 0.15], { d: 1.4, a: -0.2, h: 0.1, push: 0.18, fov: 36 }),
    prep(S, q) { ator(S, 'menino', 0.5, 0.15, { expr: 'sorriso', vira: -0.2, luz: 1.2, lanterna: L(1.1, { mao: 'e' }), maoE: CR.MAOS.frente(-1), maoD: CR.MAOS.noPeito(1) }); } },
  { em: 487, cenario: 'celina', chicote: -1, cam: mira([0.4, 0.95, -0.3], { d: 2.2, a: 0.3, h: 0.2, push: 0.2, fov: 40, desf: 0.8 }),
    prep(S, q) { const k = CR.seg(q.tl, q.T(491) - 0.05, q.T(491) + 0.7); S.quebra(k); S.lantCaixa.forca(1.1 + 0.6 * k, q.t);
      ator(S, 'celina', -0.25, -0.45, { expr: k > 0 ? 'sorriso' : 'bravo', vira: 0.5, olhar: [1, -0.4], luz: 0.6 + 0.8 * k, maoD: CR.pose(CR.MAOS.alto(1), CR.MAOS.abraco(1), k) }); } },
  { em: 496, cenario: 'rua', cam: mira([0, 0.9, -1], { d: 4.5, a: 0.2, h: 0.4, push: 0.15, gira: -0.2, fov: 44 }),
    prep(S, q) { const k = CR.seg(q.tl, 0, 1.0); [['rosto1', -1.4, -0.5], ['rosto2', -0.5, -1.2], ['rosto3', 0.4, -0.6], ['aluno1', 1.3, -1.4], ['velho', -0.9, 0.4]].forEach(([n, x, z], i) => {
      const a = CR.seg(k, i * 0.12, i * 0.12 + 0.4); ator(S, n, x, z, { expr: a > 0.5 ? 'sorriso' : 'neutro', vira: (i % 2 ? -1 : 1) * 0.3, luz: 0.8 + 0.6 * a, lanterna: L(0.9 + 0.6 * a, { abre: a }), maoD: CR.MAOS.peito(1) }); }); } },
  { em: 500, cenario: 'rua', cam: { de: [-0.5, 18, 2], para: [0.4, 22, 4], olha: [0, 0, -14], fov: 52, desfoque: 0.15, rolar: -0.2 },
    prep(S, q) { S.manha = 0.05 * q.k; } },
  { em: 502, cenario: 'rua', cam: mira([0, 0.7, 0], { d: 4.0, h: 0.3, push: 0.12, fov: 42, desf: 0.5 }),
    prep(S, q) { [['aluno1', 0], ['aluno2', 0.7], ['aluno3', 1.3]].forEach(([n, o], i) => ator(S, n, CR.lerp(-2.2 - o, 1.6 - o, q.k), 0.2 * i, { expr: 'feliz', vira: 0.7, passo: q.tl * 13 + i, luz: 1, lanterna: L(1.0 + 0.3 * i) })); } },
  { em: 508, cenario: 'rua', cam: mira([0.15, 0.7, 0], { d: 1.4, a: 0.2, h: 0.1, push: 0.18, fov: 36, desf: 1.3 }),
    prep(S, q) { const a = CR.seg(q.tl, 0.1, 0.6); ator(S, 'aluno3', 0, 0, { expr: 'sorriso', luz: 1 + 0.5 * a, lanterna: L(1.0 + 0.6 * a, { abre: a }), maoD: CR.MAOS.frente(1), maoE: CR.pose(CR.MAOS.lado(-1), [0.15, 1.35], a), semAviso: true }); } },
  { em: 513, cenario: 'ponte', chicote: 1, cam: { de: [-6, 3.5, 12], para: [-3, 3.0, 10], olha: [0, 0.5, 0], fov: 44, desfoque: 0.3 },
    prep(S, q) { S.manha = 0.1 * q.k; S.cidade.junta(0.15 * q.k, [0, 120, -300]); } },
  { em: 519, cenario: 'telhado', cam: { de: [1.5, 2.2, 5], para: [0.8, 2.6, 3.6], olha: [0, -3, -60], fov: 54, desfoque: 0.2 },
    prep(S, q) { lia(S, { expr: 'sorriso', luz: 1.5, lanterna: L(2.0, { abre: 1 }), maoD: CR.MAOS.alto(1) }); S.lia.girar = Math.PI; ator(S, 'tito', -0.5, 0.25, { expr: 'sorriso', luz: 1, lanterna: L(1.3, { mao: 'e' }) }); S.tito.girar = Math.PI;
      S.manha = 0.15; sobeLuz(S, 0.15 * q.k, [0, 60, -200]); } },
  // --- o amanhecer ---
  { em: 528, cenario: 'telhado', cam: { de: [0.5, 0.8, 3], para: [0.4, 1.4, 2.2], olha: [0, 6, -40], olhaPara: [0, 16, -60], fov: 54, desfoque: 0.2 },
    prep(S, q) { S.manha = CR.lerp(0.15, 0.3, q.k); sobeLuz(S, CR.lerp(0.15, 0.5, q.k), [0, 60, -200]); } },
  { em: 534, cenario: 'telhado', cam: { de: [0, 1.0, 2], para: [0, 1.2, 1.4], olha: [0, 30, -150], fov: 56, desfoque: 0.1 },
    prep(S, q) { S.manha = CR.lerp(0.3, 0.45, q.k); sobeLuz(S, CR.lerp(0.5, 0.8, q.k), [0, 40, -200]); } },
  { em: 537, cenario: 'praca', cam: { de: [1.5, 1.0, 6], para: [1.0, 1.4, 3.5], olha: [0, 6, -11], olhaPara: [0, 9, -11], fov: 50, desfoque: 0.3 },
    prep(S, q) { S.manha = CR.lerp(0.45, 0.55, q.k); S.cidade.junta(CR.lerp(0.7, 0.9, q.k), [0, 40, -200]); } },
  { em: 541, cenario: 'praca', cam: { de: [1.5, 6.5, 2], para: [1.0, 7.5, -1.5], olha: [0, 10.6, -9.4], fov: 40, desfoque: 0.3 },
    prep(S, q) { S.manha = 0.6; const s = CR.seg(q.tl, q.T(547), q.T(549) + 0.4); S.relogio(5 * 60 + 47 + s * 13); } },
  { em: 550, cenario: 'telhado', chicote: 1, cam: { de: [0.2, 0.6, 3.2], para: [0.1, 0.7, 2.4], olha: [0, 1.2, -20], fov: 46, desfoque: 0.4 },
    prep(S, q) { lia(S, { expr: 'feliz', luz: 1.5, noite: 0.2, lanterna: L(1.6, { abre: 1 }) }).em(0.3, 0); S.lia.girar = Math.PI; ator(S, 'tito', -0.3, 0.1, { expr: 'sorriso', noite: 0.2, luz: 1, lanterna: L(1.1, { mao: 'e' }) }); S.tito.girar = Math.PI;
      S.manha = CR.lerp(0.65, 0.8, q.k); sobeLuz(S, 1, [0, 30, -200]); } },
  { em: 555, cenario: 'rua', cam: mira([0, 0.95, -2], { d: 4.5, a: 0.1, h: -0.3, push: 0.15, fov: 46, olhaPara: [0, 3.5, -6] }),
    prep(S, q) { S.manha = 0.85; S.cidade.junta(1, [0, 30, -250]); [['rosto1', -0.8, -1.5], ['rosto2', 0.5, -2.4], ['padeiro', 1.2, -1.2], ['menino', -0.2, -0.8]].forEach(([n, x, z]) => ator(S, n, x, z, { expr: 'espanto', olhar: [0, 1], noite: 0, luz: 0.6, lanterna: L(1.2, { abre: 1 }) })); } },
  // --- fecho ---
  { em: 560, cenario: 'telhado', cam: mira([0, 0.62, 0], { d: 1.6, a: 0.25, h: 0.15, push: 0.2, fov: 36 }),
    prep(S, q) { S.manha = 1; sobeLuz(S, 1, [0, 30, -200]); lia(S, { expr: 'sorriso', vira: 0.3, noite: 0, luz: 0.8, lanterna: L(1.4, { abre: 1 }), maoD: CR.MAOS.peito(1) }); } },
  { em: 565, cenario: 'casaAvo', cam: Object.assign({ tom: [0.85, 0.9, 1.08], sat: 0.6, expo: 1.4 }, mira([-0.6, 0.7, -0.45], { d: 2.2, a: 0.35, h: 0.25, push: 0.15, fov: 40, desf: 0.7 })),
    prep(S, q) { ator(S, 'dita', -0.6, -0.45, { expr: 'apagado', cinza: 1, vivo: 0, piscar: false, lanterna: L(0), maoD: CR.MAOS.frente(1), semAviso: true }, 0.12); } },
  { em: 573, cenario: 'telhado', cam: mira([-0.15, 0.55, 0.1], { d: 1.4, a: 0.1, h: 0.15, push: 0.2, fov: 36 }),
    prep(S, q) { S.manha = 1; sobeLuz(S, 1, [0, 30, -200]); lia(S, { expr: 'sorriso', vira: -0.4, noite: 0, luz: 1, lanterna: L(1.4, { abre: 1 }), maoD: CR.MAOS.abraco(1) }).em(0.15, 0); ator(S, 'tito', -0.5, 0.25, { expr: 'sorriso', vira: 0.4, noite: 0, luz: 1, lanterna: L(1.2, { mao: 'e' }), maoE: CR.MAOS.abraco(-1) }); } },
  { em: 578, cenario: 'praca', cam: { de: [6, 2.5, 14], para: [3, 3.5, 10], olha: [0, 6, -11], fov: 54, desfoque: 0.2 },
    prep(S, q) { S.manha = 1; S.cidade.junta(1, [0, 40, -200]); S.relogio(6 * 60 + 5); } },
  { em: 584, cenario: 'telhado', cartao: { emA: 'Abria', emB: 'guardava', emBalao: 'Comenta' }, cam: { de: [0.35, 1.25, 2.9], para: [0.3, 1.3, 2.6], olha: [0, 4.5, -30], fov: 56, desfoque: 0 },
    prep(S, q) { S.manha = 1; sobeLuz(S, 1, [0, 30, -200]); lia(S, { noite: 0, luz: 0.8, lanterna: L(1.4, { abre: 1 }) }).em(0.3, 0); S.lia.girar = Math.PI; ator(S, 'tito', -0.3, 0.1, { noite: 0, luz: 1, lanterna: L(1.1, { mao: 'e' }) }); S.tito.girar = Math.PI; } },
];
CR.config.cauda = 1.6; // segura o cartão de votação depois da última palavra

// ---------- direção: objeto em primeiro plano em ~1/3 dos planos com gente ----------
CR.planos.forEach((p, i) => {
  if (!p.prep || p.cartao || i % 3 !== 1 || (p.cam && p.cam.frente)) return;
  p.cam = Object.assign({}, p.cam, { frente: { tipo: (i % 6 === 1) ? 'ombro' : 'lanterna', lado: (i % 4 < 2) ? 1 : -1 } });
});
// ---------- clímax mais rápido: o mesmo momento visto de outro lado (cortes extras) ----------
(() => {
  const extras = [465, 470, 479, 494, 498, 505, 510, 522, 525];
  const base = (w) => { let b = null; for (const p of CR.planos) if (p.em <= w) b = p; return b; };
  const novos = extras.map((w) => {
    const b = base(w), c = b.cam, ox = (c.olha || [0, 0, 0])[0], esp = (v) => v && [2 * ox - v[0], v[1], v[2]];
    return Object.assign({}, b, { em: w, chicote: 0, cam: Object.assign({}, c, { de: esp(c.para || c.de), para: esp(c.de), frente: (w % 2) ? { tipo: 'lanterna', lado: -1 } : undefined }) });
  });
  CR.planos.push(...novos); CR.planos.sort((a, b) => a.em - b.em);
})();
