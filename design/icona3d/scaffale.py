# Icona di MyLibrary in 3D (gennaio 2027). Uso: python scaffale.py <variante> <file.png> [lato] [campioni]
# Serve Blender come modulo (pip install bpy, Python 3.13). Non fa parte dell'app.
import bpy, bmesh, sys, math
from mathutils import Vector
VAR, OUT = sys.argv[1], sys.argv[2]
LATO = int(sys.argv[3]) if len(sys.argv) > 3 else 512
CAMP = int(sys.argv[4]) if len(sys.argv) > 4 else 48
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def lin(h):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
def mat(nome, h, ruv=.55, **k):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = ruv
    b.inputs['Specular IOR Level'].default_value = k.get('luc', .5)
    return m
P, P2, CR, CR2 = mat('petrolio', '#1F4544', .9, luc=.08), mat('petrolio2', '#28555A', .8, luc=.12), mat('crema', '#F4EAD8', .5), mat('crema2', '#DCCBAE', .5)
CO, PAG = mat('corallo', '#F06A5C', .45), mat('pagine', '#FFF8EA', .9)

def oggetto(nome, bm, m, smusso=.02, seg=4, liscio=True):
    me = bpy.data.meshes.new(nome); bm.to_mesh(me); bm.free(); me.materials.append(m)
    o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o)
    if liscio:
        for p in me.polygons: p.use_smooth = True
    if smusso:
        b = o.modifiers.new('b', 'BEVEL'); b.width = smusso; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40); b.harden_normals = True
    return o
def estrudi(nome, punti, z0, z1, m, smusso=.02):
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, z0)) for x, y in punti])
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return oggetto(nome, bm, m, smusso)
def scatola(nome, x0, x1, y0, y1, z0, z1, m, smusso=.03):
    return estrudi(nome, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, m, smusso)

def libro(x, w, h, m, z=0, d=1.5, y=0, fasce=P, incl=0):
    """Libro vero: dorso arrotondato, copertina sottile, blocco di pagine piu basso. x = centro."""
    t, n, b = .055, 20, w * .30
    arco = lambda r, q: [(r * math.sin(a), q - b * (r / (w / 2)) * math.cos(a)) for a in [(-math.pi / 2) + math.pi * i / n for i in range(n + 1)]]
    est, inn = arco(w / 2, b), arco(w / 2 - t, b + .01)
    c = estrudi('cop', est + [(w / 2, d), (w / 2 - t, d)] + list(reversed(inn)) + [(-w / 2 + t, d), (-w / 2, d)], 0, h, m, .012)
    p = estrudi('pag', [(-w / 2 + t, b), (w / 2 - t, b), (w / 2 - t, d - .06), (-w / 2 + t, d - .06)], .04, h - .07, PAG, .005)
    pz = [c, p]
    if fasce:
        for zz, hh in ((h - .30, .07), (h - .40, .025)):
            e2 = [(px * 1.012, py - .008) for px, py in est]
            pz.append(estrudi('fascia', e2 + [(w / 2 - .02, b + .02), (-w / 2 + .02, b + .02)], zz, zz + hh, fasce, 0))
    e = bpy.data.objects.new('libro', None); sc.collection.objects.link(e)
    for o in pz: o.parent = e
    e.location = (x, y, z); e.rotation_euler = (0, math.radians(incl), 0)
    return e
def nastro(x, w, y, z0, z1, tacca=.18, sp=.035, curva=None):
    """Segnalibro con la coda a V. curva(z) = quanto sporge in avanti."""
    bm = bmesh.new(); n = 26; f = []
    for i in range(n + 1):
        k = i / n; riga = []
        for j in range(7):
            u = j / 6 * 2 - 1; fondo = z0 + tacca * (1 - abs(u)); z = z1 + (fondo - z1) * k
            riga.append(bm.verts.new((x + u * w / 2, y - (curva(z) if curva else 0), z)))
        f.append(riga)
    for i in range(n):
        for j in range(6): bm.faces.new((f[i][j], f[i][j + 1], f[i + 1][j + 1], f[i + 1][j]))
    o = oggetto('nastro', bm, CO, 0); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = sp; return o

def luce(pos, mira, forza, lato, col=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = forza; l.size = lato; l.color = col
    o = bpy.data.objects.new('l', l); o.location = pos; o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
def camera(pos, mira, mm):
    c = bpy.data.cameras.new('c'); c.lens = mm; o = bpy.data.objects.new('c', c); o.location = pos
    o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); sc.camera = o
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
AMB = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs

def M(z=0, d=1.5, y=0, W=.70, G=.05, H=(3.35, 2.6, 1.75, 2.6, 3.35)):
    X = -(W * 5 + G * 4) / 2 + W / 2
    for i, h in enumerate(H): libro(X + i * (W + G), W, h, CR2 if i % 2 else CR, z, d, y)

def lingua(x, w, y0, y1, z, giu, tacca=.2):
    """Segnalibro che esce da sotto il libro, arriva al bordo dell'asse e pende."""
    r = .07; perc = [(y0, z)] + [(y1, z)] + [(y1 - r * math.sin(a), z - r + r * math.cos(a)) for a in [math.pi / 2 * i / 6 for i in range(1, 7)]]
    zi = z - r; perc += [(y1 - r - .05 * math.sin(math.pi * i / 14), zi + (giu - zi) * i / 14) for i in range(1, 15)]
    bm = bmesh.new(); f = []
    for i, (y, zz) in enumerate(perc):
        riga = []
        for j in range(7):
            u = j / 6 * 2 - 1; k = max(0, (i - 7) / (len(perc) - 8))
            riga.append(bm.verts.new((x + u * w / 2, y, zz + tacca * (1 - abs(u)) * k)))
        f.append(riga)
    for a, b in zip(f, f[1:]):
        for j in range(6): bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    o = oggetto('lingua', bm, CO, 0); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .035; m.offset = 0
def scena(forza, lato, riemp, amb):
    AMB['Color'].default_value = (1, .97, .92, 1); AMB['Strength'].default_value = amb
    luce((-5, -8, 9), (0, 0, 1.5), forza, lato, (1, .95, .88)); luce((7, -8, 3), (0, 0, 2), riemp, 6)

if VAR == 'nicchia':      # la casella di una libreria riempie tutta l'icona
    L, D, T = 2.12, 1.9, 4.0
    scatola('fondo', -3, 3, D, D + .2, -1, 5, P, 0)
    scatola('base', -6, 6, -.45, D, -4, 0, P2, .07); scatola('alto', -6, 6, -.45, D, T, 8, P2, .07)
    for s_ in (-1, 1): scatola('lato', min(s_ * L, s_ * 6), max(s_ * L, s_ * 6), -.44, D, .001, T - .001, P2, .0)
    M(H=(3.2, 2.5, 1.7, 2.5, 3.2)); lingua(0, .44, .1, -.44, .03, -.62)
    camera((0, -15.5, 5.0), (0, .1, 1.62), 106); scena(1000, 3, 260, .7)
if VAR == 'mensola':      # una mensola sospesa, vista di tre quarti
    scatola('muro', -14, 14, 1.95, 2.2, -14, 14, P, 0); scatola('asse', -2.2, 2.2, -.45, 1.95, -.36, 0, CR2, .07)
    M(d=1.55, y=.05, H=(3.1, 2.45, 1.7, 2.45, 3.1)); lingua(0, .46, .1, -.44, .03, -1.15)
    camera((6.2, -19, 7.6), (.03, .55, 1.02), 128); scena(1080, 2.6, 220, .6)
if VAR == 'mobile':       # una libreria a due ripiani
    scatola('muro', -16, 16, 2.0, 2.2, -16, 16, P, 0)
    L, T = 1.95, .22
    for s_ in (-1, 1): scatola('fianco', s_ * L - (T if s_ > 0 else 0), s_ * L + (0 if s_ > 0 else T), -.03, 1.98, -T, 4.72, CR2, .05)
    for z in (-T, 2.25 - T / 2, 4.5): scatola('ripiano', -L + T - .01, L - T + .01, 0, 1.9, z, z + T, CR2, .04)
    scatola('schiena', -L + T - .01, L - T + .01, 1.8, 1.9, 0, 4.5, P2, 0)
    def fila(z, lib):
        x = -L + T + .05
        for w_, h, m in lib: libro(x + w_ / 2, w_, h, m, z, 1.45, .14); x += w_ + .05
    fila(2.25 + T / 2, ((.68, 1.9, CR), (.6, 1.6, CO), (.68, 1.8, CR2))); libro(1.18, .62, 1.72, CR, 2.25 + T / 2 + .0, 1.45, .14, incl=-13)
    fila(0, ((.62, 1.6, CR2), (.7, 1.95, CR), (.62, 1.7, CR2), (.7, 1.9, CR), (.58, 1.5, CO)))
    camera((6.0, -20, 7.4), (.06, .8, 2.2), 122); scena(1150, 2.6, 250, .6)

# ---- Versione realistica: materiali veri (tela, carta, ciliegio, raso) e luce radente calda ----
def nodi(nome, ruv, **k):
    m = mat(nome, '#FFFFFF', ruv, **k); t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    return m, t, b, t.nodes.new('ShaderNodeTexCoord').outputs['Object']
def rumore(t, co, scala, det=6, ruv=.6, dist=0):
    mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scala; t.links.new(co, mp.inputs['Vector'])
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = ruv; n.inputs['Distortion'].default_value = dist
    t.links.new(mp.outputs['Vector'], n.inputs['Vector']); return n.outputs[0]
def rampa(t, v, passi):
    r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(passi): e.new(.5)
    for x, (pos, h) in zip(e, passi): x.position = pos; x.color = lin(h)
    t.links.new(v, r.inputs[0]); return r.outputs[0]
def rilievo(t, b, v, forza, dist=.01, prima=None):
    n = t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = forza; n.inputs['Distance'].default_value = dist; t.links.new(v, n.inputs['Height'])
    if prima: t.links.new(prima, n.inputs['Normal'])
    t.links.new(n.outputs[0], b.inputs['Normal']); return n.outputs[0]
def tela(nome, scuro, chiaro):
    m, t, b, co = nodi(nome, .78, luc=.25)
    t.links.new(rampa(t, rumore(t, co, (2.2, 2.2, 1.4), 9, .68), ((.32, scuro), (.62, chiaro))), b.inputs['Base Color'])
    a = rilievo(t, b, rumore(t, co, (9, 9, 60), 2), .12 if PICCOLA else .5, .016); rilievo(t, b, rumore(t, co, (60, 60, 9), 2), .12 if PICCOLA else .5, .016, a)
    return m
TITOLI = ('I PROMESSI SPOSI', 'PINOCCHIO', 'ODISSEA', 'DECAMERON', 'DIVINA COMMEDIA')   # classici di pubblico dominio
def titolo(testo, w, h, m):
    """Titolo stampato sul dorso, dal basso in alto, incurvato come il dorso. Carattere: Fraunces (variabile FONT)."""
    import os
    c = bpy.data.curves.new('t', 'FONT'); c.body = testo; c.font = bpy.data.fonts.load(os.environ['FONT']); c.size = 1; c.align_x = c.align_y = 'CENTER'; c.space_character = 1.06; c.resolution_u = 6
    o = bpy.data.objects.new('t', c); sc.collection.objects.link(o); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    spazio = h - .46 - .30; xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]
    k = min(spazio / (max(xs) - min(xs)), w * .44 / (max(ys) - min(ys))); cy = (max(ys) + min(ys)) / 2; cx = (max(xs) + min(xs)) / 2
    for v in me.vertices:
        x, z = -(v.co.y - cy) * k, (v.co.x - cx) * k + (h - .46) / 2
        v.co = (x, w * .30 * (1 - math.sqrt(1 - (2 * x / w) ** 2)) - .007, z)
    me.materials.append(m); o = bpy.data.objects.new('titolo', me); sc.collection.objects.link(o); return o
# ---- Testo finto: sembra un titolo ma non dice niente ----
def quad(u0, u1, v0, v1, n=6):
    return [[(u0, v0 + (v1 - v0) * i / n), (u1, v0 + (v1 - v0) * i / n), (u1, v0 + (v1 - v0) * (i + 1) / n), (u0, v0 + (v1 - v0) * (i + 1) / n)] for i in range(n)]
def arco(cu, cv, ru, rv, a0, a1, su, sv, n=16):
    """Anello con spessore su (ai lati) e sv (sopra e sotto), come le curve di un carattere con le grazie."""
    q = lambda a, k: (cu + (ru - su * k) * math.cos(a), cv + (rv - sv * k) * math.sin(a)); A = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    return [[q(a, 0), q(b, 0), q(b, 1), q(a, 1)] for a, b in zip(A, A[1:])]
def lettera(tipo, u):
    """Lettere inventate, alte 1: aste, grazie e curve combinate in modi che nessun alfabeto usa. Torna (forme, larghezza)."""
    F, T, G = .17, .07, .09                      # asta spessa, tratto sottile, grazia
    asta = lambda x, a=0, b=1: quad(u + x, u + x + F, a, b) + (quad(u + x - G, u + x + F + G, 0, T, 1) if a == 0 else []) + (quad(u + x - G, u + x + F + G, 1 - T, 1, 1) if b == 1 else [])
    if tipo == 0: return asta(.09) + arco(u + .30, .68, .34, .32, -90, 90, F, T) + quad(u + .2, u + .62, 0, T, 1), .74          # asta, pancia alta, piede
    if tipo == 1: return arco(u + .38, .5, .38, .5, 40, 320, F, T) + quad(u + .34, u + .74, .46, .46 + T, 1), .80                 # curva aperta con trattino
    if tipo == 2: return asta(.09) + asta(.55, 0, .62) + quad(u + .2, u + .6, .58, .58 + T, 1), .84                              # due aste, una bassa
    if tipo == 3: return asta(.30) + quad(u + .02, u + .74, 1 - T, 1, 1) + quad(u + .02, u + .02 + T, .80, 1, 1) + quad(u + .67, u + .74, .80, 1, 1), .78   # asta con cappello
    if tipo == 4: return arco(u + .34, .30, .34, .30, 0, 360, F, T, 24) + asta(.51, .3, 1), .80                                  # occhiello e asta
    return arco(u + .32, .72, .30, .28, 0, 200, F, T) + arco(u + .32, .28, .30, .28, 180, 380, F, T) + quad(u + .06, u + .6, .47, .47 + T, 1), .68
FINTI = ((2, 0, 5, 3, 9, 4, 1, 2, 3, 0, 5), (1, 3, 0, 2, 4, 5, 3), (4, 2, 0, 1, 3), (0, 1, 5, 2, 3, 4, 2), (3, 4, 0, 9, 1, 5, 2, 0, 4, 3, 1))   # 9 = spazio
TRATTI = ((.12, .34, .20, .34), (.58, .42), (.62, .38), (.30, .44, .26), (.42, .20, .38))   # lunghezza delle parole
def stampa(forme, w, h, m, alt):
    """Forme piane (u lungo il dorso, v altezza) portate sul dorso curvo, dal basso in alto, centrate."""
    us = [p[0] for f in forme for p in f]; L, c0 = max(us) - min(us), (max(us) + min(us)) / 2; spazio = h - .46 - .30; k = min(spazio / L, w * alt)
    bm = bmesh.new()
    for f in forme:
        vs = []
        for a, b in f:
            x, z = -(b - .5) * k, (a - c0) * k + (h - .46) / 2
            vs.append(bm.verts.new((x, w * .30 * (1 - math.sqrt(1 - (2 * x / w) ** 2)) - .007, z)))
        bm.faces.new(vs)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return oggetto('stampa', bm, m, 0, liscio=False)
def finto(i, w, h, m):
    forme, u = [], 0
    for t in FINTI[i]:
        if t == 9: u += .45; continue
        f, l = lettera(t, u); forme += f; u += l + .14
    return stampa(forme, w, h, m, .36)
def tratti(i, w, h, m):
    """Solo trattini arrotondati: una riga spessa per il titolo, a parole."""
    forme, u, L, n = [], 0, (h - .76) / (w * .13), 10
    for p in TRATTI[i]:
        l = p * (L - .8 * (len(TRATTI[i]) - 1)); g = lambda v: .5 - math.sqrt(max(0, .25 - (v - .5) ** 2))
        for j in range(n):
            a, b = j / n, (j + 1) / n; forme.append([(u + g(a), a), (u + l - g(a), a), (u + l - g(b), b), (u + g(b), b)])
        u += l + .8
    return stampa(forme, w, h, m, .13)
PAROLE = (2.6, 1.5, 3.4, 1.2, 2.2, 3.0, 1.6, 2.8, 1.3, 3.2, 2.0, 1.4, 2.7, 1.8)   # lunghezze in altezze di riga
def trattini(i, w, h, m, righe):
    """Trattini piccoli e fitti, come parole viste da lontano. righe = ((posizione, altezza, quota di dorso), ...)."""
    forme, n, tot = [], 8, h - .46 - .30
    for r_, (v0, alt, quota) in enumerate(righe):
        a_, gap, lim = w * alt, w * alt * .75, tot * quota; par, u = [], 0
        for k in range(99):
            l = PAROLE[(k + i * 3 + r_ * 5) % len(PAROLE)] * a_
            if u + l > lim: break
            par.append((u, l)); u += l + gap
        sc_ = lim / (u - gap)                                   # allarga un poco per riempire giusto
        for x, l in par:
            x, l = x * sc_, l * sc_; g = lambda v: a_ * (.5 - math.sqrt(max(0, .25 - (v - .5) ** 2)))
            for j in range(n):
                a, b = j / n, (j + 1) / n; y = lambda v: v0 * w + (v - .5) * a_
                forme.append([(x + g(a), y(a)), (x + l - g(a), y(a)), (x + l - g(b), y(b)), (x + g(b), y(b))])
    bm = bmesh.new()
    for f in forme:
        bm.faces.new([bm.verts.new((-b, w * .30 * (1 - math.sqrt(1 - (2 * b / w) ** 2)) - .007, a + .15)) for a, b in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return oggetto('trattini', bm, m, 0, liscio=False)
PICCOLA, MARGINE = 'piccola' in VAR, 'margine' in VAR
def reale(libri, ritocco=False, larga=False):
    global PAG, CO
    muro, t, b, co = nodi('muro', .85, luc=.2)
    t.links.new(rampa(t, rumore(t, co, (.5, .5, .5), 6), ((.3, '#1E3438'), (.7, '#284549'))), b.inputs['Base Color']); rilievo(t, b, rumore(t, co, (7, 7, 7), 10, .7), .22, .05)
    legno, t, b, co = nodi('ciliegio', .38, luc=.5)
    v = rumore(t, co, (.55, 5.5, 9), 9, .62, .7)
    t.links.new(rampa(t, v, ((.28, '#6F301D'), (.48, '#9C4A30'), (.74, '#C67650'))), b.inputs['Base Color']); rilievo(t, b, rumore(t, co, (1.2, 45, 45), 4), .18, .01)
    if ritocco: t.links.new(rampa(t, v, ((.28, '#47190F'), (.48, '#6B2D1C'), (.74, '#96503A'))), b.inputs['Base Color'])   # ciliegio scuro: stacca dal segnalibro
    b.inputs['Coat Weight'].default_value = .25; b.inputs['Coat Roughness'].default_value = .25
    PAG, t, b, co = nodi('carta', .95, luc=.1)
    fogli = rumore(t, co, (46, .7, .7), 3, .8)
    t.links.new(rampa(t, fogli, ((.36, '#BFA27A'), (.52, '#F1E2C6'), (.7, '#FFF7E6'))), b.inputs['Base Color']); rilievo(t, b, fogli, .6, .02)
    CO, t, b, co = nodi('raso', .36, luc=.5); b.inputs['Base Color'].default_value = lin('#EE5547' if ritocco else '#EC5A4A')
    rilievo(t, b, rumore(t, co, (1.5, 60, 60), 2), .12, .01)
    scatola('muro', -14, 14, 1.75, 2.0, -14, 14, muro, 0); scatola('asse', -9 if larga else -2.25, 9 if larga else 2.25, -.42, 1.75, -.40 if ritocco else -.34, 0, legno, .045)
    tele = {'crema': tela('crema', '#DCCDB2', '#F8EFDF'), 'sabbia': tela('sabbia', '#BFA47C', '#DDC9A6'), 'petrolio': tela('petr', '#2A4E53', '#3E696E'), 'corallo': tela('cor', *(('#D24C3E', '#F26A5A') if ritocco else ('#C9473B', '#F0705F'))), 'salvia': tela('salvia', '#57807F', '#7B9F9C')}
    scure, chiare = mat('foglia scura', '#24403F', .7 if ritocco else .4), mat('foglia chiara', '#F0DDB4', .35)
    x = -sum(w for w, *_ in libri) / 2 - .012 * (len(libri) - 1)
    for i, (w, h, c, y, giro) in enumerate(libri):
        e = libro(x + w / 2, w, h, tele[c], 0, 1.5, y, None); e.rotation_euler = (0, 0, math.radians(giro))
        f = scure if c in ('crema', 'sabbia') else chiare; bb = w * .30
        for zz, hh in (((h - .46, .13),) if ritocco else ((h - .32, .06), (h - .42, .022), (.30, .06), (.24, .022))):   # impressioni sul dorso
            pt = [(w / 2 * 1.006 * math.sin(a), bb - bb * (1.006 if ritocco else 1.02) * math.cos(a)) for a in [-1.5 + 3.0 * i / 24 for i in range(25)]]
            o = estrudi('fascia', pt + [(w / 2 - .03, bb + .02), (-w / 2 + .03, bb + .02)], zz, zz + hh, f, 0); o.parent = e
        if 'titoli' in VAR: titolo(TITOLI[i], w, h, f).parent = e
        if 'finto' in VAR: finto(i, w, h, f).parent = e
        if 'riga' in VAR: trattini(i, w, h, f, ((0, .10, 1),)).parent = e
        if 'doppia' in VAR: trattini(i, w, h, f, ((.11, .10, 1), (-.12, .065, .62))).parent = e
        if 'tratti' in VAR: tratti(i, w, h, f).parent = e
        # capitello: il cordoncino corallo in testa al dorso, come nei libri rilegati
        n = 12; pt = [((w / 2 - .06) * math.sin(a), bb - (bb - .05) * math.cos(a)) for a in [-1.3 + 2.6 * i / n for i in range(n + 1)]]
        o = estrudi('capitello', pt, h - .09, h - .045, CO, 0); o.parent = e
        x += w + .024
    lingua(.02, .50 if ritocco else .42, .12, -.41, .025, -1.25 if ritocco else -1.18)
    if ritocco: return finale(larga)
    camera((6.2, -19, 6.9), (.0, .5, 1.0), 131)
    AMB['Color'].default_value = (1, .93, .84, 1); AMB['Strength'].default_value = .34
    luce((-6.5, -7.5, 8.0), (0, .3, 1.2), 1020, 1.5, (1, .86, .68))   # finestra calda, ombre nette
    luce((6.5, -4, 4), (.6, .5, 1.4), 150, 2.5, (.80, .93, 1))         # schiarita fredda sul lato in ombra
    luce((1, -10, -1), (0, 0, .6), 130, 5, (1, .85, .72))              # rimbalzo
    l = bpy.data.lights.new('alone', 'POINT'); l.energy = 80; l.color = (1, .80, .55); l.shadow_soft_size = .5   # alone sul muro, dietro i libri
    o = bpy.data.objects.new('alone', l); o.location = (.15, .75, 3.35); sc.collection.objects.link(o)
    sc.view_settings.view_transform = 'Filmic'; sc.view_settings.look = 'High Contrast'; sc.view_settings.exposure = .62
def finale(larga):
    # punto di vista piu basso e dorsi dritti (obiettivo decentrato): la M si legge
    camera((3.3, -19, .98) if larga else (4.6, -19, .98), (.05 if larga else .0, .5, .93 if larga else .96), 127 if larga else 128)
    c = sc.camera; c.data.lens *= .765 if MARGINE else 1; c.location.z += 4.3; c.data.shift_y = -4.3 / 19.9 * c.data.lens / 36 + (.0 if larga else .0)
    AMB['Color'].default_value = (1, .93, .84, 1); AMB['Strength'].default_value = .30
    luce((-6.5, -7.5, 7.5), (0, .3, 1.2), 1080, 1.5, (1, .86, .68)); luce((6.5, -4, 4), (.6, .5, 1.4), 130, 2.5, (.80, .93, 1)); luce((1, -10, -1), (0, 0, .6), 120, 5, (1, .85, .72))
    l = bpy.data.lights.new('alone', 'POINT'); l.energy = 42; l.color = (1, .80, .55); l.shadow_soft_size = .5
    o = bpy.data.objects.new('alone', l); o.location = (.0, .85, 2.75); sc.collection.objects.link(o)
    sc.view_settings.view_transform = 'Filmic'; sc.view_settings.look = 'High Contrast'; sc.view_settings.exposure = .62
NUOVI = ((.80, 3.1, 'crema', .05, .6), (.72, 2.4, 'salvia', .0, -1), (.70, 1.62, 'corallo', .06, .8), (.72, 2.4, 'sabbia', .03, -.5), (.80, 3.1, 'crema', .0, .9))
if VAR.startswith('reale-b3'): reale(NUOVI, ritocco=True)
if VAR == 'reale-b4': reale(NUOVI, ritocco=True, larga=True)
if VAR == 'reale':
    reale(((.74, 3.1, 'crema', .05, .6), (.68, 2.45, 'sabbia', .0, -1), (.66, 1.68, 'crema', .06, .8), (.70, 2.42, 'sabbia', .03, -.5), (.76, 3.06, 'crema', .0, .9)))
if VAR == 'reale-colori':
    reale(((.74, 3.1, 'crema', .05, .6), (.68, 2.45, 'petrolio', .0, -1), (.66, 1.68, 'corallo', .06, .8), (.70, 2.42, 'sabbia', .03, -.5), (.76, 3.06, 'crema', .0, .9)))

sc.render.engine = 'CYCLES'; sc.cycles.samples = CAMP; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'
sc.render.resolution_x = sc.render.resolution_y = LATO; 
if not VAR.startswith('reale'): sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'; sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
