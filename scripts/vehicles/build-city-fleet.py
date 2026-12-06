"""Original traffic exteriors in metres. One primitive per vehicle, with a
material lookup strip for paint, glazing, rubber, alloy, lenses and body trim."""
from io import BytesIO
from math import cos, sin, tau
from pathlib import Path
import json
import struct
import numpy as np
from PIL import Image

DEST = Path(__file__).resolve().parents[2]/"public/assets/models"
# width, length, height, rear window base/roof and front roof/window base
STYLES = {
    "hatch": (1.64,3.65,1.50,(-.91,-.79,.16,.65),"#b14c38"),
    "crossover": (1.89,4.60,1.76,(-.92,-.77,.25,.66),"#426656"),
    "coupe": (1.93,4.52,1.26,(-.74,-.33,.15,.64),"#d1b35c"),
    "fastback": (1.91,4.88,1.46,(-.92,-.48,.21,.73),"#73909a"),
    "van": (1.97,5.18,1.94,(-.94,-.92,.44,.84),"#88848b"),
    "boxtruck": (1.93,5.16,2.62,(.30,.32,.83,.97),"#f0f2df"),
    "citybus": (2.45,9.60,3.09,(-.97,-.956,.90,.97),"#376ba0")
}
PAINT,GLASS,RUBBER,ALLOY,LAMP,TAIL,CREAM,AMBER,DARK = range(9)

class Exterior:
    def __init__(self):
        self.vertices=[];self.normals=[];self.uv=[];self.faces=[]
    def face(self,points,slot):
        p=np.array(points)
        n=np.cross(p[1]-p[0],p[2]-p[0])
        if np.linalg.norm(n)<1e-9:return
        first=len(self.vertices)
        self.vertices.extend(points);self.normals.extend([n/np.linalg.norm(n)]*len(p))
        self.uv.extend([((slot+.5)/9,.5)]*len(p))
        for i in range(2,len(p)):self.faces.extend([first,first+i-1,first+i])
    def loft(self,rings,slot):
        for front,back in zip(rings,rings[1:]):
            for i in range(len(front)):
                j=(i+1)%len(front)
                self.face([front[j],front[i],back[i],back[j]],slot)
        self.face(rings[0],slot);self.face(rings[-1][::-1],slot)
    def box(self,x,y,z,w,h,l,slot):
        self.loft([[(x-w/2,y-h/2,d),(x-w/2,y+h/2,d),(x+w/2,y+h/2,d),(x+w/2,y-h/2,d)] for d in [z-l/2,z+l/2]],slot)
    def wheel(self,x,y,z,r,side):
        def ring(axial,radius):
            return [(x+side*axial,y+radius*cos(i*tau/24),z+radius*sin(i*tau/24)) for i in range(24)]
        for a,b in zip([(-.15,r*.91),(-.11,r),(.055,r),(.084,r*.90)], [(-.11,r),(.055,r),(.084,r*.90),(.085,r*.63)]):
            first,last=ring(*a),ring(*b)
            for i in range(24):
                j=(i+1)%24
                quad=[first[i],first[j],last[j],last[i]]
                self.face(quad if side>0 else quad[::-1],RUBBER)
        self.face(ring(.086,r*.64)[::side],DARK)
        for i in range(9):
            a=i*tau/9
            points=[(x+side*.087,y+rr*r*cos(a+da),z+rr*r*sin(a+da)) for rr,da in ((.16,-.32),(.61,-.09),(.61,.07),(.16,.32))]
            self.face(points[::side],ALLOY)
        self.face(ring(.089,r*.19)[::side],ALLOY)
    def save(self,name,paint):
        colors=[paint,'#34454e','#232729','#bac1c1','#fff2d4','#b62f32','#d3d4c9','#ecad52','#41474b']
        properties=[(.28,.68),(.14,.36),(.92,0),(.28,.9),(.22,.17),(.23,.19),(.58,.15),(.3,.1),(.47,.46)]
        glb=dict(asset=dict(version='2.0',generator='Gangnam city fleet'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name=name)],bufferViews=[],accessors=[],images=[],textures=[])
        blob=bytearray()
        def view(data):
            blob.extend(bytes(-len(blob)%4));glb['bufferViews'].append(dict(buffer=0,byteOffset=len(blob),byteLength=len(data)));blob.extend(data)
            return len(glb['bufferViews'])-1
        def accessor(data,dtype,component,kind):
            a=np.asarray(data,dtype=dtype);acc=dict(bufferView=view(a.tobytes()),componentType=component,type=kind,count=len(a))
            if not glb['accessors']:acc.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
            glb['accessors'].append(acc);return len(glb['accessors'])-1
        attrs=dict(POSITION=accessor(self.vertices,'<f4',5126,'VEC3'),NORMAL=accessor(self.normals,'<f4',5126,'VEC3'),TEXCOORD_0=accessor(self.uv,'<f4',5126,'VEC2'))
        glb['meshes']=[dict(primitives=[dict(attributes=attrs,indices=accessor(self.faces,'<u2',5123,'SCALAR'),material=0)])]
        for palette in [colors,[(255,round(255*r),round(255*m)) for r,m in properties]]:
            image=Image.new('RGB',(9,1))
            for i,col in enumerate(palette):image.paste(col,(i,0,i+1,1))
            stream=BytesIO();image.save(stream,format='PNG')
            glb['textures'].append(dict(sampler=0,source=len(glb['images'])))
            glb['images'].append(dict(bufferView=view(stream.getvalue()),mimeType='image/png'))
        glb['samplers']=[dict(magFilter=9728,minFilter=9728,wrapS=33071,wrapT=33071)]
        glb['materials']=[dict(name='Traffic exterior finish',doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=1)))]
        blob.extend(bytes(-len(blob)%4));glb['buffers']=[dict(byteLength=len(blob))]
        header=json.dumps(glb,separators=(',',':')).encode();header+=b' '*(-len(header)%4)
        (DEST/f'traffic-{name}.glb').write_bytes(struct.pack('<4sII',b'glTF',2,28+len(header)+len(blob))+struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(blob),b'BIN\0')+blob)

def build(name,w,length,h,cabin,paint):
    m=Exterior();l=length/2
    bus=name=='citybus';truck=name=='boxtruck'
    belt=h*(.43 if bus or truck else .61)
    rings=[]
    for z,width,top in [(-1,.85,.89),(-.96,.96,.99),(-.83,1,1),(.38,1,1),(.83,.98,.94),(.99,.86,.80)]:
        b=w*.5*width;t=belt*top
        rings.append([(a*b,y,z*l) for a,y in [(-.85,.20),(-.98,.29),(-1,t*.83),(-.95,t),(-.78,t+.033),(.78,t+.033),(.95,t),(1,t*.83),(.98,.29),(.85,.20)]])
    m.loft(rings,PAINT)
    rear,roofRear,roofFront,front=cabin
    base=.465*w;cap=w*(.45 if bus or truck or name=='van' else .375)
    for side in [-1,1]:
        panel=[(side*base,belt,rear*l),(side*cap,h*.96,roofRear*l),(side*cap,h*.96,roofFront*l),(side*base,belt,front*l)]
        m.face(panel if side<0 else panel[::-1],GLASS)
        n=8 if bus else 1 if truck or name=='coupe' else 3 if name in ['crossover','van'] else 2
        for i in range(n+1):
            t=i/n
            zb=(rear+(front-rear)*t)*l;zt=(roofRear+(roofFront-roofRear)*t)*l
            m.face([(side*(base+.007),belt,zb-.035),(side*(cap+.007),h*.96,zt-.04),(side*(cap+.007),h*.96,zt+.04),(side*(base+.007),belt,zb+.035)],DARK)
        m.box(side*(w*.52),belt+.085,front*l-.20,.16,.10,.20,PAINT)
        m.box(side*(w*.505),.31,0,.035,.08,length*.70,DARK)
    for zb,zt in [(rear,roofRear),(front,roofFront)]:
        m.face([(-base,belt,zb*l),(-cap,h*.96,zt*l),(cap,h*.96,zt*l),(base,belt,zb*l)],GLASS)
    m.box(0,h*.977,(roofRear+roofFront)*l/2,cap*2,h*.045,(roofFront-roofRear)*l,CREAM if bus else PAINT)
    if truck:
        m.box(0,h*.54,-.34*l,w*.98,h*.86,length*.61,CREAM)
        for i in range(8):
            for side in [-1,1]:m.box(side*w*.491,h*.55,(-.88+i*.15)*l,.016,h*.76,.023,ALLOY)
    if bus:
        for side in [-1,1]:
            m.box(side*w*.494,belt*.79,0,.034,.16,length*.86,CREAM)
        for z in [.57*l,-.25*l]:
            for leaf in [-1,1]:
                m.box(-w*.49,h*.48,z+leaf*.21,.032,h*.70,.39,GLASS)
        m.box(0,h*.88,l*.972,w*.68,.24,.03,DARK)
        m.box(0,h*.889,l*.978,w*.32,.055,.03,AMBER)
    radius=.47 if bus else .34 if truck or name in ['crossover','van'] else .29
    for side in [-1,1]:
        for z in [-.63*l,.64*l]:m.wheel(side*w*.46,radius,z,radius,side)
        for z,slot in [(-.997*l,TAIL),(.986*l,LAMP)]:
            m.box(side*w*.314,belt*.70,z,w*.19,.10,.065,slot)
    for z in [-l,l*.992]:
        m.box(0,belt*.41,z,.40,.14,.03,CREAM)
    m.save(name,paint)
for name,spec in STYLES.items():build(name,*spec)
