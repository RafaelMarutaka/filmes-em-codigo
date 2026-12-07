/* Conto da Regra — motor (three.js r149, global THREE).
 * Bonecos 2D (desenhados em canvas) dentro de cenários 3D de verdade. Tudo depende só do tempo t:
 * window.seek(t) monta o quadro inteiro (nada de Math.random() nem estado somado quadro a quadro).
 * Saída 1080x1920. Formato (CR.config.formato, no cenas.js):
 *   'tela'    (padrão) o 3D ocupa a tela 9:16 inteira (1080x1920).
 *   'moldura' o 3D é renderizado em 1080x1350 e posto no meio (y 285–1635); as faixas de cima e de baixo
 *             são a mesma imagem ampliada, desfocada e escurecida.
 * Legenda: uma palavra por vez, no centro (y = 960).
 * Unidades: metros. O vídeo é dado: elenco.js (CR.elenco), cenas.js (CR.cenario + CR.planos), work/tempos.js.
 */
(function () {
  const CR = (window.CR = {});
  let W = 1080, H = 1350, Y0 = 285; const SW = 1080, SH = 1920, FPS = 30;
  Object.assign(CR, { W, H, SW, SH, Y0, FPS });
  // formato 'tela' (padrão): 9:16 inteiro. 'moldura': 4:5 no meio com faixas. telaLargura: quanto da largura do
  // enquadramento 4:5 a tela cheia mostra (1 = a mesma largura, com céu e chão a mais em cima e embaixo; 0,9 = 10% mais
  // perto, cortando os lados). Os mesmos planos servem nos dois formatos.
  CR.config = { formato: 'tela', telaLargura: 1, cauda: 0.8, legenda: { px: 72, y: 960, fonte: 'Archivo Black' }, faixas: { blur: 26, escuro: 0.45 } };
  const tela = () => CR.config.formato !== 'moldura';
  // os planos são escritos com o fov vertical do 4:5; na tela cheia o fov cresce para manter a largura
  CR.fovReal = (fov) => tela() ? 2 * Math.atan(Math.tan(fov * Math.PI / 360) * (1080 / 1350) / (1080 / 1920) * CR.config.telaLargura) * 180 / Math.PI : fov;

  // ---------- números ----------
  CR.clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  CR.lerp = (a, b, x) => a + (b - a) * x;
  CR.seg = (t, a, b) => CR.clamp((t - a) / (b - a));
  CR.suave = (x) => { x = CR.clamp(x); return x * x * (3 - 2 * x); };
  CR.easeOut = (x) => 1 - Math.pow(1 - CR.clamp(x), 3);
  CR.easeInOut = (x) => { x = CR.clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  CR.hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  CR.ruido = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); const a = CR.hash(i + s * 1013.7), b = CR.hash(i + 1 + s * 1013.7); return a + (b - a) * u; };
  CR.ruidoS = (x, s = 0) => CR.ruido(x, s) * 2 - 1;
  CR.sorteio = (semente) => { let s = (semente * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  CR.cor = (c) => new THREE.Color(c);
  const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

  // ---------- materiais toon + contorno (casco invertido) ----------
  const grad = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  const cacheMat = {};
  CR.toon = (cor, extra) => {
    if (!extra) { const k = 'c' + cor; if (!cacheMat[k]) cacheMat[k] = new THREE.MeshToonMaterial({ color: cor, gradientMap: grad }); return cacheMat[k]; }
    return new THREE.MeshToonMaterial(Object.assign({ color: cor, gradientMap: grad }, extra));
  };
  CR.basico = (cor, extra) => new THREE.MeshBasicMaterial(Object.assign({ color: cor }, extra || {}));
  function matContorno(px) {
    return new THREE.ShaderMaterial({
      uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { uK: { value: px / 1450 }, uCor: { value: new THREE.Color(0x15110f) } }),
      vertexShader: `attribute vec3 nOut; uniform float uK;
        #include <fog_pars_vertex>
        void main(){ vec4 mvPosition = modelViewMatrix*vec4(position,1.0); vec3 n = normalize(normalMatrix*nOut);
          float d = clamp(-mvPosition.z, 0.05, 80.0); mvPosition.xyz += n*uK*d; gl_Position = projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 uCor;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor = vec4(uCor,1.0);
          #include <fog_fragment>
        }`,
      side: THREE.BackSide, fog: true,
    });
  }
  CR.matContorno = { normal: matContorno(3.6), fino: matContorno(2.2), grosso: matContorno(5.2) };
  function normaisSuaves(geo) {
    if (geo.attributes.nOut) return;
    const p = geo.attributes.position, n = geo.attributes.normal, mapa = new Map(), ch = [];
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
      ch.push(k); const a = mapa.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); mapa.set(k, a);
    }
    const out = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const a = mapa.get(ch[i]); const l = Math.hypot(a[0], a[1], a[2]) || 1; out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l; }
    geo.setAttribute('nOut', new THREE.BufferAttribute(out, 3));
  }
  CR.contorno = (obj, tipo = 'normal') => {
    const ms = []; obj.traverse((o) => { if (o.isMesh && !o.userData.semContorno && !o.userData.ehContorno) ms.push(o); });
    for (const m of ms) { normaisSuaves(m.geometry); const c = new THREE.Mesh(m.geometry, CR.matContorno[tipo]); c.userData.ehContorno = true; c.castShadow = false; m.add(c); }
    return obj;
  };

  // ---------- peças ----------
  const sombra = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  CR.malha = (geo, mat, x = 0, y = 0, z = 0, pai) => { const m = sombra(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); if (pai) pai.add(m); return m; };
  const M = (c) => (typeof c === 'number' || typeof c === 'string' ? CR.toon(c) : c);
  CR.caixa = (w, h, d, cor, x, y, z, pai) => CR.malha(new THREE.BoxGeometry(w, h, d), M(cor), x, y, z, pai);
  CR.esfera = (r, cor, x, y, z, pai, seg = 20) => CR.malha(new THREE.SphereGeometry(r, seg, Math.max(8, (seg * 0.7) | 0)), M(cor), x, y, z, pai);
  CR.cilindro = (r1, r2, h, cor, x, y, z, pai, seg = 16) => CR.malha(new THREE.CylinderGeometry(r1, r2, h, seg), M(cor), x, y, z, pai);
  CR.tex = (w, h, desenha, rep) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; desenha(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  };
  // brilho redondo (para lanternas, janelas, estrelas)
  CR.texBrilho = CR.tex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.75)'); r.addColorStop(0.45, 'rgba(255,255,255,0.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });

  // texturas de chão/parede
  CR.texPedra = (base = '#4b4a55', junta = '#24222b', rep = [8, 8], semente = 1) => CR.tex(512, 512, (g, w) => {
    const R = CR.sorteio(semente); g.fillStyle = junta; g.fillRect(0, 0, w, w);
    const n = 8, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n + 1; x++) {
      const ox = (y % 2) * s * 0.5, c = new THREE.Color(base).offsetHSL(0, 0, (R() - 0.5) * 0.08);
      g.fillStyle = '#' + c.getHexString(); const px = x * s - ox + 4, py = y * s + 4;
      g.beginPath(); g.roundRect ? g.roundRect(px, py, s - 8, s - 8, 14) : g.rect(px, py, s - 8, s - 8); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(px + 6, py + 5, s - 22, 6);
    }
  }, rep);
  CR.texTabua = (base = '#7a4f33', rep = [4, 4], semente = 2) => CR.tex(512, 512, (g, w) => {
    const R = CR.sorteio(semente), n = 6, s = w / n;
    for (let i = 0; i < n; i++) { const c = new THREE.Color(base).offsetHSL(0, 0, (R() - 0.5) * 0.07); g.fillStyle = '#' + c.getHexString(); g.fillRect(i * s, 0, s, w); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(i * s, 0, 3, w); g.fillRect(i * s, R() * w, s, 3); }
  }, rep);
  CR.texReboco = (base = '#6d5d73', rep = [2, 2], semente = 3) => CR.tex(256, 256, (g, w) => {
    const R = CR.sorteio(semente); g.fillStyle = base; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + R() * 0.04})`; const r = 3 + R() * 14; g.beginPath(); g.arc(R() * w, R() * w, r, 0, 7); g.fill(); }
  }, rep);

  for (const [k, tipo, padrao] of [['texPedra', 'pedra', '#4b4a55'], ['texTabua', 'madeira', '#7a4f33'], ['texReboco', 'reboco', '#6d5d73']]) {
    const f = CR[k]; CR[k] = (...a) => { const t = f(...a); t.userData = { tipo, base: a[0] || padrao, junta: tipo === 'pedra' ? (a[1] || '#24222b') : null }; return t; };
  }

  // ---------- céu noturno + estrelas ----------
  CR.ceu = (S, o = {}) => {
    const cfg = Object.assign({ topo: 0x070b1f, horizonte: 0x27305e, estrelas: 900 }, o);
    const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      uniforms: { uT: { value: new THREE.Color(cfg.topo) }, uH: { value: new THREE.Color(cfg.horizonte) } },
      userData: {},
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uT,uH; varying vec3 vP; void main(){ float h=normalize(vP).y; gl_FragColor=vec4(mix(uH,uT,smoothstep(-0.05,0.6,h)),1.0); }',
      side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    m.userData.semContorno = true; m.renderOrder = -10; S.grupo.add(m); S.ceu = m;
    m.userData.noite = [new THREE.Color(cfg.topo), new THREE.Color(cfg.horizonte)];
    m.userData.dia = [new THREE.Color(cfg.topoDia || 0x5f8fd0), new THREE.Color(cfg.horizonteDia || 0xffb46a)];
    // sol (nasce no amanhecer): disco + brilho grande
    const sol = new THREE.Sprite(new THREE.SpriteMaterial({ map: CR.texBrilho, color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }));
    sol.scale.set(160, 160, 1); sol.renderOrder = -8; m.add(sol); m.userData.sol = sol; m.userData.solDir = new THREE.Vector3(...(cfg.solDir || [0, 0.08, -1])).normalize();
    if (cfg.estrelas) {
      const R = CR.sorteio(7), pos = [];
      for (let i = 0; i < cfg.estrelas; i++) { const a = R() * Math.PI * 2, e = 0.08 + Math.pow(R(), 0.7) * 1.4; pos.push(Math.cos(a) * Math.cos(e) * 380, Math.sin(e) * 380, Math.sin(a) * Math.cos(e) * 380); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, map: CR.texBrilho, transparent: true, depthWrite: false, color: 0xdfe6ff, sizeAttenuation: false, fog: false, blending: THREE.AdditiveBlending }));
      p.renderOrder = -9; m.add(p);
    }
    return m;
  };

  // ---------- luzes de um cenário ----------
  CR.luzes = (S, o = {}) => {
    const c = Object.assign({ ceu: 0x4a63a8, chao: 0x1c1626, forcaHemi: 1.0, lua: 0x9db2ff, forcaLua: 0.55, dirLua: [-8, 14, 6], area: 26, neblina: 0x1a2142, densidade: 0.035 }, o);
    S.grupo.add(new THREE.HemisphereLight(c.ceu, c.chao, c.forcaHemi));
    const d = new THREE.DirectionalLight(c.lua, c.forcaLua); d.position.set(...c.dirLua); d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0006; d.shadow.normalBias = 0.02; d.shadow.radius = 4;
    const sc = d.shadow.camera; sc.left = sc.bottom = -c.area; sc.right = sc.top = c.area; sc.near = 0.5; sc.far = 80;
    S.grupo.add(d); S.grupo.add(d.target); S.lua = d;
    S.hemi = S.grupo.children.find((o) => o.isHemisphereLight);
    S._noite = { ceu: S.hemi.color.clone(), chao: S.hemi.groundColor.clone(), fh: S.hemi.intensity, lua: d.color.clone(), fl: d.intensity, neb: new THREE.Color(c.neblina), dens: c.densidade };
    S.corBonecos = new THREE.Color(c.corBonecos || 0xffd6b0); // compensa o céu azul: rosto sem lilás
    S.neblina = new THREE.FogExp2(c.neblina, c.densidade);
    // luzes pontuais reaproveitáveis (as lanternas dos heróis); número fixo para não recompilar shaders
    S.pontos = [];
    for (let i = 0; i < 6; i++) { const p = new THREE.PointLight(0xffb45a, 0, 4.5, 2); S.grupo.add(p); S.pontos.push(p); }
    return d;
  };

  // amanhecer de um cenário: x 0 (noite eterna) .. 1 (dia nascendo)
  const _c = new THREE.Color();
  function amanhecer(S, x) {
    if (!S._noite) return;
    const n = S._noite;
    S.hemi.color.copy(n.ceu).lerp(_c.set(0xffd9a8), x); S.hemi.groundColor.copy(n.chao).lerp(_c.set(0x5a4030), x); S.hemi.intensity = CR.lerp(n.fh, 1.25, x);
    S.lua.color.copy(n.lua).lerp(_c.set(0xffb070), x); S.lua.intensity = CR.lerp(n.fl, 1.1, x);
    if (S.neblina) { S.neblina.color.copy(n.neb).lerp(_c.set(0xe8a878), x); S.neblina.density = CR.lerp(n.dens, n.dens * 0.6, x); }
    S.corBonecos.set(0xffd6b0).lerp(_c.set(0xffffff), x);
    const u = S.ceu && S.ceu.material.uniforms, ud = S.ceu && S.ceu.userData;
    if (u && ud.noite) {
      u.uT.value.copy(ud.noite[0]).lerp(ud.dia[0], x); u.uH.value.copy(ud.noite[1]).lerp(ud.dia[1], x);
      ud.sol.material.opacity = CR.clamp(x * 1.4); ud.sol.position.copy(ud.solDir).multiplyScalar(360).add(new THREE.Vector3(0, (x - 1) * 60, 0));
    }
  }

  // fumaça dourada: luz saindo de uma lanterna e entrando em outra (ou subindo ao céu)
  CR.fluxo = (S, o = {}) => {
    const n = o.n || 90, pos = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: o.tamanho || 0.09, map: CR.texBrilho, color: o.cor || 0xffc45a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.frustumCulled = false; pts.visible = false; S.grupo.add(pts);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3(), p = new THREE.Vector3();
    // de/para: Vector3 ou [x,y,z]; k 0..1 = quanto do caminho já foi preenchido; t = tempo do vídeo
    pts.mostra = (de, para, k, t, arco = 0.5) => {
      pts.visible = k > 0.001; a.set(...(de.toArray ? de.toArray() : de)); b.set(...(para.toArray ? para.toArray() : para));
      m.copy(a).lerp(b, 0.5); m.y += arco;
      for (let i = 0; i < n; i++) {
        const h = CR.hash(i + 1), u = ((i / n + t * 0.45) % 1) * k;
        const w = 1 - u; p.set(0, 0, 0).addScaledVector(a, w * w).addScaledVector(m, 2 * w * u).addScaledVector(b, u * u);
        p.x += Math.sin(t * 3 + i) * 0.04 * (0.5 + h); p.y += Math.cos(t * 2.3 + i * 1.7) * 0.04; p.z += Math.sin(t * 2.1 + i * 2.3) * 0.04;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      }
      g.attributes.position.needsUpdate = true;
    };
    S.fluxos = S.fluxos || []; S.fluxos.push(pts);
    return pts;
  };

  // neve caindo (inverno): CR.neve(S, {n, centro:[x,y,z], area}) -> some com .visible
  CR.neve = (S, o = {}) => {
    const n = o.n || 1500, c = o.centro || [0, 0, 0], A = o.area || 12, Hh = o.altura || 8, pos = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: o.tamanho || 0.05, map: CR.texBrilho, color: 0xeef3ff, transparent: true, depthWrite: false, opacity: 0.9 }));
    pts.frustumCulled = false; S.grupo.add(pts);
    (S.animar = S.animar || []).push((t) => {
      if (!pts.visible) return;
      for (let i = 0; i < n; i++) { const h1 = CR.hash(i + 0.1), h2 = CR.hash(i + 7.3), h3 = CR.hash(i + 3.1);
        pos[i * 3] = c[0] + (h1 - 0.5) * A + Math.sin(t * 0.8 + i) * 0.15; pos[i * 3 + 2] = c[2] + (h3 - 0.5) * A;
        pos[i * 3 + 1] = c[1] + Hh - (((h2 * Hh + t * (0.6 + h1 * 0.5)) % Hh)); }
      g.attributes.position.needsUpdate = true;
    });
    return pts;
  };

  // chuva: CR.chuva(S, {n, centro:[x,y,z], area, altura, comp, cor}) -> riscos caindo; some com .visible
  CR.chuva = (S, o = {}) => {
    const n = o.n || 900, c = o.centro || [0, 0, 0], A = o.area || 10, Hh = o.altura || 7, comp = o.comp || 0.35, pos = new Float32Array(n * 6), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: o.cor || 0xbfd4ff, transparent: true, opacity: o.opacidade || 0.55 }));
    ln.frustumCulled = false; S.grupo.add(ln);
    (S.animar = S.animar || []).push((t) => {
      if (!ln.visible) return;
      for (let i = 0; i < n; i++) { const h1 = CR.hash(i + 0.3), h2 = CR.hash(i + 5.1), h3 = CR.hash(i + 9.7);
        const x = c[0] + (h1 - 0.5) * A, z = c[2] + (h3 - 0.5) * A, y = c[1] + Hh - ((h2 * Hh + t * (7 + h1 * 3)) % Hh);
        pos.set([x, y, z, x + 0.02, y + comp, z], i * 6); }
      g.attributes.position.needsUpdate = true;
    });
    return ln;
  };

  // ---------- lanterna ----------
  // forca 0..1 (0 = apagada). luz: liga uma luz pontual de verdade (só nas dos heróis).
  const geoL = {};
  function geoLanterna() {
    if (geoL.ok) return geoL;
    geoL.tampa = new THREE.ConeGeometry(0.11, 0.08, 8); geoL.aro = new THREE.CylinderGeometry(0.1, 0.1, 0.025, 8);
    geoL.vidro = new THREE.CylinderGeometry(0.085, 0.085, 0.17, 8); geoL.base = new THREE.CylinderGeometry(0.105, 0.11, 0.035, 8);
    geoL.alca = new THREE.TorusGeometry(0.06, 0.009, 6, 12, Math.PI); geoL.chama = new THREE.SphereGeometry(0.035, 10, 8);
    geoL.haste = new THREE.CylinderGeometry(0.008, 0.008, 0.17, 5); geoL.ok = true; return geoL;
  }
  CR.lanterna = (pai, o = {}) => {
    const g = geoLanterna(), L = new THREE.Group(), metal = CR.toon(o.metal || 0x2d2522);
    // origem = ponto da alça (onde a mão segura); a lanterna pende para baixo
    const corpo = new THREE.Group(); corpo.position.y = -0.07; L.add(corpo);
    const alca = CR.malha(g.alca, metal, 0, 0.0, 0, L); alca.position.y = -0.035;
    const tampaG = new THREE.Group(); tampaG.position.set(0.1, -0.075, 0); corpo.add(tampaG); // dobradiça da tampa
    CR.malha(g.tampa, metal, -0.1, 0.045, 0, tampaG); CR.malha(g.aro, metal, -0.1, 0, 0, tampaG);
    const vm = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.92 });
    const vidro = CR.malha(g.vidro, vm, 0, -0.165, 0, corpo); vidro.castShadow = false; vidro.userData.semContorno = true;
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; CR.malha(g.haste, metal, Math.cos(a) * 0.088, -0.165, Math.sin(a) * 0.088, corpo); }
    CR.malha(g.base, metal, 0, -0.265, 0, corpo);
    const chama = CR.malha(g.chama, new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, -0.165, 0, corpo); chama.userData.semContorno = true; chama.castShadow = false;
    CR.contorno(corpo, 'fino'); CR.contorno(alca, 'fino');
    const brilho = new THREE.Sprite(new THREE.SpriteMaterial({ map: CR.texBrilho, color: 0xffb04a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    brilho.position.set(0, -0.235, 0); brilho.renderOrder = 5; L.add(brilho);
    L.scale.setScalar(o.escala || 1);
    if (pai) pai.add(L);
    L.userData = { vm, chama, brilho, luz: !!o.luz, forca: 1, semente: o.semente || 1 };
    L.forca = (f, t = 0) => {
      const s = L.userData.semente, tremor = 1 + (CR.ruidoS(t * 9, s) * 0.06 + CR.ruidoS(t * 23, s + 3) * 0.04) * Math.min(1, f * 2);
      const k = CR.clamp(f, 0, 3) * tremor, k1 = Math.min(1, k); L.userData.forca = k;
      vm.color.setRGB(0.22 + 0.78 * k1, 0.15 + 0.7 * k1 + 0.1 * Math.max(0, k - 1), 0.07 + 0.42 * k1 + 0.15 * Math.max(0, k - 1));
      chama.visible = k > 0.02; chama.scale.setScalar(0.5 + k1 * 0.7);
      brilho.visible = k > 0.02; brilho.material.opacity = Math.min(1, k * 1.1);
      const sz = (0.25 + 1.05 * k1 + 0.35 * Math.max(0, k - 1)) * (o.brilho || 1); brilho.scale.set(sz, sz, 1);
      return L;
    };
    L.forca(1);
    L.abre = (x) => { tampaG.rotation.z = -CR.clamp(x) * 1.9; return L; }; // 0 fechada .. 1 aberta
    return L;
  };

  // ---------- bonecos 2D ----------
  // def (elenco.js): {nome, altura (m), pele, cabelo:{tipo, cor}, roupa:{cor, cor2, gola, botoes}, bochecha}
  // tipos de cabelo: franja, coque, gorro, curto, careca, bebe, rabo
  // estado por quadro (b.e): expr (neutro|sorriso|triste|medo|choro|grito|espanto|apagado), fala 0..1, olhar [x,y],
  // maoE / maoD [x,y] em "unidades de boneco" (altura total = 3,3), luz 0..1 (lanterna ilumina de baixo), noite 0..1,
  // cinza 0..1, lanterna null | {mao:'d'|'e', forca}
  const U = 3.3, UW = 2.4;
  const PADRAO_E = () => ({ expr: 'neutro', fala: 0, olhar: [0, 0], maoE: [-0.62, 0.95], maoD: [0.62, 0.95], luz: 0, noite: 0.55, cinza: 0, lanterna: null, piscar: true, lagrima: 0, vira: 0, passo: null, vivo: 1 });
  // poses de mão prontas (s = 1 mão direita, -1 esquerda), em unidades de boneco (altura 3,3)
  CR.MAOS = { lado: (s) => [s * 0.62, 0.95], frente: (s) => [s * 0.32, 1.2], peito: (s) => [s * 0.22, 1.45], alto: (s) => [s * 0.3, 1.85], acima: (s) => [s * 0.45, 2.6],
    rosto: (s) => [s * 0.42, 2.0], noPeito: (s) => [s * -0.08, 1.45], apontar: (s) => [s * 1.15, 1.95], abraco: (s) => [s * 0.95, 1.35], cintura: (s) => [s * 0.52, 1.15] };
  // mistura duas poses (x 0..1, suave): CR.pose(CR.MAOS.lado(1), CR.MAOS.rosto(1), x)
  CR.pose = (a, b, x) => { x = CR.suave(x); return [CR.lerp(a[0], b[0], x), CR.lerp(a[1], b[1], x)]; };
  // boca pela narração: abre e fecha nas sílabas das palavras faladas (use só no personagem que está falando)
  CR.boca = (t) => {
    const P = window.PALAVRAS || []; for (const p of P) { if (t >= p.ini && t < p.fim) { const sil = Math.max(1, Math.round(p.t.replace(/[^a-zà-ú]/gi, '').length / 2.6)); return 0.2 + 0.8 * Math.abs(Math.sin(((t - p.ini) / (p.fim - p.ini)) * Math.PI * sil)); } }
    return 0;
  };
  function desenhaBoneco(g, cw, ch, d, e, tempo) {
    const s = cw / UW, X = (x) => cw / 2 + x * s, Y = (y) => ch - y * s, L = (v) => v * s;
    const contorno = '#15110f', esc = d.tipo === 'bebe';
    g.clearRect(0, 0, cw, ch); g.lineJoin = 'round'; g.lineCap = 'round';
    const pele = d.pele || '#ffffff', lw = L(0.085);
    const cab = d.cabelo || {}, cc = cab.cor || '#3a2a20';
    // pernas
    if (!esc) {
      g.strokeStyle = '#2a211d'; g.lineWidth = L(0.075);
      const vv = e.vira || 0, pd = Math.abs(vv) > 0.3 ? Math.sign(vv) : 0;
      for (const sx of [-1, 1]) {
        const fase = e.passo == null ? 0 : e.passo + (sx < 0 ? Math.PI : 0);
        const fx = sx * 0.2 + (e.passo == null ? 0 : Math.sin(fase) * 0.17), fy = e.passo == null ? 0 : Math.max(0, Math.cos(fase)) * 0.08;
        g.beginPath(); g.moveTo(X(sx * 0.17), Y(0.8)); g.lineTo(X(fx), Y(0.07 + fy)); g.stroke(); g.fillStyle = '#2a211d';
        g.beginPath(); g.ellipse(X(fx + (pd ? pd * 0.07 : sx * 0.05)), Y(0.06 + fy), L(0.11), L(0.06), 0, 0, 7); g.fill();
      }
    }
    // braços (dois segmentos, cotovelo para fora)
    const braco = (sx, mao) => {
      const ox = sx * 0.3, oy = 1.62, hx = mao[0], hy = mao[1];
      const dx = hx - ox, dy = hy - oy, dist = Math.min(Math.hypot(dx, dy), 0.84), l = 0.43;
      const meio = [ox + dx / 2, oy + dy / 2], h = Math.sqrt(Math.max(0, l * l - (dist / 2) ** 2));
      const nx = -dy / (Math.hypot(dx, dy) || 1), ny = dx / (Math.hypot(dx, dy) || 1), lado = (nx * sx > 0 ? 1 : -1);
      const cx = meio[0] + nx * h * lado, cy = meio[1] + ny * h * lado;
      g.strokeStyle = '#2a211d'; g.lineWidth = L(0.06);
      g.beginPath(); g.moveTo(X(ox), Y(oy)); g.lineTo(X(cx), Y(cy)); g.lineTo(X(hx), Y(hy)); g.stroke();
      g.fillStyle = '#2a211d'; g.beginPath(); g.arc(X(hx), Y(hy), L(0.075), 0, 7); g.fill();
    };
    // cabelo de trás (antes da cabeça)
    const hy = 2.36, hr = 0.64, vi = CR.clamp(e.vira || 0, -1, 1), av = Math.abs(vi);
    g.lineWidth = lw; g.strokeStyle = contorno; g.fillStyle = cc;
    g.save(); g.translate(L(-vi * 0.08), 0);
    if (cab.tipo === 'franja') { g.beginPath(); g.moveTo(X(-0.74), Y(1.92)); g.lineTo(X(-0.74), Y(2.4)); g.arc(X(0), Y(hy), L(0.74), Math.PI, 0); g.lineTo(X(0.74), Y(1.92)); g.quadraticCurveTo(X(0), Y(1.86), X(-0.74), Y(1.92)); g.fill(); g.stroke(); }
    if (cab.tipo === 'coque') { g.beginPath(); g.arc(X(0), Y(hy + hr + 0.12), L(0.27), 0, 7); g.fill(); g.stroke(); }
    if (cab.tipo === 'rabo') { const rl = vi > 0.25 ? -1 : 1; g.beginPath(); g.ellipse(X(rl * (0.62 + av * 0.1)), Y(hy + 0.1), L(0.2), L(0.36), -0.5 * rl, 0, 7); g.fill(); g.stroke(); }
    if (cab.tipo === 'gorro' || cab.tipo === 'careca') {
      g.fillStyle = cab.lados || cc; for (const sx of [-1, 1]) { if (av > 0.5 && sx === Math.sign(vi)) continue; g.beginPath(); g.ellipse(X(sx * 0.6 - vi * 0.1), Y(hy - 0.02), L(0.14), L(0.2), sx * 0.3, 0, 7); g.fill(); g.stroke(); }
    }
    g.restore();
    // corpo de pote
    const rc = d.roupa || {}, top = esc ? 1.55 : 1.78, base = esc ? 0.55 : 0.72, larg = esc ? 0.42 : 0.5;
    g.fillStyle = rc.cor || '#c0392b'; g.strokeStyle = contorno; g.lineWidth = lw;
    g.beginPath(); g.moveTo(X(-0.27), Y(top));
    g.bezierCurveTo(X(-0.4), Y(top - 0.2), X(-larg - 0.04), Y(base + 0.45), X(-larg), Y(base + 0.12));
    g.quadraticCurveTo(X(-larg + 0.02), Y(base), X(-larg + 0.14), Y(base));
    g.lineTo(X(larg - 0.14), Y(base)); g.quadraticCurveTo(X(larg - 0.02), Y(base), X(larg), Y(base + 0.12));
    g.bezierCurveTo(X(larg + 0.04), Y(base + 0.45), X(0.4), Y(top - 0.2), X(0.27), Y(top));
    g.closePath(); g.fill(); g.stroke();
    if (rc.cor2 || rc.padrao) {
      g.save(); g.clip(); const c2 = rc.cor2 || 'rgba(0,0,0,0.22)';
      if (!rc.padrao) { g.fillStyle = c2; g.fillRect(X(-0.8), Y(base + 0.16), L(1.6), L(0.16)); }
      else if (rc.padrao === 'listras') { g.fillStyle = c2; for (let yy = base + 0.08; yy < top; yy += 0.2) g.fillRect(X(-0.8), Y(yy + 0.1), L(1.6), L(0.1)); }
      else if (rc.padrao === 'xadrez') { g.fillStyle = c2; g.globalAlpha = 0.55; for (let yy = base; yy < top; yy += 0.18) g.fillRect(X(-0.8), Y(yy + 0.06), L(1.6), L(0.06)); for (let xx = -0.8; xx < 0.8; xx += 0.18) g.fillRect(X(xx), Y(top), L(0.06), L(top - base)); }
      else if (rc.padrao === 'losangos') { g.fillStyle = c2; for (let yy = base + 0.1; yy < top; yy += 0.22) for (let xx = -0.66; xx < 0.7; xx += 0.22) { g.beginPath(); g.moveTo(X(xx), Y(yy + 0.11)); g.lineTo(X(xx + 0.11), Y(yy)); g.lineTo(X(xx), Y(yy - 0.11)); g.lineTo(X(xx - 0.11), Y(yy)); g.fill(); } }
      else if (rc.padrao === 'trico') { g.strokeStyle = c2; g.lineWidth = L(0.022); for (let yy = base + 0.06; yy < top; yy += 0.12) for (let xx = -0.6; xx < 0.62; xx += 0.1) { g.beginPath(); g.moveTo(X(xx - 0.04), Y(yy + 0.05)); g.lineTo(X(xx), Y(yy)); g.lineTo(X(xx + 0.04), Y(yy + 0.05)); g.stroke(); } }
      else if (rc.padrao === 'avental') { g.fillStyle = c2; g.fillRect(X(-0.3), Y(top - 0.25), L(0.6), L(top - 0.25 - base)); }
      g.restore(); g.strokeStyle = contorno; g.lineWidth = lw; g.stroke();
    }
    if (rc.fecho) { g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = L(0.025); g.beginPath(); g.moveTo(X(0), Y(top - 0.05)); g.lineTo(X(0), Y(base + 0.02)); g.stroke(); }
    if (rc.botoes) { g.fillStyle = '#2a211d'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(X(0.03), Y(top - 0.3 - i * 0.25), L(0.035), 0, 7); g.fill(); } }
    if (rc.gola) { g.fillStyle = rc.gola; g.strokeStyle = contorno; g.lineWidth = lw * 0.8; g.beginPath(); g.ellipse(X(0), Y(top - 0.02), L(0.33), L(0.1), 0, 0, 7); g.fill(); g.stroke(); }
    // braços por cima do corpo
    braco(-1, e.maoE); braco(1, e.maoD);
    // cabeça
    g.fillStyle = pele; g.strokeStyle = contorno; g.lineWidth = L(0.095);
    g.beginPath(); g.arc(X(0), Y(hy), L(hr), 0, 7); g.fill(); g.stroke();
    if (e.costas) { // de costas: o cabelo cobre a cabeça, sem rosto
      g.fillStyle = cab.tipo === 'careca' ? pele : (cab.tipo === 'gorro' ? (cab.cor || cc) : cc); g.strokeStyle = contorno; g.lineWidth = L(0.095);
      g.beginPath(); g.arc(X(0), Y(hy), L(hr), 0, 7); g.fill(); g.stroke();
      if (cab.tipo === 'gorro') { g.fillStyle = cab.pompom || '#f3f3f3'; g.beginPath(); g.arc(X(0), Y(hy + hr + 0.12), L(0.13), 0, 7); g.fill(); g.stroke(); }
      if (cab.tipo === 'coque') { g.fillStyle = cc; g.beginPath(); g.arc(X(0), Y(hy + 0.25), L(0.27), 0, 7); g.fill(); g.stroke(); }
      return;
    }
    // bochechas
    const fx0 = vi * 0.27; // rosto de 3/4: tudo escorrega para o lado
    if (d.bochecha !== false) { g.fillStyle = 'rgba(255,140,140,0.35)'; for (const sx of [-1, 1]) { if (av > 0.6 && sx === Math.sign(vi)) continue; g.beginPath(); g.ellipse(X(sx * 0.36 * (1 - 0.3 * av) + fx0 * 0.8), Y(hy - 0.16), L(0.1 * (sx === Math.sign(vi) ? 1 - 0.4 * av : 1)), L(0.06), 0, 0, 7); g.fill(); } }
    // rosto
    const ex = e.expr, ol = e.olhar || [0, 0];
    const pisca = e.piscar && (() => { const per = 2.6 + CR.hash(d.semente || 1) * 1.8, f = ((tempo + CR.hash((d.semente || 1) + 9) * per) % per); return f < 0.11; })();
    const ey = hy + 0.02, ex0 = 0.21;
    let rOlho = 0.066; if (ex === 'medo' || ex === 'espanto' || ex === 'grito') rOlho = 0.085;
    g.fillStyle = contorno; g.strokeStyle = contorno; g.lineWidth = L(0.035);
    for (const sx of [-1, 1]) {
      const longe = vi !== 0 && sx === Math.sign(vi), sxo = longe ? 1 - 0.38 * av : 1;
      const cx = sx * ex0 * (1 - 0.22 * av) + fx0 + ol[0] * 0.06, cy = ey + ol[1] * 0.05;
      if (ex === 'feliz' && !pisca) { g.beginPath(); g.arc(X(cx), Y(cy - 0.02), L(0.07), Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      else if (ex === 'deboche' && !pisca) { g.beginPath(); g.ellipse(X(cx), Y(cy), L(rOlho * sxo), L(rOlho * 0.55), 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(X(cx - 0.09), Y(cy + 0.03)); g.lineTo(X(cx + 0.09), Y(cy + 0.03)); g.stroke(); }
      else if (pisca || ex === 'apagado') { g.beginPath(); g.moveTo(X(cx - 0.07 * sxo), Y(cy)); g.quadraticCurveTo(X(cx), Y(cy - (ex === 'apagado' ? 0.0 : 0.03)), X(cx + 0.07 * sxo), Y(cy)); g.stroke(); }
      else { g.beginPath(); g.ellipse(X(cx), Y(cy), L(rOlho * sxo), L(rOlho), 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(X(cx + 0.022), Y(cy + 0.025), L(rOlho * 0.32), 0, 7); g.fill(); g.fillStyle = contorno; }
      // sobrancelha
      let a = 0, yb = ey + 0.17; if (ex === 'triste' || ex === 'choro' || ex === 'medo') { a = 0.38; yb += 0.02; } if (ex === 'espanto' || ex === 'grito') { yb += 0.07; a = 0.12; }
      if (ex === 'bravo') a = -0.4;
      if (ex === 'deboche') { a = sx > 0 ? -0.35 : 0.1; yb -= 0.02; }
      g.lineWidth = L(0.032); g.beginPath();
      g.moveTo(X(cx - 0.08 * sx * -1 - 0.0), Y(yb + Math.sin(a) * 0.06 * 1)); g.lineTo(X(cx + 0.08 * sx), Y(yb - Math.sin(a) * 0.06));
      g.stroke();
    }
    // lágrimas
    const lag = ex === 'choro' ? 1 : e.lagrima;
    if (lag > 0) { g.fillStyle = 'rgba(90,170,255,0.85)'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(X(sx * (ex0 + 0.02) * (1 - 0.22 * av) + fx0), Y(ey - 0.12 - 0.12 * lag), L(0.035), L(0.11 * lag), 0, 0, 7); g.fill(); } }
    // boca
    const my = hy - 0.24, ab = CR.clamp(e.fala);
    g.strokeStyle = contorno; g.lineWidth = L(0.035); g.fillStyle = '#5b1a1a';
    g.save(); g.translate(L(fx0 * 1.05), 0);
    const bocaAberta = (w, h) => { g.beginPath(); g.ellipse(X(0), Y(my), L(w), L(h), 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#e0706a'; g.beginPath(); g.ellipse(X(0), Y(my - h * 0.45), L(w * 0.6), L(h * 0.4), 0, 0, 7); g.fill(); };
    if (ex === 'grito') bocaAberta(0.15, 0.17);
    else if (ex === 'feliz') { g.beginPath(); g.moveTo(X(-0.15), Y(my + 0.04)); g.quadraticCurveTo(X(0), Y(my - 0.2), X(0.15), Y(my + 0.04)); g.closePath(); g.fill(); g.stroke(); }
    else if (ex === 'espanto') bocaAberta(0.06, 0.08);
    else if (ab > 0.08) bocaAberta(0.09, 0.03 + 0.08 * ab);
    else {
      g.beginPath();
      if (ex === 'sorriso') { g.moveTo(X(-0.13), Y(my + 0.03)); g.quadraticCurveTo(X(0), Y(my - 0.1), X(0.13), Y(my + 0.03)); }
      else if (ex === 'triste' || ex === 'choro') { g.moveTo(X(-0.11), Y(my - 0.05)); g.quadraticCurveTo(X(0), Y(my + 0.05), X(0.11), Y(my - 0.05)); }
      else if (ex === 'deboche') { g.moveTo(X(-0.12), Y(my + 0.01)); g.quadraticCurveTo(X(0.02), Y(my - 0.03), X(0.13), Y(my + 0.07)); }
      else if (ex === 'medo') { g.moveTo(X(-0.11), Y(my)); g.quadraticCurveTo(X(-0.05), Y(my + 0.04), X(0), Y(my)); g.quadraticCurveTo(X(0.05), Y(my - 0.04), X(0.11), Y(my)); }
      else { g.moveTo(X(-0.08), Y(my)); g.lineTo(X(0.08), Y(my)); }
      g.stroke();
    }
    g.restore();
    // cabelo da frente (por cima da cabeça)
    g.fillStyle = cc; g.strokeStyle = contorno; g.lineWidth = lw;
    g.save(); g.translate(L(vi * 0.04), 0);
    const calota = (yCorte, ondas) => {
      const a0 = Math.asin(CR.clamp((yCorte - hy) / (hr + 0.05), -1, 1));
      g.beginPath(); g.arc(X(0), Y(hy), L(hr + 0.05), Math.PI + a0, -a0, false);
      const n = ondas || 0;
      if (n) { const xa = Math.cos(a0) * (hr + 0.05); for (let i = n; i >= 0; i--) { const x = -xa + (2 * xa * i) / n; g.lineTo(X(x), Y(yCorte + (i % 2 ? 0.05 : 0))); } }
      g.closePath(); g.fill(); g.stroke();
    };
    if (cab.tipo === 'espetado') {
      const n = 9, rr = hr + 0.05; g.beginPath();
      for (let i = 0; i <= n * 2; i++) { const a = Math.PI + 0.18 + (Math.PI - 0.36) * i / (n * 2), r = i % 2 ? rr + 0.2 + 0.05 * Math.sin(i * 7.3) : rr - 0.02;
        g.lineTo(X(Math.cos(a) * r), Y(hy - Math.sin(a) * r)); }
      g.lineTo(X(0.5), Y(hy + 0.34)); g.lineTo(X(-0.5), Y(hy + 0.3)); g.closePath(); g.fill(); g.stroke();
    } else if (cab.tipo === 'cacheado') {
      for (let i = 0; i < 9; i++) { const a = Math.PI * (0.08 + 0.84 * i / 8), r = hr + 0.03; g.beginPath(); g.arc(X(Math.cos(a) * r), Y(hy + Math.sin(a) * r * 0.95), L(0.17), 0, 7); g.fill(); g.stroke(); }
    } else if (cab.tipo === 'franja') calota(hy + 0.3, 8);
    else if (cab.tipo === 'coque' || cab.tipo === 'curto' || cab.tipo === 'rabo') calota(hy + 0.36, cab.tipo === 'curto' ? 6 : 0);
    else if (cab.tipo === 'gorro') {
      calota(hy + 0.26, 0);
      g.fillStyle = cab.faixa || '#1f4f9a'; g.beginPath(); g.ellipse(X(0), Y(hy + 0.3), L(hr + 0.09), L(0.11), 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = cab.pompom || '#f3f3f3'; g.beginPath(); g.arc(X(0), Y(hy + hr + 0.12), L(0.13), 0, 7); g.fill(); g.stroke();
    } else if (cab.tipo === 'bebe') { g.beginPath(); g.moveTo(X(-0.05), Y(hy + hr - 0.02)); g.quadraticCurveTo(X(0.1), Y(hy + hr + 0.22), X(0.14), Y(hy + hr + 0.05)); g.stroke(); }
    g.restore();
  }
  function tingeBoneco(g, cw, ch, e, maoLuz) {
    const s = cw / UW;
    g.save(); g.globalCompositeOperation = 'source-atop';
    if (e.noite > 0) { const gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, `rgba(18,26,70,${0.38 * e.noite})`); gr.addColorStop(1, `rgba(18,26,70,${0.2 * e.noite})`); g.fillStyle = gr; g.fillRect(0, 0, cw, ch); }
    if (e.luz > 0) {
      const lx = cw / 2 + maoLuz[0] * s, ly = ch - (maoLuz[1] - 0.25) * s;
      const r = g.createRadialGradient(lx, ly, 0, lx, ly, 2.1 * s);
      r.addColorStop(0, `rgba(255,190,100,${0.4 * Math.min(1.1, e.luz)})`); r.addColorStop(0.55, `rgba(255,160,70,${0.16 * Math.min(1.1, e.luz)})`); r.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = r; g.fillRect(0, 0, cw, ch);
    }
    g.restore();
  }
  // imagem PNG de um boneco (para usar o mesmo desenho em outro motor, ex.: Blender)
  CR.imagemBoneco = (def, estado = {}, res = 1024) => {
    const cv = document.createElement('canvas'); cv.width = res; cv.height = Math.round(res * U / UW);
    const e = Object.assign(PADRAO_E(), { piscar: false, noite: 0 }, estado), g = cv.getContext('2d');
    desenhaBoneco(g, cv.width, cv.height, Object.assign({ semente: 1 }, def), e, 0); tingeBoneco(g, cv.width, cv.height, e, e.maoD);
    return cv.toDataURL('image/png');
  };
  const cacheFig = new Map();
  CR.bonecos = [];
  CR.boneco = (def, S, o = {}) => {
    const res = o.res || 1024, cw = res, ch = Math.round(res * U / UW);
    const base = document.createElement('canvas'); base.width = cw; base.height = ch;
    const fin = document.createElement('canvas'); fin.width = cw; fin.height = ch;
    const tex = new THREE.CanvasTexture(fin); tex.anisotropy = 8;
    const esc = (def.altura || 1.6) / U;
    const geo = new THREE.PlaneGeometry(UW * esc, U * esc); geo.translate(0, U * esc / 2, 0);
    // Lambert: recebe a luz das lanternas (PointLight) e da noite; o emissivo segura o desenho legível
    const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42, alphaTest: 0.5, alphaToCoverage: true, fog: true, side: THREE.DoubleSide });
    const grupo = new THREE.Group(), placa = new THREE.Mesh(geo, mat); placa.userData.semContorno = true; grupo.add(placa);
    // sombra de bolha no chão
    const bolha = new THREE.Mesh(new THREE.CircleGeometry(0.45 * (def.altura || 1.6) / 1.6, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));
    bolha.rotation.x = -Math.PI / 2; bolha.scale.y = 0.55; bolha.position.y = 0.012; bolha.userData.semContorno = true; grupo.add(bolha);
    const lant = CR.lanterna(grupo, { luz: true, semente: (def.semente || 3) + 11 }); lant.visible = false;
    S.grupo.add(grupo);
    const b = { def, S, grupo, placa, tex, base, fin, esc, lant, chave: '', ativo: false, e: PADRAO_E(), girar: 0 };
    b.em = (x, z, y = 0) => { grupo.position.set(x, y, z); b.ativo = true; return b; };
    const mundo = (v) => { grupo.updateMatrixWorld(true); return grupo.localToWorld(v); };
    b.cabeca = () => mundo(new THREE.Vector3(0, 2.36 * esc, 0));
    b.ponto = (ux, uy) => mundo(new THREE.Vector3(ux * esc, uy * esc, 0.02));
    b.topo = () => mundo(new THREE.Vector3(0, 3.1 * esc, 0)); // logo acima da cabeça
    const fase = CR.hash(def.semente || 1) * 6.28;
    b.atualiza = (t, cam) => {
      grupo.visible = b.ativo; if (!b.ativo) return;
      grupo.rotation.y = Math.atan2(cam.position.x - grupo.position.x, cam.position.z - grupo.position.z) + b.girar;
      const e = b.e, vivo = e.vivo;
      // vida: respiração, balanço e mãos soltas mexendo (a que segura a lanterna fica firme)
      placa.scale.set(1, 1 + 0.014 * vivo * Math.sin(t * 2.3 + fase), 1);
      placa.rotation.z = vivo * (0.018 * Math.sin(t * 1.15 + fase) + (e.passo != null ? 0.03 * Math.sin(e.passo) : 0));
      placa.position.y = e.passo != null ? Math.abs(Math.sin(e.passo)) * 0.035 * (def.altura || 1.6) / 1.6 : 0;
      const solta = (m, lado) => {
        if (e.lanterna && (e.lanterna.mao === 'e') === (lado < 0)) return m;
        let x = m[0] + vivo * 0.025 * Math.sin(t * 1.7 + fase + lado), y = m[1] + vivo * 0.03 * Math.sin(t * 2.1 + fase * 1.3 + lado);
        if (e.passo != null) x += 0.12 * Math.sin(e.passo + (lado > 0 ? 0 : Math.PI));
        return [x, y];
      };
      e.maoD = solta(e.maoD, 1); e.maoE = solta(e.maoE, -1);
      const mao = e.lanterna ? (e.lanterna.mao === 'e' ? e.maoE : e.maoD) : [0, 1.2];
      // ficar cinza: o material desbota além da tinta
      mat.color.copy(S.corBonecos || _c.set(0xffffff)).multiplyScalar(1 - 0.35 * e.cinza); mat.emissiveIntensity = 0.42 * (1 - 0.5 * e.cinza);
      // pisca: arredonda o tempo para não redesenhar à toa
      const chave = JSON.stringify([e, e.piscar ? Math.floor(t * 30) : 0]);
      if (chave !== b.chave) {
        const g = base.getContext('2d'); desenhaBoneco(g, cw, ch, Object.assign({ semente: def.semente || 1 }, def), e, t);
        tingeBoneco(g, cw, ch, e, mao);
        const f = fin.getContext('2d'); f.clearRect(0, 0, cw, ch);
        f.filter = e.cinza > 0 ? `grayscale(${e.cinza}) brightness(${1 - 0.3 * e.cinza})` : 'none'; f.drawImage(base, 0, 0); f.filter = 'none';
        tex.needsUpdate = true; b.chave = chave;
      }
      if (e.lanterna) {
        lant.visible = true; lant.position.set(mao[0] * esc, mao[1] * esc + placa.position.y, 0.06);
        lant.rotation.z = (e.lanterna.balanca == null ? 1 : e.lanterna.balanca) * (0.12 * Math.sin(t * 2.6 + fase) + (e.passo != null ? 0.2 * Math.sin(e.passo * 2) : 0)); lant.scale.setScalar(e.lanterna.escala || (def.altura || 1.6) / 1.5);
        lant.forca(e.lanterna.forca, t); lant.abre(e.lanterna.abre || 0);
      } else lant.visible = false;
    };
    b.reinicia = () => { b.ativo = false; b.e = PADRAO_E(); b.girar = 0; };
    CR.bonecos.push(b); (S.bonecos = S.bonecos || []).push(b);
    return b;
  };

  // ---------- multidão (figuras prontas, desenhadas uma vez) ----------
  // o: {n, x:[a,b], z:[a,b], semente, lanternas: true, alturas:[a,b], noite, luz, exprs, vazio: (x,z)=>bool}
  CR.multidao = (S, o = {}) => {
    const c = Object.assign({ n: 60, x: [-5, 5], z: [-30, 0], semente: 5, lanternas: true, alturas: [1.15, 1.75], noite: 0.55, luz: 0.7, exprs: ['neutro', 'sorriso', 'sorriso', 'neutro', 'triste'] }, o);
    const R = CR.sorteio(c.semente), fig = CR.elenco.figurantes || {};
    const cabelos = fig.cabelos || ['#2b1d16', '#6b3b1f', '#c86a2b', '#e2c36a', '#d9d9d9', '#151515'];
    const tipos = fig.tipos || ['curto', 'franja', 'coque', 'rabo', 'careca', 'gorro', 'espetado', 'cacheado'];
    const roupas = fig.roupas || ['#3f6fb5', '#b8433a', '#3c8a63', '#8a5bb0', '#d08a2e', '#5d6470', '#a34d6b'];
    const grupo = new THREE.Group(); S.grupo.add(grupo);
    const variantes = [];
    const RV = CR.sorteio(c.semente + 101), pega = (lista) => lista[(RV() * lista.length) | 0];
    const golas = ['#efe6d2', '#f2d16b', '#d9e4f2', null, null, null];
    const maos = [CR.MAOS.frente, CR.MAOS.frente, CR.MAOS.peito, CR.MAOS.alto, CR.MAOS.lado];
    for (let i = 0; i < (c.variantes || 32); i++) {
      const def = { altura: 1, semente: i + 1, cabelo: { tipo: pega(tipos), cor: pega(cabelos), faixa: pega(roupas), lados: pega(cabelos) }, roupa: { cor: pega(roupas), cor2: RV() < 0.5 ? pega(roupas) : null, padrao: pega([null, null, 'listras', 'xadrez', 'trico', 'losangos']), fecho: RV() < 0.3, botoes: RV() < 0.3, gola: pega(golas) }, bochecha: RV() < 0.8 };
      const vira = RV() < 0.45 ? (RV() < 0.5 ? -1 : 1) * (0.35 + RV() * 0.5) : 0;
      const e = Object.assign(PADRAO_E(), { expr: pega(c.exprs), noite: c.noite, luz: c.lanternas ? c.luz : 0, piscar: false, maoD: pega(maos)(1), maoE: RV() < 0.3 ? CR.MAOS.cintura(-1) : CR.MAOS.lado(-1), olhar: [(RV() - 0.5) * 2, (RV() - 0.6)], vira });
      const k = JSON.stringify([def, e]);
      let tx = cacheFig.get(k);
      if (!tx) {
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * U / UW);
        const g = cv.getContext('2d'); desenhaBoneco(g, cv.width, cv.height, def, e, 0); tingeBoneco(g, cv.width, cv.height, e, e.maoD);
        tx = new THREE.CanvasTexture(cv); tx.anisotropy = 4; cacheFig.set(k, tx);
      }
      variantes.push({ img: tx.image, mat: new THREE.MeshBasicMaterial({ map: tx, alphaTest: 0.5, alphaToCoverage: true, fog: true, side: THREE.DoubleSide }), e });
    }
    const geo = new THREE.PlaneGeometry(UW, U); geo.translate(0, U / 2, 0);
    const bolhaG = new THREE.CircleGeometry(0.28, 16), bolhaM = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false });
    const poça = new THREE.MeshBasicMaterial({ map: CR.texBrilho, color: 0xff9a40, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
    const poçaG = new THREE.PlaneGeometry(2.2, 2.2);
    const pessoas = [];
    let tent = 0;
    while (pessoas.length < c.n && tent++ < c.n * 20) {
      const x = CR.lerp(c.x[0], c.x[1], R()), z = CR.lerp(c.z[0], c.z[1], R());
      if (c.vazio && c.vazio(x, z)) continue;
      if (pessoas.some((p) => Math.hypot(p.position.x - x, p.position.z - z) < 0.75)) continue;
      const v = variantes[(R() * variantes.length) | 0], alt = CR.lerp(c.alturas[0], c.alturas[1], R()), esc = alt / U;
      const p = new THREE.Group(); p.position.set(x, 0, z); grupo.add(p);
      const pl = new THREE.Mesh(geo, v.mat); pl.scale.setScalar(esc); pl.userData.semContorno = true; p.add(pl);
      p.userData.pessoa = { variante: variantes.indexOf(v), alt }; p.userData.fase = pessoas.length * 2.399 + R() * 3; p.userData.esc = esc; p.userData.pl = pl; p.userData.x0 = x;
      p.userData.ritmo = 0.8 + R() * 0.6; p.userData.pula = R() < 0.12; // alguns mais agitados
      const bo = new THREE.Mesh(bolhaG, bolhaM); bo.rotation.x = -Math.PI / 2; bo.scale.y = 0.55; bo.position.y = 0.011; p.add(bo);
      if (c.lanternas) {
        const L = CR.lanterna(p, { semente: pessoas.length + 1, escala: alt / 1.5 }); L.position.set(v.e.maoD[0] * esc, v.e.maoD[1] * esc, 0.05); p.userData.ly = L.position.y;
        const f = 0.55 + R() * 0.45; L.userData.base = f; L.forca(f);
        const po = new THREE.Mesh(poçaG, poça); po.rotation.x = -Math.PI / 2; po.position.y = 0.015; po.position.z = 0.25; po.userData.semContorno = true; p.add(po);
        p.userData.L = L;
      }
      pessoas.push(p);
    }
    grupo.userData.pessoas = pessoas; grupo.userData.variantes = variantes;
    grupo.atualiza = (t, cam) => {
      for (const p of pessoas) {
        if (!p.visible) continue;
        p.rotation.y = Math.atan2(cam.position.x - p.position.x, cam.position.z - p.position.z);
        const u = p.userData, f = u.fase, r = u.ritmo;
        // cada um mexe do seu jeito (fase e ritmo pelo índice): respira, balança, troca o peso, a lanterna pendula
        u.pl.scale.set(u.esc, u.esc * (1 + 0.016 * Math.sin(t * 2.2 * r + f)), u.esc);
        u.pl.rotation.z = 0.035 * Math.sin(t * 1.1 * r + f);
        u.pl.position.y = u.pula ? Math.max(0, Math.sin(t * 3.4 + f)) * 0.05 : 0;
        p.position.x = u.x0 + 0.06 * Math.sin(t * 0.55 * r + f);
        if (u.L) { u.L.forca(u.L.userData.base, t); u.L.rotation.z = 0.14 * Math.sin(t * 2.4 * r + f); u.L.position.y = u.ly + u.pl.position.y; }
      }
    };
    (S.multidoes = S.multidoes || []).push(grupo);
    return grupo;
  };

  // milhares de luzinhas (lanternas longe), um só objeto
  CR.luzinhas = (S, o = {}) => {
    const c = Object.assign({ n: 1500, x: [-6, 6], z: [-120, -25], y: [0.7, 1.3], semente: 9, tamanho: 0.5, cor: 0xffb04a }, o);
    const R = CR.sorteio(c.semente), pos = [];
    for (let i = 0; i < c.n; i++) { const p = c.ponto ? c.ponto(R) : [CR.lerp(c.x[0], c.x[1], R()), CR.lerp(c.y[0], c.y[1], R()), CR.lerp(c.z[0], c.z[1], R())]; pos.push(...p); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: c.tamanho, map: CR.texBrilho, color: c.cor, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.frustumCulled = false; S.grupo.add(pts);
    const orig = Float32Array.from(pos), at = g.attributes.position;
    // sobe: 0..1 (cada luz sai do lugar e vai para "alvo", espalhada num raio que encolhe)
    pts.junta = (x, alvo, raio = 30) => {
      for (let i = 0; i < c.n; i++) {
        const h = CR.hash(i * 3.7 + 1), k = CR.suave((x - h * 0.45) / 0.55);
        const ang = h * 40, r = raio * (1 - 0.85 * k) * (0.3 + CR.hash(i + 9));
        const ax = alvo[0] + Math.cos(ang) * r, ay = alvo[1] + Math.sin(ang * 1.3) * r * 0.5, az = alvo[2] + Math.sin(ang) * r * 0.3;
        at.array[i * 3] = CR.lerp(orig[i * 3], ax, k); at.array[i * 3 + 1] = CR.lerp(orig[i * 3 + 1], ay, k); at.array[i * 3 + 2] = CR.lerp(orig[i * 3 + 2], az, k);
      }
      at.needsUpdate = true; pts.userData.juntando = x > 0;
      pts.material.size = c.tamanho * (1 + 5 * CR.suave(x)); // no céu as luzes crescem até virar o sol
    };
    pts.userData.zera = () => { if (pts.userData.juntando) pts.junta(0, [0, 0, 0]); };
    (S.luzinhasL = S.luzinhasL || []).push(pts);
    return pts;
  };

  // ---------- casas ----------
  CR.casa = (S, o = {}) => {
    const c = Object.assign({ x: 0, z: 0, w: 4, h: 5, d: 5, cor: 0x6d5d73, telhado: 0x5a2a2a, girar: 0, janelasAcesas: 0.4, semente: 1 }, o);
    const R = CR.sorteio(c.semente), g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = c.girar; S.grupo.add(g);
    const parede = new THREE.MeshToonMaterial({ color: c.cor, gradientMap: grad, map: CR.texReboco('#' + new THREE.Color(c.cor).getHexString(), [1, 1], c.semente) });
    parede.color.set(0xffffff);
    CR.caixa(c.w, c.h, c.d, parede, 0, c.h / 2, 0, g).userData.tipo = ['tijolo', 'madeira', 'reboco'][c.semente % 3];
    g.userData.base = '#' + new THREE.Color(c.cor).getHexString();
    const fr = new THREE.Shape(), rh = c.telhadoAlto || c.d * 0.45;
    fr.moveTo(-c.d / 2 - 0.3, 0); fr.lineTo(c.d / 2 + 0.3, 0); fr.lineTo(0, rh); fr.closePath();
    const tg = new THREE.ExtrudeGeometry(fr, { depth: c.w + 0.4, bevelEnabled: false }); tg.translate(0, 0, -(c.w + 0.4) / 2); tg.rotateY(Math.PI / 2);
    const tel = CR.malha(tg, CR.toon(c.telhado), 0, c.h, 0, g); tel.userData.tipo = 'telha';
    if (R() < 0.6) CR.caixa(0.5, 1.2, 0.5, c.telhado, c.w * 0.25, c.h + c.d * 0.35, -c.d * 0.1, g);
    // janelas e porta na frente (+z)
    const andares = Math.max(1, Math.floor(c.h / 2.4));
    for (let a = 0; a < andares; a++) for (let i = 0; i < Math.max(1, Math.floor(c.w / 1.6)); i++) {
      const nx = Math.max(1, Math.floor(c.w / 1.6)), x = -c.w / 2 + (c.w / nx) * (i + 0.5), y = 1.6 + a * 2.3;
      if (a === 0 && i === 0) { CR.caixa(0.9, 1.8, 0.1, 0x3b2418, x, 0.9, c.d / 2 + 0.03, g); continue; }
      const acesa = R() < c.janelasAcesas;
      CR.caixa(0.8, 1.0, 0.08, 0x2a1d18, x, y, c.d / 2 + 0.02, g);
      const vid = CR.malha(new THREE.PlaneGeometry(0.62, 0.82), new THREE.MeshBasicMaterial({ color: acesa ? 0xffc46b : 0x1a2038 }), x, y, c.d / 2 + 0.065, g);
      vid.userData.semContorno = true; vid.castShadow = false;
      if (acesa) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: CR.texBrilho, color: 0xff9a40, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.position.set(x, y, c.d / 2 + 0.3); s.scale.set(2.2, 2.2, 1); g.add(s); }
    }
    CR.contorno(g);
    return g;
  };

  // ---------- cenários e planos ----------
  CR.cenarios = {};
  CR.cenario = (nome, construir) => { CR.cenarios[nome] = { nome, construir }; };
  CR.planos = [];

  // ---------- render ----------
  let renderer, cam, rt, posCena, posCam, posMat, saida, ctx, mini, mctx;
  function montaPos() {
    rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, depthTexture: new THREE.DepthTexture(W, H), type: THREE.UnsignedByteType });
    rt.depthTexture.format = THREE.DepthFormat; rt.depthTexture.type = THREE.UnsignedIntType;
    posMat = new THREE.ShaderMaterial({
      uniforms: { tCor: { value: rt.texture }, tProf: { value: rt.depthTexture }, uPerto: { value: 0.1 }, uLonge: { value: 500 }, uFoco: { value: 5 }, uAbert: { value: 1 }, uRes: { value: new THREE.Vector2(W, H) }, uExpo: { value: 1 }, uSat: { value: 1.08 }, uVinheta: { value: 0.35 }, uBorrao: { value: 0 }, uTom: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: `#include <packing>
        uniform sampler2D tCor, tProf; uniform float uPerto,uLonge,uFoco,uAbert,uExpo,uSat,uVinheta,uBorrao; uniform vec3 uTom; uniform vec2 uRes; varying vec2 vUv;
        float prof(vec2 uv){ float d=texture2D(tProf,uv).x; return -perspectiveDepthToViewZ(d,uPerto,uLonge); }
        float coc(float z){ return clamp(uAbert*abs(1.0/uFoco-1.0/z)*uFoco*9.0, 0.0, 14.0); }
        void main(){
          float c0=coc(prof(vUv)); vec3 soma=texture2D(tCor,vUv).rgb; float peso=1.0;
          if(c0>0.6){
            for(int i=0;i<24;i++){ float a=float(i)*2.39996; float r=sqrt((float(i)+0.5)/24.0);
              vec2 o=vec2(cos(a),sin(a))*r*c0/uRes; float cs=coc(prof(vUv+o));
              float w=smoothstep(r*c0-1.0, r*c0+0.5, cs+0.0001);
              soma+=texture2D(tCor,vUv+o).rgb*w; peso+=w; }
          }
          if(uBorrao>0.5){ vec3 b=vec3(0.0); for(int i=0;i<21;i++){ float o=(float(i)/20.0-0.5)*uBorrao/uRes.x; b+=texture2D(tCor,vUv+vec2(o,0.0)).rgb; } soma=mix(soma/peso,b/21.0,clamp(uBorrao/40.0,0.0,1.0)); peso=1.0; }
          vec3 col=soma/peso*uExpo*uTom; float l=dot(col,vec3(0.299,0.587,0.114)); col=mix(vec3(l),col,uSat);
          vec2 q=vUv-0.5; col*=1.0-uVinheta*dot(q,q)*2.2;
          gl_FragColor=vec4(col,1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    posCena = new THREE.Scene(); posCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    posCena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), posMat));
  }

  const nomeP = (s) => s.toLowerCase().replace(/[^\wáàâãéêíóôõúüç]/g, '');
  function palavras() {
    if (window.PALAVRAS && window.PALAVRAS.length) return window.PALAVRAS;
    // sem voz ainda: estimativa de 0,25 s por palavra (só para ver quadros)
    const txt = (window.ROTEIRO || '').split(/\s+/).filter(Boolean);
    return txt.map((t, i) => ({ t, ini: i * 0.245, fim: i * 0.245 + 0.22 }));
  }
  let LT = null;
  CR.linha = () => {
    if (LT) return LT;
    const P = palavras(), planos = [];
    let ult = -1;
    CR.planos.forEach((p, i) => {
      let w = p.em;
      if (typeof w === 'string') {
        const alvo = nomeP(w); let k = ult + 1; while (k < P.length && nomeP(P[k].t) !== alvo) k++;
        if (k >= P.length) throw new Error(`plano ${i + 1}: não achei a palavra "${p.em}" depois da palavra ${ult + 1} ("${(P[ult + 1] || {}).t}"). Confira cenas.js e roteiro.txt.`);
        w = k;
      }
      if (w == null) w = ult + 1;
      if (i === 0) w = 0;
      if (w <= ult && i > 0) throw new Error(`plano ${i + 1}: a palavra ${w} vem antes do plano anterior.`);
      planos.push({ i, w, ini: i === 0 ? 0 : P[w].ini, nome: p.nome || p.cenario + ' ' + (i + 1), cenario: p.cenario, chicote: p.chicote || 0 });
      ult = w;
    });
    const fimFala = P.length ? P[P.length - 1].fim : 0, total = Math.max(fimFala + CR.config.cauda, window.DUR_VOZ || 0, CR.config.duracao || 0);
    planos.forEach((p, i) => { p.fim = i + 1 < planos.length ? planos[i + 1].ini : total; });
    LT = { fps: FPS, total, fimFala, planos, palavras: P };
    return LT;
  };

  CR.iniciar = async () => {
    try {
      if (tela()) { H = SH; Y0 = 0; } else { H = 1350; Y0 = 285; }
      Object.assign(CR, { H, Y0 });
      saida = document.getElementById('saida'); ctx = saida.getContext('2d');
      mini = document.createElement('canvas'); mini.width = 216; mini.height = Math.round(216 * H / W); mctx = mini.getContext('2d');
      renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      renderer.setSize(W, H, false); renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      cam = new THREE.PerspectiveCamera(45, W / H, 0.1, 500); CR.cam = cam; CR.renderer = renderer;
      montaPos();
      await document.fonts.load(`${CR.config.legenda.px}px "${CR.config.legenda.fonte}"`);
      for (const k in CR.cenarios) {
        const S = CR.cenarios[k]; S.grupo = new THREE.Scene(); S.grupo.name = k; S.cena = S.grupo; S.animar = [];
        S.construir(S); S.grupo.fog = S.neblina || null;
      }
      CR.linha();
      // compila tudo uma vez
      for (const k in CR.cenarios) renderer.compile(CR.cenarios[k].cena, cam);
      window.pronto = true;
    } catch (e) { window.erro = (e && e.stack) || String(e); console.error(e); }
  };

  function camera(p, k, t) {
    const c = p.cam || {};
    const de = v3(c.de || [0, 1.5, 6]), para = c.para ? v3(c.para) : null;
    const olhaDe = v3(c.olha || [0, 1.2, 0]), olhaPara = c.olhaPara ? v3(c.olhaPara) : olhaDe.clone();
    let fim = para;
    if (!fim) { fim = de.clone().lerp(olhaDe, 0.1); } // sem "para": empurra 10% para o alvo (nunca parado)
    const e = c.curva === 'linear' ? k : CR.lerp(k, CR.easeInOut(k), 0.4);
    cam.position.copy(de).lerp(fim, e);
    const alvo = olhaDe.clone().lerp(olhaPara, e);
    const tr = c.tremor == null ? 0.012 : c.tremor;
    cam.position.x += CR.ruidoS(t * 0.7, 2) * tr; cam.position.y += CR.ruidoS(t * 0.6, 5) * tr;
    cam.lookAt(alvo);
    if (c.rolar) cam.rotateZ(c.rolar);
    cam.fov = CR.fovReal(c.fov || 40); cam.updateProjectionMatrix();
    return alvo;
  }

  let quadroAtual = null;
  window.seek = (t) => {
    const L = CR.linha();
    let pi = L.planos.findIndex((p) => t >= p.ini && t < p.fim); if (pi < 0) pi = L.planos.length - 1;
    const pl = L.planos[pi], P = CR.planos[pi], S = CR.cenarios[P.cenario];
    if (!S) throw new Error(`plano ${pi + 1}: cenário "${P.cenario}" não existe. Existem: ${Object.keys(CR.cenarios).join(', ')}`);
    const k = CR.clamp((t - pl.ini) / Math.max(0.01, pl.fim - pl.ini)), tl = t - pl.ini;
    for (const b of S.bonecos || []) { b.reinicia(); if (S.noiteBonecos != null) b.e.noite = S.noiteBonecos; }
    for (const m of S.multidoes || []) m.visible = true;
    for (const f of S.fluxos || []) f.visible = false;
    for (const l of S.luzinhasL || []) l.userData.zera();
    S.manha = S.manhaBase || 0; if (S.reinicia) S.reinicia();
    // tempo de cada palavra dentro do plano: T(i) relativo
    const T = (w) => { const P2 = L.palavras; const j = typeof w === 'string' ? P2.findIndex((x, i) => i >= pl.w && nomeP(x.t) === nomeP(w)) : w; return j >= 0 && P2[j] ? P2[j].ini - pl.ini : 0; };
    const alvo = camera(P, k, t);
    // chicote (borrão de movimento) na troca de plano: "chicote: 1" (para a direita) ou -1 no plano que ENTRA
    let borrao = 0; const DCH = 0.09;
    const prox = L.planos[pi + 1];
    if (prox && prox.chicote && t > pl.fim - DCH) { const w = (t - (pl.fim - DCH)) / DCH; cam.rotateY(-prox.chicote * 0.45 * w * w); borrao = w; }
    if (pl.chicote && t < pl.ini + DCH && pi > 0) { const w = 1 - (t - pl.ini) / DCH; cam.rotateY(pl.chicote * 0.45 * w * w); borrao = Math.max(borrao, w); }
    const palavra = (() => { let j = -1; for (let i = 0; i < L.palavras.length && L.palavras[i].ini <= t; i++) j = i; return j; })();
    if (P.prep) P.prep(S, { t, tl, k, T, dur: pl.fim - pl.ini, cam, palavra });
    if (S.atualiza) S.atualiza(t, cam);
    for (const f of S.animar || []) f(t, cam);
    amanhecer(S, S.manha || 0);
    // luzes pontuais das lanternas dos heróis
    let li = 0;
    for (const b of S.bonecos || []) { b.atualiza(t, cam); }
    S.grupo.updateMatrixWorld(true);
    for (const b of S.bonecos || []) {
      if (b.ativo && b.e.lanterna && b.lant.userData.luz && li < S.pontos.length) {
        const lp = new THREE.Vector3(); b.lant.userData.brilho.getWorldPosition(lp);
        const pt = S.pontos[li++]; pt.position.copy(lp).add(cam.position.clone().sub(lp).normalize().multiplyScalar(0.45)).add(new THREE.Vector3(0, 0.05, 0)); pt.intensity = (S.forcaLanternas || 1) * 0.85 * Math.min(1.15, b.lant.userData.forca * (b.e.lanterna.luzForca || 1)); // teto: lanterna enorme não estoura o quadro
      }
    }
    for (; li < S.pontos.length; li++) S.pontos[li].intensity = 0;
    for (const m of S.multidoes || []) if (m.visible) m.atualiza(t, cam);
    if (S.ceu) S.ceu.position.copy(cam.position);
    // primeiro plano (objeto perto da lente, desfocado): dá profundidade e "câmera dentro do mundo"
    const fr = (P.cam || {}).frente;
    if (S._frente) S._frente.visible = false;
    if (fr) {
      if (!S._frente) {
        const g = new THREE.Group(); S.grupo.add(g);
        const def = fr.def || { altura: 1, semente: 99, cabelo: { tipo: 'curto', cor: '#2b1d16' }, roupa: { cor: '#3f4a6a', padrao: 'xadrez', cor2: '#2a3048' } };
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * U / UW);
        desenhaBoneco(cv.getContext('2d'), cv.width, cv.height, def, Object.assign(PADRAO_E(), { costas: true, noite: 0.3 }), 0);
        tingeBoneco(cv.getContext('2d'), cv.width, cv.height, Object.assign(PADRAO_E(), { noite: 0.35, luz: 0.6 }), [0.32, 1.2]);
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(UW, U).translate(0, U / 2, 0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), alphaTest: 0.5, side: THREE.DoubleSide, fog: false }));
        pl.userData.semContorno = true; g.add(pl); g.userData.pl = pl;
        const ln = CR.lanterna(g, { semente: 5 }); g.userData.ln = ln;
        S._frente = g;
      }
      const g = S._frente, lado = fr.lado || 1, tipo = fr.tipo || 'ombro';
      g.visible = true; g.userData.pl.visible = tipo !== 'lanterna'; g.userData.ln.visible = tipo !== 'gente';
      // posição em relação à câmera (x lado, y altura, z à frente)
      const off = tipo === 'lanterna' ? new THREE.Vector3(lado * 0.28, -0.22, -0.55) : new THREE.Vector3(lado * 0.85, -1.42, -2.0);
      cam.updateMatrixWorld(); const pos = cam.localToWorld(off.clone());
      g.position.copy(pos); g.quaternion.copy(cam.quaternion); g.scale.setScalar(tipo === 'lanterna' ? 1.3 : 1.6 / 1);
      g.userData.pl.scale.setScalar(1.6 / U * 1.0);
      if (tipo === 'lanterna') { g.userData.ln.position.set(0, 0, 0); g.userData.ln.forca(fr.forca || 1, t); }
      else { g.userData.ln.position.set(lado * -0.25, 0.6, 0.05); g.userData.ln.forca(0.9, t); }
      g.updateMatrixWorld(true);
    }
    // pós
    const c = P.cam || {};
    posMat.uniforms.uFoco.value = c.foco || cam.position.distanceTo(alvo);
    posMat.uniforms.uAbert.value = c.desfoque == null ? 1 : c.desfoque;
    posMat.uniforms.uExpo.value = (S.expo || 1) * (c.expo || 1);
    posMat.uniforms.uBorrao.value = borrao * 120;
    const tom = c.tom || S.tom || [1, 1, 1]; posMat.uniforms.uTom.value.set(tom[0], tom[1], tom[2]); posMat.uniforms.uSat.value = c.sat || S.sat || 1.08;
    posMat.uniforms.uPerto.value = cam.near; posMat.uniforms.uLonge.value = cam.far;
    renderer.setRenderTarget(rt); renderer.render(S.cena, cam);
    renderer.setRenderTarget(null); renderer.render(posCena, posCam);
    compoe(t, L, P, pl);
    quadroAtual = { t, pi, borrao };
  };

  // faixas (só no formato moldura): a mesma imagem ampliada, desfocada e escurecida
  function faixas(src, f) {
    if (H >= SH) return;
    mctx.drawImage(src, 0, 0, mini.width, mini.height);
    ctx.save(); ctx.filter = `blur(${f.blur}px) brightness(${1 - f.escuro})`;
    const esc = SH / H * 1.08, ww = W * esc, hh = H * esc;
    ctx.drawImage(mini, (SW - ww) / 2, (SH - hh) / 2, ww, hh); ctx.restore();
  }
  function compoe(t, L, P, pl) {
    const gl = renderer.domElement, f = CR.config.faixas;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SW, SH);
    faixas(gl, f);
    ctx.drawImage(gl, 0, Y0, W, H);
    if (P && P.cartao) cartao(t, L, P.cartao, pl); else legenda(t, L);
  }
  // cartão de votação do fecho. cfg: {titulo, a, b, balao, emA, emB, emBalao} (em* = palavra que acende)
  function cartao(t, L, cfg, pl) {
    const T = (w) => { const j = L.palavras.findIndex((x, i) => i >= pl.w && nomeP(x.t) === nomeP(w)); return j >= 0 ? L.palavras[j].ini : 1e9; };
    const k0 = CR.easeOut((t - pl.ini) / 0.35), ka = CR.easeOut((t - T(cfg.emA)) / 0.25), kb = CR.easeOut((t - T(cfg.emB)) / 0.25), kc = CR.easeOut((t - T(cfg.emBalao)) / 0.3);
    const cor = Object.assign({ titulo: '#ffd23f', a: '#f28c28', b: '#2e5aac', apagado: '#3a3d4a', balao: '#ffffff', balaoTxt: '#e4572e' }, cfg.cores || {});
    ctx.save(); ctx.fillStyle = `rgba(5,8,20,${0.22 * k0})`; ctx.fillRect(0, Y0, W, H);
    const txt = (s, x, y, px, cf, borda = 12) => { ctx.font = `${px}px "${CR.config.legenda.fonte}"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = borda; ctx.strokeStyle = '#000'; ctx.strokeText(s, x, y); ctx.fillStyle = cf; ctx.fillText(s, x, y); };
    const ret = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    // título
    ctx.save(); ctx.translate(SW / 2, 670); const s0 = 0.6 + 0.4 * CR.easeOut(k0 * 1.2); ctx.scale(s0, s0); ctx.globalAlpha = CR.clamp(k0 * 2);
    txt(cfg.titulo || 'E VOCÊ?', 0, 0, 120, cor.titulo, 18); ctx.restore();
    // botões
    const bot = (y, rot, k, ativa, corA, seta) => {
      if (k <= 0) return; ctx.save(); ctx.globalAlpha = CR.clamp(k); ctx.translate(SW / 2 + (1 - k) * 300 * seta, y);
      const pulso = ativa ? 1 + 0.04 * Math.sin(t * 9) : 1; ctx.scale(pulso, pulso);
      ret(-420, -70, 840, 140, 40); ctx.fillStyle = '#000'; ctx.fill(); ret(-412, -64, 824, 128, 34); ctx.fillStyle = ativa ? corA : cor.apagado; ctx.fill();
      txt(rot, 40, 4, 54, '#fff', 10);
      if (cfg.icones !== false) { // lanterna aberta (a) ou fechada (b)
        ctx.save(); ctx.translate(-345, 8); ctx.scale(1.35, 1.35); ctx.lineWidth = 7; ctx.strokeStyle = '#000'; ctx.fillStyle = seta < 0 ? '#ffd27a' : '#8a7a5a';
        ctx.beginPath(); ctx.roundRect(-26, -30, 52, 62, 10); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#2d2522';
        ctx.save(); if (seta < 0) { ctx.translate(26, -30); ctx.rotate(-0.9); ctx.translate(-26, 30); } ctx.beginPath(); ctx.moveTo(-32, -30); ctx.lineTo(0, -52); ctx.lineTo(32, -30); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        if (seta < 0) { ctx.fillStyle = 'rgba(255,220,120,0.9)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-6 + i * 9, -60 - i * 9, 5, 0, 7); ctx.fill(); } }
        ctx.restore();
      }
      ctx.restore();
    };
    const fala = (t >= T(cfg.emB)) ? 'b' : (t >= T(cfg.emA) ? 'a' : '');
    bot(900, cfg.a || 'ABRIA A LANTERNA', CR.clamp(k0 * 1.5 - 0.3), fala === 'a' || fala === '' , cor.a, -1);
    bot(1065, cfg.b || 'GUARDAVA A LUZ', CR.clamp(k0 * 1.5 - 0.5), fala === 'b', cor.b, 1);
    // balão
    if (kc > 0) {
      ctx.save(); ctx.translate(SW / 2 + 160, 1250); const sc = CR.easeOut(kc) * (1 + 0.03 * Math.sin(t * 7)); ctx.scale(sc, sc); ctx.rotate(-0.06);
      ret(-300, -75, 600, 150, 75); ctx.fillStyle = '#000'; ctx.fill(); ret(-292, -67, 584, 134, 67); ctx.fillStyle = cor.balao; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-160, 55); ctx.lineTo(-230, 130); ctx.lineTo(-90, 62); ctx.closePath(); ctx.fillStyle = cor.balao; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.font = `62px "${CR.config.legenda.fonte}"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = cor.balaoTxt; ctx.fillText(cfg.balao || 'COMENTA AQUI!', 0, 4);
      ctx.restore();
    }
    ctx.restore();
  }
  function legenda(t, L) {
    const P = L.palavras; if (!P.length || t > L.fimFala + 0.35) return;
    let i = -1; for (let k = 0; k < P.length; k++) { if (P[k].ini <= t) i = k; else break; }
    if (i < 0) return;
    const p = P[i]; if (i === P.length - 1 && t > p.fim + 0.35) return;
    if (i + 1 < P.length && t > p.fim + 0.45 && P[i + 1].ini - p.fim > 0.5) return; // pausa longa: some
    const lg = CR.config.legenda, txt = p.t.toLocaleUpperCase('pt-BR');
    const pop = 1 + 0.1 * (1 - CR.easeOut((t - p.ini) / 0.07));
    let px = lg.px; ctx.font = `${px}px "${lg.fonte}"`; const wmax = SW * 0.86, w = ctx.measureText(txt).width; if (w > wmax) px = px * wmax / w;
    ctx.save(); ctx.translate(SW / 2, lg.y); ctx.scale(pop, pop);
    ctx.font = `${px}px "${lg.fonte}"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
    ctx.lineWidth = 15; ctx.strokeStyle = '#000'; ctx.strokeText(txt, 0, 2);
    ctx.shadowColor = 'transparent'; ctx.fillStyle = '#fff'; ctx.fillText(txt, 0, 2);
    ctx.restore();
  }

  // ---------- conferência automática (rosto cortado, legenda no rosto, plano parado) ----------
  window.confere = (t) => {
    window.seek(t);
    if (quadroAtual.borrao > 0) return []; // no chicote o borrão esconde tudo
    const av = [], pi = quadroAtual.pi, P = CR.planos[pi], S = CR.cenarios[P.cenario];
    for (const b of S.bonecos || []) {
      if (!b.ativo || b.e.semAviso) continue; // semAviso: corte de propósito (ex.: close da lanterna)
      const c = b.cabeca(), r = 0.64 * b.esc, v = c.clone().project(cam);
      if (v.z > 1 || v.z < -1) continue;
      const borda = c.clone().add(new THREE.Vector3(r, 0, 0).applyQuaternion(cam.quaternion)).project(cam);
      const rpx = Math.abs(borda.x - v.x) * W / 2, x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      const nome = b.def.nome || 'boneco';
      if (y - rpx < -rpx * 0.15 && x > 0 && x < W) av.push(`${nome}: cabeça cortada em cima`);
      else if (x > rpx * 0.5 && x < W - rpx * 0.5 && (x - rpx < 0 || x + rpx > W)) av.push(`${nome}: rosto cortado na lateral`);
      const ly = CR.config.legenda.y - Y0;
      if (y + rpx * 0.95 > ly - 30 && y - rpx * 0.6 < ly + 30 && Math.abs(x - W / 2) < rpx * 0.75 && rpx > 90) av.push(`${nome}: legenda em cima do rosto (olhos/boca)`);
    }
    const c = P.cam || {};
    if (c.para && c.de && Math.hypot(c.para[0] - c.de[0], c.para[1] - c.de[1], c.para[2] - c.de[2]) < 0.05 && !c.olhaPara) av.push('câmera quase parada');
    return av;
  };
  // ---------- exportação para o modo cinema (Blender) ----------
  // Convenção: tudo em coordenadas three.js (y para cima); o Blender converte (x, -z, y).
  const arr = (a, n = 4) => Array.from(a, (v) => +v.toFixed(n));
  const hex = (c) => '#' + c.getHexString();
  CR.exportaCenario = (nome) => {
    const S = CR.cenarios[nome]; S.grupo.updateMatrixWorld(true);
    const geos = {}, objs = [], pontos = [], pessoas = [], variantes = [];
    const pular = new Set((S.bonecos || []).map((b) => b.grupo)); if (S._frente) pular.add(S._frente);
    for (const m of S.multidoes || []) { m.userData.variantes.forEach((v, i) => { variantes[i] = v.img.toDataURL('image/png'); }); }
    const visita = (o, dentroPessoa) => {
      if (pular.has(o) || o.userData.ehContorno || o === S.ceu) return;
      if (o.userData.pessoa) {
        const L = o.userData.L; pessoas.push({ pos: arr(o.position.toArray(), 3), alt: o.userData.pessoa.alt, v: o.userData.pessoa.variante,
          lant: L ? { pos: arr(L.getWorldPosition(new THREE.Vector3()).toArray(), 3), forca: +(L.userData.base || 1).toFixed(2), escala: +L.scale.x.toFixed(3) } : null });
        return;
      }
      if (o.isPoints) {
        const pa = o.geometry.attributes.position; pontos.push({ p: arr(pa.array.slice(0, pa.count * 3), 2), tam: o.material.size, cor: hex(o.material.color), atenua: o.material.sizeAttenuation });
      } else if (o.isMesh && !o.isSprite && !(o.material && o.material.isShaderMaterial) && !o.isLineSegments) {
        const g = o.geometry, m = o.material, mp = m.map;
        if (!geos[g.uuid]) { const ix = g.index; geos[g.uuid] = { p: arr(g.attributes.position.array), i: ix ? Array.from(ix.array) : null, uv: g.attributes.uv ? arr(g.attributes.uv.array) : null }; }
        const ud = mp && mp.userData && mp.userData.tipo ? mp.userData : null;
        objs.push({ g: g.uuid, m: arr(o.matrixWorld.elements, 5), tipo: o.userData.tipo || (ud && ud.tipo) || (m.isMeshBasicMaterial ? 'emissor' : 'cor'),
          cor: hex(m.color || new THREE.Color(1, 1, 1)), base: (ud && ud.base) || (o.parent && o.parent.userData.base) || null, junta: ud && ud.junta, rep: mp ? [mp.repeat.x, mp.repeat.y] : null,
          img: (mp && !ud && mp.image && mp.image.toDataURL && mp !== CR.texBrilho) ? mp.image.toDataURL('image/png') : null,
          opac: m.transparent ? m.opacity : 1, aditivo: m.blending === THREE.AdditiveBlending, sombra: !!o.castShadow, nome: o.name || '' });
      }
      for (const c of o.children) visita(c);
    };
    visita(S.grupo);
    const n = S._noite || {};
    return { nome, geos, objs, pontos, pessoas, variantes,
      luz: { ceu: n.ceu ? hex(n.ceu) : '#4a63a8', chao: n.chao ? hex(n.chao) : '#1c1626', forcaHemi: n.fh || 1, lua: n.lua ? hex(n.lua) : '#9db2ff', forcaLua: n.fl || 0.5,
        dirLua: S.lua ? arr(S.lua.position.toArray(), 2) : [-8, 14, 6], neblina: n.neb ? hex(n.neb) : '#1a2142', densidade: n.dens || 0.03 },
      ceu: S.ceu ? { topo: hex(S.ceu.userData.noite[0]), horizonte: hex(S.ceu.userData.noite[1]), topoDia: hex(S.ceu.userData.dia[0]), horizonteDia: hex(S.ceu.userData.dia[1]), solDir: arr(S.ceu.userData.solDir.toArray(), 3) } : null,
      expo: S.expo || 1, tom: S.tom || [1, 1, 1], forcaLanternas: S.forcaLanternas || 1 };
  };
  // estado de um quadro: câmera, bonecos (imagem do desenho), lanternas, fluxos, amanhecer
  const imgsVistas = new Map();
  CR.exportaQuadro = (t, res = 512) => {
    window.seek(t);
    const L = CR.linha(); let pi = L.planos.findIndex((p) => t >= p.ini && t < p.fim); if (pi < 0) pi = L.planos.length - 1;
    const P = CR.planos[pi], S = CR.cenarios[P.cenario], c = P.cam || {}, u = posMat.uniforms;
    const q = { t, plano: pi, cenario: P.cenario, cam: { m: arr(cam.matrixWorld.elements, 5), fov: cam.fov, foco: +u.uFoco.value.toFixed(3), desfoque: +u.uAbert.value.toFixed(3), borrao: +u.uBorrao.value.toFixed(1) },
      manha: +(S.manha || 0).toFixed(3), expo: +u.uExpo.value.toFixed(3), tom: arr(u.uTom.value.toArray(), 3), sat: +u.uSat.value.toFixed(3), bonecos: [], luzes: [], fluxos: [], imagens: {} };
    for (const b of S.bonecos || []) {
      if (!b.ativo) continue;
      b.placa.updateMatrixWorld(true);
      const k = b.chave; let id = imgsVistas.get(k);
      if (!id) {
        id = 'b' + imgsVistas.size; imgsVistas.set(k, id);
        const cv = document.createElement('canvas'); cv.width = res; cv.height = Math.round(res * b.fin.height / b.fin.width); cv.getContext('2d').drawImage(b.fin, 0, 0, cv.width, cv.height);
        q.imagens[id] = cv.toDataURL('image/png');
      }
      const lp = b.e.lanterna ? b.lant.userData.brilho.getWorldPosition(new THREE.Vector3()) : null;
      q.bonecos.push({ nome: b.def.nome, img: id, m: arr(b.placa.matrixWorld.elements, 5), larg: UW * b.esc, alt: U * b.esc, cinza: b.e.cinza,
        lant: b.e.lanterna ? { m: arr(b.lant.matrixWorld.elements, 5), forca: +b.lant.userData.forca.toFixed(3), abre: b.e.lanterna.abre || 0, luz: lp ? arr(lp.toArray(), 3) : null } : null });
    }
    for (const pt of S.pontos || []) if (pt.intensity > 0) q.luzes.push({ p: arr(pt.position.toArray(), 3), i: +pt.intensity.toFixed(3) });
    for (const f of S.fluxos || []) if (f.visible) q.fluxos.push(arr(f.geometry.attributes.position.array, 3));
    for (const l of S.luzinhasL || []) if (l.userData.juntando) q.juntando = true;
    if (q.juntando) q.luzinhas = (S.luzinhasL || []).map((l) => ({ p: arr(l.geometry.attributes.position.array, 2), tam: l.material.size }));
    if (S._frente && S._frente.visible) q.frente = { m: arr(S._frente.matrixWorld.elements, 5), tipo: (c.frente || {}).tipo };
    return q;
  };
  // compõe por cima de um quadro vindo de fora (o render do Blender): faixas, legenda e cartão
  CR.compoeExterno = async (t, url) => {
    const L = CR.linha(); let pi = L.planos.findIndex((p) => t >= p.ini && t < p.fim); if (pi < 0) pi = L.planos.length - 1;
    const img = new Image(); img.src = url; await img.decode();
    const P = CR.planos[pi], pl = L.planos[pi], f = CR.config.faixas;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SW, SH);
    faixas(img, f);
    ctx.drawImage(img, 0, Y0, W, H);
    if (P.cartao) cartao(t, L, P.cartao, pl); else legenda(t, L);
  };
  window.linhaDoTempo = () => { const L = CR.linha(); return { fps: L.fps, total: L.total, fimFala: L.fimFala, planos: L.planos, palavras: L.palavras, formato: CR.config.formato, larg: W, alt: H }; };
})();
