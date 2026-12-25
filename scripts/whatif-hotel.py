"""Build the cliff hotel plates. Use blender -b -P scripts/whatif-hotel.py [-- room ...]."""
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
import sys
s.cycles.samples=9
s.render.image_settings.file_format='WEBP'
s.render.image_settings.quality=96
out=Path(__file__).resolve().parents[1]/'public/whatif/v2/cliff'
out.mkdir(exist_ok=True)
def plant(x,y,z=0,r=.19):
 cyl(x,y,z+r*.66,r,1.32*r,'c45a42',.03)
 cyl(x,y,z+r*1.27,r*1.15,r*.32,'f98a53')
 for j in range(15):
  a=j*2.4;v=random.uniform(.23,1.12);l=r*random.uniform(1.3,2.4)
  leaf=ball(x+l*sin(v)*cos(a),y+l*sin(v)*sin(a),z+r*1.35+l*cos(v),.35*r,.22*r,l,random.choice(['3b8965','1c6561','92bb50','76ad48']))
  leaf.rotation_euler=(0,v,a)
def lamp(x,y,z):
 for dz,r,h in [(-.18,.074,.16),(.007,.149,.041),(.22,.098,.07)]:
  cyl(x,y,z+dz,r,h,brass)
 ball(x,y,z+.118,.139,.139,.129,'fff6d4')
 light((x,y-.08,z+.16),(x,y+.24,z+.12),12,.38,(1,.58,.29))
def frame(x,y,z,w,h):
 for a,b,c in [(0,.03,wood),(.08,.06,white),(.14,.09,'57bfc8')]:
  box(x,y-b,z,w-a,.038,h-a,c)
 cyl(x+.16*w,y-.12,z+.16*h,w*.103,.016,'ffd45b').rotation_euler.x=pi/2
 for tx,k,c in [(-.14,.18,teal),(.125,.147,'238395')]:
  box(x+tx*w,y-.14+tx*.03,z-.103*h,k*w*1.55,.02,k*w*1.55,c).rotation_euler.y=.785
def lobby(hall=False):
 box(0,2.44,2,14,.22,5,'fad59e')
 box(0,2.32,.45,14,.1,.9,teal)
 for j in range(-12,13):
  box(j*.48,2.25,.47,.43,.08,.76,mint)
  box(j*.48,2.19,.47,.34,.03,.64,'438882')
 for z in [.08,.9,.95,2.62,2.69]:box(0,2.22,z,14,.25,.062,wood if z<.95 else brass)
 for x in ([-3.7,-1.52,.66,2.84] if hall else [1.49,-3.44]):
  box(x,2.14,1.11,1.31,.18,2.22,white)
  box(x,2.,1.066,1.14,.154,2.14,'864333')
  for z in [.55,1.55]:
   box(x,1.915,z,.949,.06,.822,'af593b')
   box(x,1.888,z,.84,.06,.72,'914430')
  ball(x+.413,1.81,1,.06,.089,.06,brass)
  ball(x,1.83,1.64,.147,.024,.115,brass)
  bpy.ops.object.text_add(location=(x,1.8,1.628),rotation=(pi/2,0,0))
  o=bpy.context.object;o.data.align_x='CENTER';o.data.align_y='CENTER';o.data.body=str(9+round((x+1.52)/2.18)) if hall else '7'
  o.data.size=.187;o.data.extrude=.004;o.data.materials.append(mat(steel))
  box(x,1.36,.01,1.46,.8,.021,'c14439')
  box(x,1.36,.022,1.37,.707,.008,brass)
  box(x,1.36,.026,1.31,.653,.006,'c14439')
  lamp(x+.876,1.99,1.59)
 if hall:
  plant(-2.49,1.65);plant(1.77,1.43)
  return
 box(-1.48,2.14,1.62,2.535,.26,1.316,wood,.044)
 box(-1.48,1.99,1.62,2.394,.11,1.175,'633742')
 for i in range(8):
  x=-2.5+.29*i
  for j in range(3):
   z=1.293+j*.35
   box(x,1.923,z,.264,.035,.33,'90433a')
   ball(x,1.88,z+.11,.032,.05,.032,brass)
   if i%3!=j:
    cyl(x,1.848,z+.062,.057,.025,brass).rotation_euler.x=pi/2
    box(x,1.849,z-.009,.026,.026,.123,brass)
    box(x+.022,1.85,z-.061,.061,.021,.026,brass)
 frame(.32,2.29,1.674,.797,.913)
 box(-1.51,1.13,.52,2.79,.69,1.034,wood,.05)
 for i in range(11):box(-2.76+.249*i,.785,.5,.224,.12,.94,'bd633b',.023)
 for z,c,w in [(.08,brass,.063),(.945,brass,.07),(1.03,'763638',.124),(1.09,honey,.04)]:box(-1.51,1.13,z,2.961,.884,w,c,.018)
 plant(-.427,1.16,1.116,.12);plant(2.58,1.06);lamp(-1.85,1.06,1.377)
def kitchen():
 box(0,2.65,2,14,.17,5,'ecbf94')
 for i in range(-11,12):
  for j in range(5):
   box(i*.26,2.53,1.064+j*.25,.255,.06,.245,random.choice([white,'fce0bb','ffebd1']))
 box(0,2.16,.45,9,.71,.9,teal)
 box(0,2.13,.947,9,.85,.099,'f8d4a2',.02)
 for i in range(-6,7):
  x=i*.636
  for z,h in [(.407,.624),(.797,.137)]:
   box(x,1.76,z,.617,.099,h,mint,.02)
   box(x,1.7,z,.536,.03,h-.074,'70c5b5')
   box(x,1.648,z+h/2-.057,.178,.067,.029,brass)
 for z in [1.61,2.13]:
  box(-.326,2.307,z,2.55,.425,.061,wood)
  for i in range(7):
   h=random.uniform(.177,.306);x=i*.343-1.36
   cyl(x,2.325,z+h/2+.039,.116,h,[white,mint,red,brass,'91dab1',white,red][i],.018)
   cyl(x,2.325,z+h+.052,.113,.045,honey)
   box(x,2.202,z+h/2+.029,.13,.02,.081,white)
 for x in [1.412,2.266,3.12]:
  box(x,2.28,2.17,.845,.54,1.23,honey,.037)
  box(x,1.981,2.17,.729,.06,1.106,'db783f',.02)
  ball(x-.282,1.923,1.734,.035,.033,.036,brass)
 for z,h in [(.742,1.441),(1.815,.665)]:
  box(-2.241,1.904,z,1.075,1.09,h,'dae5d4',.073)
  box(-2.241,1.31,z,1.064,.175,h-.012,'fff7ef',.066)
  box(-1.854,1.186,z+h/2-.286,.058,.11,.316,'b6bdc3',.025)
 for x,z,c in [(-2.5,1.875,mint),(-2.239,1.771,red),(-2.409,1.29,brass)]:
  box(x,1.207,z-.06,.171,.025,.202,white).rotation_euler.y=sin(9*x)*.4
  ball(x,1.18,z,.032,.017,.032,c)
 plant(1.756,2,1,.13)
 for i in range(11):
  ball(.78+.207*cos(i*2.4),2+.15*sin(i*2.4),1.074+i*.013,.089,.085,.095,[red,'91bf3b','ff8451'][i%3])
 ball(.78,2,1.054,.36,.234,.083,'89d7e1')
def coast():
 sky=mat('72ccfe').node_tree.nodes['Principled BSDF']
 sky.inputs['Emission Color'].default_value=(.26,.64,1,1)
 sky.inputs['Emission Strength'].default_value=.86
 box(0,36,8,110,1,45,'72ccfe',0).visible_shadow=False
 box(0,15,-.693,100,37,.25,'1896ad')
 for j in range(80):
  x=random.uniform(-18,18);y=random.uniform(4,28)
  box(x,y,-.55,random.uniform(.1,1.6),.07,.03,random.choice([white,'7ae5ec','58cad6']),0)
 for i in range(20):
  x=random.uniform(-19,19)
  if abs(x)>3:
   ball(x,26+random.random()*3,-.54,random.uniform(2,4.4),3,random.uniform(1,4),'60a6bc')
 for x,z in [(-9,4.6),(7,3.7),(1,5.33),(-2,2.31)]:
  for j in range(6):ball(x+j*.69,21,z+sin(j*.65)*.44,1.28,1,.61+sin(j*.62)*.5,'fff7ed')
def outside(room):
 coast()
 if room=='terrace':
  for i in range(-6,7):
   x=i*.691
   box(x,1.61,.226,.683,.44,.497,'ffca94',.03)
   box(x,1.61,.509,.69,.52,.1,white,.035)
  for x in [-2.46,2.46]:
   cyl(x,1.19,1.201,.04,2.35,wood)
   ball(x,1.19,2.27,1.08,1.08,.34,red)
   for i in range(20):
    a=i*pi/10
    o=ball(x+.677*cos(a),1.19+.677*sin(a),2.26,.47,.189,.135,[white,'f9563c'][i%2])
    o.rotation_euler=(0,.36,a)
   cyl(x,1.19,.732,.54,.08,white)
   plant(x*.785,1.22)
 if room=='cabin':
  for z,h,c in [(.35,.72,red),(.74,.095,'ffd58b'),(2.277,.361,red),(2.07,.073,steel)]:box(0,1.312,z,10,.194,h,c,.03)
  for x in [-3.06,-1.019,1.019,3.06]:
   box(x,1.285,1.412,.149,.277,1.556,red,.045)
   box(x,1.103,1.412,.089,.126,1.579,'871939',.021)
   cyl(x+.168,.856,1.214,.028,2.318,brass)
  for x in [-1.81,1.81]:
   box(x,.926,.21,1.583,.54,.405,'982d34',.039)
   box(x,.9,.45,1.609,.612,.125,honey,.043)
  cyl(0,1.013,.833,.032,10,brass).rotation_euler.y=pi/2
 if room=='station':
  for x in [-3.64,-1.79,1.79,3.64]:
   box(x,1.636,1.344,.22,.33,2.688,teal)
   box(x,1.645,.23,.35,.431,.46,steel)
   box(x,1.389,2.347,1.847,.17,.176,teal).rotation_euler.y=x*.371
   for z in [.42,1.92,2.114]:ball(x,1.43,z,.046,.035,.046,'8197a3')
  for z,c in [(2.56,steel),(2.42,honey),(.702,red),(.16,teal)]:
   box(0,1.664,z,12,.169,.132,c)
  for i in range(-12,13):cyl(i*.355,1.63,.368,.024,.694,teal)
  for x in [-2.4,2.4]:
   for i in range(6):
    box(x,1.174,.17+i*.179,1,.54,.17,wood)
   lamp(x,1.075,1.434)
   box(x,1.1,2,1.1,.3,.39,steel,.034)
   for j in range(12):
    box(x-.489+j*.091,.931,2,.056,.04,.24,brass if j%2 else red)
rooms=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['lobby','hall','kitchen','terrace','cabin','station']
# Extra cameras for the ensemble player. Never replace the original plates.
ensemble = '--ensemble' in rooms
if ensemble:
 rooms.remove('--ensemble')
 if not rooms: rooms = ['station','hall','terrace','lobby','kitchen','cabin']
 s.render.resolution_percentage=67
 s.render.image_settings.quality=91
 s.render.use_persistent_data=True
 s.cycles.samples=5
for room in rooms:
 bpy.ops.object.select_all(action='SELECT')
 bpy.ops.object.delete(use_global=False)
 box(0,-1.221,-.086,12,6.5,.11,'927861',0)
 for i in range(-7,8):
  for j in range(-4,4):
   col=random.choice(['deb58a','e8b78d','f6ce9e']) if room!='station' else random.choice(['83929b','999c9d','74919c'])
   if room=='cabin':col=random.choice(['b86a45','ac5432','b95936'])
   box(i*.625,j*.625,-.028,.621,.621,.056,col,.006)
 if room in ('lobby','hall'):lobby(room=='hall')
 elif room=='kitchen':kitchen()
 else:outside(room)
 light((-3,-1,4),(.7,1,0),368,3,(1,.82,.67))
 light((3,-2,3),(0,1,.88),146,2,(.6,.8,1))
 bpy.ops.object.light_add(type='SUN',location=(-4,-2,6))
 sun=bpy.context.object;sun.data.energy=1.91;sun.data.angle=.08;sun.data.color=(1,.87,.72);aim(sun,(0,1,0))
 bpy.ops.object.camera_add()
 cam=bpy.context.object;s.camera=cam
 if ensemble:
  # Keep camera parameters in sync with the world-space projector.
  def view(name, pos, target, lens):
   cam.location=pos
   cam.data.lens=lens
   aim(cam,target)
   s.render.filepath=str(out/(room+name+'.webp'))
   bpy.ops.render.render(write_still=True)
  view('high',(0,-3.4,4.54),(0,0,.58),44)
  for side in [-1,1]:
   view('left' if side<0 else 'right',(side*2.98,-3.56,1.46),(0,0,.95),42)
  if room in ('hall','terrace','station'):
   for index in range(33):
    x=(index-16)*.058
    view('rail'+str(index),(x,-4.29,.84),(x*.46,0,.808),40)
  continue
 for idx,pos in enumerate([(0,-5.28,1.278),(1.85,-4.59,.493),(-1.54,-4.67,1.734)]):
  cam.location=pos;cam.data.lens=48 if idx==0 else 45
  aim(cam,(0,0,.836))
  s.render.filepath=str(out/(room+str(idx)+'.webp'))
  bpy.ops.render.render(write_still=True)
