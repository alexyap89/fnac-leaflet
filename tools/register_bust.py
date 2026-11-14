#!/usr/bin/env python3
"""Register TRELLIS geometry-only bust into the FNAC lying frame (bust_model slot).
Targets from fnac_scene_v12 headless clay bust: neck opening top x=1.520,
opening half-width ~0.095, face front z=+0.182, head midline y=0.
The photoreal neck telescopes INTO the clay neck column; chest slab cropped."""
import trimesh, numpy as np

m = trimesh.load("/Users/agents/AI-OS/tools/ComfyUI/output/patient/bust_geo_00001_.glb", process=False)
if isinstance(m, trimesh.Scene):
    m = trimesh.util.concatenate(list(m.geometry.values()))
V = np.asarray(m.vertices, dtype=np.float64)
assert np.isfinite(V).all()
print("raw:", V.shape, "z[%.3f,%.3f] y[%.3f,%.3f]" % (V[:,2].min(), V[:,2].max(), V[:,1].min(), V[:,1].max()))

# TRELLIS upright frame: y up (crown at +0.5), +z face front, x lateral.
lo, hi = V[:,1].min(), V[:,1].max()
def bandw(yy, h=0.01):
    sel = np.abs(V[:,1]-yy) < h
    if sel.sum() < 5: return 0.0, None
    b = V[sel]
    return b[:,0].max()-b[:,0].min(), b
ys = np.linspace(hi, lo, 200)          # top -> bottom
ws = [bandw(y)[0] for y in ys]
maxw = max(ws)
cut_y = None; neck_min = 9e9; neck_y = hi
for y, w in zip(ys, ws):
    if 0.01 < w < neck_min: neck_min, neck_y = w, y
    if w > 0.80*maxw and y < hi - 0.05: cut_y = y; break
print("cut_y=%.3f neck_min=%.3f @y=%.3f maxw=%.3f" % (cut_y, neck_min, neck_y, maxw))

# rotate upright -> lying: ey->ex, ez->ez, ex->-ey (right-handed)
R = np.array([[0,1,0],[-1,0,0],[0,0,1]], dtype=float)
V2 = V @ R.T
crown_x = V2[:,0].max(); neck_x = -cut_y
CROWN, NECK_X = 1.706, 1.38
s = (CROWN - NECK_X)/(crown_x - neck_x)
V2 *= s
V2[:,0] += CROWN - V2[:,0].max()

def col_mask(v): return (v[:,0] > NECK_X-0.05) & (v[:,0] < CROWN)
for _ in range(2):                      # recentre then squeeze, twice to settle
    c = V2[col_mask(V2)]
    V2[:,1] -= (c[:,1].min()+c[:,1].max())/2
    V2[:,2] -= (c[:,2].min()+c[:,2].max())/2
    V2[:,2] += 0.182 - V2[:,2].max()    # face front -> +0.182
    c = V2[col_mask(V2)]
    for axis in (1,2):
        w2 = c[:,axis].max()-c[:,axis].min()
        if w2 > 0.176:
            f = 0.176/w2
            mid = (c[:,axis].max()+c[:,axis].min())/2
            V2[:,axis] = mid + (V2[:,axis]-mid)*f
            print("squeezed axis %d by %.3f" % (axis, f))

F = np.asarray(m.faces)
keepV = V2[:,0] > 1.30                  # keep from inside the clay neck up
vidx = np.full(len(V2), -1); vidx[keepV] = np.arange(keepV.sum())
keepF = keepV[F[:,0]] & keepV[F[:,1]] & keepV[F[:,2]]
out = trimesh.Trimesh(vertices=V2[keepV], faces=vidx[keepF], process=False)
out.export("model/fnac_bust_photo.glb")
V3 = V2[keepV]
print("placed x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f] -> %d verts %d faces"
      % (V3[:,0].min(), V3[:,0].max(), V3[:,1].min(), V3[:,1].max(),
         V3[:,2].min(), V3[:,2].max(), len(out.vertices), len(out.faces)))
