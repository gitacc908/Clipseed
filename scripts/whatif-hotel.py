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
def coast(wide=False):
 sky=mat('72ccfe').node_tree.nodes['Principled BSDF']
 sky.inputs['Emission Color'].default_value=(.26,.64,1,1)
 sky.inputs['Emission Strength'].default_value=.86
 if night:
  sky.inputs['Emission Color'].default_value=(.009,.018,.132,1)
  moon=mat('effaff').node_tree.nodes['Principled BSDF']
  moon.inputs['Emission Color'].default_value=(.71,.89,1,1)
  moon.inputs['Emission Strength'].default_value=2.1
  ball(6.3,27,5.38,1.17,1.17,1.17,'effaff')
  rng=random.Random(155)
  for i in range(88):
   r=rng.uniform(.014,.044)
   ball(rng.uniform(-17,17),31,rng.uniform(1,12),r,r,r,'effaff')
 box(0,36,8,240 if wide else 110,1,45,'72ccfe',0).visible_shadow=False
 box(0,15,-.693,190 if wide else 100,37,.25,'1896ad')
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
# The reverse of the hotel windows. The jetty, cliffs, sea stacks and
# lighthouse share the horizon and sky visible from the terrace.
def vista():
 coast()
 glass=mat('fff9b1').node_tree.nodes['Principled BSDF']
 glass.inputs['Emission Color'].default_value=(1,.62,.17,1)
 glass.inputs['Emission Strength'].default_value=4 if night else .31
 for j in range(3):
  x,y,z= -5.9-j,12+j*2,1.34-.36*j
  ball(x,y,-1.01,2.3,1.9,z+1,'914654')
  ball(x,y,z-.24,1.77,1.83,.37,'42946e')
 for j in range(6):
  z=1.2+.44*j
  bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=.67-.044*j,radius2=.626-.044*j,depth=.448,location=(-5.91,12,z))
  obj(white if j%2==0 else red,(1,1,1),.019)
 cyl(-5.91,12,3.67,.656,.12,steel)
 cyl(-5.91,12,3.98,.384,.54,'fff9b1')
 for j in range(8):
  a=j*pi/4
  cyl(-5.91+.41*sin(a),12+.41*cos(a),3.98,.036,.58,steel)
 bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=.621,radius2=.05,depth=.66,location=(-5.91,12,4.577))
 obj(red,(1,1,1),.022)
 cyl(-5.91,12,5,.039,.52,brass)
 for j in range(9):
  box(-6+j*.651,8.9,-.201,.65,1,.159,wood)
  for y in (8.57,9.27):
   cyl(-6+j*.651,y,-.207,.077,.96,wood)
   cyl(-6+j*.651,y,.214,.088,.097,white)
 for i in range(4):
  ball(5.3+i*1.28,8+i*.6,-.37,1,1,.92+i*.61,'b36249')
  ball(5.3+i*1.28,8+i*.6,.36+i*.61,.71,.78,.21,'238465')
 for k in [-1,1]:
  box(1.63*k-.19,-.23,1.32,.119,.16,4,wood,.014)
  box(1.63*k-.19,-.23,1.32,.066,.21,4,honey,.009)
 box(0,-.29,.57,4,.23,.16,wood,.021)
# The same coastal site seen from the lift line or from below the upper balcony.
# Coordinates are in metres so the hanging cabin can keep its scale and shadows.
def exterior(cable=False):
 coast(wide=True)
 if not cable:
  for i in range(12):
   x=-16-i*2.6
   ball(x,19,-.51,3.24,4.55,1.4+sin(i*2.871)*1.19,'515677')
  for j in range(5):
   ball(-27+j*.97,18,5.12+sin(j*.85)*.66,1.66,1.33,.63+sin(j*.67)*.41,'fff7ed')
  if night:
   ball(-29,18,7.75,1.29,1.29,1.29,'effaff')
   field=random.Random(201)
   for i in range(201):
    r=field.uniform(.019,.051)
    ball(field.uniform(-61,-13),25,field.uniform(.2,17),r,r,r,'effaff')
 rng=random.Random(971)
 for i in range(12):
  y=rng.uniform(.7,11)
  x=rng.uniform(-1,14)
  h=rng.uniform(.04,1.12)
  r=rng.uniform(.42,1.32)
  ball(x,y,-.74,.96*r,r,h,'665675')
  if h>.75:
   ball(x,y,-.77+h,.52*r,.6*r,.12,'67785c')
 # Columnar rock, descending to shoals.
 for j in range(10):
  y=1.8+j*.73
  for i in range(9):
   x=-.76-i*.74+rng.uniform(-.34,.28)
   h=2.23+min(2.71,i*.92+.51*j)+rng.uniform(-.62,.2)
   bpy.ops.mesh.primitive_cone_add(vertices=7,radius1=.83,radius2=.48,depth=h+1,location=(x,y,(h-1)/2))
   obj(rng.choice(['853c47','a5533b','723e42','9b554d']),(1,1,1),.047)
   ball(x,y,h,.49,.52,.09,'608048')
 box(-5.12,5.43,4.06,6.65,6.14,.66,'81505b',.15)
 box(-5.12,5.43,4.405,6.69,6.17,.14,'539461',.06)
 for i in range(17):
  x=rng.uniform(-8.5,-1.87);y=rng.uniform(2.17,2.66)
  ball(x,y,4.4,.36,.24,.22,'5c9539')
  if i%3==0:ball(x,y-.17,4.58,.075,.085,.095,red)
 if cable:
  # At the dock the trolley is above the outer end of the platform.
  for x in [-2.75,-1.24]:
   for y in [1.12,2.54]:
    box(x,y,3.25,.16,.17,3.78,teal)
    box(x,y,3.54,.19,.2,.23,steel)
    for z in (3.51,3.59,4.11):
     cyl(x,y-.092,z,.029,.035,brass).rotation_euler.x=pi/2
    if x==-1.24:box(-1.93,y,3.63,.18,.14,1.89,steel).rotation_euler.y=.79
  box(-2.51,1.97,4.495,3.22,1.98,.21,wood,.021)
  box(-2.51,.98,4.473,3.27,.11,.22,steel)
  for i in range(14):
   box(-3.99+i*.226,.911,4.48,.105,.035,.19,brass).rotation_euler.y=.33
  for i in range(8):
   box(-2.41+i*.192,1.94,4.614,.188,1.98,.042,honey)
  for z in (4.94,5.5):box(-2.36,2.84,z,2.58,.109,.091,red)
  for x in [-3.5,-2.78,-2.23,-1.87,-1.32]:cyl(x,2.82,5.032,.039,.967,teal)
  for y in [1.19,2.795]:
   box(-2.97,y,5.85,.21,.201,2.59,teal)
   box(-2.34,y,7.18,1.64,.18,.15,steel)
   box(-2.68,y,6.826,.15,.149,.97,honey).rotation_euler.y=.779
  box(-2.88,2.04,7.39,2.67,2.46,.26,red,.068)
  box(-2.88,2.04,7.235,2.63,2.42,.079,brass,.028)
  lamp(-2.91,.985,6.33)
 else:
  # Set the inn back from the terrace. The warm pass has a single light
  # source on the terrace. The water, masonry and rocks receive its bounce.
  box(-4.98,5.87,5.73,4.87,3.14,2.55,'ffe1a9',.073)
  box(-4.98,5.85,7.059,5.22,3.63,.16,wood)
  for x in [-6.77,-5.61,-4.44,-3.32]:
   for y in [4.29]:
    box(x,y,5.647,.818,.14,1.74,white,.031)
    box(x,y-.11,5.65,.67,.099,1.57,teal)
    for z in (5.26,5.68,6.11):
     box(x,y-.169,z,.7,.059,.05,white)
    box(x,y-.17,5.65,.044,.059,1.6,white)
  for y in [4.89,6.13,7.15]:
   box(-2.512,y,5.67,.1,.793,1.74,white)
   box(-2.436,y,5.684,.09,.641,1.56,teal)
  for k in [-1,1]:
   box(-4.98,5.861+k*.86,7.83,5.43,2.53,.21,red,.061).rotation_euler.x=-k*.68
  box(-4.03,5.019,7.49,.884,1,1.92,'ffebc6',.065)
  cyl(-4.03,4.478,7.952,.25,.145,teal).rotation_euler.x=pi/2
  bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=.87,radius2=.025,depth=.82,location=(-4.03,5.019,8.84),rotation=(0,0,pi/4))
  obj(red,(1,1,1),.037)
  for i in range(9):
   box(-7.19+i*.581,2.73,4.74,.573,.42,.52,'ffca94',.032)
   box(-7.19+i*.581,2.73,5.03,.574,.51,.09,white,.032)
  box(-2.366,3.77,4.74,.42,2.3,.52,'ffca94',.032)
  box(-2.366,3.77,5.03,.51,2.32,.09,white,.032)
  for x,y,r in [(-8.53,4.17,.87),(-8.15,3.26,.55),(-2.01,6.16,1.32),(-1.74,5.61,.6)]:
   cyl(x,y,4.8,r*.089,1.39,wood)
   for k in range(4):
    bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=r*(.59-.091*k),radius2=.074,depth=r*.98,location=(x,y,4.94+r*(.546+.367*k)))
    obj(['166346','24975a','3ca268','86bd4e'][k],(1,1,1),.037)
  for x in (-6.92,-2.946):
   cyl(x,3.49,5.388,.044,2.1,wood)
   ball(x,3.49,6.48,.756,.756,.24,red)
   for j in range(16):
    a=j*pi/8
    leaf=ball(x+.461*cos(a),3.49+.461*sin(a),6.48,.36,.15,.1,[white,'f9563c'][j%2])
    leaf.rotation_euler=(0,.36,a)
   plant(x,3.16,4.48,.143)

def timber_floor():
 # The planks and the lines live on the court, including during a dolly.
 box(0,-1.23,-.074,15,7.8,.13,wood,0)
 for i in range(-9,10):
  for j in range(-6,4):
   box(i*.668+(.335 if j%2 else 0),j*.69,-.029,.665,.686,.056,
       random.choice(['bd7548','dd985a','ce8a52','df9d5b','de995d']),.003)
def gym():
 timber_floor()
 box(0,2.86,2.45,16,.2,5.3,'edd7b1')
 box(0,2.71,.88,16,.12,1.76,'328783')
 for z,h,c in [(.064,.126,steel),(1.246,.091,'ffd669'),(1.34,.043,'f0613a'),(1.741,.054,teal)]:
  box(0,2.598,z,16,.096,h,c)
 glass=mat('a2e5fd').node_tree.nodes['Principled BSDF']
 glass.inputs['Emission Color'].default_value=(.21,.73,.95,1) if not night else (.014,.031,.15,1)
 glass.inputs['Emission Strength'].default_value=.51 if not night else .36
 for i in range(-6,7):
  x=i*1.24
  box(x,2.689,3,1.189,.071,2.141,white)
  box(x,2.631,3,1.081,.054,2.018,'a2e5fd')
  box(x,2.568,3,.041,.056,2.143,white)
  for z in [2.59,3.36]:
   box(x,2.564,z,1.203,.042,.046,white)
  if i%3==1:
   for h,d,c in [(4.4,.211,teal),(1.201,.253,steel)]:
    box(x,2.506,h*.5,.199,d,h,c)
 for x in [-3.21,3.23]:
  for j in range(3):
   y=1.645+j*.298
   box(x,y,.139+j*.225,3.965,.298,.252,'336376')
   box(x,y-.058,.296+j*.225,4.011,.375,.067,honey)
   box(x,y-.234,.25+j*.225,4,.053,.047,brass)
  for i in range(5):
   x0=x+i*.821-1.633
   box(x0,2.24,1.033,.723,.325,.661,red,.079)
   box(x0,2.021,.821,.758,.51,.104,'ea5438',.044)
   box(x0,2.07,1.137,.587,.062,.316,'eb6957',.035)
 # Court centre, school colours and a simple net.
 for x in (-2.51,2.51):box(x,-.7,.001,.044,6.18,.003,white,0)
 for y in (-1.22,1.24):
  box(0,y,.002,14,.064,.003,'ffffed',0)
  box(0,y+.139,.002,14,.027,.003,teal,0)
 cyl(0,.00,.002,1.221,.004,'ffecca',0)
 cyl(0,.00,.006,1.161,.003,'277680',0)
 cyl(0,.00,.009,1.081,.003,'3a98a3',0)
 for k in [-1,1]:
  box(k*.18,0,.013,.126,.91,.005,'fff4b2',0).rotation_euler.z=k*.46
 box(0,2.418,1.168,1.103,.268,2.33,'2a476a',.085)
 for z in [.19,.68,1.15]:box(0,2.288,z,1.03,.061,.063,'557391')
 box(0,2.292,2.198,1.699,.121,1.108,steel,.031)
 box(0,2.211,2.198,1.586,.062,.977,white,.024)
 for x in [-.316,.316]:box(x,2.165,2.086,.044,.021,.411,red)
 for z in [1.88,2.268]:box(0,2.164,z,.672,.019,.041,red)
 box(0,2.041,1.903,.175,.32,.064,steel)
 bpy.ops.mesh.primitive_torus_add(major_radius=.318,minor_radius=.028,location=(0,1.777,1.931))
 obj(red,(1,1,1))
 for j in range(12):
  a=j*pi/6
  x,y=.259*cos(a),1.777+.259*sin(a)
  strand=cyl(x,y,1.742,.009,.41,white)
  strand.rotation_euler=(.26*sin(a),-.26*cos(a),0)
 for i in range(4):
  bpy.ops.mesh.primitive_torus_add(major_radius=.298-i*.031,minor_radius=.008,location=(0,1.777,1.86-i*.1))
  obj(white,(1,1,1))
 for k in [-1,1]:
  for i in range(4):
   x=k*(1.48+.419*i)
   mesh=bpy.data.meshes.new('flag')
   mesh.from_pydata([(x-.17,2.369,1.901),(x+.17,2.369,1.901),(x,2.369,1.478)],[],[(0,1,2)])
   o=bpy.data.objects.new('flag',mesh);s.collection.objects.link(o)
   o.data.materials.append(mat([red,white,brass,'61b1a2'][i]))
def corridor():
 # The same school colours continue from the gym. Lockers and recessed
 # classroom doors are separate planes for the dolly along the hallway.
 teal_wall='285674'
 wall_tile='f4e3b8'
 box(0,2.426,1.931,18,.267,4.379,wall_tile)
 box(0,2.266,.453,18,.105,.913,teal_wall)
 box(0,2.166,.941,18,.079,.063,brass)
 box(0,2.141,.069,18,.099,.138,steel)
 box(0,.421,3.765,17,6,.123,'decead')
 for k in range(-3,4):
  x=2.714*k-.486
  box(x,1.343,3.593,1.987,.539,.016,white)
  box(x,2.205,2.835,2.593,.158,.71,teal_wall)
  for j in [-1,0,1]:
   box(x+j*.834,2.051,2.839,.784,.148,.639,'8dd4dd',.024)
   box(x+j*.834-.159,1.961,2.954,.226,.048,.12,'c2f4ea',.009).rotation_euler.y=-.345
  if k%3==0:
   box(x,2.148,1.251,1.802,.181,2.516,teal_wall,.031)
   for side in [-1,1]:
    dx=x+.409*side
    box(dx,2,1.236,.796,.196,2.393,'c86338',.023)
    box(dx,1.867,1.819,.587,.094,.841,brass,.037)
    box(dx,1.794,1.805,.486,.066,.741,'6296b0',.041)
    box(dx,1.795,.252,.744,.146,.284,'ad4937')
    box(dx-side*.27,1.788,1.073,.086,.168,.446,steel,.03)
    box(dx,1.719,1.067,.712,.103,.087,white)
    box(dx-.118,1.752,1.871,.082,.033,.469,'b4dae4',.013).rotation_euler.y=.45
   box(x,2.113,2.562,.586,.453,.136,red)
  else:
   box(x,2.079,.987,2.52,.581,1.963,steel,.019)
   box(x,1.783,.069,2.505,.15,.091,teal_wall)
   for j in range(5):
    dx=x+(j-2)*.497
    tint=['428f99','328499','398c9b','4a9caa','35849c'][(j+3*k)%5]
    box(dx,1.76,1.035,.485,.09,1.82,tint,.02)
    box(dx,1.714,1.782,.189,.031,.068,'f6d494',.012)
    for z in [1.535,1.582,1.629,.294,.341,.388]:
     box(dx,1.699,z,.293,.03,.026,'204964',.006)
    box(dx-.135,1.695,1.022,.104,.033,.217,teal_wall)
    ball(dx-.13,1.65,1.022,.044,.061,.043,brass)
    if j==2 and k==1:
     box(dx,1.687,1.323,.193,.024,.229,white,.014).rotation_euler.y=-.169
     cyl(dx,1.643,1.419,.04,.052,red).rotation_euler.x=pi/2
  if k in [-1,1]:
   light((x,.56,3.235),(x,2,1.113),67,1.79,(.63,.83,1))
 for i in range(-20,20):
  for j in range(-5,6):
   tile=['ece7d9','c0d7ce','e9dbcb','e6dcd4'][(i+j*3)%4]
   if j in [-3,2]:tile='318186' if i%2 else '529c9e'
   box(i*.557,.555*(j+.5),-.026,.551,.55,.051,tile,.004)
 for x in [-3.3,3.84]:
  for k in [-1,1]:
   box(x+.69*k,1.176,.173,.071,.383,.35,steel)
  for j in range(3):
   box(x,1.065+j*.146,.381,1.932,.138,.059,honey,.022)
def stage():
 timber_floor()
 box(0,3.82,2,19,.34,6,'291943')
 for i in range(-24,25):
  x=i*.232
  box(x,3.19,1.862,.263,.487,3.764,'491a4c',.067)
  cyl(x,2.938+.12*cos(i*1.8),1.88,.161,3.77,'721b4d' if i%2 else '971e42')
 for k in [-1,1]:
  for j in range(3):
   for i in range(10):
    x=k*(1.771+.359*j+i*.153)
    cyl(x,1.688-.544*j+.089*sin(i*2.15),1.971,.17,4.13,red if i%2 else 'b52134')
   box(k*(2.12+.46*j),1.29-.544*j,3.686,1.871,.441,.369,brass,.04)
  for i in range(8):
   x=k*(1.74+.018*i)
   y=1.478-.006*i
   ball(x,y,1.21+.025*i,.297,.087,.091,brass)
  cyl(k*3.35,-.019,1.8,.354,3.601,wood)
  for z in [.23,1.12,2.67,3.16]:cyl(k*3.35,-.019,z,.379,.16,brass)
  light((k*2.14,.167,2.64),(0,.32,0),124,1.36,(1,.52,.19))
 bulb=mat('ffe9a7').node_tree.nodes['Principled BSDF']
 bulb.inputs['Emission Color'].default_value=(1,.614,.194,1)
 bulb.inputs['Emission Strength'].default_value=4
 for j in range(34):
  x=-3.18+j*.193
  z=2.647+.188*cos(x*2.18)
  cyl(x,1.94,z+.105,.014,.214,steel)
  ball(x,1.934,z,.044,.044,.044,'ffe9a7')
 for j in range(-8,9):
  x=j*.619
  box(x,1.985,.052,.481,.152,.122,steel,.031)
  ball(x,1.898,.072,.184,.054,.035,'ffe9a7')
  if j%3==0:light((x,1.933,.182),(x,2.939,1.342),18,.54,(1,.357,.121))
 for x in [-1.4,0,1.4]:
  for k in [-1,1]:box(x,0,.012,.21,.036,.002,'ffedc4',0).rotation_euler.z=k*.756
 for j in range(14):
  a=-2.55+.391*j
  ball(a,1.783,3.058+.28*cos(a*2.32),.67,.62,.56,red)
def court():
 coast()
 # Low garden wall with a coping. It stays behind the bench plane.
 box(0,2.174,.33,3.473,.196,.648,'e5b68c',.013)
 for row in range(6):
  n=8+row%2
  for i in range(n):
   wide=.432 if row%2==0 or i>0 and i<n-1 else .216
   x=(i-(n-1)/2)*.432
   if wide<.3:x+=.108 if i==0 else -.108
   box(x,2.083,.057+row*.108,wide-.008,.089,.102,['ac473b','cb6350','b95243','da7955','b4503b'][(i*29+row*7)%5],.006)
 box(0,2.149,.681,3.596,.335,.082,'d99b67',.015)
 for i in range(8):box(-1.523+i*.435,2.117,.728,.431,.298,.03,'f2ce91',.004)
 box(0,6.23,.024,20,.34,.212,teal)
 for i in range(-15,16):
  box(i*.69,4.39,.011,.701,4.839,.021,'eac686',0)
  box(i*.69,9.1,2.438,.698,.24,4.88,'dd8656' if i%5 else 'c3583e')
  if i%5:
   for z in [1.427,3.59]:
    box(i*.69,8.957,z,.616,.24,1.431,white)
    box(i*.69,8.802,z,.493,.061,1.319,'6bb6ce')
    box(i*.69,8.748,z+.21,.552,.058,.051,white)
    box(i*.69,8.731,z-.665,.679,.191,.083,teal)
 box(0,8.8,4.86,22,.665,.226,red)
 box(0,8.91,2.59,22,.419,.103,white)
 box(0,8.215,1.231,2.181,1.56,2.46,teal)
 box(0,7.281,2.484,2.73,2.27,.174,red)
 for i in range(3):
  box(0,6.914+.344*i,.131*i,2.66,.571,.162,white)
 for k in [-1,1]:
  box(.481*k,7.369,1.363,.93,.143,1.998,'50a6a5')
  box(.481*k,7.273,1.603,.776,.061,1.231,'93d4e8')
  cyl(.139*k,7.221,1.411,.032,.48,brass)
  for j in range(6):
   x=(.889+1.12*j)*k;y=3.171+.97*cos(j*2.111)
   box(x,y,.171,1.124,.518,.341,'9e453b',.03)
   for i in range(4):
    ball(x+(i-2)*.34,y,.561,.352,.254,.379+random.uniform(-.13,.1),'6bb340' if i%2 else '3c9855')
   if j%2==1:
    cyl(x,y,1.32,.145,2.64,wood)
    for i in range(6):
     ball(x+.587*cos(i*1.6),y+.382*sin(i*2.17),2.421+.416*i%1.17,.772,.717,.85,['a0c541','72b043','41875c'][i%3])
  for x in [1.66,2.51,3.4]:
   box(k*x,1.361,.172,.062,.539,.397,teal)
  for j in range(4):
   box(k*2.51,1.133+.122*j,.426,2,.115,.079,honey,.026)
   box(k*2.51,1.591,.509+j*.128,2,.074,.119,honey,.021)
  for x in [1.71,3.3]:
   box(k*x,1.674,.451,.064,.051,.899,teal)

def theater():
 # Reverse angle from the boards. The light rig also supplies a POV for
 # someone lying on the stage, so the audience can share the fall.
 timber_floor()
 for c,tint in [('fffde1',(1,.777,.39,1)),('c7e8fe',(.51,.72,1,1))]:
  lamp=mat(c).node_tree.nodes['Principled BSDF']
  lamp.inputs['Emission Color'].default_value=tint
  lamp.inputs['Emission Strength'].default_value=5 if night else 2.3
 box(0,10.59,2.26,18,.316,8,'321938')
 box(0,2.66,4.795,14,16,.65,'452142')
 for x in range(-10,11):
  box(x*.62,2.1,4.42,.5,14,.106,'6a2d3d',.016)
  box(x*.62+.253,2.1,4.373,.021,14,.036,'f2b371')
 for y in [-2.213,1.45,4.44,7.688]:
  for z in [3.611,3.933]:
   box(0,y,z,12,.072,.072,steel)
  for j in range(-10,11):
   box(j*.483,y,3.764,.039,.036,.491,'7976a2').rotation_euler.y=.787 if j%2 else -.787
  for i in [-2,-1,0,1,2]:
   x=i*1.44+.14
   box(x,y,3.499,.058,.054,.572,steel)
   objLamp=cyl(x,y,3.251,.238,.6,steel,.027)
   objLamp.rotation_euler.x=-.56 if y<0 else .56
   side=1 if y<0 else -1
   for dz,sz,c in [(.227,.267,'c27248'),(.276,.265,'291e42'),(.314,.214,'fffde1' if i%2 or y>5 else 'c7e8fe')]:
    face=cyl(x,y+dz*side*.531,3.251-.847*dz,sz,.049,c)
    face.rotation_euler.x=objLamp.rotation_euler.x
  light((0,y,2.951),(0,y,0),94,2.13,(1,.6,.33))
 if room=='ceiling':
  return
 # Sloped auditorium, two aisles. Large seats are shared instances.
 box(0,6.34,.04,15,7.698,.29,'4c2542')
 for row in range(8):
  z=row*.173-.03
  y=2.823+row*.929
  box(0,y,z,14,.949,.252,'70233f')
  for i in range(-8,9):
   x=i*.67+row%2*.04
   if abs(i)==3:
    box(x,y-.412,z+.136,.535,.04,.009,'fffde1')
    continue
   box(x,y,z+.42,.581,.438,.165,'bd3436',.073)
   box(x,y+.237,z+.689,.634,.198,.839,'96203d',.083)
   box(x,y+.119,z+.826,.58,.055,.528,'d44542',.024)
   box(x+.322,y,z+.568,.074,.408,.081,honey)
 for x in [-5.84,5.84]:
  box(x,6.17,1.724,.172,9,5,'70414a')
  for j in range(5):box(x*.971,2.364+j*1.479,2,.232,.243,4,brass)
  light((x*.31,4,2.948),(x*.54,7,1.1),173,2.8,(1,.532,.351))
 for x in [-3.74,0,3.74]:
  box(x,10.391,2.821,2.98,.219,1.063,steel)
  box(x,10.217,2.821,2.823,.113,.903,'6d83b6')
  for j in range(6):
   box(x+j*.5-1.25,10.134,2.587,.348,.145,.27,'291e3a')
   ball(x+j*.5-1.25,10.064,2.587,.098,.059,.092,'fffde1')
 for x in [-2.13,2.13]:
  for j in range(10):cyl(x+j*.077,1.723+.023*cos(j),1.696,.133,3.473,red if j%2 else '942036')
 for k in range(-11,12):
  box(k*.28,1.631,.048,.268,.146,.111,'883651')
  ball(k*.28,1.675,.093,.086,.046,.049,'fffde1')

other_sets={'gym':gym,'corridor':corridor,'stage':stage,'court':court}
crane = '--crane' in rooms
if crane: rooms.remove('--crane')
resume = '--resume' in rooms
if resume: rooms.remove('--resume')
night = '--night' in rooms
if night:
 rooms.remove('--night')
 s.world.node_tree.nodes['Background'].inputs[0].default_value=(.085,.14,.46,1)
 s.world.node_tree.nodes['Background'].inputs[1].default_value=.16
ensemble = '--ensemble' in rooms or crane or night or any(r in rooms for r in ['vista','coast','line','house','ceiling',*other_sets])
if ensemble:
 if '--ensemble' in rooms: rooms.remove('--ensemble')
 if not rooms: rooms = ['station','hall','terrace','lobby','kitchen','cabin']
 s.render.resolution_percentage=67
 s.render.image_settings.quality=91
 s.render.use_persistent_data=True
 s.cycles.samples=5
for room in rooms:
 bpy.ops.object.select_all(action='SELECT')
 bpy.ops.object.delete(use_global=False)
 if room in other_sets:
  random.seed(331)
 if room in ['house','ceiling']:
  random.seed(329)
  theater()
 elif room in ['coast','line']:
  exterior(room=='line')
 elif room=='vista':
  vista()
 else:
  box(0,-1.221,-.086,12,6.5,.11,'927861',0)
 for i in range(-7,8) if room not in ['vista','coast','line','gym','stage','house','ceiling','corridor'] else range(0):
  for j in range(-4,4):
   col=random.choice(['deb58a','e8b78d','f6ce9e']) if room!='station' else random.choice(['83929b','999c9d','74919c'])
   if room=='cabin':col=random.choice(['b86a45','ac5432','b95936'])
   box(i*.625,j*.625,-.028,.621,.621,.056,col,.006)
 if room in other_sets:other_sets[room]()
 elif room in ('lobby','hall'):lobby(room=='hall')
 elif room=='kitchen':kitchen()
 elif room not in ['vista','coast','line','house','ceiling']:outside(room)
 light((-3,-1,4),(.7,1,0),368,3,(1,.82,.67))
 light((3,-2,3),(0,1,.88),146,2,(.6,.8,1))
 bpy.ops.object.light_add(type='SUN',location=(-4,-2,6))
 sun=bpy.context.object;sun.data.energy=1.91;sun.data.angle=.08;sun.data.color=(1,.87,.72);aim(sun,(0,1,0))
 if night:
  for source in list(s.objects):
   if source.type=='LIGHT':source.data.energy=0
  light((-3.8,-.31,3.29),(.5,1,0),123,3.1,(.26,.44,1))
  light((2.7,1.35,3.13),(0,0,.3),101,1.6,(.42,.61,1))
  light((1.7,-2.25,2.1),(-1,2,1.4),59,2.2,(.44,.33,.86))
  sun.data.energy=.42;sun.data.color=(.21,.45,1);sun.data.angle=.14
 bpy.ops.object.camera_add()
 cam=bpy.context.object;s.camera=cam
 if ensemble:
  # Keep camera parameters in sync with the world-space projector.
  def view(name, pos, target, lens):
   cam.location=pos
   cam.data.lens=lens
   aim(cam,target)
   file = out/(room+name+('-night' if night else '')+'.webp')
   if resume and file.is_file():
    with file.open('rb') as f:
     header=f.read(12)
    if header[:4]==b'RIFF' and header[8:]==b'WEBP' and int.from_bytes(header[4:8],'little')+8==file.stat().st_size:
     return
   s.render.filepath=str(file)
   bpy.ops.render.render(write_still=True)
  # The drop changes camera height, distance and azimuth at a fixed
  # focal length. The action plane stays put at y=0. Separate filenames
  # keep earlier locked cameras intact. See projector() in camera.ts.
  if crane:
   for index in range(33):
    t=index/32
    view('crane'+str(index),(-.81+1.68*t,-4.95+1.11*t,1.67-1.47*t),(0,0,.81+.014*t),39)
   continue
  if room=='ceiling':
   view('0',(.16,-.177,.24),(-.11,.584,4.62),25)
   continue
  if room=='house':
   view('0',(0,-5.28,1.278),(0,0,.836),48)
   continue
  if room=='line':
   view('0',(1,-8.8,6.56),(0,2.06,4.72),39)
   continue
  if room=='coast':
   if night:light((-10,-1,10),(-4,3.3,5.6),338,5,(.28,.52,1))
   view('0',(4.21,-9.2,5.8),(-3.72,3.5,4.22),30)
   # Locked camera, extra bounce on the cliff as the light comes on.
   light((-4.3,2.7,5.67),(-4.36,4.31,5.612),848,1.6,(1,.54,.079))
   light((-3.94,.42,5.34),(-4.3,2.32,2.5),1175,2,(1,.44,.066))
   light((-.41,1.28,4.71),(-2.38,2.69,2.19),855,2,(1,.56,.105))
   view('lit',(4.21,-9.2,5.8),(-3.72,3.5,4.22),30)
   continue
  if room=='vista':
   view('0',(0,-4.16,1.54),(-.62,8.35,1.64),39)
   continue
  if night or room in other_sets:
   for i,pos in enumerate([(0,-5.28,1.278),(1.85,-4.59,.493),(-1.54,-4.67,1.734)]):
    view(str(i),pos,(0,0,.836),48 if i==0 else 45)
  view('high',(0,-3.4,4.54),(0,0,.58),44)
  for side in [-1,1]:
   view('left' if side<0 else 'right',(side*2.98,-3.56,1.46),(0,0,.95),42)
  if room in ('hall','terrace','station','court','gym','corridor'):
   for index in range(33):
    x=(index-16)*.058
    view('rail'+str(index),(x,-4.29,.84),(x*.46,0,.808),40)
  continue
 for idx,pos in enumerate([(0,-5.28,1.278),(1.85,-4.59,.493),(-1.54,-4.67,1.734)]):
  cam.location=pos;cam.data.lens=48 if idx==0 else 45
  aim(cam,(0,0,.836))
  s.render.filepath=str(out/(room+str(idx)+'.webp'))
  bpy.ops.render.render(write_still=True)
