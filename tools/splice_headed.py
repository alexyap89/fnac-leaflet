#!/usr/bin/env python3
"""v15 = v12 minus its headless patient__bust + ALL patient meshes from
model_86.glb (the 86cc115 model: attached head, face parts, hair).
Anatomy/instrument nodes keep living in v12 untouched (identical coords)."""
import json, struct

def read(path):
    d = open(path, "rb").read(); ln = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20+ln]); ch = 20+ln
    clen = struct.unpack("<I", d[ch:ch+4])[0]
    return j, bytearray(d[ch+8:ch+8+clen])

TAKE = ("patient__bust","hair__cap","eye__ball_l","eye__ball_r","iris__l","iris__r",
        "lip__upper","lip__lower","mouth__line","brow__l","brow__r")

j, bin12 = read("model/fnac_scene_v12.glb")
j8, bin8 = read("/tmp/model_86.glb")

j["nodes"] = [n for n in j["nodes"] if n.get("name") != "patient__bust"]

n_bv_before = len(j["bufferViews"])
mat_new = {}; acc_new = {}; bv_new = {}
for n8 in j8["nodes"]:
    if n8.get("name") not in TAKE: continue
    mesh = j8["meshes"][int(n8["mesh"])]
    for prim in mesh["primitives"]:
        items = list(prim["attributes"].items()) + [("indices", prim["indices"])]
        for k, ai in items:
            ai = int(ai)
            if ai not in acc_new:
                a = dict(j8["accessors"][ai]); bkey = a["bufferView"]
                if bkey not in bv_new:
                    b = dict(j8["bufferViews"][bkey]); b["buffer"] = 0
                    bv_new[bkey] = len(j["bufferViews"])
                    j["bufferViews"].append(b)
                a["bufferView"] = bv_new[bkey]
                j["accessors"].append(a)
                acc_new[ai] = len(j["accessors"]) - 1
        mi = int(prim.get("material", 0))
        if mi not in mat_new:
            mat_new[mi] = len(j["materials"]); j["materials"].append(j8["materials"][mi])

off = (len(bin12) + 3) // 4 * 4
pad = b'\x00' * (off - len(bin12))
for bv in j["bufferViews"][n_bv_before:]:
    bv["byteOffset"] += off
bin_new = bytearray(bytes(bin12) + pad + bytes(bin8))
assert len(bin_new) == off + len(bin8)

for n8 in j8["nodes"]:
    nm = n8.get("name")
    if nm not in TAKE: continue
    mesh = j8["meshes"][int(n8["mesh"])]
    prims = []
    for prim in mesh["primitives"]:
        p = {"attributes": {k: acc_new[int(v)] for k, v in prim["attributes"].items()},
             "indices": acc_new[int(prim["indices"])]}
        if "material" in prim: p["material"] = mat_new[int(prim["material"])]
        prims.append(p)
    nm_new = len(j["meshes"])
    j["meshes"].append({"name": nm, "primitives": prims})
    node = {"mesh": nm_new, "name": nm}
    for k in ("translation","rotation","scale","matrix"):
        if k in n8: node[k] = n8[k]
    j["nodes"].append(node)

j["scenes"][0]["nodes"] = list(range(len(j["nodes"])))
j["buffers"] = [{"byteLength": len(bin_new)}]

# overflow audit
CS={'5126':4,'5125':4,'5123':2,'5121':1}; NC={'VEC3':3,'VEC2':2,'SCALAR':1}
for i,a in enumerate(j["accessors"]):
    bv=j["bufferViews"][a["bufferView"]]
    end=bv["byteOffset"]+a.get("byteOffset",0)+a["count"]*CS[str(a["componentType"])]*NC[a["type"]]
    assert end <= len(bin_new), f"overflow acc {i}: {end} > {len(bin_new)}"

jb = json.dumps(j).encode(); jb += b' ' * ((-len(jb)) % 4)
out = b'glTF' + struct.pack('<II', 2, 12+8+len(jb)+8+len(bin_new))
out += struct.pack('<I', len(jb)) + b'JSON' + jb
out += struct.pack('<I', len(bin_new)) + b'BIN\x02' + bytes(bin_new)
open("model/fnac_scene_v15.glb", "wb").write(out)
print("v15:", len(out), "bytes,", len(j["nodes"]), "nodes,", len(j["meshes"]), "meshes")
