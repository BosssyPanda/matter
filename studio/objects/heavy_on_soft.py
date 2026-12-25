import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, H = 1600, 1200
s = fresh(W, H, samples=96)
sky(hexc('#efe6dc'), 0.35)
# big soft window from the left, small warm kicker from the right
area((-7, -4.5, 5.5), (0, 0, 0.6), 6.5, 1800, (1.0, 0.92, 0.82))
area((6, -3, 2.0), (0, 0, 0.8), 3.0, 120, (1.0, 0.85, 0.75))
wall = tex_mat('Room', hexc('#d8cfc6'), 0.92, bump=0.15, bump_scale=200, color_var=0.15)
cove(60, 6.5, 3.5, 30, -40, wall)
# --- cushion: a superellipsoid pillow, then squashed under a cube
def sgn_pow(v, e): return np.sign(v) * np.abs(v) ** e
nu, nv = 520, 260
u = np.linspace(-np.pi, np.pi, nu, endpoint=False); v = np.linspace(-np.pi / 2, np.pi / 2, nv)
U, V = np.meshgrid(u, v)
e1, e2 = 0.85, 0.55
A, B, Cz = 1.9, 1.75, 0.98
X = A * sgn_pow(np.cos(V), e1) * sgn_pow(np.cos(U), e2); Y = B * sgn_pow(np.cos(V), e1) * sgn_pow(np.sin(U), e2); Z = Cz * sgn_pow(np.sin(V), e1) + Cz
c_half = 0.9   # cube half size
zb = 0.42       # cube bottom height
def sd(x, y): return np.maximum(np.abs(x) - c_half, np.abs(y) - c_half)
d = sd(X, Y)
top = V > 0.0
zt = Z.copy()
# profile of the top surface around the cube
dd = np.maximum(d, 0)
rim_h = zb + 0.78
base = Z
w = np.exp(-(dd / 1.05) ** 2)
target = rim_h * w + base * (1 - w)
bulge = 0.16 * np.exp(-((dd - 0.6) / 0.38) ** 2) + 0.02 * np.sin(np.arctan2(Y, X) * 13) * w
inside = np.clip(-d / 0.05, 0, 1)
zt = np.where(top, np.minimum(base, target + bulge) * (1 - inside) + zb * inside + 0 * base, Z)
zt = np.where(top, np.where(d < 0, zb, np.minimum(base + 0.0, np.maximum(target + bulge, 0.0)) ), Z)
# push the rubber outward a touch where it is squashed down (it bulges at the sides)
push = np.where(top, 0.16 * w, 0.0)
rad = np.sqrt(X ** 2 + Y ** 2) + 1e-6
X2 = X * (1 + push / rad); Y2 = Y * (1 + push / rad)
vs = np.stack([X2.ravel(), Y2.ravel(), zt.ravel()], 1).tolist()
fs = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu)]
me = bpy.data.meshes.new('Cushion'); me.from_pydata(vs, [], fs); me.update()
for p in me.polygons: p.use_smooth = True
cu = bpy.data.objects.new('Cushion', me); bpy.context.collection.objects.link(cu)
rub = tex_mat('Rubber', hexc('#FF6BA6'), 0.42, bump=0.35, bump_scale=700, rough_var=0.12, color_var=0.15, subsurface=0.25, sheen=0.4)
rub.node_tree.nodes['Principled BSDF'].inputs['Subsurface Radius'].default_value = (1.0, 0.25, 0.25)
me.materials.append(rub)
sd_ = cu.modifiers.new('Soft', 'SUBSURF'); sd_.levels = 0; sd_.render_levels = 1
# seam around the pillow: a faint ridge
# --- steel cube
steel = tex_mat('Steel', hexc('#c9ced1'), 0.3, 1.0, bump=0.1, bump_scale=90, rough_var=0.12, stretch=(1, 60, 1))
cube = rough_box((2 * c_half, 2 * c_half, 1.5), (0, 0, zb + 0.75), 0.03, steel, 'Cube', turn=6, tilt=(0.6, -0.9))
camera((3.9, -5.6, 3.5), (0.0, 0.0, 0.95), lens=55)
finish('heavy-on-soft', W, H, 5.6, 12, 'A solid steel cube pressing deep into a fat bubblegum pink rubber cushion that bulges up around it, in a pale warm grey room.', 'Heavy on soft', samples=120, focus=(0.48, 0.45))
