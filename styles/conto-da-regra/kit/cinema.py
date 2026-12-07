"""Conto da Regra — modo cinema: o mesmo conto renderizado no Blender (Eevee Next, luz e desfoque de verdade).
Lê o que o motor exporta (`node kit/render.js <projeto> exporta <dir>`): cenario_*.json, quadros/q*.json, img/*.png.
uso: blender -b -P cinema.py -- <dir exportado> <dir de saída> [--quadros 0,30,60 | --de N --ate M] [--escala 0.667] [--amostras 16]
Saída: <saída>/qNNNNN.png (1080x1920 na tela cheia ou 1080x1350 na moldura, vezes a escala). A composição (faixas, legenda, cartão) é feita depois
pelo `render.js ... compoe`, com o mesmo código do motor rápido.
"""
import bpy, sys, os, json, math, glob, time
from math import radians as rad
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DIR, OUT = os.path.abspath(argv[0]), os.path.abspath(argv[1])
opt = {argv[i]: argv[i + 1] for i in range(2, len(argv) - 1) if argv[i].startswith('--')}
ESC = float(opt.get('--escala', 1.0)); AMOSTRAS = int(opt.get('--amostras', 16))
os.makedirs(OUT, exist_ok=True)
IMG = os.path.join(DIR, 'img')
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # three (y para cima) -> Blender (z para cima)


def m4(a):  # matriz three.js (coluna principal) -> mathutils
    return Matrix([[a[0], a[4], a[8], a[12]], [a[1], a[5], a[9], a[13]], [a[2], a[6], a[10], a[14]], [a[3], a[7], a[11], a[15]]])


def p3(v): return Vector((v[0], -v[2], v[1]))


def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1,)


def lum(h): r, g, b, _ = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b


# ---------------------------------------------------------------- cena base
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'BLENDER_EEVEE_NEXT'
E = S.eevee; E.taa_render_samples = AMOSTRAS; E.use_shadows = True; E.use_raytracing = True
_LJ = os.path.join(DIR, 'linha.json'); _L = json.load(open(_LJ, encoding='utf8')) if os.path.exists(_LJ) else {}
S.render.resolution_x, S.render.resolution_y = _L.get('larg', 1080), _L.get('alt', 1350);  # tela cheia 1080x1920 ou moldura 1080x1350
S.render.resolution_percentage = int(round(ESC * 100))
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
S.render.image_settings.file_format = 'PNG'; S.render.film_transparent = False
S.view_layers[0].use_pass_mist = True
RAIZ = S.collection; MATS = {}


def novo_mat(nome):
    m = bpy.data.materials.new(nome); m.use_nodes = True; return m, m.node_tree, m.node_tree.nodes['Principled BSDF']


def mix(nt, fac, a, b):
    m = nt.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; nt.links.new(fac, m.inputs['Factor'])
    for k, v in (('A', a), ('B', b)):
        sock = [i for i in m.inputs if i.name == k and i.type == 'RGBA'][0]
        if isinstance(v, tuple): sock.default_value = v
        else: nt.links.new(v, sock)
    return [o for o in m.outputs if o.type == 'RGBA'][0]


def escurece(h, k):
    c = lin(h); return (c[0] * k, c[1] * k, c[2] * k, 1)


def mat_tipo(o):
    """material de verdade para cada tipo de peça do motor rápido"""
    tipo, cor, base = o['tipo'], o['cor'], o.get('base') or o['cor']
    chave = (tipo, cor, base, o.get('img'), round(o.get('opac', 1), 2))
    if chave in MATS: return MATS[chave]
    m, nt, b = novo_mat(tipo); tc = nt.nodes.new('ShaderNodeTexCoord'); obj = tc.outputs['Object']
    if tipo == 'pedra':
        vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.feature = 'DISTANCE_TO_EDGE'; vo.inputs['Scale'].default_value = 2.6; nt.links.new(obj, vo.inputs['Vector'])
        rp = nt.nodes.new('ShaderNodeMapRange'); rp.inputs['From Max'].default_value = 0.05; nt.links.new(vo.outputs['Distance'], rp.inputs['Value'])
        vc = nt.nodes.new('ShaderNodeTexVoronoi'); vc.inputs['Scale'].default_value = 2.6; nt.links.new(obj, vc.inputs['Vector'])
        pedra = mix(nt, vc.outputs['Color'], escurece(base, 0.8), escurece(base, 1.25))
        nt.links.new(mix(nt, rp.outputs['Result'], lin(o.get('junta') or '#1d1b22'), pedra), b.inputs['Base Color'])
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; nt.links.new(rp.outputs['Result'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
        b.inputs['Roughness'].default_value = 0.55
    elif tipo in ('tijolo', 'telha'):
        br = nt.nodes.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 5 if tipo == 'tijolo' else 12; br.inputs['Mortar Size'].default_value = 0.02
        cb = cor if tipo == 'telha' else base
        br.inputs['Color1'].default_value = escurece(cb, 0.9); br.inputs['Color2'].default_value = escurece(cb, 1.15); br.inputs['Mortar'].default_value = escurece(cb, 0.45 if tipo == 'telha' else 1.7)
        nt.links.new(obj, br.inputs['Vector']); nt.links.new(br.outputs['Color'], b.inputs['Base Color'])
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.5; nt.links.new(br.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
        b.inputs['Roughness'].default_value = 0.85
    elif tipo == 'madeira':
        wv = nt.nodes.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'X'; wv.inputs['Scale'].default_value = 2.5; wv.inputs['Distortion'].default_value = 6; wv.inputs['Detail'].default_value = 3
        nt.links.new(obj, wv.inputs['Vector']); nt.links.new(mix(nt, wv.outputs['Fac'], escurece(base, 0.88), escurece(base, 1.08)), b.inputs['Base Color'])
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25; nt.links.new(wv.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
        b.inputs['Roughness'].default_value = 0.6
    elif tipo == 'reboco':
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 6; nt.links.new(obj, nz.inputs['Vector'])
        nt.links.new(mix(nt, nz.outputs['Fac'], escurece(base, 0.85), escurece(base, 1.1)), b.inputs['Base Color'])
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.15; nt.links.new(nz.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
        b.inputs['Roughness'].default_value = 0.9
    elif o.get('img'):
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(IMG, o['img']), check_existing=True)
        nt.links.new(tx.outputs['Color'], b.inputs['Base Color'])
        if tipo == 'emissor': nt.links.new(tx.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 0.8
        b.inputs['Roughness'].default_value = 0.8
    elif tipo == 'emissor' and o.get('opac', 1) < 0.6:  # vidro (caixa da dona Celina)
        b.inputs['Base Color'].default_value = lin(cor); b.inputs['Roughness'].default_value = 0.05; b.inputs['Transmission Weight'].default_value = 1.0
    elif tipo == 'emissor':
        b.inputs['Base Color'].default_value = lin(cor)
        if lum(cor) > 0.12: b.inputs['Emission Color'].default_value = lin(cor); b.inputs['Emission Strength'].default_value = 4.0
        else: b.inputs['Roughness'].default_value = 0.15
    else:
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 14; nt.links.new(obj, nz.inputs['Vector'])
        nt.links.new(mix(nt, nz.outputs['Fac'], escurece(cor, 0.9), escurece(cor, 1.08)), b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.7
    if o.get('opac', 1) < 0.99:
        b.inputs['Alpha'].default_value = o['opac']; m.surface_render_method = 'BLENDED'
    MATS[chave] = m; return m


def mat_lanterna(forca):
    k = round(min(forca, 2.5), 2); chave = ('lant', k)
    if chave in MATS: return MATS[chave]
    m, nt, b = novo_mat('vidro'); b.inputs['Base Color'].default_value = lin('#ffb24a'); b.inputs['Emission Color'].default_value = lin('#ffaa40')
    b.inputs['Emission Strength'].default_value = 0.2 + 1.8 * min(k, 1.2) + 0.5 * max(0, k - 1.2); b.inputs['Roughness'].default_value = 0.2; MATS[chave] = m; return m


METAL = None


def malhas_lanterna():
    """lanterna de verdade: vidro cilíndrico + armação de metal (tampa em cone, aro, base, 4 hastes, alça)"""
    import bmesh
    if bpy.data.meshes.get('lant_metal2'): return bpy.data.meshes['lant_vidro2'], bpy.data.meshes['lant_metal2']
    bv = bmesh.new(); bmesh.ops.create_cone(bv, cap_ends=True, segments=10, radius1=0.08, radius2=0.08, depth=0.17)
    mv = bpy.data.meshes.new('lant_vidro2'); bv.to_mesh(mv); bv.free()
    bm = bmesh.new()
    def peca(r1, r2, h, z, seg=10, x=0.0, y=0.0):
        g = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h)
        bmesh.ops.translate(bm, verts=g['verts'], vec=(x, y, z))
    peca(0.11, 0.0, 0.08, 0.125)                       # tampa
    peca(0.1, 0.1, 0.025, 0.085); peca(0.105, 0.11, 0.035, -0.1)   # aro e base
    for a in range(4):
        ang = a * math.pi / 2 + 0.4; peca(0.008, 0.008, 0.17, 0, 5, math.cos(ang) * 0.085, math.sin(ang) * 0.085)
    for i in range(8):  # alça em arco
        ang = math.pi * (i + 0.5) / 8; g = bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=0.007, radius2=0.007, depth=0.026)
        bmesh.ops.rotate(bm, verts=g['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Y'))
        bmesh.ops.translate(bm, verts=g['verts'], vec=(math.cos(ang) * 0.06, 0, 0.16 + math.sin(ang) * 0.06))
    mm_ = bpy.data.meshes.new('lant_metal2'); bm.to_mesh(mm_); bm.free()
    sol = mm_  # a alça (círculo) vira arame pelo modificador de espessura abaixo
    return mv, mm_


def lanterna(col, pos, escala, forca):
    global METAL
    if METAL is None: METAL, _, bm_ = novo_mat('metal'); bm_.inputs['Base Color'].default_value = lin('#2d2522'); bm_.inputs['Metallic'].default_value = 0.6; bm_.inputs['Roughness'].default_value = 0.4
    mv, mm_ = malhas_lanterna()
    o = bpy.data.objects.new('lant', mv); col.objects.link(o); o.location = pos; o.scale = (escala, escala, escala)
    if not o.data.materials: o.data.materials.append(mat_lanterna(1))
    o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = mat_lanterna(forca); o.visible_shadow = False
    t = bpy.data.objects.new('lant_m', mm_); col.objects.link(t); t.location = pos; t.scale = (escala, escala, escala)
    if not t.data.materials: t.data.materials.append(METAL)
    if not t.modifiers: w = t.modifiers.new('arame', 'WIREFRAME') if False else None
    return o


def caixa_mesh(nome, sx, sy, sz):
    me = bpy.data.meshes.new(nome); x, y, z = sx / 2, sy / 2, sz / 2
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me.from_pydata(v, [], f); me.update(); return me


def nuvem_pontos(nome, col, pts, tam, cor, forca=5.0):
    """milhares de luzinhas: um objeto só, esferas instanciadas por Geometry Nodes"""
    me = bpy.data.meshes.new(nome); me.from_pydata([p3(pts[i:i + 3]) for i in range(0, len(pts), 3)], [], []); me.update()
    o = bpy.data.objects.new(nome, me); col.objects.link(o)
    gn = o.modifiers.new('gn', 'NODES'); ng = bpy.data.node_groups.new(nome + '_gn', 'GeometryNodeTree'); gn.node_group = ng
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi = ng.nodes.new('NodeGroupInput'); go = ng.nodes.new('NodeGroupOutput'); ip = ng.nodes.new('GeometryNodeInstanceOnPoints'); ico = ng.nodes.new('GeometryNodeMeshIcoSphere')
    ico.inputs['Radius'].default_value = max(0.03, tam * 0.18); ico.inputs['Subdivisions'].default_value = 1
    sm = ng.nodes.new('GeometryNodeSetMaterial'); m, nt, b = novo_mat(nome + '_m'); b.inputs['Base Color'].default_value = lin(cor); b.inputs['Emission Color'].default_value = lin(cor); b.inputs['Emission Strength'].default_value = forca
    sm.inputs['Material'].default_value = m
    ng.links.new(gi.outputs[0], ip.inputs['Points']); ng.links.new(ico.outputs['Mesh'], sm.inputs['Geometry']); ng.links.new(sm.outputs['Geometry'], ip.inputs['Instance']); ng.links.new(ip.outputs['Instances'], go.inputs[0])
    return o


# ---------------------------------------------------------------- céu, sol/lua, névoa (por quadro)
W = bpy.data.worlds.new('ceu'); S.world = W; W.use_nodes = True; wn = W.node_tree; bg = wn.nodes['Background']
tcw = wn.nodes.new('ShaderNodeTexCoord'); sep = wn.nodes.new('ShaderNodeSeparateXYZ'); wn.links.new(tcw.outputs['Generated'], sep.inputs[0])
mr = wn.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.5; mr.inputs['From Max'].default_value = 0.85; wn.links.new(sep.outputs['Z'], mr.inputs['Value'])
ramp = wn.nodes.new('ShaderNodeValToRGB'); wn.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
nzs = wn.nodes.new('ShaderNodeTexNoise'); nzs.inputs['Scale'].default_value = 420; wn.links.new(tcw.outputs['Generated'], nzs.inputs['Vector'])
st = wn.nodes.new('ShaderNodeMapRange'); st.inputs['From Min'].default_value = 0.73; st.inputs['From Max'].default_value = 0.79; wn.links.new(nzs.outputs['Fac'], st.inputs['Value'])
estrelas = wn.nodes.new('ShaderNodeMath'); estrelas.operation = 'MULTIPLY'; wn.links.new(st.outputs['Result'], estrelas.inputs[0])
add = wn.nodes.new('ShaderNodeMix'); add.data_type = 'RGBA'; add.blend_type = 'ADD'; wn.links.new(estrelas.outputs[0], add.inputs['Factor'])
wn.links.new(ramp.outputs['Color'], [i for i in add.inputs if i.name == 'A' and i.type == 'RGBA'][0]); [i for i in add.inputs if i.name == 'B' and i.type == 'RGBA'][0].default_value = (1, 1, 1, 1)
wn.links.new([o for o in add.outputs if o.type == 'RGBA'][0], bg.inputs['Color'])


def luz_sol(nome, energia, cor, rot):
    d = bpy.data.lights.new(nome, 'SUN'); d.energy = energia; d.color = lin(cor)[:3]; d.angle = rad(3)
    o = bpy.data.objects.new(nome, d); RAIZ.objects.link(o); o.rotation_euler = rot; return o


LUA = luz_sol('lua', 1.5, '#9db2ff', (rad(60), 0, rad(-70))); PREENCHE = luz_sol('preenche', 0.5, '#7a8ad8', (rad(65), 0, rad(80)))
PONTOS = []
for i in range(8):
    d = bpy.data.lights.new('lant%d' % i, 'POINT'); d.color = lin('#ffa94d')[:3]; d.shadow_soft_size = 0.08
    o = bpy.data.objects.new('lant%d' % i, d); RAIZ.objects.link(o); PONTOS.append(o)

# compositor: névoa (passe de névoa), exposição, tom, saturação, brilho
S.use_nodes = True; ct = S.node_tree; rl = ct.nodes['Render Layers']; co = ct.nodes['Composite']
nev = ct.nodes.new('CompositorNodeMixRGB'); mm = ct.nodes.new('CompositorNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = 0.7
ct.links.new(rl.outputs['Mist'], mm.inputs[0]); ct.links.new(mm.outputs[0], nev.inputs[0]); ct.links.new(rl.outputs['Image'], nev.inputs[1])
tom = ct.nodes.new('CompositorNodeMixRGB'); tom.blend_type = 'MULTIPLY'; tom.inputs[0].default_value = 1; ct.links.new(nev.outputs[0], tom.inputs[1])
hsv = ct.nodes.new('CompositorNodeHueSat'); ct.links.new(tom.outputs[0], hsv.inputs['Image'])
gl = ct.nodes.new('CompositorNodeGlare'); gl.glare_type = 'FOG_GLOW'; gl.quality = 'MEDIUM'; gl.threshold = 0.85; gl.size = 7
ct.links.new(hsv.outputs['Image'], gl.inputs['Image'])
borrao = ct.nodes.new('CompositorNodeBlur'); borrao.filter_type = 'FAST_GAUSS'; borrao.size_y = 0
ct.links.new(gl.outputs['Image'], borrao.inputs['Image']); ct.links.new(borrao.outputs['Image'], co.inputs['Image'])

SOL = bpy.data.objects.new('sol', None)
_ms, _nt, _b = novo_mat('sol'); _b.inputs['Base Color'].default_value = lin('#ffd27a'); _b.inputs['Emission Color'].default_value = lin('#ffc060'); _b.inputs['Emission Strength'].default_value = 25
import bmesh as _bmesh
_bs = _bmesh.new(); _bmesh.ops.create_uvsphere(_bs, u_segments=24, v_segments=12, radius=14); _sm = bpy.data.meshes.new('sol'); _bs.to_mesh(_sm); _bs.free(); _sm.materials.append(_ms)
SOL = bpy.data.objects.new('sol', _sm); RAIZ.objects.link(SOL); SOL.visible_shadow = False
CAM = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); RAIZ.objects.link(CAM); S.camera = CAM
CAM.data.sensor_fit = 'VERTICAL'; CAM.data.lens_unit = 'FOV'; CAM.data.dof.use_dof = True; CAM.data.clip_end = 600

# ---------------------------------------------------------------- cenários (montados uma vez, sob demanda)
CENAS = {}


def monta_cenario(nome):
    if nome in CENAS: return CENAS[nome]
    d = json.load(open(os.path.join(DIR, f'cenario_{nome}.json'), encoding='utf8'))
    col = bpy.data.collections.new('cen_' + nome); RAIZ.children.link(col)
    meshes = {}
    for gid, g in d['geos'].items():
        me = bpy.data.meshes.new(gid); vs = [tuple(g['p'][i:i + 3]) for i in range(0, len(g['p']), 3)]
        ix = g['i'] or list(range(len(vs)))
        me.from_pydata(vs, [], [tuple(ix[i:i + 3]) for i in range(0, len(ix), 3)])
        if g.get('uv'):
            uv = me.uv_layers.new();
            for li, l in enumerate(me.loops): uv.data[li].uv = (g['uv'][l.vertex_index * 2], g['uv'][l.vertex_index * 2 + 1])
        me.update(); meshes[gid] = me
    for i, o in enumerate(d['objs']):
        if o.get('aditivo'): continue
        ob = bpy.data.objects.new(o.get('nome') or o['tipo'], meshes[o['g']]); col.objects.link(ob)
        ob.matrix_world = C @ m4(o['m']); ob.data.materials.clear() if False else None
        if not ob.data.materials: ob.data.materials.append(mat_tipo(o))
        else: ob.material_slots[0].link = 'OBJECT'; ob.material_slots[0].material = mat_tipo(o)
        ob.visible_shadow = o.get('sombra', True)
        if o['tipo'] == 'emissor' and lum(o['cor']) > 0.12: ob.visible_shadow = False
    for k, p in enumerate(d['pontos']):
        nuvem_pontos(f'pts_{nome}_{k}', col, p['p'], p['tam'], p['cor'])
    # gente da multidão: placa virada para a câmera + lanterna (com luz nas mais perto do centro)
    var_mats = []
    for i, f in enumerate(d['variantes']):
        m, nt, b = novo_mat(f'var_{nome}_{i}'); tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(IMG, f), check_existing=True)
        nt.links.new(tx.outputs['Color'], b.inputs['Base Color']); nt.links.new(tx.outputs['Alpha'], b.inputs['Alpha'])
        nt.links.new(tx.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 0.3; b.inputs['Roughness'].default_value = 0.9
        m.surface_render_method = 'DITHERED'; var_mats.append(m)
    placa = bpy.data.meshes.new('placa_' + nome); placa.from_pydata([(-1.2 / 3.3, 0, 0), (1.2 / 3.3, 0, 0), (1.2 / 3.3, 0, 1), (-1.2 / 3.3, 0, 1)], [], [(0, 1, 2, 3)])
    uv = placa.uv_layers.new(); [setattr(uv.data[k], 'uv', c) for k, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)])]; placa.update()
    luzes_gente = 0
    for pe in d['pessoas']:
        pos = p3(pe['pos']); ob = bpy.data.objects.new('pessoa', placa); col.objects.link(ob); ob.location = pos; ob.scale = (pe['alt'], pe['alt'], pe['alt'])
        ob.material_slots and None
        if not ob.data.materials: ob.data.materials.append(var_mats[0])
        ob.material_slots[0].link = 'OBJECT'; ob.material_slots[0].material = var_mats[pe['v']]
        c = ob.constraints.new('TRACK_TO'); c.target = CAM; c.track_axis = 'TRACK_NEGATIVE_Y'; c.up_axis = 'UP_Z'
        ob['pessoa'] = True
        if pe.get('lant'):
            lp = p3(pe['lant']['pos']); lanterna(col, (lp.x, lp.y, lp.z - 0.2 * pe['lant']['escala']), pe['lant']['escala'], pe['lant']['forca'] * 0.8)
            if luzes_gente < 24 and abs(pe['pos'][0]) < 4 and pe['pos'][2] > -20:
                dl = bpy.data.lights.new('lg', 'POINT'); dl.energy = 12 * pe['lant']['forca']; dl.color = lin('#ffa94d')[:3]; dl.use_shadow = False
                ol = bpy.data.objects.new('lg', dl); col.objects.link(ol); ol.location = lp; luzes_gente += 1
    CENAS[nome] = (col, d); return CENAS[nome]


# ---------------------------------------------------------------- um quadro
DIN = bpy.data.collections.new('dinamico'); RAIZ.children.link(DIN)
IMGS = {}


def limpa_dinamico():
    for o in list(DIN.objects): bpy.data.objects.remove(o, do_unlink=True)
    # sem vazamento: malhas e nós criados por quadro (fumaça de luz, luzinhas subindo) e desenhos de bonecos antigos
    for me in [m for m in bpy.data.meshes if m.users == 0]: bpy.data.meshes.remove(me)
    for ng in [g for g in bpy.data.node_groups if g.users == 0]: bpy.data.node_groups.remove(ng)
    for mt in [m for m in bpy.data.materials if m.users == 0 and m.name.startswith(('fluxo', 'sobe'))]: bpy.data.materials.remove(mt)
    while len(IMGS) > 60:
        k = next(iter(IMGS)); m = IMGS.pop(k); img = m.node_tree.nodes['Image Texture'].image
        if m.users == 0: bpy.data.materials.remove(m)
        if img and img.users == 0: bpy.data.images.remove(img)


def boneco(b):
    me = bpy.data.meshes.get('placa_b') or None
    if me is None:
        me = bpy.data.meshes.new('placa_b'); me.from_pydata([(-0.5, 0, 0), (0.5, 0, 0), (0.5, 1, 0), (-0.5, 1, 0)], [], [(0, 1, 2, 3)])
        uv = me.uv_layers.new(); [setattr(uv.data[k], 'uv', c) for k, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)])]; me.update()
    mid = b['img']
    if mid not in IMGS:
        m, nt, bs = novo_mat('bon_' + mid); tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(IMG, mid + '.png'), check_existing=True)
        nt.links.new(tx.outputs['Color'], bs.inputs['Base Color']); nt.links.new(tx.outputs['Alpha'], bs.inputs['Alpha'])
        nt.links.new(tx.outputs['Color'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 0.35; bs.inputs['Roughness'].default_value = 0.9
        m.surface_render_method = 'DITHERED'; IMGS[mid] = m
    ob = bpy.data.objects.new('boneco', me); DIN.objects.link(ob)
    ob.matrix_world = C @ m4(b['m']) @ Matrix.Diagonal((b['larg'], b['alt'], 1, 1))
    if not ob.data.materials: ob.data.materials.append(IMGS[mid])
    ob.material_slots[0].link = 'OBJECT'; ob.material_slots[0].material = IMGS[mid]
    if b.get('lant'):
        M = C @ m4(b['lant']['m']); pos = M.to_translation(); esc = M.to_scale()[0]
        lanterna(DIN, (pos.x, pos.y, pos.z - 0.2 * esc), esc, b['lant']['forca'])


def aplica(q, cen):
    for n, (col, _) in CENAS.items(): col.hide_render = n != q['cenario']
    limpa_dinamico()
    d = cen[1]; L = d['luz']; ceu = d['ceu'] or {'topo': '#060a1c', 'horizonte': '#2a3466'}
    ceu = dict(ceu, topoDia='#4a80d8', horizonteDia='#ffb060')  # amanhecer saturado
    x = q.get('manha', 0)
    lerp = lambda a, b: tuple(a[i] + (b[i] - a[i]) * x for i in range(4))
    ramp.color_ramp.elements[0].color = lerp(lin(ceu['horizonte']), lin(ceu['horizonteDia'])); ramp.color_ramp.elements[1].color = lerp(lin(ceu['topo']), lin(ceu['topoDia']))
    bg.inputs['Strength'].default_value = 1.0 + 0.7 * x; mm.inputs[1].default_value = 0.7 * (1 - 0.65 * x); estrelas.inputs[1].default_value = 1 - x
    sd = Vector(p3(ceu.get('solDir', [0, 0.08, -1]))).normalized(); SOL.location = CAM.matrix_world.to_translation() * 0 + sd * 330 + Vector((0, 0, (x - 1) * 60)); SOL.hide_render = x < 0.05
    LUA.data.color = lerp(lin(L['lua']), lin('#ffb070'))[:3]; LUA.data.energy = 1.4 * L['forcaLua'] / 0.55 * (1 - x) + 4.0 * x
    dl = Vector(p3(L['dirLua'])).normalized(); LUA.rotation_euler = dl.to_track_quat('Z', 'Y').to_euler()
    PREENCHE.data.energy = 0.45 * L['forcaHemi'] + 1.2 * x; PREENCHE.data.color = lerp(lin(L['ceu']), lin('#ffd9a8'))[:3]
    nev.inputs[2].default_value = lerp(escurece(L['neblina'], 1.6), lin('#d89060'))
    W.mist_settings.start = 3; W.mist_settings.depth = max(20, 2.2 / max(L['densidade'], 0.005)); W.mist_settings.falloff = 'QUADRATIC'
    S.view_settings.exposure = math.log2(max(0.05, q['expo'])) + 0.35 + 0.9 * (1 - x)  # noite mais legível (revisor v6)
    tom.inputs[2].default_value = (q['tom'][0], q['tom'][1], q['tom'][2], 1); hsv.inputs['Saturation'].default_value = q['sat'] / 1.08 * (1 + 0.1 * x)
    borrao.size_x = int(q['cam'].get('borrao', 0) * 0.5 * ESC)
    # câmera
    CAM.matrix_world = C @ m4(q['cam']['m']); CAM.data.angle = rad(q['cam']['fov'])
    CAM.data.dof.focus_distance = max(0.2, q['cam']['foco']); CAM.data.dof.aperture_fstop = max(1.2, min(16, 2.6 / max(0.08, q['cam']['desfoque'])))
    # lanternas dos heróis = luz de verdade
    for i, o in enumerate(PONTOS):
        if i < len(q['luzes']): o.location = p3(q['luzes'][i]['p']); o.data.energy = 30 * q['luzes'][i]['i'] / max(0.3, d.get('forcaLanternas', 1)) * d.get('forcaLanternas', 1); o.hide_render = False
        else: o.hide_render = True
    for b in q['bonecos']: boneco(b)
    for k, f in enumerate(q.get('fluxos', [])): nuvem_pontos(f'fluxo{k}', DIN, f, 0.3, '#ffc45a', 4)
    if q.get('luzinhas'):
        for k, l in enumerate(q['luzinhas']): nuvem_pontos(f'sobe{k}', DIN, l['p'], l['tam'], '#ffb04a', 6)
        for o in cen[0].objects:
            if o.name.startswith('pts_'): o.hide_render = True
    else:
        for o in cen[0].objects:
            if o.name.startswith('pts_'): o.hide_render = False


# ---------------------------------------------------------------- render
arqs = sorted(glob.glob(os.path.join(DIR, 'quadros', 'q*.json')))
if '--quadros' in opt: alvo = {int(x) for x in opt['--quadros'].split(',')}; arqs = [a for a in arqs if int(os.path.basename(a)[1:6]) in alvo]
if '--de' in opt: arqs = [a for a in arqs if int(os.path.basename(a)[1:6]) >= int(opt['--de'])]
if '--ate' in opt: arqs = [a for a in arqs if int(os.path.basename(a)[1:6]) <= int(opt['--ate'])]
t0 = time.time()
for n, a in enumerate(arqs):
    q = json.load(open(a, encoding='utf8')); cen = monta_cenario(q['cenario'])
    saida = os.path.join(OUT, os.path.basename(a).replace('.json', '.png'))
    if os.path.exists(saida) and '--refaz' not in sys.argv: continue
    aplica(q, cen); S.render.filepath = saida; bpy.ops.render.render(write_still=True)
    if n % 30 == 0: print(f'cinema: quadro {n + 1}/{len(arqs)}  ({time.time() - t0:.0f} s)', flush=True)
print(f'CINEMA_PRONTO {len(arqs)} quadros em {time.time() - t0:.1f} s', flush=True)
