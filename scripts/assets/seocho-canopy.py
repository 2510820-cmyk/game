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

def image_texture(uri, size):
    source = Image.open(src / uri).convert('RGB')
    source.thumbnail((size,size),Image.Resampling.LANCZOS)
    data = io.BytesIO()
    source.save(data,format='JPEG',quality=88)
    image_index = len(out['images'])
    out['images'].append(dict(bufferView=add_view(data.getvalue()),mimeType='image/jpeg'))
    out['textures'].append(dict(source=image_index))
    return len(out['textures'])-1

# Keep the survey UVs at the trunk seam. The coarse branch rig and trunk use
# their own source scans; per-vertex colour alone erased all bark up close.
for material, (i,cell) in enumerate([(0,.12),(2,.027)]):
    p=primitives[i]
    pos=read(p['attributes']['POSITION'])
    normal=read(p['attributes']['NORMAL'])
    srcmat=gltf['materials'][p['material']]
    base=srcmat['pbrMetallicRoughness']['baseColorTexture']
    transform=base.get('extensions',{}).get('KHR_texture_transform',{})
    uv=read(p['attributes']['TEXCOORD_'+str(base.get('texCoord',0))])
    uv=uv*transform.get('scale',[1,1])+transform.get('offset',[0,0])
    def use(info):
        uri=gltf['images'][gltf['textures'][info['index']]['source']]['uri']
        return image_texture(uri,512 if i==0 else 1024)
    out['materials'].append(dict(doubleSided=True,normalTexture=dict(index=use(srcmat['normalTexture']),scale=.65),
        pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.87,baseColorTexture=dict(index=use(base)))))
    keys=np.round(pos/cell).astype(int)
    if i==2:
        keys=np.column_stack((keys,np.floor(uv*9).astype(int)))
    _,select,group=np.unique(keys,axis=0,return_index=True,return_inverse=True)
    tri=group[read(p['indices']).reshape(-1,3)]
    tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2])]
    count=np.bincount(group)
    def average(values):
        return np.column_stack([np.bincount(group,weights=c)/count for c in values.T])
    smooth=average(normal)
    smooth/=np.maximum(.00001,np.linalg.norm(smooth,axis=1))[:,None]
    primitive(average(pos),smooth,tri.flatten(),material,TEXCOORD_0=(average(uv),'VEC2'))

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
leaf_image = len(out["images"])-1
out["textures"].append({"source":leaf_image})
out['materials'].append(dict(doubleSided=True,alphaMode="MASK",alphaCutoff=.35,
    pbrMetallicRoughness=dict(baseColorTexture={"index":len(out["textures"])-1},metallicFactor=0,roughnessFactor=.93)))
primitive(verts,normals,indices,len(out["materials"])-1,TEXCOORD_0=(uvs,"VEC2"))
# One shadow/long-distance draw for the woody structure. The photo crown
# remains visible and casts its alpha silhouette at both distances.
near = out['meshes'][0]['primitives']
crown = near.pop()
out['meshes'].append(dict(primitives=[crown]))
out['nodes'][0]['name']='District bark'
out['nodes'].append(dict(mesh=1,name='District crown'))
proxy_pos=[]; proxy_n=[]; proxy_color=[]; proxy_tri=[]
for i,cell in [(0,.29),(2,.10)]:
    p=primitives[i]; pos=read(p['attributes']['POSITION']); n=read(p['attributes']['NORMAL'])
    _,sel,idx=np.unique(np.round(pos/cell),axis=0,return_index=True,return_inverse=True)
    faces=idx[read(p['indices']).reshape(-1,3)]
    faces=faces[(faces[:,0]!=faces[:,1])&(faces[:,1]!=faces[:,2])&(faces[:,2]!=faces[:,0])]
    proxy_tri.extend((faces+len(proxy_pos)).reshape(-1))
    proxy_pos.extend(pos[sel]); proxy_n.extend(n[sel]); proxy_color.extend((sample(p)[sel]/255)**2.2)
out['materials'].append(dict(pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.91)))
primitive(proxy_pos,proxy_n,proxy_tri,len(out['materials'])-1,COLOR_0=(proxy_color,'VEC3'))
out['meshes'].append(dict(primitives=[near.pop()]))
out['nodes'].append(dict(mesh=2,name='District timber LOD'))
out['scenes'][0]['nodes']=[0,1,2]
blob.extend(bytes(-len(blob)%4));out['buffers']=[{'byteLength':len(blob)}]
header=json.dumps(out,separators=(',',':')).encode();header+=b' '*(-len(header)%4)
dest=Path("public/assets/models/seocho-canopy.glb")
dest.write_bytes(struct.pack("<4sII",b"glTF",2,28+len(header)+len(blob))+struct.pack("<I4s",len(header),b"JSON")+header+struct.pack("<I4s",len(blob),b"BIN\0")+blob)
print(dest,dest.stat().st_size,sum(out['accessors'][p['indices']]['count']//3 for p in out['meshes'][0]['primitives']))
