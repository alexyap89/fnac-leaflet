#!/usr/bin/env python3
"""v12 -> v12b: trim patient__bust_mesh faces above local y=1.42 (world y=-0.05)
so the clay neck stub stops poking through the photoreal neck shell. Index
buffer is trimmed by remapping kept-vertex indices; other meshes untouched."""
import struct, json, numpy as np, os, sys
SRC="/Users/agents/My Drive/20_Projects/Radiology/01-Active/FNAC Webapp/model/fnac_scene_v12.glb"
OUT="/Users/agents/My Drive/20_Projects/Radiology/01-Active/FNAC Webapp/model/fnac_scene_v12b.glb"
CUT=1.395
raw=open(SRC,"rb").read()
assert raw[:4]==b"glTF"
jn=struct.unpack("<I",raw[12:16])[0]
g=json.loads(raw[20:20+jn])
off=12+8+jn
while off < len(raw):
    ln=struct.unpack("<I",raw[off:off+4])[0]; typ=raw[off+4:off+8]
    if typ==b"BIN\x00": binbuf=raw[off+8:off+8+ln]; break
    off+=8+ln
def acc(aid):
    a=g["accessors"][aid]; bv=g["bufferViews"][a["bufferView"]]
    d=binbuf[bv.get("byteOffset",0):bv.get("byteOffset",0)+bv["byteLength"]]
    ncmp={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4}[a["type"]]
    dt={"5121":np.uint8,"5123":np.uint16,"5125":np.uint32,"5126":np.float32}[str(a["componentType"])]
    return np.frombuffer(d,dt).reshape(a["count"],ncmp).copy()
# find the mesh + prim
mid=[i for i,m in enumerate(g["meshes"]) if any(p.get("attributes",{}).get("POSITION") is not None for p in m["primitives"]) and "bust" in m.get("name","").lower()]
print("bust meshes:", [(i,g['meshes'][i].get('name')) for i in mid], "| nodes:", [(i,n.get('name'),n.get('mesh')) for i,n in enumerate(g["nodes"]) if n.get("mesh") in mid])
mi=mid[0]; prim=g["meshes"][mi]["primitives"][0]
P=acc(prim["attributes"]["POSITION"]); I=acc(prim["indices"]) if "indices" in prim else None
print("P",P.shape,"I",None if I is None else I.shape)
keepV=P[:,1] < CUT
if I is not None:
    tri=I.reshape(-1,3)
    keepF=keepV[tri].all(1)
    tri2=tri[keepF]
    remap=np.full(len(P),0,np.int64)
    remap[keepV]=np.arange(keepV.sum())
    I2=remap[tri2].ravel()
else:
    keepF=keepV.reshape(-1,3).all(1)
newP=P[keepV]
# append new buffers to BIN (4-align)
def pad(b): return b + b"\x00"*((4-len(b)%4)%4)
base=len(binbuf)
pbytes=pad(newP.astype("<f4").tobytes())
ibytes=pad(I2.astype("<u4").tobytes()) if I is not None else b""
binbuf=binbuf+pbytes+ibytes
bvP={"buffer":0,"byteOffset":base,"byteLength":len(newP)*12}
bvI={"buffer":0,"byteOffset":base+len(pbytes),"byteLength":len(I2)*4} if I is not None else None
accP={"bufferView":len(g["bufferViews"]),"componentType":5126,"count":len(newP),"type":"VEC3",
      "min":newP.min(0).tolist(),"max":newP.max(0).tolist()}
g["bufferViews"].append(bvP)
g["accessors"].append(accP)
prim["attributes"]["POSITION"]=len(g["accessors"])-1
if bvI is not None:
    accI={"bufferView":len(g["bufferViews"]),"componentType":5125,"count":len(I2),"type":"SCALAR"}
    g["bufferViews"].append(bvI); g["accessors"].append(accI)
    prim["indices"]=len(g["accessors"])-1
g["buffers"][0]["byteLength"]=len(binbuf)
jbytes=json.dumps(g,separators=(",",":")).encode()
jbytes+=b" "*(4-len(jbytes)%4 if len(jbytes)%4 else 0)
hdr=struct.pack("<4sII",b"glTF",2,12+8+len(jbytes)+8+len(binbuf))
jch=struct.pack("<II",len(jbytes),0x4E4F534A)+jbytes
bch=struct.pack("<II",len(binbuf),0x004E4942)+binbuf
open(OUT,"wb").write(hdr+jch+bch)
print("kept V %d/%d F %d | wrote %s %d bytes"%(keepV.sum(),len(P),len(tri2) if I is not None else keepF.sum(),OUT,os.path.getsize(OUT)))
