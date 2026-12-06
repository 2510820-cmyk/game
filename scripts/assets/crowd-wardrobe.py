"""Attach original rigid-weighted accessories in the source skeleton's bind pose."""
import json, struct, sys
from pathlib import Path
from math import sin, cos, pi
import numpy as np

def dress(path):
    raw=path.read_bytes();size=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+size]);blob=bytearray(raw[28+size:]);skin=doc['skins'][0]
    if any(n['name'].startswith('Wardrobe ') for n in doc['nodes']):return
    acc=doc['accessors'][skin['inverseBindMatrices']]
    offset=doc['bufferViews'][acc['bufferView']].get('byteOffset',0)+acc.get('byteOffset',0)
    anchors={}
    for i,node in enumerate(skin['joints']):
        inverse=np.frombuffer(blob,'<f4',16,offset+64*i).reshape(4,4).T
        anchors[doc['nodes'][node]['name']]=(i,np.linalg.inv(inverse)[:3,3].copy())
    del inverse
    parent=next(n for n in doc['nodes'] if any('skin' in doc['nodes'][c] and 'mesh' in doc['nodes'][c] for c in n.get('children',[])))
    mat=len(doc['materials'])
    doc['materials'].append(dict(name='Original street accessories',doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=.11,roughnessFactor=.67)))
    def array(data,typ,component,kind):
        a=np.array(data,dtype=typ);blob.extend(bytes(-len(blob)%4))
        view=dict(buffer=0,byteOffset=len(blob),byteLength=a.nbytes)
        doc['bufferViews'].append(view);blob.extend(a.tobytes())
        ac=dict(bufferView=len(doc['bufferViews'])-1,count=len(a),type=kind,componentType=component)
        if kind=='VEC3':ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        doc['accessors'].append(ac);return len(doc['accessors'])-1
    for kit in range(4):
        pos=[];normal=[];colors=[];joints=[];idx=[]
        def piece(bone,offset,dimensions,color,roundness=1):
            joint,anchor=anchors[bone]
            center=anchor+offset
            # Superellipsoids make soft luggage corners and curved helmet shells.
            for j in range(9):
                lat=pi*j/8-pi/2
                for k in range(17):
                    lon=k*pi/8
                    direction=np.array([cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon)])
                    p=np.sign(direction)*np.abs(direction)**roundness
                    n=np.sign(direction)*np.abs(direction)**(2-roundness)/dimensions
                    pos.append(center+p*dimensions);normal.append(n/max(.001,np.linalg.norm(n)))
                    colors.append(color);joints.append((joint,0,0,0))
                    if j and k:
                        a=len(pos)-1;idx.extend([a-18,a-17,a,a-18,a,a-1])
        dark=(.033,.041,.05);leather=(.15,.083,.046);fabric=(.07,.14,.16)
        if kit in (0,3):
            piece('spine_03',(0,.12,-.146),(.165,.20,.095),fabric if kit==0 else (.48,.22,.05),.43)
            for sign in [-1,1]:piece('spine_03',(sign*.133,.18,.077),(.027,.156,.039),dark,.6)
            piece('head',(0,.115,0),(.105,.085,.12),fabric if kit==0 else (.62,.57,.42))
            piece('head',(0,.108,.103),(.092,.011,.076),dark,.54)
            if kit==3:piece('spine_03',(0,.12,-.239),(.14,.014,.004),(.68,.65,.43),.45)
        if kit==1:
            piece('hand_r',(-.012,-.19,.02),(.05,.14,.18),leather,.33)
            piece('hand_r',(-.012,-.045,.02),(.016,.05,.082),dark,.52)
            for sign in [-1,1]:piece('head',(sign*.043,.05,.099),(.036,.02,.014),dark,.52)
        if kit==2:
            piece('head',(0,.134,-.016),(.099,.073,.117),(.24,.09,.075))
            piece('pelvis',(.185,.037,.025),(.072,.123,.155),leather,.44)
            for i in range(8):
                piece('spine_03',(-.15+i*.042,.269-i*.042,.127),(.025,.035,.018),leather,.6)
        attrs=dict(POSITION=array(pos,'<f4',5126,'VEC3'),NORMAL=array(normal,'<f4',5126,'VEC3'),COLOR_0=array(colors,'<f4',5126,'VEC3'),JOINTS_0=array(joints,'u1',5121,'VEC4'),WEIGHTS_0=array([(1,0,0,0)]*len(pos),'<f4',5126,'VEC4'))
        name='Wardrobe '+str(kit);mesh=len(doc['meshes'])
        doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=array(idx,'<u2',5123,'SCALAR'),material=mat)]))
        parent['children'].append(len(doc['nodes']));doc['nodes'].append(dict(name=name,mesh=mesh,skin=0))
    blob.extend(bytes(-len(blob)%4));doc['buffers'][0]['byteLength']=len(blob)
    header=json.dumps(doc,separators=(',',':')).encode();header+=b' '*(-len(header)%4)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(header)+len(blob))+struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(blob),b'BIN\0')+blob)

for arg in sys.argv[1:]:dress(Path(arg))
