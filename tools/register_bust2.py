#!/usr/bin/env python3
"""Register TRELLIS geometry-only bust into the FNAC lying frame (bust_model slot).
Targets from fnac_scene_v12 headless clay bust: neck opening top x=1.520,
opening half-width ~0.095, face front z=+0.182, head midline y=0.
Photoreal neck telescopes into the clay neck column; background slab removed."""
import trimesh, numpy as np

m = trimesh.load("/Users/agents/AI-OS/tools/ComfyUI/output/patient/bust_geo_00001_.glb", process=False)
if isinstance(m, trimesh.Scene):
    m = trimesh.util.concatenate(list(m.geometry.values()))
V = np.asarray(m.vertices, dtype=np.float64)
F = np.asarray(m.faces)
keepV = V[:,2] > -0.3055                       # drop the background plane
vidx = np.full(len(V), -1); vidx[keepV] = np.arange(keepV.sum())
keepF = keepV[F[:,0]] & keepV[F[:,1]] & keepV[F[:,2]]
V = V[keepV]; F = vidx[F[keepF]]
print("body verts:", len(V), "y[%.3f,%.3f] z[%.3f,%.3f]" % (V[:,1].min(), V[:,1].max(), V[:,2].min(), V[:,2].max()))

crown_y = V[:,1].max(); cut_y = V[:,1].min()
crown_y_in = V[:,1].max(); cut_y = V[:,1].min()
# The app expects the OLD bust frame: head axis = local +y, face front = +z,
# thyroid bump band at y~1.28-1.40 (bumpBust in app_app adds +45mm there).
# So NO rotation — scale and translate only.
CROWN, CUT = 1.706, 1.38
s = (CROWN - CUT)/(crown_y_in - cut_y)
V2 = V*s
V2[:,1] += CROWN - V2[:,1].max()
V2[:,0] -= (V2[:,0].min()+V2[:,0].max())/2      # midline -> x=0
V2[:,2] += 0.137 - V2[:,2].max()                # face front -> +0.137 (bumpBust adds the rest)
print("scale %.3f" % s)

def col(v): return v[(v[:,1] > CUT-0.02) & (v[:,1] < CROWN)]
c = col(V2)
V2[:,0] -= (c[:,0].min()+c[:,0].max())/2

# ---- neck flare ------------------------------------------------------------
# The TRELLIS neck (~60 mm half-width) is thinner than the authored clay neck
# (~95 mm), so the clay poked straight through the skin. Widen the photoreal
# neck below the jaw (smoothly ramping, axis-preserving) so it wraps OUTSIDE
# the clay stub everywhere they overlap — one continuous skin, no surgery.
def sstep(a,b,x):
    t=np.clip((x-a)/(b-a),0.0,1.0); return t*t*(3-2*t)
AX_X, AX_Z = 0.003, 0.045
FL = 1.0 + 0.62*sstep(1.52, 1.38, V2[:,1])   # 1.0 at jaw, 1.62 at the cut
V2[:,0] = AX_X + (V2[:,0]-AX_X)*FL
V2[:,2] = AX_Z + (V2[:,2]-AX_Z)*FL
# keep only the neck column above the clay hole (faces fully inside)
kV = V2[:,1] > 1.36
vidx = np.full(len(V2), -1); vidx[kV] = np.arange(kV.sum())
kF = kV[F[:,0]] & kV[F[:,1]] & kV[F[:,2]]
out = trimesh.Trimesh(vertices=V2[kV], faces=vidx[F[kF]], process=False)
import trimesh.repair
trimesh.repair.fix_normals(out, multibody=True)
_ = out.vertex_normals          # force-cache so the glTF writer emits NORMAL
out.export("model/fnac_bust_photo.glb", include_normals=True)
V3 = V2[kV]
print("placed x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f] -> %d verts %d faces"
      % (V3[:,0].min(), V3[:,0].max(), V3[:,1].min(), V3[:,1].max(),
         V3[:,2].min(), V3[:,2].max(), len(out.vertices), len(out.faces)))
