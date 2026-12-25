"""Rebuild the kitchen with blender --background --python scripts/whatif-set.py"""
import bpy, random
from mathutils import Vector
from math import pi, cos, sin
from pathlib import Path
if not bpy.app.background:
    raise RuntimeError("Build the What If set in background mode to protect your open scene.")
random.seed(14)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=12
s.cycles.use_denoising=True
s.render.resolution_x=1920
s.render.resolution_y=1080
s.render.resolution_percentage=100
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.world=bpy.data.worlds.new("Afternoon")
s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.77,.85,1,1)
s.world.node_tree.nodes['Background'].inputs[1].default_value=.38
palette={}
def rgb(h): return tuple((v/255)**2.2 for v in bytes.fromhex(h))
def mat(h):
 if h not in palette:
  m=bpy.data.materials.new(h)
  m.use_nodes=True
  node=m.node_tree.nodes['Principled BSDF']
  node.inputs['Base Color'].default_value=(*rgb(h),1)
  node.inputs['Roughness'].default_value=.53
  palette[h]=m
 return palette[h]
def obj(h,scale,bev=0):
 o=bpy.context.object
 o.scale=scale
 o.data.materials.append(mat(h))
 if bev:
  bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
  m=o.modifiers.new("Soft edge",'BEVEL')
  m.width=bev;m.segments=3;m.harden_normals=True
 return o
def box(x,y,z,w,d,h,c,b=.008):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
 return obj(c,(w,d,h),b)
def cyl(x,y,z,r,h,c,b=.006):
 bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=1,depth=1,location=(x,y,z))
 return obj(c,(r,r,h),b)
def ball(x,y,z,w,d,h,c):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12,location=(x,y,z))
 return obj(c,(w,d,h))
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
def light(p,target,power,size,col):
 bpy.ops.object.light_add(type='AREA',location=p)
 o=bpy.context.object;o.data.energy=power;o.data.size=size;o.data.color=col;aim(o,target)
wall='f8d7b0';white='fff3db';wood='ae6030';honey='de8a47';mint='5cafa6';teal='32676c';steel='353747';red='d34232';brass='ecac44'
box(0,4.55,2,13,.1,5,wall)
box(5,0,2,.1,10,5,wall)
box(0,0,-.065,14,12,.1,'806955')
for i in range(-8,9):
 for j in range(-6,8):
  box(i*.68,j*.68,-.025,.676,.676,.05,random.choice(['e4bd91','edc69e','edc69e','f2cba1']),.003)
# Side window with real mullion shadows.
for z,h in [(.4,.8),(3.45,1.3)]:box(-4,0,z,.12,10,h,wall)
for y,d in [(-2.5,5),(4.25,2.5)]:box(-4,y,1.8,.12,d,2,wall)
for y in [0,1,2,3]:box(-3.94,y,1.8,.12,.06,2.02,white)
for z in [.82,1.95,2.78]:box(-3.94,1.5,z,.15,3.12,.065,white)
box(-3.85,1.5,.82,.44,3.4,.1,honey)
for y in [1.4,2.9,3.7,4.3]:
 for j in range(35):
  ball(-5.5+random.random(),y+random.uniform(-.5,.5),.7+random.random()*.95,.26,.24,.24,random.choice(['50883b','9ec543','74bc40']))
box(-6,2,2,.02,8,7,'92d6fa',0).visible_shadow=False
# Wall tiles and cabinets.
for i in range(20):
 for j in range(5):
  box(-1.96+i*.268,4.47,1.08+j*.255,.263,.048,.25,random.choice(['ffeaca','f9dfbe','fff0da']),.008)
box(.58,4.12,.47,5.4,.74,.93,teal)
box(.58,4.04,.96,5.56,.91,.1,'ffe2b2',.025)
for i in range(8):
 x=-1.78+i*.67
 for z,h in [(.46,.56),(.827,.134)]:
  box(x,3.739,z,.65,.08,h,mint,.017)
  box(x,3.694,z,.56,.025,h-.075,'69bcb1',.01)
  box(x,3.646,z+h/2-.065,.18,.075,.024,brass)
# Oven, knobs, kettle.
box(.23,3.68,.53,.7,.12,.79,steel,.03)
box(.23,3.61,.46,.56,.03,.42,'19253a',.025)
box(.23,3.565,.72,.57,.07,.033,'c6cbd2')
for x in [-.02,.15,.32,.49]:cyl(x,3.585,.84,.048,.043,white).rotation_euler.x=pi/2
box(.23,4,1.016,.77,.68,.018,steel)
ball(.19,3.96,1.17,.2,.16,.16,red)
cyl(.19,3.96,1.316,.12,.028,steel)
ball(.19,3.96,1.35,.036,.036,.034,steel)
cyl(.39,3.96,1.225,.045,.19,red).rotation_euler.y=.94
for i in range(13):
 a=pi*i/12;ball(.19+.16*cos(a),4.01,1.265+.22*sin(a),.03,.03,.035,steel)
for z in [1.62,2.19]:
 box(-.68,4.29,z,2.72,.4,.057,wood)
 for x in [-1.82,.36]:box(x,4.43,z-.1,.065,.1,.18,honey)
 for j,h in enumerate([.2,.26,.22,.28,.22,.17,.25]):
  x=-1.8+.335*j
  cyl(x,4.29,z+.03+h/2,.102,h,[white,'99ced6',red,'ffcb66',white,'82c998',white][j],.016)
  cyl(x,4.29,z+h+.042,.105,.036,honey)
  box(x,4.19,z+.025+h/2,.115,.015,.076,'fff4d7')
for x in [1.06,1.96,2.86]:
 box(x,4.26,2.06,.885,.46,.95,honey,.017)
 box(x,4,2.06,.85,.07,.925,'e4914b',.025)
 box(x,3.96,2.06,.734,.017,.79,'d98142')
 ball(x-.32,3.923,1.69,.032,.026,.032,brass)
# Hinge at front left. World units are metres, +Y points into the room.
X,Y=-2.37,3.088
box(-2.82,3.95,1.87,1.17,1.07,.61,'e0ded5',.085)
box(-2.82,3.403,1.87,1.16,.17,.595,'fef9ed',.077)
box(-2.42,3.285,1.82,.048,.074,.37,'a8a9aa',.02)
for x,z,c in [(-3.07,1.81,red),(-2.85,1.68,brass)]:
 box(x,3.306,z-.088,.16,.013,.215,white).rotation_euler.y=x*1.6-1.3
 ball(x,3.28,z,.036,.023,.036,c)
for x in [-3.35,-2.29]:box(x,3.98,.8,.11,.97,1.47,'f5f5ef',.04)
for z in [.11,1.49]:box(-2.82,3.98,z,1.165,.97,.145,'f8f6ec',.045)
box(-2.82,4.4,.79,1,.11,1.4,'aedbed',.04)
for z in [.45,.78,1.1]:
 box(-2.82,3.98,z,.96,.79,.031,'c1edf4')
 box(-2.82,3.58,z,.96,.048,.046,'7fbbc9',.012)
box(-2.82,3.96,.302,.92,.71,.214,'8dc2dd',.03)
box(-2.82,3.596,.335,.31,.035,.039,'effaff',.015)
for x,c in [(-3.13,'f9eabc'),(-2.94,'ff8b2a'),(-2.72,'ed6954')]:
 cyl(x,3.84,.597,.087,.251,c,.018)
 cyl(x,3.84,.732,.071,.031,'f4f8fc')
 box(x,3.752,.62,.084,.012,.068,white)
for j in range(9):
 ball(-3.04+.132*cos(j*2),3.9+.133*sin(j*2),.893+.009*j,.086,.086,.086,['e53138','91bf3b','ff8451'][j%3])
ball(-3.04,3.91,.84,.23,.24,.071,'cfe7f8')
for i in range(3):
 box(-2.59,3.95,.85+.056*i,.24,.29,.055,'ffcd5c',.019)
for x in [-3.12,-2.94,-2.76]:
 cyl(x,3.86,1.209,.076,.183,'d95140',.02)
 cyl(x,3.86,1.31,.078,.028,brass)
 box(x,3.783,1.22,.105,.011,.07,white)
box(-2.5,3.89,1.217,.22,.38,.2,'7bd3e1',.028)
box(-2.82,3.78,1.416,.54,.12,.028,'f4ffff')
light((-2.82,3.74,1.37),(-2.82,3.83,.1),12,.55,(.38,.78,1))
light((-2.82,3.55,.62),(-2.72,2.91,.04),15,.7,(.23,.68,1))
spill=bpy.context.object
for z in [.09,1.49]:cyl(-3.4,3.318,z,.033,.118,'b9bdc1')
bpy.ops.object.empty_add(location=(-3.4,3.318,0))
hinge=bpy.context.object
hinge.name="fridge.door"
def panel(o):
 o.parent=hinge
 o.matrix_parent_inverse=hinge.matrix_world.inverted()
panel(box(-2.82,3.403,.79,1.16,.17,1.495,'fef9ed',.072))
panel(box(-2.82,3.49,.79,.954,.056,1.35,'c4e5ec',.028))
panel(box(-2.42,3.285,1.24,.048,.074,.37,'a8a9aa',.02))
panel(ball(-3.1,3.28,1.32,.036,.023,.036,mint))
note=box(-3.1,3.306,1.232,.16,.013,.215,white)
note.rotation_euler.y=.2
panel(note)
for z in [.31,.67,1.04]:
 panel(box(-2.82,3.576,z,.86,.15,.12,'9fd5dc',.025))
 for i in range(4):
  panel(cyl(-3.1+.185*i,3.57,z+.101,.062,.14,[brass,red,white,mint][i]))
# A chipped ring in the glazed floor. All cracks are world geometry.
def crack(points,width):
 data=bpy.data.curves.new('Fissure','CURVE')
 data.dimensions='3D';data.bevel_depth=width;data.bevel_resolution=1
 line=data.splines.new('POLY')
 line.points.add(len(points)-1)
 for pt,(x,y) in zip(line.points,points):pt.co=(X+x,Y+y,.001,1)
 data.materials.append(mat('542f32'))
 bpy.context.collection.objects.link(bpy.data.objects.new('Crack',data))
points=[]
for j in range(97):
 a=j*pi/48
 x=.362*cos(a)+random.uniform(-.006,.006)
 y=.238*sin(a)+random.uniform(-.006,.006)
 points.append((x,y))
 if j%6==0:
  crack([(x,y),(x+.013*cos(a+.7),y+.013*sin(a+.7)),(x+.057*cos(a),y+.057*sin(a)),
         (x+.08*cos(a+.22),y+.08*sin(a+.22))],.0016)
crack(points+[points[0]],.003)
def plant(x,y,z,r):
 cyl(x,y,z+r*.6,r,r*1.2,'cc673d');cyl(x,y,z+1.14*r,r*1.07,r*.22,'f39354')
 for j in range(14):
  a=j*2.39;q=random.uniform(.36,1.1)
  o=ball(x+r*q*cos(a),y+r*q*sin(a),z+r*(3-q),.41*r,.28*r,1.42*r,random.choice(['76ad38','40843a','518832']))
  o.rotation_euler=(0,q,a)
plant(-3.68,2.36,.88,.153);plant(2.88,4.11,1.01,.15);plant(3.88,3.63,.01,.34)
for i in range(3):cyl(-1.75+i*.1,4.14,1.26,.02,.46,wood).rotation_euler.y=(i-1)*.4
cyl(-1.65,4.14,1.14,.111,.26,red)
for i in range(7):ball(1.59+.15*cos(i*2),3.95+.14*sin(i*2),1.13+.016*i,.092,.1,.1,[red,'94bf33','ffa42f'][i%3])
ball(1.59,3.95,1.069,.3,.25,.103,white)
for x in [-3.5,3.58]:
 box(x,4.42,.093,1.65,.1,.185,white)
light((-3.6,1.2,2.36),(.4,2,.3),245,3,(1,.86,.65))
light((2,-1,3.4),(0,4,1),115,5,(1,.88,.8))
bpy.ops.object.light_add(type='SUN',location=(-4,1,2.4))
sun=bpy.context.object;sun.data.energy=7;sun.data.angle=.045;sun.data.color=(1,.815,.56);aim(sun,(1,2.6,0))
# The compositor uses coordinates relative to the ring. Export pixel-space pinhole
# matrices instead of guessing a scale from the background dimensions.
import json,sys
from mathutils import Matrix
out=Path(__file__).resolve().parents[1]/"public"/"whatif"/"v2"
if '--output' in sys.argv: out=Path(sys.argv[sys.argv.index('--output')+1])
out.mkdir(exist_ok=True,parents=True)
s.render.use_persistent_data=True
s.render.resolution_x=1280
s.render.resolution_y=720
s.render.image_settings.file_format='WEBP'
s.render.image_settings.quality=92
s.cycles.samples=10
s.cycles.max_bounces=4
bpy.ops.object.camera_add()
cam=s.camera=bpy.context.object
cam.data.clip_start=.01
def camera(pos,target,lens):
 cam.location=Vector(pos)+Vector((X,Y,0))
 aim(cam,Vector(target)+Vector((X,Y,0)))
 cam.data.lens=lens
 bpy.context.view_layer.update()
 mv=cam.matrix_world.inverted() @ Matrix.Translation((X,Y,0))
 proj=cam.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(),x=1280,y=720) @ mv
 return [[round(v,7) for v in row] for row in (640*(proj[0]+proj[3]),360*(proj[3]-proj[1]),proj[3])]
def render(name,angle=0):
 if 'resume' in args and (out/(name+'.webp')).exists():return
 hinge.rotation_euler.z=-angle*pi/2
 spill.data.energy=15*angle
 s.render.filepath=str(out/(name+'.webp'))
 bpy.ops.render.render(write_still=True)
views={
 'wide':((1.04,-3.58,.35),(.02,0,.816),36),
 'door':((-.59,-2.87,.74),(-.954,.22,.822),35),
 'grip':((-.39,-1.91,1.16),(.267,-.145,.748),59),
 'wheels':((.53,-1.33,.456),(.047,0,.161),49),
 'face':((1.39,-1.83,1.59),(.644,0,1.214),49),
}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def wanted(k):return not args or k in args
for k,spec in views.items():
 if not wanted(k): continue
 projection=camera(*spec)
 (out/(k+'.json')).write_text(json.dumps(dict(projection=projection,light='afternoon',resolution=[1280,720],renderer='cycles-5.3',room='kitchen-v2')))
 for i in ([0,20,*range(1,20)] if k=='door' else [0,20]):
  render(k+'-'+str(i),i/20)
# Retain the case as vector geometry so every lens and every sub-frame projects
# the same silhouette, decal, axles and grips. No sprite scaling or WebGL.
def suitcase():
 def outline(depth):
  pts=[]
  for x,z,corner in [(.21,.402,0),(-.21,.402,1),(-.21,.12,2),(.21,.12,3)]:
   for j in range(9):
    a=(corner+j/8)*pi/2
    pts.append([round(x+.06*cos(a),6),depth,round(z+.06*sin(a),6)])
  return pts
 contours=[outline(d) for d in [.14,.017,-.012,-.14]]
 mesh=bpy.data.meshes.new('case')
 mesh.from_pydata(sum(contours,[]),[],[
  [r*36+j,r*36+(j+1)%36,(r+1)*36+(j+1)%36,(r+1)*36+j] for r in range(3) for j in range(36)
 ]+[list(range(36)),list(range(108,144))])
 shell=bpy.data.objects.new('case',mesh)
 bpy.context.collection.objects.link(shell)
 shell.data.materials.append(mat('ff8039'))
 shell.location=(X,Y,0)
 shell.hide_render=True
 grips=[[-.063,0,.56],[.063,0,.56]]
 wheels=[[x,y,0] for y in [.097,-.097] for x in [-.185,.185]]
 handle=[[-.135,0,.455],[-.135,0,.56],[.135,0,.56],[.135,0,.455]]
 for x,y,z in wheels:
  o=cyl(X+x,Y+y,.037,.037,.047,steel)
  o.rotation_euler.x=pi/2
  o.hide_render=True
 for a,b in zip(handle,handle[1:]):
  o=box(X+(a[0]+b[0])/2,Y,(a[2]+b[2])/2,abs(a[0]-b[0])+.031,.031,abs(a[2]-b[2])+.031,steel,.014)
  o.hide_render=True
 return dict(id='case-v2',contours=contours,grips=grips,wheels=wheels,handle=handle,tag=[-.134,0,.512],
             sticker=[[.054,-.141,.328],[.215,-.141,.288],[.185,-.141,.178],[.024,-.141,.218]])
if wanted("marks"):
 marks=dict(ring=[0,0,0],hinge=[-1.03,.23,0],raised=[.58,-.25,.32],
            feet=[[.566,.061,0],[.971,.031,0]],case=suitcase())
 (out/"marks.json").write_text(json.dumps(marks))

# Dolly past the island. Move the camera itself, including its bearing, and retain
# an independent RGBA foreground for occlusion in front of the acting layer.
if wanted('track'):
 s.cycles.samples=5
 room=[o for o in s.objects if o.type in ('MESH','CURVE') and not o.hide_render]
 before=set(s.objects)
 box(X-.88,Y-1.75,.25,1.22,.69,.5,teal,.026)
 box(X-.88,Y-1.75,.512,1.32,.78,.081,honey,.027)
 box(X-.88,Y-1.75,.557,1.33,.79,.016,'f3b774',.007)
 for j in range(6):
  box(X-.296,Y-1.46-.105*j,.274,.05,.074,.424,mint,.01)
 cyl(X-.472,Y-1.68,.674,.107,.231,'e45834',.012)
 cyl(X-.472,Y-1.68,.793,.11,.026,'ffbe66')
 for j in range(4):
  o=cyl(X-.472+.045*(j-1.5),Y-1.68,.87,.012,.303,wood)
  o.rotation_euler.y=(j-1.5)*.26
  ball(o.location.x+.046*(j-1.5),o.location.y,1.014-.04*(j%2),.037,.014,.061,wood)
 plant(X-.78,Y-1.71,.566,.146)
 foreground=list(set(s.objects)-before)
 frames=[]
 for i in range(32):
  u=.5-.5*cos(pi*i/31)
  frames.append(camera((.08+1.49*u,-3.64,.51),(.034,0,.796),35))
 (out/'track.json').write_text(json.dumps(dict(projection=frames[0],frames=frames,light='afternoon',resolution=[1280,720],renderer='cycles-5.3',room='kitchen-v2')))
 for near in (False,True):
  for o in room:o.hide_render=near
  for o in foreground:o.hide_render=not near
  s.render.film_transparent=near
  s.render.image_settings.color_mode='RGBA' if near else 'RGB'
  for i in [0,31,*range(1,31)]:
   u=.5-.5*cos(pi*i/31)
   camera((.08+1.49*u,-3.64,.51),(.034,0,.796),35)
   render(('counter-' if near else 'track-')+str(i))

# A short entrance hall immediately in front of the kitchen. The opening on
# the left looks into the original room, with the same cabinet and shelf assets.
if wanted('hall'):
 if wanted('track'):
  for o in room:o.hide_render=False
  for o in foreground:o.hide_render=True
  s.render.film_transparent=False
  s.render.image_settings.color_mode='RGB'
 X,Y=-.41,.87
 s.cycles.samples=10
 for x,w in [(-2.72,1.61),(1.99,4.88)]:
  box(x,Y+1.18,1.6,w,.18,3.22,'f6bc82')
  box(x,Y+1.077,.39,w,.072,.78,'548587')
  box(x,Y+1.026,.785,w,.088,.055,'a3c1af')
  box(x,Y+1.013,.066,w,.111,.132,'315262')
 for x in [-1.91,-.46]:
  box(x,Y+1.157,1.08,.108,.31,2.16,white)
  box(x,Y+1.017,1.08,.035,.053,2.16,honey)
 box(-1.18,Y+1.167,2.215,1.57,.32,.117,white)
 for j in range(27):
  box(-3.75+.29*j,-.64,.018,.286,5.16,.036,random.choice(['c87345','ac5a39','ce854b']),.004)
 box(X,.88,.046,3.42,1.27,.018,'436973',.007)
 for y in [.31,1.46]:
  for i in range(3):box(X,y+.026*i,.056,3.39,.014,.002,'edb767',0)
 # A framed sun over distant peaks, and a coat rail with wooden hooks.
 for x,y,z,w,h,c in [(.095,1.91,1.47,.76,.84,wood),(.095,1.885,1.47,.678,.76,white),(.095,1.865,1.47,.567,.64,'5eb2c1')]:
  box(x,y,z,w,.042,h,c)
 cyl(.187,1.838,1.621,.108,.016,'ffd259').rotation_euler.x=pi/2
 for x,z,r,c in [(-.019,1.312,.174,'245b71'),(.212,1.298,.149,'407477')]:
  box(x,1.83 if x>0 else 1.814,z,r*1.4,.022,r*1.4,c).rotation_euler.y=.77
 box(1.19,1.891,1.595,1.08,.135,.124,wood)
 for i in range(4):
  ball(.79+i*.259,1.764,1.595,.051,.083,.051,brass)
 for i in range(4):
  box(1.01+.039*i,1.68,.974+i*.039,.066,.124,.79,'c54243',.03)
 ball(1.064,1.702,1.417,.193,.117,.166,'d74d4d')
 for x in [.59,1.66]:
  for y in [1.438,1.78]:box(x,y,.269,.076,.076,.462,teal)
 box(1.13,1.592,.504,1.31,.554,.097,honey,.037)
 box(1.13,1.595,.585,1.19,.521,.117,'eca447',.052)
 plant(-2.18,1.386,.036,.263)
 light((-1.86,-.45,2.58),(-.41,2,.3),135,2.2,(1,.81,.66))
 for name,pos,target,lens in [
  ('hall',(.35,-3.56,.726),(.03,0,.841),36),
  ('reverse',(-1.85,-2.82,1.344),(.13,.04,.812),33),
  ('exchange',(.015,-1.95,1.162),(0,-.048,.814),53),
  ('landing',(.141,-1.84,.48),(0,0,.329),55),
  ('sister',(-.43,-1.94,1.387),(-.572,0,1.139),40),
  ('hero',(.43,-1.94,1.387),(.572,0,1.195),40)]:
  if "portraits" in args and name not in ("sister","hero","landing"):continue
  projection=camera(pos,(target[0],target[1],target[2]+.056),lens)
  (out/(name+'.json')).write_text(json.dumps(dict(projection=projection,light='afternoon',resolution=[1280,720],renderer='cycles-5.3',room='hall-v2',floor=.056)))
  render(name+'-0')
