import bpy,math,numpy as np
D=__import__('os').path.dirname(__file__)
S=bpy.context.scene;land=bpy.data.objects['Sculpted connected cliff terraces and coast'];old=land.data;mat=old.materials[0]
nx=226;ny=164;v=np.array([q.co[:] for q in old.vertices]);assert len(v)==nx*ny
a=v.reshape(ny,nx,3);x0,x1=a[0,0,0],a[0,-1,0];y0,y1=a[0,0,1],a[-1,0,1];dx=(x1-x0)/(nx-1);dy=(y1-y0)/(ny-1)
M=22;vs=[];fs=[];X=nx+2*M;Y=ny+2*M
for j in range(-M,ny+M):
 for i in range(-M,nx+M):
  q=a[min(ny-1,max(0,j)),min(nx-1,max(0,i))];x=x0+i*dx;y=y0+j*dy;d=math.hypot(x-q[0],y-q[1])
  if d<1e-5:z=q[2]
  else:
   # Taper the boundary to underwater bed and organically vary the shore; never change the road.
   reach=8.7+1.7*math.sin(x*.24+y*.11)+.65*math.sin(y*.73-x*.19)
   t=max(0,min(1,d/reach));t=t*t*(3-2*t);z=q[2]*(1-t)+(-3.7)*t
  vs.append((x,y,z))
for j in range(Y-1):
 for i in range(X-1):a0=j*X+i;fs.append((a0,a0+1,a0+X+1,a0+X))
m=bpy.data.meshes.new('Extended smooth coastal terrain');m.from_pydata(vs,[],fs);m.update();m.materials.append(mat)
for f in m.polygons:f.use_smooth=True
land.data=m
# The seabed transitions by actual depth, not bright rectangular sand at the heightfield boundary.
n=mat.node_tree.nodes;l=mat.node_tree.links
# Find the original shoreline sand color mix with the bright sand constant.
sand=next((a for a in n if a.type=='MIX_RGB' and abs(a.inputs[1].default_value[0]-.77)<.01),None)
if sand:
 geo=n.new('ShaderNodeNewGeometry');z=n.new('ShaderNodeSeparateXYZ');l.new(geo.outputs['Position'],z.inputs[0]);r=n.new('ShaderNodeMapRange');r.inputs['From Min'].default_value=-2.5;r.inputs['From Max'].default_value=-.12;l.new(z.outputs['Z'],r.inputs[0]);mix=n.new('ShaderNodeMixRGB');mix.inputs[1].default_value=(.045,.16,.17,1);mix.inputs[2].default_value=(.76,.65,.38,1);l.new(r.outputs[0],mix.inputs[0]);l.new(mix.outputs[0],sand.inputs[1])
print('COAST EXTENDED',len(vs),flush=True)
bpy.ops.wm.save_as_mainfile(filepath=__import__('os').path.join(D,'Cascade-Hero-motion-preview-coast.blend'))
