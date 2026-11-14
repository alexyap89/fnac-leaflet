#!/usr/bin/env python3
"""Splice v12 scene + the headed decimated bust (v14) -> v15.
Drops v12's headless patient__bust, appends v14's mesh/accessors, keeps all
other nodes/materials untouched."""
import json, struct

def read(path):
    d = open(path, "rb").read(); ln = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20+ln]); ch = 20+ln          # JSON chunk data ends at 20+ln; BIN header starts there
    clen = struct.unpack("<I", d[ch:ch+4])[0]
    return j, bytearray(d[ch+8:ch+8+clen])

j, bin12 = read("model/fnac_scene_v12.glb")
j2, bin14 = read("model/fnac_scene_v14.glb")

j["nodes"] = [n for n in j["nodes"] if n.get("name") != "patient__bust"]
off = (len(bin12) + 3) // 4 * 4
padbytes = b'\x00' * (off - len(bin12))
if off + 1080048 + 1080000 > off + len(bin14):
    # ensure v14 bin is placed 4-aligned and buffer covers everything
    pass
bin_new = bytearray(bytes(bin12) + padbytes + bytes(bin14))
assert len(bin_new) == off + len(bin14), (len(bin_new), off, len(bin14))

for a, bv in zip(j2["accessors"], j2["bufferViews"]):
    j["bufferViews"].append({**bv, "buffer": 0, "byteOffset": bv["byteOffset"] + off})
    j["accessors"].append({**a, "bufferView": len(j["bufferViews"]) - 1})
L = len(j["accessors"])
matoff = len(j["materials"]); j["materials"].append(j2["materials"][0])
nm = len(j["meshes"])
j["meshes"].append({"name": "patient_bust_headed", "primitives": [
    {"attributes": {"POSITION": L-3, "NORMAL": L-2}, "indices": L-1, "material": matoff}]})
j["nodes"].append({"mesh": nm, "name": "patient__bust"})
j["scenes"][0]["nodes"] = list(range(len(j["nodes"])))
j["buffers"] = [{"byteLength": len(bin_new)}]

jb = json.dumps(j).encode(); jb += b' ' * ((-len(jb)) % 4)
out = b'glTF' + struct.pack('<II', 2, 12+8+len(jb)+8+len(bin_new))
out += struct.pack('<I', len(jb)) + b'JSON' + jb
out += struct.pack('<I', len(bin_new)) + b'BIN\x02' + bytes(bin_new)
open("model/fnac_scene_v15.glb", "wb").write(out)
print("v15:", len(out), "bytes,", len(j["nodes"]), "nodes")
