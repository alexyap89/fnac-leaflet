#!/usr/bin/env python3
"""Repack a decimated patient bust into the leaflet's compact GLB.
Keeps the authored coordinate frame (world-space y 1.25..1.71) so all
anatomy/anchor maths stays valid. POSITION + NORMAL + u32 indices only;
the app overrides the material with SKIN_MAT for the skin role."""
import json, struct, sys
import numpy as np

SRC, DST = sys.argv[1], sys.argv[2]
z = np.load(SRC)
V = z['V'].astype(np.float32); N = z['N'].astype(np.float32); F = z['Fm'].astype(np.uint32).reshape(-1)
assert np.isfinite(V).all() and np.isfinite(N).all()

def pad(b):  # 4-byte align
    return b + b'\x00' * ((-len(b)) % 4)

pos = pad(V.tobytes()); nrm = pad(N.tobytes()); idx = pad(F.tobytes())
binchunk = pos + nrm + idx
accs = [
 {"bufferView":0,"componentType":5126,"count":len(V),"max":V.max(0).tolist(),"min":V.min(0).tolist(),"type":"VEC3"},
 {"bufferView":1,"componentType":5126,"count":len(V),"type":"VEC3"},
 {"bufferView":2,"componentType":5125,"count":len(F),"type":"SCALAR"},
]
bvs = [
 {"buffer":0,"byteOffset":0,"byteLength":len(pos),"target":34962},
 {"buffer":0,"byteOffset":len(pos),"byteLength":len(nrm),"target":34962},
 {"buffer":0,"byteOffset":len(pos)+len(nrm),"byteLength":len(idx),"target":34963},
]
jsonobj = {
 "asset":{"version":"2.0","generator":"morpheus-repack"},
 "scene":0,"scenes":[{"nodes":[0]}],
 "nodes":[{"mesh":0,"name":"patient__bust"}],
 "materials":[{"doubleSided":True,"name":"skin",
   "pbrMetallicRoughness":{"baseColorFactor":[0.87,0.74,0.64,1.0],"metallicFactor":0.0,"roughnessFactor":0.62}}],
 "meshes":[{"name":"patient_bust","primitives":[{"attributes":{"POSITION":0,"NORMAL":1},"indices":2,"material":0}]}],
 "accessors":accs,"bufferViews":bvs,"buffers":[{"byteLength":len(binchunk)}],
}
jb = json.dumps(jsonobj).encode()
jb += b' ' * ((-len(jb)) % 4)
out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(jb) + 8 + len(binchunk))
out += struct.pack('<I', len(jb)) + b'JSON' + jb
out += struct.pack('<I', len(binchunk)) + b'BIN\x02' + binchunk
open(DST, 'wb').write(out)
print("wrote", DST, len(out), "bytes", len(V), "verts", len(F)//3, "tris")
