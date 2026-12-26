let lines=`0 This guy|got paid|to get|rid of rats.
2.12 So why|on earth|is he|letting this|one go?
4.42 Well,|in 1902,
6.02 the French|authorities|in Hanoi|had a|rat problem.
8.7 They'd built|a whole|network of|sewers|under the|city.
11.34 And to|a rat,
12.18 that was|basically|a private|highway,
14.13 with a|free buffet|at every|exit.
16.13 So the city|offered|a reward.
17.87 Bring in|a dead rat,
19.02 get paid.
19.7 Now imagine|being the guy|who has to|count|all those|dead rats.
23.56 So instead,|they let you|bring in|just the|tail.
26.19 And that's|when things|got weird.
27.91 Officials|started|spotting rats|just outside|the city,
30.35 without tails.
31.46 See,
31.99 a dead rat|pays you|once.
33.82 But let it go,|and pretty soon,
35.44 you've got|a whole|litter of|little|paychecks.
37.74 And some|people figured,
38.99 why wait|around for|that to happen?
40.63 When inspectors|went looking,
42.12 they found|entire|rat farms.
44.49 The city|was paying|people to|raise|the one thing|it wanted|gone.
48.3 end`.split('\n'),words=[]
for(let i=0;i<lines.length-1;i++){let l=lines[i],t=parseFloat(l),w=l.slice(l.indexOf(' ')+1).split('|');w.forEach((s,j)=>words.push([t+(parseFloat(lines[i+1])-t)*j/w.length,s]))}

import * as D from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const W=+new URLSearchParams(location.search).get('w'),H=W*16/9,render=new D.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),cam=new D.PerspectiveCamera(44,W/H,.04,90)
render.setSize(W,H);render.shadowMap.enabled=true;render.shadowMap.type=D.PCFShadowMap
const out=document.createElement('canvas');out.width=W;out.height=H;const c=out.getContext('2d')
let gl=render.getContext();console.log(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL))
const {sin,cos,PI,abs,max,min,pow}=Math,black=0x201827,iv=0xfff6da,red=0xdb3324,gold=0xffac22,teal=0x10726f,V=(...p)=>new D.Vector3(...p),up=V(0,1,0),cl=x=>min(1,max(0,x)),sm=x=>cl(x)**2*(3-2*cl(x)),mx=(a,b,p)=>a+(b-a)*p
let seed=19,rnd=()=>((seed=seed*16807%2147483647)/2147483647),t=0,s
const ball=new D.SphereGeometry(1,24,16),cube=new D.BoxGeometry(),rod=new D.CylinderGeometry(1,1,1,28),mats=new Map()
function mat(col){if(col.isMaterial)return col;if(!mats.has(col))mats.set(col,new D.MeshStandardMaterial({color:col,roughness:.65}));return mats.get(col)}
function obj(p,g,m,x,y,z,a=1,b=a,d=a){let o=g?new D.Mesh(g,mat(m)):new D.Group();p.add(o);o.position.set(x,y,z);o.scale.set(a,b,d);o.castShadow=o.receiveShadow=!!g;return o}
const group=(p,x=0,y=0,z=0,k=1)=>obj(p,null,0,x,y,z,k),O=(p,m,x,y,z,...a)=>obj(p,ball,m,x,y,z,...a),B=(p,m,x,y,z,w,h,d,r)=>r?obj(p,new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z):obj(p,cube,m,x,y,z,w,h,d),C=(p,m,x,y,z,r,h)=>obj(p,rod,m,x,y,z,r,h,r)
function span(o,a,b){o.position.lerpVectors(a,b,.5);o.scale.y=a.distanceTo(b);o.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());return o}
function line(p,m,a,b,r){return span(C(p,m,0,0,0,r,1),V(...a),V(...b))}
function edge(o,k=1.05){let b=new D.Mesh(o.geometry,new D.MeshBasicMaterial({side:D.BackSide,color:0x190e21}));o.add(b);b.scale.setScalar(k);return o}
function canvas(w,h,fn){let a=document.createElement('canvas');a.width=w;a.height=h;fn(a.getContext('2d'));let map=new D.CanvasTexture(a);map.colorSpace=D.SRGBColorSpace;return map}
function label(p,str,x,y,z,w,h,col='#fff2c6',bg='#352435'){
 let map=canvas(768,256,g=>{g.fillStyle=bg;g.fillRect(0,0,768,256);g.strokeStyle=col;g.lineWidth=6;g.strokeRect(16,16,736,224);g.font='bold 142px Arial';g.textAlign='center';g.fillStyle=col;g.fillText(str,384,178,682)})
 return obj(p,new D.PlaneGeometry(w,h),new D.MeshBasicMaterial({map}),x,y,z)}
const haze=canvas(128,128,g=>{let a=g.createRadialGradient(64,64,0,64,64,64);a.addColorStop(0,'white');a.addColorStop(.38,'#ffffff4a');a.addColorStop(1,'#ffffff00');g.fillStyle=a;g.fillRect(0,0,128,128)})
function glow(p,x,y,z,d,color=0xffb74b){let o=new D.Sprite(new D.SpriteMaterial({map:haze,blending:D.AdditiveBlending,color,depthWrite:false,opacity:.48}));p.add(o);o.position.set(x,y,z);o.scale.setScalar(d)}
function shadow(p,w,d){let o=obj(p,new D.PlaneGeometry(w,d),new D.MeshBasicMaterial({transparent:true,map:haze,color:0x1c1021,opacity:.68,depthWrite:false}),0,.009,0);o.rotation.x=-PI/2;o.castShadow=false}
function money(p){let g=group(p);edge(C(g,0xbd6714,0,0,0,.32,.088)).rotation.x=PI/2;C(g,gold,0,0,.04,.27,.04).rotation.x=PI/2;B(g,0x9b4110,0,0,.064,.14,.14,.02);B(g,0xffef83,0,0,.08,.083,.083,.02);glow(g,0,0,.1,1);return g}
function human(off){
 let root=group(s),body=group(root),head=group(body,0,1.23,0),coat=off?0x285081:0xff6520
 shadow(root,2,1.1);edge(B(body,coat,0,.34,0,.94,1.04,.68,.29))
 B(body,off?0x192646:0xac3311,0,.36,.344,.018,.63,.018)
 for(let j=0;j<4;j++)O(body,gold,.046,.12+j*.158,.35,.032)
 for(let d of [-1,1])B(body,iv,.108*d,.662,.34,.23,.137,.036,.01).rotation.z=d*.6
 B(body,off?gold:0x9d3416,.263,.455,.323,.2,.066,.038)
 edge(O(head,new D.MeshStandardMaterial({color:0xfff8f2,emissive:0x767276}),0,0,0,.664,.646,.639),1.068)
 let eyes=[],arms=[],legs=[]
 for(let d of [-1,1]){
 let eye=group(head,d*.204,.021,.61);eye.rotation.y=d*.28
 let pupil=O(eye,black,0,0,.014,.064,.106,.034);O(pupil,0xffffff,.25,.42,.92,.22)
 let brow=B(head,black,d*.2,.173,.587,.236,.048,.047,.018)
 eyes.push({eye,pupil,brow,d})
 for(let list of [legs,arms])list.push([C(root,black,0,0,0,.045,1),C(root,black,0,0,0,.045,1),O(root,black,0,0,0,.048),list===legs?O(root,black,0,0,0,.095,.064,.17):O(root,black,0,0,0,.096)])
 }
 let mouth=O(head,black,0,-.202,.614,.137,.039,.027),smile=obj(head,new D.TorusGeometry(.13,.023,8,22,2.45),black,0,-.117,.622);smile.rotation.z=3.48
 if(off){for(let j of [-1,1])O(head,black,j*.102,-.139,.65,.145,.048,.03).rotation.z=j*.21
 edge(C(head,0x182c51,0,.515,0,.65,.245));C(head,gold,0,.437,0,.662,.036);O(head,black,0,.37,.373,.583,.058,.423);O(head,gold,0,.529,.653,.087,.097,.026)}
 else{let hat=group(head,0,.356,0);hat.rotation.z=-.087;hat.rotation.x=-.074
 edge(obj(hat,new D.ConeGeometry(1,.524,48),0xe7a544,0,.26,0),1.035);C(hat,0x743117,0,0,0,1,.035)
 for(let k=0;k<26;k++)line(hat,0xb7772e,[0,.53,0],[sin(k*PI/13),0,cos(k*PI/13)],.009)
 for(let j=1;j<=4;j++)C(hat,0xf4c36e,0,.5-j*.096,0,.05+j*.184,.01)}
 let prop=group(root),cash=money(prop),glass=group(prop)
 C(glass,black,0,.16,0,.034,.38);obj(glass,new D.TorusGeometry(.306,.035,8,32),0x622b16,0,.635,0);O(glass,new D.MeshPhysicalMaterial({color:0x8adbff,transparent:true,opacity:.4}),0,.635,0,.295,.295,.02)
 let tail=obj(prop,new D.TubeGeometry(new D.CatmullRomCurve3([V(),V(.14,-.38,0),V(-.13,-.72,0),V(.1,-1,0)]),27,.043,9),0xfc8974,0,0,0)
 function joint(arr,a,b,m){span(arr[0],a,m);span(arr[1],m,b);arr[2].position.copy(m);arr[3].position.copy(b)}
 return (x,z,yaw,emotion,action,lift,step=0,duck=0)=>{
 root.visible=true;root.position.set(x,0,z);root.rotation.y=yaw
 let h=1.04+.022*sin(5*t)+.056*abs(sin(step*PI))-.44*duck
 body.position.y=h;body.rotation.x=duck*.49;head.rotation.set(-.056+.054*sin(t*4)+duck*.24,.21*sin(t*3.1)+lift*.19,.063*sin(4*t)+.097*lift)
 for(let [j,{eye,brow,pupil,d}] of eyes.entries()){
 eye.scale.y=(emotion===1?1.52:1)*(.04+.96*sm(abs(sin(t*1.7))/.136));pupil.position.x=.034*sin(t*4)
 brow.rotation.z=d*(emotion===1?-.36:.24)+.073*sin(t*6);brow.position.y=emotion===1?.24:.163
 let a=V(.208*d,h,0),p=(step+j+.5)%2,f=p<=1?.5-p:-.5-(p-1)+2*sm(p-1),b=V(.233*d,.068+(p>1&&step!==0?.228*sin(PI*(p-1)):0),f*.69+.058)
 joint(legs[j],a,b,a.clone().lerp(b,.5).add(V(d*.056,0,.115+duck*.31+(b.y-.068)*.48)))
 let shoulder=V(d*.408,h+.534,.2+duck*.25),hand=V(d*(.49+(j?.25*lift:0)),h+.014+(j?.63*lift:(emotion===1?.23+.17*sin(6*t):.031))+.046*sin(t*5+j),.3+(.29*d*sin(step*PI))+.36*duck+(action===3?.81:0))
 joint(arms[j],shoulder,hand,V(d*(.68+.155*(j?lift:0)),h+.285+.028*sin(t*4),.063+duck*.39))
 if(j)prop.position.copy(hand)}
 cash.visible=action===1;cash.position.y=.313;cash.rotation.y=.55*sin(t*5)
 glass.visible=action===2;glass.rotation.z=.55*lift
 tail.visible=action===3;tail.scale.y=.41;tail.rotation.z=.35*sin(t*5)
 mouth.visible=emotion!==0;smile.visible=!mouth.visible;mouth.scale.y=emotion===1?.098+.041*sin(t*11):.023
 }}

function rat(){
 let root=group(s),body=group(root,0,.31,0),head=group(body,.42,.02,0),fur=0x85768f,pink=0xff968c
 shadow(root,2.16,1.08);edge(O(body,fur,-.08,.035,0,.557,.35,.332),1.036)
 O(body,0xdbbbab,-.03,-.077,0,.459,.223,.314)
 edge(O(head,fur,0,0,0,.346,.293,.288),1.04);O(head,0xa795a1,.215,-.071,0,.251,.15,.21)
 O(head,pink,.45,-.034,0,.083,.067,.083)
 const legs=[],eyes=[],tails=[]
 for(let d of [-1,1]){
 for(let j of [-1,1])legs.push([O(root,pink,0,0,0,.144,.059,.068),d,j])
 edge(O(head,fur,-.161,.239,d*.184,.171,.2,.073))
 O(head,pink,-.154,.25,d*.224,.127,.14,.048)
 let e=group(head,.128,.075,d*.221);eyes.push(e);O(e,iv,0,0,0,.103,.118,.076);O(e,black,.046,0,.041*d,.061,.079,.057);O(e,0xffffff,.062,.032,.092*d,.019)
 for(let j of [-1,0,1])line(head,black,[.347,-.08,.111*d],[.379+j*.079,-.08+j*.07,.39*d],.006)}
 for(let i=0;i<10;i++)tails.push(C(body,pink,0,0,0,.038-i*.002,1))
 return (x,y,z,yaw,k,tailed,run,dead=false)=>{
 root.visible=true;root.position.set(x,y,z);root.scale.setScalar(k);root.rotation.y=yaw;let phase=(Math.abs(yaw+1.57)<.2?z:x)*6.9/k+t*2
 body.position.y=.319+run*.054*sin(phase*2)+.011*sin(t*7);body.rotation.z=run*.14*cos(phase*2);head.rotation.z=-.09+.112*sin(t*5+x);head.rotation.y=.19*cos(t*5+z)
 if(dead){body.rotation.x=PI;body.position.y=.478;head.rotation.z=0}else body.rotation.x=0
 eyes.forEach(e=>e.scale.y=dead?.04:.16+.84*sm(abs(sin(2*t+x*.09))/.13))
 for(let [l,d,j] of legs){let a=phase+(j===d?PI:0);l.position.set(.329*j+run*.17*sin(a),dead?.827:.062+run*.117*max(0,cos(a)),.205*d)}
 let prev=V(-.51,0,0)
 tails.forEach((o,i)=>{o.visible=tailed;let b=V(-.59-i*.102,-.144+.099*cos(i*.59+t*4),.234*sin(i*.53+t*4));span(o,prev,b);o.scale.y+=.03;prev=b})
 }}
function batch(g){
 let sets=new Map();g.updateMatrixWorld(true)
 g.traverse(o=>{if(!o.isMesh||o.material.map)return;let geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geo.applyMatrix4(o.matrixWorld);if(!sets.has(o.material))sets.set(o.material,[]);sets.get(o.material).push(geo);o.visible=false})
 for(let [m,a] of sets)obj(g,mergeGeometries(a),m,0,0,0)
}
function tiled(p,y,col){
 let map=canvas(1024,1024,g=>{g.fillStyle='#614c47';g.fillRect(0,0,1024,1024)
 for(let j=0;j<8;j++)for(let i=-1;i<=8;i++){g.fillStyle=col;let x=i*128+(j%2)*64;g.fillRect(x+1,j*128+1,126,126);g.fillStyle='rgba(30,15,30,'+rnd()*.17+')';g.fillRect(x,j*128,128,128);g.fillStyle='#ffffff55';g.fillRect(x+1,j*128+1,126,2)}
 for(let n=0;n<45000;n++){g.fillStyle=n%2?'#ffffff22':'#16090017';g.fillRect(rnd()*1024,rnd()*1024,2,2)}})
 map.wrapS=map.wrapT=D.RepeatWrapping;map.repeat.set(6,6);map.anisotropy=8
 B(p,new D.MeshStandardMaterial({map}),0,y-.085,0,40,.17,40)}
function world(kind){
 let s=new D.Scene(),p=group(s),outside=kind===0,wet=kind===1
 s.background=new D.Color(outside?0x97dafc:0x192235);s.fog=new D.FogExp2(outside?0xffdfb8:0x26314e,wet?.079:.039)
 let sun=new D.DirectionalLight(wet?0x91cfff:0xffe4ba,wet?4.42:3.3);sun.position.set(-4,7,4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-7,right:7,bottom:-7,top:7,near:.1,far:25});sun.shadow.normalBias=.019;sun.shadow.bias=-.00021
 s.add(sun,new D.HemisphereLight(wet?0xc5deff:0xfffaff,0xc09089,wet?2.23:1.74))
 let back=new D.DirectionalLight(0xffd591,2.19);back.position.set(2,4,-6);s.add(back)
 function lamp(x,y,z){O(p,new D.MeshBasicMaterial({color:0xffefae}),x,y,z,.157,.24,.157);glow(p,x,y,z,2.06);let l=new D.PointLight(0xff8225,5,4);s.add(l);l.position.set(x,y,z+.24)}
 tiled(p,0,outside?'#c7ac94':wet?'#48515b':'#ac6b40')
 if(outside){
 for(let i=-4;i<=4;i++){
 let x=i*3.6,z=-4.55+rnd()*.55,m=[0xe4aa53,0xe09863,0xffcb72,0xe7dcc2][(i+4)%4]
 B(p,m,x,3,z-1.5,3.62,6,3)
 for(let j of [-1,1]){
 B(p,iv,x+j*1.64,2.97,z,.27,6,.3)
 B(p,0x916248,x+j*1.64,.33,z,.38,.66,.46)
 let a=x+j*.721;B(p,iv,a,4.27,z,1.15,1.94,.19)
 B(p,0x134649,a,4.27,z+.1,1,1.75,.15)
 for(let k=0;k<13;k++)B(p,teal,a,3.49+k*.13,z+.2,.97,.078,.077).rotation.x=.42
 B(p,0x522929,a,1.2,z,1.401,2.41,.28)
 for(let k=-4;k<=4;k++)B(p,0x84412b,a+k*.153,1.25,z+.15,.124,2.48,.08)
 O(p,gold,x+j*.17,1.17,z+.24,.064)}
 for(let y of [2.83,5.91]){
 B(p,0x99442c,x,y,z+.282,3.66,.14,1.166).rotation.x=.33
 for(let k=-10;k<=10;k++)line(p,0xbf5430,[x+k*.173,y+.25,z-.24],[x+k*.173,y-.116,z+.91],.072)}
 if(abs(i)<3){let a=x+1.23;C(p,black,a,2.57,z+.82,.014,.54);O(p,red,a,2.212,z+.82,.29,.35,.29);C(p,gold,a,2.214,z+.82,.121,.756);C(p,red,a,1.737,z+.82,.032,.26)}}
 for(let d of [-1,1])for(let j=0;j<5;j++){let x=d*(4.91+j*.51);C(p,0x794028,x,2,-2,.169,4.6);for(let k=0;k<8;k++)O(p,k%2?0x547337:0x8a9b36,x+rnd()*2,4+rnd()*2,-2+rnd(),1)}
 for(let j=0;j<2;j++)for(let i=-12;i<12;i++){let a=k=>[k,3.84+j*.375+.023*k*k,-2.4+j*.34];line(p,black,a(i),a(i+1),.021)}
 }else if(wet){
 for(let i=0;i<20;i++){let z=6-1.5*i
 obj(p,new D.TorusGeometry(3.02,.136,8,48),0x5c5554,0,.29,z)
 if(i%3===0)lamp(i%2?2.4:-2.4,1.685,z)}
 let tube=obj(p,new D.CylinderGeometry(3.08,3.08,34,48,1,true),new D.MeshStandardMaterial({color:0x33404e,side:D.BackSide}),0,.28,-9);tube.rotation.x=PI/2;tube.castShadow=false
 for(let d of [-1,1]){B(p,0x806b53,d*1.65,.094,-5,.161,.188,36);line(p,0x9e4930,[d*2.44,1.25,7],[d*2.44,1.25,-26],.17)}
 B(p,0x127479,-.988,.011,-6,.97,.02,32)
 for(let i=0;i<140;i++)B(p,0x76a8a4,-1.39+rnd()*.8,.023,-rnd()*16,.149,.004,.025)
 }else{
 B(p,kind===2?0x8aaba1:0x6c3928,0,3,-4,19,8,.31)
 for(let x=-7;x<=7;x++){B(p,0x602f1f,x,1,-3.8,.96,2,.15);B(p,0xc29357,x,2,-3.72,1,.097,.14)}
 for(let x of [-2.39,2.39]){
 B(p,0x4d271c,x,3,-3.64,2,4,.31)
 for(let i of [-1,1])for(let j of [-1,0,1])B(p,new D.MeshBasicMaterial({color:0xffefcc}),x+.434*i,3+j*1.23,-3.45,.785,1.13,.09)
 lamp(x,3.23,-3.17)}
 label(p,'HANOI',0,3.31,-3.514,2.27,.755)
 if(kind===2){B(p,0x683519,0,.58,1.05,9,1.16,1.43);B(p,0xb8753e,0,1.2,1.05,9,.115,1.65,.04)
 for(let i=-12;i<=12;i++)B(p,0x985332,i*.36,.58,1.781,.32,1.05,.07)}
 }
 batch(p);return s
}
let sets=[0,1,2,3].map(world)
let warm=new D.PointLight(0xff883d,0,6);sets[0].add(warm)
let moon=new D.DirectionalLight(0x699eff,0);moon.position.set(-5,2,-4);sets[0].add(moon)
let beam=new D.PointLight(0xffb64a,0,5);sets[3].add(beam)
for(let j=-2;j<=2;j++){let x=3.6*j+1.23;glow(sets[0],x,2.22,-3.01,1.56)}

s=new D.Group()
let actors=s,people=[human(false),human(true)],mice=Array.from({length:36},rat),coins=Array.from({length:9},()=>money(s))

function crate(p,x,y,z,w=2.4){
 B(p,0x68311f,x,y+.045,z,w,.09,.96)
 for(let d of [-1,1]){B(p,0xaf6032,x+d*w*.5,y+.44,z,.085,.89,.94);B(p,0xd88240,x,y+.81,z+d*.426,w,.149,.121);B(p,0xc57739,x,y+.12,z+d*.426,w,.13,.12)
 for(let k of [-1,1])O(p,black,x+k*w*.46,y+.81,z+d*.495,.03)}
 for(let i=-6;i<=6;i++)C(p,0x6b5c54,x+i*w/14,y+.48,z+.412,.018,.67)}
let barn=group(sets[3]);for(let j=0;j<4;j++)for(let i=-2;i<=2;i++)crate(barn,2.49*i,j*.93,-1.3)
batch(barn)
let food=group(actors);crate(food,0,0,0);for(let i=0;i<35;i++){let x=rnd()*2.18,y=.89+rnd()*.26,z=rnd()*.67-.36;O(food,[red,gold,0x93ab28][i%3],x,y,z,.175);O(food,0x24753a,x+.05,y+.17,z,.095,.037,.046).rotation.z=.57}
let sign=label(actors,'REWARD',0,0,0,1.96,.638,'#781e13','#ffe5a1'),exit=label(actors,'EXIT   ›',0,0,0,1.07,.41,'white','#067970')
let box=group(actors);crate(box,0,0,0)
let ribbon=group(actors)
for(let i=-3;i<=3;i++){B(ribbon,0x99623e,0,-1.4+i*1.15,0,20,1,.59);B(ribbon,0x263347,0,-1.4+i*1.15,.36,20,.69,.2);B(ribbon,0x734831,0,-1.4+i*1.15,.66,20,.095,.12)}
B(ribbon,0x6b422a,0,2.55,.01,22,.48,2.54)
const cuts=[0,2.09,3.22,4.43,6.37,7.68,8.68,10.83,12.18,14.1,16.12,17.89,19,19.74,21.36,23.56,24.73,26.17,27.9,29.17,30.38,31.47,32.42,33.78,35.01,36.18,37.71,38.98,40.65,42.09,44.46,45.83,47.09,48.3]
function stage(i,u){
 let q=sm(u),v=.56*u+.44*q,A=sin(PI*u),x,z
 const look=(x,y,z,a,b,d=0)=>{cam.position.set(x,y,z);cam.lookAt(a,b,d)}
 const at=(o,x,y,z,k=1)=>{o.visible=true;o.position.set(x,y,z);o.scale.setScalar(k);return o}
 const M=(n,x,y,z,yaw=0,k=1,tail=true,r=0,dead=false)=>mice[n](x,y,z,yaw,k,tail,r,dead)
 const guy=(x,z,yaw,mood,act,lift,w=0,d=0)=>people[0](x,z,yaw,mood,act,lift,w,d)
 const cop=(x,z,yaw,mood,act,lift,w=0,d=0)=>people[1](x,z,yaw,mood,act,lift,w,d)
 s=sets[0]
 let night=i>=17&&i<=21||i===28
 s.background.set(night?0x122261:0x97dafc)
 s.fog.color.set(night?0x271157:0xffdfb8)
 s.children[1].intensity=night?.71:3.3
 s.children[1].color.set(night?0x538bff:0xffe4ba)
 s.children[2].intensity=night?1.05:1.74
 s.children[2].color.set(night?0x5279ff:0xfffaff)
 s.children[3].intensity=night?.72:2.19
 moon.intensity=night?2.53:0;warm.intensity=night?9:0
 warm.position.set(-1.42+2.46*q,1.57,1.8)
 beam.intensity=9;beam.position.set(-1.4+q*2,1.94,.95)

 if([7,8].includes(i))s=sets[1]
 if([10,11,12,13,14,15,16,22,30].includes(i))s=sets[2]
 if([29,32].includes(i))s=sets[3]
 switch(i){
 case 0:case 26:
 guy(-.18,0,-.1+.14*q,0,1,.08+sm(u*2)*.91)
 look(-1.67+2.34*v,1.33+.81*q,6.83-1.19*v,.02,1.65+.22*q)
 M(0,-1+1.71*u,0,.76,0,.64,true,1)
 at(food,2.56,0,-1.67);break
 case 1:case 27:
 guy(0,0,-.04,i===1?1:0,0,.27+.5*A,0,i===1?q:0)
 look(1.32-1.79*v,1.9+.32*q,4.41-.48*v,.08,2.24-(i===1?.51*q:0),.22);break
 case 2:case 23:
 x=-.73+2.94*u*u;guy(-.95,-.41,.75,0,0,0,0,1);M(0,x,0,.63,-.12,.94,false,sm(4*u))
 look(x+1.23-1.43*v,.41+.32*(1-q),3.86+.24*A,x+.1,.595,.6);break
 case 3:case 4:{
 let k=i===3?u*.56:.56+.44*u
 x=-1.72+2.76*k;guy(x,-.12,1.57,0,0,.2,k*4);cop(3.19,-1.7,-.78,2,2,.77)
 at(food,-2.28,0,1.26)
 look(3.44-1.3*k,4.68-3.57*k,9.15-3.32*k,x,1.67);break}
 case 5:case 19:
 x=-1.91+3.91*u
 for(let j=0;j<10;j++)M(j,x-j*.467,0,(j%4)*.54-1.08,-.13,.76+(j%3)*.113,i===5,1)
 look(x+1.82-1.8*v,1.02-.62*v,3.68,x-.33,.47);break
 case 6:
 at(ribbon,0,0,0);guy(.05,.84,0,1,0,.2);actors.children[0].position.y=2.793
 for(let j=0;j<3;j++)for(let k=0;k<7;k++)M(j*7+k,-5+k*1.6+3*u,1.09-1.15*j,.87,0,.746,true,1)
 look(.6+1.71*q,4.61-4.89*q,5.83+1.3*A,.46*q,4.62-4.83*q,.43);break
 case 7:case 8:{
 let k=i===7?u*.34:.34+.66*u
 z=-9.42+10.21*k
 for(let j=0;j<14;j++)M(j,(j%3)*.55-.14,0,z-j*.91,-1.57+.1*sin(t*5+j),1,true,1)
 at(exit,.31,1.55,-2.83)
 look(i===7?-.42+.66*q:1.18-2.1*q,i===7?1.56-.79*q:.75+.44*q,z+(i===7?5.32-1.53*q:4.41),.13,.69,z);break}
 case 9:
 at(food,.23,0,0);M(0,-.72+q*.43,1.11+.022*sin(q*PI),.22,-.53,.87,true,.6)
 M(1,1.17,1.19,.13,-2.22,.79);M(2,.23,0,.9,-.3,.81,true,.3)
 look(-1.43+2*v,1.21+.91*v,5.69,.14,1.1);break
 case 10:case 30:
 cop(0,0,0,2,0,.28)
 at(sign,0,1.38+.19*q,.82).rotation.z=.05*sin(5*t)
 look(1.18-2*v,1.74+.33*v,6.27-.34*q,0,1.97);break
 case 11:case 22:
 cop(.12,0,-.3,2,0,.67)
 M(0,-.125,1.263,1.3,0,1,true,0,true)
 look(-1.28+1.9*v,2.67-.63*u,5.9-.32*q,-.12,1.77,1.16)
 if(i===22)at(coins[0],.54,1.78+.44*A,1.47,.76).rotation.y=t*6;break
 case 12:
 cop(-.52,0,.1,0,0,.96)
 at(coins[0],.1,1.76+.8*A,.52+1.42*u).rotation.y=u*PI*3
 look(.24,2.15,4.46,.08,1.98+.35*A,1);break
 case 13:case 15:case 17:case 21:
 if(i===17||i===21)cop(0,0,.14,1,2,.36+.61*q)
 else cop(0,0,.18,i===13?1:2,0,A)
 look(.72-1.07*v,2.27+.21*A,4.54-.62*v,.089,2.27,.24);break
 case 14:
 cop(0,0,0,1,0,.63)
 for(let j=0;j<12;j++){let f=sm(5.46*u-.369*j);M(j,(j%3-1)*1.26,1.26+.42*Math.floor(j/3)+4.47*(1-f),1.22+(j%2)*.27,.28*sin(j*7),.75,true,0,true)}
 look(1.19-2.32*v,3.13+.49*u,6.31+.59*v,0,1.88+.34*q,.95);break
 case 16:
 cop(-.57,0,.3,2,3,.97+.41*q)
 look(.61-.43*v,2.38,4.72-.39*q,.14,1.95,.4);break
 case 18:case 28:
 x=-.62+1.11*u;cop(x,0,.94,1,2,.83+.17*A,2*u);at(food,2,0,-1.69)
 M(0,2.23-3.19*u,0,1.26,PI,.66,false,1)
 look(2.21+.91*v,1.03+.86*q,7.38-.54*u,x,1.51);break
 case 20:
 M(0,0,0,0,.19,.95,false,0)
 look(-3.65*sin(v*1.47),.81-.31*q,3.65*cos(v*1.47),-.25,.43);break
 case 24:case 25:case 31:
 M(0,-.26,0,-1.16,-1.18,1.13,false)
 for(let j=0;j<6;j++){let k=i===24?sm(3*u-j*.33):1,x=(j%3-1)*.93,z=Math.floor(j/3)*.86+.19
 M(j+1,x*k,0,-.79+(z+.79)*k,-1.58+.41*sin(j*3+t),.54,true,1-k)
 if(i!==24){let h=sm(3*u-j*.29);at(coins[j],x,.61+.22*h+.067*sin(t*6+j),z,.003+.77*h).rotation.y=sin(t*6+j)}}
 look(.82-1.43*v,2.67+1.25*v,6.74-.25*v,0,.61);break
 case 29:case 32:
 for(let n=0;n<36;n++)M(n,((n%9)-4)*.83,.18+.93*Math.floor(n/9),-1.28,-1.41+.59*sin(t*3+n),.67,true)
 if(i===32){cop(-.78,.14,.22,1,0,.25);guy( .78,.23,-.32,0,1,.81)}
 look(i===29?2.15-3.56*v:.21-.76*v,i===29?1.44+1.91*v:1.53, i===29?2.17+7*q:7.85-.97*v,0,i===29?1.35+.56*v:1.77,i===29?-1.27:.19);break
 }
}
let vig=c.createRadialGradient(W*.5,H*.45,W*.26,W*.5,H*.45,H*.64);vig.addColorStop(0,'#0f052300');vig.addColorStop(1,'#08052493')
window.draw=time=>{
 t=time;let i=cuts.findLastIndex(x=>x<=t),u=(t-cuts[i])/(cuts[i+1]-cuts[i])
 actors.children.forEach(o=>o.visible=false);stage(i,u);s.add(actors);render.render(s,cam)
 c.drawImage(render.domElement,0,0);c.fillStyle=vig;c.fillRect(0,0,W,H)
 c.save();c.scale(W/720,W/720);c.textAlign='center';c.textBaseline='middle';c.lineJoin='round'
 function title(w,y,size){c.font=size+'px "Arial Black"';c.lineWidth=11;c.strokeStyle='#120d18';c.fillStyle='white';c.shadowColor='#100819';c.shadowBlur=7;c.shadowOffsetY=4;c.strokeText(w,360,y,606);c.shadowBlur=0;c.shadowOffsetY=0;c.fillText(w,360,y,606)}
 if(i===3)title('HANOI  •  1902',294,52)
 if(i===20){c.save();c.translate(249+64*u,382+41*sin(PI*u));c.rotate(-.29);c.beginPath();c.moveTo(-15,-83);for(let [x,y] of [[15,-83],[15,0],[42,0],[0,53],[-42,0],[-15,0]])c.lineTo(x,y);c.closePath();c.lineWidth=6;c.strokeStyle="white";c.stroke();c.fillStyle="#ff3322";c.fill();c.restore()}
 let [a,w]=words.findLast(p=>p[0]<=t);title(w,902,50+3*max(0,1-(t-a)*9));c.restore()
 return out.toDataURL('image/jpeg',.955).split(',')[1]
}
