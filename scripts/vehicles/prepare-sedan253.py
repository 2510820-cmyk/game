"""blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/vehicles/prepare-sedan253.py -- SOURCE.blend ES_wheel.png high|mobile"""
import hashlib
import math
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

src, atlas, tier = sys.argv[sys.argv.index('--') + 1:]
assert tier in ('mobile', 'high')
for path, digest in [(src, '41f65049d1429f86d834863aea06a44e05e613beefbcb0c1ed1986c784750be7'),
                     (atlas, '80c06553936ea94390509affbdcdb954cabbd11d5a6d2f142c6ac904634e4a77')]:
    assert hashlib.sha256(Path(path).read_bytes()).hexdigest() == digest
root = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=src,load_ui=False,use_scripts=False)
collections=[bpy.data.collections[name] for name in ('Collection 1','Collection 11','Collection 18')]
wheel_source=bpy.data.objects['Circle.018']
for c in list(bpy.context.scene.collection.children):
    bpy.context.scene.collection.children.unlink(c)
palette = {}
def material(name, color, roughness, metal=0, alpha=1):
    if name in palette:
        return palette[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    for key,val in [('Base Color', (*color,1)), ('Metallic',metal), ('Roughness',roughness), ('Alpha',alpha)]:
        bs.inputs[key].default_value = val
    if alpha < 1: m.surface_render_method = 'BLENDED'
    palette[name] = m
    return m

paint = material('Touring enamel', (.075,.18,.26), .29,.66)
bs = paint.node_tree.nodes.get('Principled BSDF')
bs.inputs['Coat Weight'].default_value = 1
bs.inputs['Coat Roughness'].default_value = .13
glass = material('Clear laminated glazing',(.43,.62,.66),.13,.18,.12)
trim = material('Window seals',(.018,.021,.024),.65)
seat = material('Graphite upholstery',(.065,.074,.078),.84)
alloy = material('Brushed alloy',(.45,.48,.49),.27,.85)
ruby = material('Ruby optics',(.52,.012,.008),.2,.30)
amber = material('Amber optics',(.85,.22,.015),.19,.33)
markings = material('Instrument markings', (.76,.83,.78), .64)
ink = markings.node_tree.nodes.get('Principled BSDF')
ink.inputs['Emission Color'].default_value = (.68,.78,.73,1)
ink.inputs['Emission Strength'].default_value = .5
def remap(name, part):
    if name == 'Zegary':
        return markings if part == 'Cube.019' else trim
    if name == 'Szyba_bump' and part.startswith('Circle.'):
        return amber
    if name.startswith('Lakier'): return paint
    if name=='Szyba_Final': return glass
    if name.startswith('Wnetrze'): return seat
    if name in ['Szyba_bump','lampa_tyl']: return ruby
    if name in ['Kierunkowskaz','Chrom_yellow']: return amber
    if name in ['Lustro','Aluminium','Metal_Stal','Swiatlo_chrom','Klosz_chrom','relf3','Zarowka']: return alloy
    return trim

scene=bpy.context.scene
align = Matrix(((0,-1,0,0),(1.06,0,0,.154),(0,0,1,1.435),(0,0,0,1)))
parts=[]
for collection in collections:
    for obj in list(collection.objects):
        if obj.type!='MESH' or not len(obj.data.vertices): continue
        # The original steering wheel is replaced by the animated column.
        if obj.name in ('wnetrze3.003','Circle.047'): continue
        scene.collection.objects.link(obj)
        obj.hide_viewport=False
        obj.hide_set(False)
        for mod in list(obj.modifiers):
            if mod.type not in ('SUBSURF','MIRROR','EDGE_SPLIT'):
                obj.modifiers.remove(mod)
            elif mod.type=='SUBSURF':
                mod.levels = 2 if obj.name=='Plane.000' and tier=='high' else 1 if tier=='high' or obj.name=='Plane.000' else 0
        # Simplify each manufactured part in isolation, after mirroring and smoothing.
        # Small lenses, mirror inserts, gauge faces and independent wheels keep their topology.
        if tier == 'mobile' and len(obj.data.polygons) >= 500:
            materials = {remap(slot.material.name, obj.name) for slot in obj.material_slots if slot.material}
            if not materials.intersection({amber, ruby, markings, glass}):
                reduction = obj.modifiers.new('Tablet body LOD', 'DECIMATE')
                reduction.ratio = .46 if paint in materials else .36
        graph=bpy.context.evaluated_depsgraph_get()
        mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(graph),depsgraph=graph)
        mlist=[remap(m.name,obj.name) if m else trim for m in mesh.materials]
        indices=[face.material_index for face in mesh.polygons]
        mesh.materials.clear()
        for m in mlist or [trim]: mesh.materials.append(m)
        for face,index in zip(mesh.polygons,indices): face.material_index=index
        mesh.transform(align)
        for f in mesh.polygons: f.use_smooth=True
        result=bpy.data.objects.new('Touring '+obj.name,mesh)
        scene.collection.objects.link(result)
        parts.append(result)
        scene.collection.objects.unlink(obj)
# Consolidate stationary components; glTF emits a primitive per material.
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.object.join()
body=bpy.context.object
body.name='Touring coachwork'
if tier == 'mobile':
    # Keep real bonnet, roof and boot silhouettes at shadow-map resolution.
    hull = bmesh.new()
    for vertex in body.data.vertices:
        hull.verts.new(vertex.co)
    bmesh.ops.convex_hull(hull, input=list(hull.verts))
    unused = [v for v in hull.verts if not v.link_faces]
    bmesh.ops.delete(hull, geom=unused, context='VERTS')
    hull.normal_update()
    shadow_mesh = bpy.data.meshes.new('Tablet shadow envelope')
    hull.to_mesh(shadow_mesh)
    hull.free()
    caster = bpy.data.objects.new('vehicle_shadow_hull', shadow_mesh)
    caster.data.materials.append(trim)
    scene.collection.objects.link(caster)
    decimator = caster.modifiers.new('Shadow pixel budget', 'DECIMATE')
    shadow_mesh.calc_loop_triangles()
    decimator.ratio = min(1, 180 / max(1, len(shadow_mesh.loop_triangles)))
    graph = bpy.context.evaluated_depsgraph_get()
    simplified = bpy.data.meshes.new_from_object(caster.evaluated_get(graph), depsgraph=graph)
    caster.modifiers.clear()
    caster.data = simplified

def pivot(name,pos,parent=None):
    o=bpy.data.objects.new(name,None)
    scene.collection.objects.link(o)
    o.parent=parent
    o.location=pos
    return o
wheelmat=material('Wheel and tire atlas',(.5,.5,.5),.48,.30)
image=bpy.data.images.load(atlas)
if tier=='mobile': image.scale(512,512)
image.pack()
tex=wheelmat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image=image
wheelmat.node_tree.links.new(tex.outputs['Color'],wheelmat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
for side,sx in [('l',1),('r',-1)]:
    for axle,sy in [('f',-1),('r',1)]:
        steer=pivot('steer_'+axle+side,(.80*sx,1.39*sy,.34))
        roll=pivot('roll_'+axle+side,(0,0,0),steer)
        mesh=wheel_source.data.copy()
        mesh.materials.clear()
        mesh.materials.append(wheelmat)
        coords=[v.co.copy() for v in mesh.vertices]
        middle=Vector([(min(v[i] for v in coords)+max(v[i] for v in coords))/2 for i in range(3)])
        for v in mesh.vertices:v.co=(v.co-middle)*1.09
        o=bpy.data.objects.new('Alloy wheel '+axle+side,mesh)
        scene.collection.objects.link(o)
        o.parent=roll
        o.rotation_euler.z=0 if sx<0 else math.pi

# Build the two flush instrument faces in the dashboard recess. Driver right is -X.
atlas_mat = material('Backlit instrument print', (1,1,1), .82)
printed = bpy.data.images.load(str(Path(__file__).with_name('touring-instruments.png')))
if tier == 'mobile': printed.scale(512, 256)
printed.pack()
nodes = atlas_mat.node_tree.nodes
ink_map = nodes.new('ShaderNodeTexImage')
ink_map.image = printed
shader = nodes.get('Principled BSDF')
for channel in ['Base Color', 'Emission Color']:
    atlas_mat.node_tree.links.new(ink_map.outputs['Color'], shader.inputs[channel])
shader.inputs['Emission Strength'].default_value = .85
needle_mat = material('Vermilion gauge needles', (.85,.09,.018), .6)
needle_bs = needle_mat.node_tree.nodes.get('Principled BSDF')
needle_bs.inputs['Emission Color'].default_value = (1,.07,.01,1)
needle_bs.inputs['Emission Strength'].default_value = .8

for index, instrument in enumerate(['speed', 'rpm']):
    radius = .071
    cx, cy, cz = .456 - index * .150, -.605, .952
    verts = [(cx,cy,cz)]
    uv = [((index+.5)/2,.5)]
    for j in range(48):
        theta = 2*math.pi*j/48
        x,z = math.cos(theta), math.sin(theta)
        verts.append((cx-radius*x,cy,cz+radius*z))
        uv.append(((index+.5+.5*x)/2,.5+.5*z))
    disk = bpy.data.meshes.new(instrument+' face')
    disk.from_pydata(verts,[],[(0,1+j,1+(j+1)%48) for j in range(48)])
    disk.materials.append(atlas_mat)
    layer = disk.uv_layers.new()
    for loop in disk.loops: layer.data[loop.index].uv=uv[loop.vertex_index]
    scene.collection.objects.link(bpy.data.objects.new(instrument+' scale',disk))
    joint=pivot('instrument_'+instrument,(cx,cy+.003,cz))
    hand=bpy.data.meshes.new(instrument+' pointer')
    hand.from_pydata([(-.003,0,-.009),(.003,0,-.009),(0,0,.057)],[],[(0,2,1)])
    hand.materials.append(needle_mat)
    arrow=bpy.data.objects.new(instrument+' needle',hand)
    scene.collection.objects.link(arrow)
    arrow.parent=joint

# Transfer just the established animated handwheel assembly, including its local axes.
prior=set(scene.objects)
bpy.ops.import_scene.gltf(filepath=str(root/'public/assets/models/driving-sedan.glb'))
imported=set(scene.objects)-prior
column=next(o for o in imported if o.name=='steering_column')
keep={column,*column.children_recursive}
column.parent=None
for o in imported-keep:
    bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.export_scene.gltf(filepath=str(root/f'public/assets/models/touring-{tier}.glb'), export_format='GLB',
    export_animations=False,export_cameras=False,export_lights=False)
