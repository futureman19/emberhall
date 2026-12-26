"""Reproducible artist-directed Emberhall kit. Run with Blender --background --python.
Coordinates below use game X,Y-up,Z; Blender objects remain independently editable.
No third-party assets. Roofs are sampled bowed surfaces, branches tapered curves.
"""
import bpy
import math
import json
import os
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/art/lanternwood'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, color, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = .86
    p.inputs['Emission Color'].default_value = (*color, 1)
    p.inputs['Emission Strength'].default_value = emission
    return m

cream = material('warm lime plaster', (.72,.64,.49))
stone = material('weathered limestone', (.48,.49,.43))
wood = material('carved walnut', (.15,.075,.038))
hall_wood = material('hall carved walnut', (.13,.060,.030))
roofm = [material('chestnut shingle '+str(i), (.34+i*.025,.105+i*.014,.055+i*.008)) for i in range(5)]
gold = material('antique gold', (.72,.43,.12))
red = material('oxblood linen', (.40,.045,.035))
glass = material('honey window light', (1,.53,.12), .9)
leaf = [material('woodland foliage '+str(i), c) for i,c in enumerate([(.19,.34,.12),(.28,.43,.17),(.38,.49,.20),(.23,.39,.22)])]

def xyz(p): return (p[0], -p[2], p[1])
def mesh(name, verts, faces, mat):
    data=bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in verts], [], faces)
    data.update()
    ob=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob

def box(name, p, size, mat, bevel=.07):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(p))
    ob=bpy.context.object
    ob.name=name
    ob.dimensions=(size[0],size[2],size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    mod=ob.modifiers.new('hand softened arrises','BEVEL'); mod.width=bevel; mod.segments=3
    ob.modifiers.new('weighted corner normals','WEIGHTED_NORMAL')
    return ob

def branch(name, pts, radius, mat):
    data=bpy.data.curves.new(name,'CURVE'); data.dimensions='3D'; data.resolution_u=5
    data.bevel_depth=radius; data.bevel_resolution=2
    sp=data.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for i,(point,rad) in enumerate(pts):
        b=sp.bezier_points[i]; b.co=xyz(point); b.radius=rad; b.handle_left_type='AUTO'; b.handle_right_type='AUTO'
    ob=bpy.data.objects.new(name,data); bpy.context.collection.objects.link(ob); data.materials.append(mat)
    return ob

def arch(name,x,y,z,w,h,mat):
    # Filled arched panel facing the entrance (+Z).
    points=[(x-w/2,y,z),(x+w/2,y,z)]
    points += [(x+math.cos(a)*w/2,y+h-w/2+math.sin(a)*w/2,z) for a in [i*math.pi/16 for i in range(17)]]
    return mesh(name,points,[tuple(range(len(points)))],mat)

def pointed_arch(name,x,y,z,w,h,mat):
    # A true pointed lancet: two sampled quadratic branches meet at a cusp.
    spring=h-.75*w
    rise=h-spring
    points=[(x-w/2,y,z),(x+w/2,y,z),(x+w/2,y+spring,z)]
    def quadratic(a,b,c,t):
        return (1-t)**2*a+2*(1-t)*t*b+t*t*c
    for i in range(1,9):
        t=i/8
        px=quadratic(w/2,w/2,0,t)
        py=quadratic(spring,spring+rise*.58,h,t)
        points.append((x+px,y+py,z))
    for i in range(1,9):
        t=i/8
        px=quadratic(0,-w/2,-w/2,t)
        py=quadratic(h,spring+rise*.58,spring,t)
        points.append((x+px,y+py,z))
    return mesh(name,points,[tuple(range(len(points)))],mat)

def side_arch(name,x,y,z,w,h,side,mat):
    # The same outward winding as a +Z arch, rotated to face either +/-X.
    local=[(-w/2,0),(w/2,0)]
    local += [(math.cos(a)*w/2,h-w/2+math.sin(a)*w/2) for a in [i*math.pi/16 for i in range(17)]]
    points=[(x,y+up,z-side*horizontal) for horizontal,up in local]
    return mesh(name,points,[tuple(range(len(points)))],mat)

def roof(name,cx,cz,w,d,y,h,ridge='x'):
    def point(u,v, lift=0):
        # Steep at ridge, concave toward generous curled eaves; bowed ridge.
        a=abs(v)
        py=y+h*(1-a)**1.6+.20*a**8+.12*u*u+lift
        if ridge == 'z':
            return (cx+v*w/2,py,cz+u*d/2)
        return (cx+u*w/2,py,cz+v*d/2)
    verts=[point(-1+2*i/16,-1+2*j/24) for i in range(17) for j in range(25)]
    faces=[(i*25+j,(i+1)*25+j,(i+1)*25+j+1,i*25+j+1) for i in range(16) for j in range(24)]
    # Swapping ridge axes swaps handedness: Z-ridge shells use original winding.
    shell_faces=faces if ridge == 'z' else [tuple(reversed(f)) for f in faces]
    ob=mesh(name+' continuous bowed shell',verts,shell_faces,roofm[0])
    sol=ob.modifiers.new('solid timber roof thickness','SOLIDIFY'); sol.thickness=.10
    # Individually curved shingles, not stacked slabs. Consolidated at export.
    for side in [-1,1]:
        for row in range(9):
            va=side*(row/9); vb=side*min(1,(row+1.12)/9)
            for col in range(14):
                ua=-1+2*col/14; ub=-1+2*(col+.97)/14
                vs=[point(u,v,.035) for u,v in [(ua,va),(ub,va),(ub,(va+vb)/2),(ub,vb),(ua,vb),(ua,(va+vb)/2)]]
                faces=[(0,1,2,5),(5,2,3,4)]
                reverse=(side < 0) if ridge == 'z' else (side > 0)
                mesh(name+' scalloped shingle',vs,[tuple(reversed(f)) if reverse else f for f in faces],roofm[(col*3+row*7)%5])
    # Trim is inset just enough to retain the old exact visual envelope.
    for u in [-.975,.975]:
        branch(name+' curved verge',[(point(u,-.975+1.95*i/12,.025),1) for i in range(13)],.065,hall_wood)
    for v in [-.97,.97]:
        branch(name+' rolled eave',[(point(-.975+1.95*i/8,v),1) for i in range(9)],.08,hall_wood)
    branch(name+' bowed ridge cap',[(point(-.96+1.92*i/12,0,.08),1) for i in range(13)],.09,gold)
    return point

def front_gable(roof_point):
    cx=.25; cz=.075; roof_w=5.825; roof_d=5.372; z=2.43
    u=(z-cz)/(roof_d/2)
    left=cx-2.6; right=cx+2.6; bottom=2.54
    def top(x):
        v=(x-cx)/(roof_w/2)
        return roof_point(u,v)[1]-.11
    # Sixteen closed plaster prisms follow the actual sampled roof, front and back.
    for i in range(16):
        x0=left+(right-left)*i/16; x1=left+(right-left)*(i+1)/16
        front=z+.03; back=z-.11
        verts=[(x0,bottom,front),(x1,bottom,front),(x1,top(x1),front),(x0,top(x0),front),
               (x0,bottom,back),(x1,bottom,back),(x1,top(x1),back),(x0,top(x0),back)]
        faces=[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(3,2,6,7),(0,3,7,4)]
        mesh('front gable lime plaster segment',verts,faces,cream)
    box('front gable dark timber tie',(cx,2.60,z+.09),(5.25,.14,.16),hall_wood,.025)
    for x in [cx-1.70,cx+1.70]:
        high=top(x)-.05
        box('front gable dark timber post',(x,(bottom+high)/2,z+.085),(.11,high-bottom,.14),hall_wood,.02)
    for side in [-1,1]:
        branch('front gable diagonal brace',[( (cx+side*2.15,2.69,z+.10),1),((cx+side*1.72,top(cx+side*1.72)-.08,z+.10),1)],.052,hall_wood)
    pointed_arch('central gable lancet walnut surround',cx,2.79,z+.105,.71,1.30,hall_wood)
    pointed_arch('central gable lancet honey glass',cx,2.85,z+.125,.55,1.15,glass)
    box('central gable lancet transom',(cx,3.08,z+.13),(.45,.035,.035),gold,.005)

def entry_hanging(x):
    verts=[]
    for j in range(9):
        for i in range(5):
            u=i/4; t=j/8
            verts.append((x+(u-.5)*.38,2.12-t*1.24+.07*abs(u-.5)*2,2.50+.025*math.sin(t*6+u*2)))
    ob=mesh('entry oxblood hanging',verts,[(j*5+i,(j+1)*5+i,(j+1)*5+i+1,j*5+i+1) for j in range(8) for i in range(4)],red)
    ob.modifiers.new('woven cloth thickness','SOLIDIFY').thickness=.012
    for side in [-.17,.17]:
        branch('entry hanging gold border',[((x+side,2.10-t*1.20,2.525+.025*math.sin(t*6+(side/.38+.5)*2)),1) for t in [j/8 for j in range(9)]],.012,gold)
    mesh('entry hanging gold lozenge',[(x,1.64,2.54),(x+.085,1.46,2.54),(x,1.28,2.54),(x-.085,1.46,2.54)],[(0,1,2,3)],gold)
    box('entry hanging crossbar',(x,2.16,2.50),(.48,.045,.055),hall_wood,.012)

# Hall dimensions match the original voxel envelope, doorway remains open.
# The central front of the plinth is notched so all five grounded treads read.
box('hall stone plinth rear',(.25,.16,.015),(5.6,.3,4.13),stone)
for x in [-1.70,2.20]:
    box('hall stone plinth stair cheek',(x,.16,2.315),(1.7,.3,.47),stone)
box('rear plaster wall',(.25,1.4,-1.94),(5.3,2.5,.25),cream)
for x in [-2.35,2.85]: box('side plaster wall',(x,1.4,.15),(.24,2.5,4.35),cream)
for x in [-1.28,1.78]: box('entrance plaster wing',(x,1.4,2.28),(1.55,2.5,.24),cream)
box('door lintel',(.25,2.32,2.3),(1.6,.46,.30),hall_wood)
for x in [-.54,1.04]: box('carved door jamb',(x,1.1,2.34),(.12,2.15,.33),hall_wood,.035)
for z in [-2.07,2.43]:
    box('timber wall plate',(.25,2.54,z),(5.45,.17,.16),hall_wood,.04)
    for x in [-2.35,-1.3,1.8,2.85]: box('half timber post',(x,1.4,z),(.13,2.4,.12),hall_wood,.035)
for side,x in [(-1,-2.35),(1,2.85)]:
    box('side timber wall plate',(x+side*.10,2.54,.15),(.14,.17,4.35),hall_wood,.03)
    for z in [-1.95,-.525,.825,2.175]:
        box('side half timber post',(x+side*.10,1.4,z),(.14,2.4,.12),hall_wood,.025)
    surface=x+side*.12
    for z in [-1.2,.15,1.5]:
        side_arch('side window walnut surround',surface+side*.014,.91,z,.54,1.18,side,hall_wood)
        side_arch('side window honey glass',surface+side*.027,1.00,z,.36,.96,side,glass)
roof_point=roof('great hall',.25,.075,5.825,5.372,2.63,1.72,ridge='z')
front_gable(roof_point)
for x in [-1.15,1.65]: entry_hanging(x)
for i,(z,top) in enumerate([(2.70,.06),(2.57,.12),(2.44,.18),(2.31,.24),(2.18,.30)]):
    ob=box('hall entry stone tread '+str(i+1),(.25,top/2,z),(2.2,top,.16),stone,.012)
    ob['tread_index']=i+1; ob['declared_center_z']=z; ob['declared_top_y']=top
box('hall grounded entry landing',(.25,.15,2.08),(2.2,.30,.20),stone,.012)
# chimney visible above the rear roof slope
box('chimney', (1.2,4.05,-1.25),(.46,1.8,.5),stone)
box('chimney crown',(1.2,4.95,-1.25),(.60,.18,.65),cream)
hall=list(bpy.context.scene.objects)
for o in hall: o['kit']='hall'; o['render_only']=True

# Separate reusable tree source at origin (hidden from hall export).
for variant in range(2):
    before=set(bpy.context.scene.objects)
    s=1 if variant==0 else -.8
    branch('living trunk', [((0,0,0),1.4),((.08,.65,.04),1),((-.12,1.5,.02),.68),((.18*s,2.25,0),.42),((.35*s,3.1,.12),.03)],.18,wood)
    for i in range(7):
        a=i*2.399+variant
        h=1.1+i*.19
        end=(math.cos(a)*(.8+(i%2)*.25),h+.9,math.sin(a)*.8)
        branch('tapered reaching bough', [((0,h,0),.85),((end[0]*.55,h+.28,end[2]*.55),.5),(end,.03)],.10,wood)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=xyz((end[0],end[1]+.23,end[2])))
        ob=bpy.context.object; ob.name='sculpted leafy crown'
        for v in ob.data.vertices:
            f=1+.08*math.sin(v.co.x*13+v.co.y*8+v.co.z*17+i)
            v.co*=f
        ob.scale=(.77,.70,.62); ob.data.materials.append(leaf[(i+variant)%4])
        for poly in ob.data.polygons: poly.use_smooth=True
    for i in range(5):
        a=i*math.tau/5
        branch('root flare',[((math.cos(a)*.45,.03,math.sin(a)*.45),.15),((math.cos(a)*.18,.10,math.sin(a)*.18),.7),((0,.48,0),.7)],.10,wood)
    for o in set(bpy.context.scene.objects)-before: o['kit']='tree-'+str(variant); o['render_only']=True

# Validate the source surface winding before modifiers/export; Blender uses Z up.
roof_surfaces=[o for o in bpy.context.scene.objects if o.type == 'MESH' and ('continuous bowed shell' in o.name or 'scalloped shingle' in o.name)]
assert roof_surfaces and all(p.normal.z > 0 for o in roof_surfaces for p in o.data.polygons), 'Roof top faces must point upward'
hall_parts=[o for o in bpy.context.scene.objects if o.get('kit')=='hall']
assert len([o for o in hall_parts if o.name.startswith('front gable lime plaster segment')]) == 16, 'Segmented front gable required'
assert len([o for o in hall_parts if o.name == 'central gable lancet honey glass']) == 1, 'Central gable lancet required'
treads=[o for o in hall_parts if o.name.startswith('hall entry stone tread ')]
assert len(treads) == 5 and sorted(o['tread_index'] for o in treads) == [1,2,3,4,5], 'Five named entry treads required'
assert not [o for o in hall_parts if 'tower' in o.name.lower() or 'battlement' in o.name.lower()], 'Towers and battlements must remain removed'

# Save source with named parts and live bevel/curve modifiers; exports join by material.
# Source is an explorable kit lineup; export copies return to a local ground pivot.
for o in bpy.context.scene.objects:
    if o.get('kit','').startswith('tree-'): o.location.x += 8 + int(o['kit'][-1])*5
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/blender/lanternwood-kit.blend'), compress=False)
for o in bpy.context.scene.objects:
    if o.get('kit','').startswith('tree-'): o.location.x -= 8 + int(o['kit'][-1])*5
hall_only=os.environ.get('LANTERNWOOD_HALL_ONLY') == '1'
manifest_path=OUT/'manifest.json'
manifest=json.loads(manifest_path.read_text()) if hall_only else {}
if hall_only:
    assert all(name in manifest for name in ['tree-0','tree-1']), 'Hall-only export requires existing tree manifest records'
for kit in (['hall'] if hall_only else ['hall','tree-0','tree-1']):
    bpy.ops.object.select_all(action='DESELECT')
    objects=[o for o in bpy.context.scene.objects if o.get('kit')==kit]
    # Export copies: source .blend remains fully editable.
    copies=[]
    for o in objects:
        c=o.copy(); c.data=o.data.copy(); bpy.context.collection.objects.link(c); c.select_set(True); copies.append(c)
    bpy.context.view_layer.objects.active=copies[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    joined=bpy.context.object; joined.name=kit+'-artist-mesh'
    bpy.ops.export_scene.gltf(filepath=str(OUT/(kit+'.glb')),export_format='GLB',use_selection=True,export_apply=True,export_extras=True)
    coords=[joined.matrix_world @ v.co for v in joined.data.vertices]
    manifest[kit]={'vertices':len(coords),'polygons':len(joined.data.polygons),'boundsBlender':[[min(p[i] for p in coords) for i in range(3)],[max(p[i] for p in coords) for i in range(3)]],'bytes':(OUT/(kit+'.glb')).stat().st_size}
    bpy.data.objects.remove(joined,do_unlink=True)
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
print('LANTERNWOOD_KIT '+json.dumps(manifest))
