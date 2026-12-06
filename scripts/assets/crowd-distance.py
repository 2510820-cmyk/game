"""Bake a single, joint-weighted distance mesh from the real textured commuter.
Run after crowd-wardrobe.py. Near appearances and motion clips stay in the GLB."""
from pathlib import Path
from io import BytesIO
import json, struct, sys
import numpy as np
from PIL import Image

def bake(path):
    raw=path.read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    d=json.loads(raw[20:20+size])
    if any(n.get('name')=='District distance rig' for n in d['nodes']):return
    original=raw[28+size:];blob=bytearray(original)
    def data(index):
        a=d['accessors'][index];v=d['bufferViews'][a['bufferView']]
        k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        return np.frombuffer(original,{5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],count=a['count']*k,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
    def add(a,kind,dtype,component):
        a=np.array(a,dtype=dtype);blob.extend(bytes(-len(blob)%4))
        d['bufferViews'].append(dict(buffer=0,byteOffset=len(blob),byteLength=a.nbytes))
        blob.extend(a.tobytes())
        desc=dict(bufferView=len(d['bufferViews'])-1,count=len(a),componentType=component,type=kind)
        if kind=='VEC3':desc.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        d['accessors'].append(desc)
        return len(d['accessors'])-1
    points=[];normals=[];tints=[];joints=[];weights=[];triangles=[];count=0
    for mesh in d['meshes']:
        if mesh['name'].startswith('Wardrobe ') or mesh['name']=='Original held accessory':continue
        for prim in mesh['primitives']:
            at=prim['attributes']
            p=data(at['POSITION']);n=data(at['NORMAL']);j=data(at['JOINTS_0']);w=data(at['WEIGHTS_0'])
            dominant=j[np.arange(len(j)),np.argmax(w,axis=1)]
            keys=np.column_stack((np.round(p/.037),dominant))
            _,take,groups=np.unique(keys,axis=0,return_index=True,return_inverse=True)
            tri=groups[data(prim['indices']).reshape(-1,3)]
            tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2])]
            if not len(tri):continue
            used,flat=np.unique(tri,return_inverse=True);take=take[used]
            pbr=d['materials'][prim['material']]['pbrMetallicRoughness']
            color=np.ones((len(take),3))*pbr.get('baseColorFactor',[1,1,1,1])[:3]
            if 'baseColorTexture' in pbr:
                source=d['textures'][pbr['baseColorTexture']['index']]['source']
                v=d['bufferViews'][d['images'][source]['bufferView']]
                offset=v.get('byteOffset',0)
                image=np.asarray(Image.open(BytesIO(original[offset:offset+v['byteLength']])).convert('RGB'))
                uv=data(at['TEXCOORD_0'])[take]%1
                sampled=image[(uv[:,1]*image.shape[0]).astype(int),(uv[:,0]*image.shape[1]).astype(int)]/255.
                color*=np.where(sampled<.04045,sampled/12.92,((sampled+.055)/1.055)**2.4)
            points.extend(p[take]);normals.extend(n[take]);joints.extend(j[take]);weights.extend(w[take]);tints.extend(color)
            triangles.extend(flat+count);count+=len(take)
    attrs=dict(POSITION=add(points,'VEC3','<f4',5126),NORMAL=add(normals,'VEC3','<f4',5126),COLOR_0=add(tints,'VEC3','<f4',5126),JOINTS_0=add(joints,'VEC4','u1',5121),WEIGHTS_0=add(weights,'VEC4','<f4',5126))
    mat=len(d['materials']);d['materials'].append(dict(name='Baked street clothing',doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.82)))
    name='District distance rig';mi=len(d['meshes'])
    d['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=add(triangles,'SCALAR','<u2',5123),material=mat)]))
    parent=next(n for n in d['nodes'] if any('skin' in d['nodes'][c] and 'mesh' in d['nodes'][c] for c in n.get('children',[])))
    parent['children'].append(len(d['nodes']));d['nodes'].append(dict(name=name,mesh=mi,skin=0))
    blob.extend(bytes(-len(blob)%4));d['buffers'][0]['byteLength']=len(blob)
    header=json.dumps(d,separators=(',',':')).encode();header+=b' '*(-len(header)%4)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(header)+len(blob))+struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
    print(path.name,count,len(triangles)//3)
for arg in sys.argv[1:]:bake(Path(arg))
