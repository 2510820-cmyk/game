"""Make a three-dimensional street-tree LOD from CC0 tree_small_02 (Rico Cilliers).
Pass the unpacked Poly Haven 1K glTF directory as argv[1]. Keep woody geometry in
3D. Bake the original leaves into 16 depth-separated, intersecting crown slices.
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

src = Path(sys.argv[1])
gltf = json.loads(next(src.glob("*.gltf")).read_text())
binary = next(src.glob("*.bin")).read_bytes()
primitives = gltf["meshes"][0]["primitives"]
out = dict(asset={"version":"2.0"}, scene=0, scenes=[{"nodes":[0]}],nodes=[{"mesh":0}],
           meshes=[{"primitives":[]}], materials=[],buffers=[],bufferViews=[],accessors=[],
           textures=[],images=[])
blob=bytearray()

def read(index):
    acc=gltf["accessors"][index]; view=gltf["bufferViews"][acc["bufferView"]]
    width={"VEC3":3,"VEC2":2,"SCALAR":1}[acc["type"]]
    dtype={5123:"<u2",5125:"<u4",5126:"<f4"}[acc["componentType"]]
    return np.frombuffer(binary,dtype,acc["count"]*width,view.get("byteOffset",0)+acc.get("byteOffset",0)).reshape(-1,width)

def add_view(data):
    blob.extend(bytes(-len(blob)%4))
    view={"buffer":0,"byteOffset":len(blob),"byteLength":len(data)}
    blob.extend(data); out["bufferViews"].append(view)
    return len(out["bufferViews"])-1

def accessor(data,kind):
    component=5125 if kind=="SCALAR" else 5126
    a=np.array(data,dtype="<u4" if component==5125 else "<f4")
    entry=dict(bufferView=add_view(a.tobytes()),componentType=component,type=kind,count=len(a))
    if kind=="VEC3":
        entry.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    out["accessors"].append(entry)
    return len(out["accessors"])-1

def primitive(pos,normal,idx,material,**attrib):
    attrs=dict(POSITION=accessor(pos,"VEC3"),NORMAL=accessor(normal,"VEC3"))
    for k,(a,t) in attrib.items():attrs[k]=accessor(a,t)
    out["meshes"][0]["primitives"].append(dict(attributes=attrs,indices=accessor(idx,"SCALAR"),material=material))

def sample(p):
    uv=read(p["attributes"]["TEXCOORD_0"])
    mat=gltf["materials"][p["material"]]["pbrMetallicRoughness"]["baseColorTexture"]
    tr=mat.get("extensions",{}).get("KHR_texture_transform",{})
    uv=read(p["attributes"].get("TEXCOORD_"+str(mat.get("texCoord",0)),p["attributes"]["TEXCOORD_0"]))
    uv=(uv*tr.get("scale",[1,1])+tr.get("offset",[0,0]))%1
    name=gltf["images"][gltf["textures"][mat["index"]]["source"]]["uri"]
    image=np.asarray(Image.open(src/name).convert("RGB"))
    return image[(uv[:,1]*image.shape[0]).astype(int),(uv[:,0]*image.shape[1]).astype(int)]

wood={"pbrMetallicRoughness":{"metallicFactor":0,"roughnessFactor":.88},"doubleSided":True}
out["materials"].append(wood)
for i,cell in [(0,.12),(2,.045)]:
    p=primitives[i]; pos=read(p["attributes"]["POSITION"]); normal=read(p["attributes"]["NORMAL"])
    _,select,group=np.unique(np.round(pos/cell).astype(int),axis=0,return_index=True,return_inverse=True)
    tri=group[read(p["indices"]).reshape(-1,3)]
    tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2])]
    color=(sample(p)[select]/255.)**2.2
    primitive(pos[select],normal[select],tri.flatten(),0,COLOR_0=(color,"VEC3"))

p=primitives[1]; pos=read(p["attributes"]["POSITION"])
colors=sample(p).astype(float)
# Soft ambient self-shadow inside the crown, independent of sun direction.
center=np.median(pos,axis=0)
radius=np.linalg.norm((pos-center)*[1,.7,.8],axis=1)
colors=np.uint8(np.clip(colors*(.70+.30*np.minimum(radius,1.7)/1.7)[:,None],0,255))
atlas=Image.new("RGBA",(1024,1024))
verts=[];normals=[];uvs=[];indices=[]
tile_number = 0
for depth, across, vertical, slices in [(0, 2, 1, 6), (2, 0, 1, 6), (1, 0, 2, 4)]:
    edges=np.linspace(pos[:,depth].min()-.001,pos[:,depth].max()+.001,slices+1)
    for j in range(slices):
        n = tile_number
        tile_number += 1
        active=np.flatnonzero((pos[:,depth]>=edges[j])&(pos[:,depth]<edges[j+1]))
        if len(active)<10:continue
        active=active[np.argsort(pos[active,depth])]
        u,y=pos[active,across],pos[active,vertical]
        left,right=u.min()-.01,u.max()+.01
        bottom,top=y.min()-.01,y.max()+.01
        x=np.int32(3+249*(u-left)/(right-left)); row=np.int32(3+249*(top-y)/(top-bottom))
        rgba=np.zeros((256,256,4),np.uint8)
        rgba[row,x,:3]=colors[active];rgba[row,x,3]=255
        # Projected leaf vertices cover a small area. Extend sampled colour
        # under transparent texels to prevent dark haloes in distant mip levels.
        distance, nearest = distance_transform_edt(rgba[:,:,3]==0,return_indices=True)
        rgba[:,:,:3] = rgba[nearest[0],nearest[1],:3]
        rgba[:,:,3] = (255*np.clip(2.05-distance,0,1)).astype(np.uint8)
        tile=Image.fromarray(rgba)
        cx,cy=n%4,n//4;atlas.paste(tile,(cx*256,cy*256))
        depth_pos=(edges[j]+edges[j+1])/2; start=len(verts)
        for a,b,s,t in [(left,bottom,.012,.987),(right,bottom,.987,.987),(right,top,.987,.012),(left,top,.012,.012)]:
            point=[0.,0.,0.];point[depth]=depth_pos;point[across]=a;point[vertical]=b;verts.append(point)
            normal=(np.array(point)-center)*[.45,.15,.45]+[0,.9,0]
            normals.append((normal/np.linalg.norm(normal)).tolist());uvs.append([(cx+s)/4,(cy+t)/4])
        indices.extend([start,start+1,start+2,start,start+2,start+3])
buffer=io.BytesIO();atlas.save(buffer,format='PNG',optimize=True)
out['images'].append(dict(bufferView=add_view(buffer.getvalue()),mimeType="image/png"))
out['textures'].append({"source":0})
out['materials'].append(dict(doubleSided=True,alphaMode="MASK",alphaCutoff=.35,
    pbrMetallicRoughness=dict(baseColorTexture={"index":0},metallicFactor=0,roughnessFactor=.93)))
primitive(verts,normals,indices,1,TEXCOORD_0=(uvs,"VEC2"))
blob.extend(bytes(-len(blob)%4));out['buffers']=[{'byteLength':len(blob)}]
header=json.dumps(out,separators=(',',':')).encode();header+=b' '*(-len(header)%4)
dest=Path("public/assets/models/seocho-canopy.glb")
dest.write_bytes(struct.pack("<4sII",b"glTF",2,28+len(header)+len(blob))+struct.pack("<I4s",len(header),b"JSON")+header+struct.pack("<I4s",len(blob),b"BIN\0")+blob)
print(dest,dest.stat().st_size,sum(out['accessors'][p['indices']]['count']//3 for p in out['meshes'][0]['primitives']))
