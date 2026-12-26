"""Original finite fracture-plane outcrops. Reuses existing footprints/collision positions.
Regenerate: blender -b -t 2 -P tools/blender_crags_v10.py
The ridge geometry has broken angular shoulders, broad ledges and chipped bevels,
not a stack of uniformly horizontal rings. Seven instanced source forms.
"""
import bpy,bmesh,math,random,itertools
from mathutils import Matrix,Vector
from pathlib import Path
r=random.Random(184602)
bpy.ops.wm.read_factory_settings(use_empty=True)
for v in range(7):
    planes=[];offset=r.uniform(0,6.28)
    def add(nx,ny,nz,d):
        n=Vector((nx,ny,nz));n.normalize();planes.append((n,d))
    # Widely spaced joint planes define a giant fractured block, not a lathed boulder.
    for j in range(8):
        a=offset+j*math.tau/8+r.uniform(-.16,.16);add(math.cos(a),math.sin(a),r.uniform(-.16,.32),r.uniform(.76,1.09))
    for j in range(6):
        a=offset+(j+.36)*math.tau/6+r.uniform(-.26,.26);add(math.cos(a),math.sin(a),r.uniform(.62,1.25),r.uniform(.79,1.10))
    add(r.uniform(-.38,.38),r.uniform(-.30,.30),1.0,r.uniform(.74,.99))
    add(r.uniform(-.04,.04),r.uniform(-.05,.05),-1.0,r.uniform(.69,.93))
    points=[]
    for a,b,c in itertools.combinations(planes,3):
        M=Matrix([a[0],b[0],c[0]])
        if abs(M.determinant())<1.e-5:continue
        x=M.inverted()@Vector([a[1],b[1],c[1]])
        if all(x.dot(n)<d+1.e-5 for n,d in planes):points.append(x)
    bm=bmesh.new()
    vv=[bm.verts.new(x) for x in points]
    bmesh.ops.convex_hull(bm,input=vv,use_existing_faces=False)
    loose=[x for x in bm.verts if not x.link_faces]
    if loose:bmesh.ops.delete(bm,geom=loose,context='VERTS')
    bmesh.ops.dissolve_limit(bm,angle_limit=.025,verts=list(bm.verts),edges=list(bm.edges))
    be=r.uniform(.042,.091);bmesh.ops.bevel(bm,geom=list(bm.edges),offset=be,segments=1,affect='EDGES',clamp_overlap=True)
    # Slight chipped imperfections are below large-scale silhouette: planar faces stay legible.
    for x in bm.verts:
        x.co.z+=.012*math.sin(x.co.x*8+v)*math.cos(x.co.y*9)
    for f in bm.faces:f.smooth=False
    mesh=bpy.data.meshes.new('Original jointed strata %d'%v);bm.to_mesh(mesh);bm.free()
    obj=bpy.data.objects.new('Crag-%d'%v,mesh);bpy.context.scene.collection.objects.link(obj)
    mat=bpy.data.materials.new('Stratified stone %d'%v);mat.diffuse_color=(.30,.29,.23,1);obj.data.materials.append(mat)
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1]/'assets/runtime/crag-variants.glb'),export_format='GLB',export_yup=True)
