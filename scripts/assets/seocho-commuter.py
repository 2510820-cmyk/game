"""Derive a distance rig from the game's licensed Innerscene character, retaining joint weights."""
import json,struct,io,sys
from pathlib import Path
import numpy as np
from PIL import Image
assets=Path("public/assets/models")
external = sys.argv[1:2] == ['--crowd']
raw=(Path(sys.argv[2]) if external else assets/"player-sam.glb").read_bytes()
length=struct.unpack_from("<I",raw,12)[0]; model=json.loads(raw[20:20+length]); binary=raw[28+length:]
old=model["bufferViews"]; acc=model["accessors"]; blob=bytearray();views=[];access=[]
types={5126:"<f4",5123:"<u2",5125:"<u4",5121:"u1"}
def data(a):
    item=acc[a];view=old[item['bufferView']]
    n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[item['type']]
    return np.frombuffer(binary,dtype=types[item['componentType']],count=item['count']*n,
       offset=view.get('byteOffset',0)+item.get('byteOffset',0)).reshape(-1,n)
def view(b):
    blob.extend(bytes(-len(blob)%4));views.append(dict(buffer=0,byteOffset=len(blob),byteLength=len(b)));blob.extend(b)
    return len(views)-1
def put(a,values):
    desc=acc[a].copy();values=np.asarray(values,dtype=types[desc['componentType']]).reshape(len(values),-1)
    desc.update(count=len(values),bufferView=view(values.tobytes()),byteOffset=0)
    if 'min' in desc:desc.update(min=values.min(axis=0).tolist(),max=values.max(axis=0).tolist())
    access.append(desc);return len(access)-1

player = '--player-mobile' in sys.argv
meshes=[];mapping={}
for i,m in enumerate(model['meshes']):
    if not player and not (m['name'] in ['base','short01','low-poly','ponytail01','Original held accessory'] or
            m['name'].startswith(('shoes','male_casual','male_elegant','female_casual'))):continue
    for p in m['primitives']:
        attr=p['attributes'];pos=data(attr['POSITION'])
        if player:
            # Keep seam sides and joint islands separate; preserve facial features near the eyes.
            cell = .006 if m['name'] == 'base' else .008
            uv = data(attr['TEXCOORD_0']) if 'TEXCOORD_0' in attr else np.zeros((len(pos), 2))
            weights = data(attr['WEIGHTS_0'])
            bones = data(attr['JOINTS_0'])
            bone = bones[np.arange(len(pos)),weights.argmax(axis=1)]
            keys = np.column_stack((np.round(pos/cell), np.floor(uv*32), bone))
        else:
            keys = np.round(pos/.017)
        _,take,group=np.unique(keys,axis=0,return_index=True,return_inverse=True)
        tri=group[data(p['indices']).reshape(-1,3)]
        tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,0]!=tri[:,2])&(tri[:,1]!=tri[:,2])]
        p['indices']=put(p['indices'],tri.flatten())
        p['attributes']={k:put(v,data(v)[take]) for k,v in attr.items()}
    mapping[i]=len(meshes);meshes.append(m)
for node in model['nodes']:
    if 'mesh' not in node:continue
    i=node.pop('mesh')
    if i in mapping:node['mesh']=mapping[i]
    else:node.pop('skin',None)
model['meshes']=meshes
for skin in model['skins']:
    a=skin['inverseBindMatrices'];skin['inverseBindMatrices']=put(a,data(a))
model['animations']=[a for a in model['animations'] if a['name'] in (['Idle_Standing','Walk_Brisk','Jog','Run'] if player else ['Idle_Standing','Walk_Brisk','Walk_Relaxed','Walk_Carry'])]
copies={}
for anim in model['animations']:
    for sampler in anim['samplers']:
        for k in ['input','output']:
            a=sampler[k]
            if a not in copies:copies[a]=put(a,data(a))
            sampler[k]=copies[a]
for image in model['images']:
    v=old[image['bufferView']];start=v.get('byteOffset',0)
    img=Image.open(io.BytesIO(binary[start:start+v['byteLength']]))
    img.thumbnail((1024,1024) if player else (256,256));buf=io.BytesIO();img.save(buf,format='PNG' if image['mimeType']=='image/png' else 'JPEG')
    image['bufferView']=view(buf.getvalue())
model.update(bufferViews=views,accessors=access,buffers=[dict(byteLength=len(blob))])
blob.extend(bytes(-len(blob)%4));header=json.dumps(model,separators=(',',':')).encode();header+=b' '*(-len(header)%4)
(assets/(sys.argv[3] if external else 'player-mobile.glb' if player else 'seocho-commuter.glb')).write_bytes(struct.pack('<4sII',b'glTF',2,28+len(blob)+len(header))+struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
