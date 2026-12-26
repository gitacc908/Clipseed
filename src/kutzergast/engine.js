// The kutzergast skill's Canvas engine (assets/studio/main.js and timeline.js), as a module: the renderer and the
// storyboard check (stage.ts) run the same code. Coordinates are a 1920x1080 stage, angles radians, time seconds.
// Drawing is a pure function of time and seeds, so seeking or rendering in parallel pieces never changes a frame.
// The guide the writer follows is prompts/kutzergast/engine.md.
import { COASTS } from './coastlines.js'
import { HIDDEN } from '../../shared/kutzergast.ts'

export const W=1920,H=1080
export const FONT='"Nunito","Noto Sans CJK SC","Noto Sans CJK JP",Arial,sans-serif'
const pi=Math.PI,tau=pi*2,{sin,cos,abs,sqrt,pow,exp,floor,max,min,round,atan2,hypot}=Math
// Math without its random source: a frame may depend only on time and seeds.
const PureMath=Object.freeze(Object.fromEntries(Object.getOwnPropertyNames(Math).filter(k=>k!=='random').map(k=>[k,Math[k]])))
const hex6=col=>/^#[0-9a-f]{3}$/i.test(col)?'#'+[...col.slice(1)].map(x=>x+x).join(''):String(col).slice(0,7)

/** One engine per canvas. `marks` (check only) collects where labels and faces land on screen. */
export function createEngine(movie){
let c=movie.getContext('2d',{alpha:false,willReadFrequently:true}),marks=null,quiet=false,heads=[]
function mark(kind,name,x,y,w,h,pill=false){
 if(c.globalAlpha<.3)return
 const m=c.getTransform(),px=[],py=[]
 for(const [a,b] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]]){px.push(m.a*a+m.c*b+m.e);py.push(m.b*a+m.d*b+m.f)}
 const l=min(...px),t=min(...py)
 marks.push({kind,name,x:l,y:t,w:max(...px)-l,h:max(...py)-t,pill})
}
const sat=(x,a=0,b=1)=>max(a,min(x,b)),mix=(a,b,u)=>a+(b-a)*u,lin=(a,b,x)=>sat((x-a)/(b-a)),ss=u=>u*u*(3-2*u),S=(a,b,t)=>ss(lin(a,b,t)),ramp=(t,a,b,d,e)=>S(a,b,t)*S(e,d,t),bell=(t,m,w)=>exp(-((t-m)**2)/(w*w)),out=u=>1-(1-sat(u))**3,mod=(x,n)=>((x%n)+n)%n
function rnd(s){return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
function layer(w=W,h=H){let a=document.createElement('canvas');a.width=w;a.height=h;return a}
function into(a,f){const old=c;c=a.getContext('2d');c.save();try{f()}finally{c.restore();c=old}return a}
function save(x=0,y=0,a=0,s=1,sy=s){c.save();c.translate(x,y);if(a)c.rotate(a);c.scale(s,sy)}
function end(){c.restore()}
function fade(a){c.globalAlpha*=sat(a)}
function fill(f){c.fillStyle=f;c.fill()}
function pen(f,w=2){c.strokeStyle=f;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke()}
function el(x,y,rx,ry=rx,a=0){c.beginPath();c.ellipse(x,y,max(.001,rx),max(.001,ry),a,0,tau)}
function dot(x,y,r,col,ry=r,rot=0){el(x,y,r,ry,rot);fill(col)}
function ring(x,y,r,col,w=2,ry=r,a=0){el(x,y,r,ry,a);pen(col,w)}
function arc(x,y,r,b,e,col,w=2,ry=r,a=0){c.beginPath();c.ellipse(x,y,max(.001,r),max(.001,ry),a,b,e);pen(col,w)}
function rect(x,y,w,h,f,r=0){c.fillStyle=f;if(!r)c.fillRect(x,y,w,h);else{c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}}
function poly(p,f,w=0){c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);if(w)pen(f,w);else fill(f)}
function path(d,f,w=0){let p=new Path2D(d);if(w){c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.strokeStyle=f;c.stroke(p)}else{c.fillStyle=f;c.fill(p)}}
function stops(g,cols){cols.forEach((f,i)=>g.addColorStop(i/(cols.length-1),f));return g}
function grad(x,y,x2,y2,...cols){return stops(c.createLinearGradient(x,y,x2,y2),cols)}
function radial(x,y,r,...cols){return stops(c.createRadialGradient(x,y,0,x,y,max(.01,r)),cols)}
function glow(x,y,r,col,k=1){if(!(r>=1)||!(k>0))return;col=hex6(col);save(x,y);fade(k);rect(-r,-r,r*2,r*2,radial(0,0,r,col,col+'55',col+'00'));end()}
function shine(x,y,r,f='#fffdde'){save(x,y,0,r);path('M0 -1 Q.05 -.07 .73 0 Q.05 .07 0 1 Q-.05 .07 -.73 0 Q-.05 -.07 0 -1',f);end()}
function text(str,x,y,size,f='#fff',align='center',weight=900){
 str=String(str??'');if(!str.trim())return
 c.font=weight+' '+size+'px '+FONT;c.textAlign=align;c.fillStyle=f;c.fillText(str,x,y)
 if(marks&&!quiet){let w=c.measureText(str).width,l=align==='center'?x-w/2:align==='right'||align==='end'?x-w:x;mark('label',str,l,y-size*.74,w,size*.94)}
}
/** Marks where a character's face is, inside the head's own transform. The check keeps labels and everything else off it. */
function face(x,y,r,ry=r){
 if(!marks)return
 const n=marks.length;mark('face','',x-r,y-ry,r*2,ry*2)
 const m=marks[n];if(!m||c.canvas!==movie)return
 // The face as it was just drawn; whatever is painted over it later shows up as a difference (covered, below).
 const l=max(0,floor(m.x)),t=max(0,floor(m.y)),w=min(W,m.x+m.w)-l|0,h=min(H,m.y+m.h)-t|0
 // Marked again (after a tear or a reflection in the eye): the later face is the one that counts.
 heads=heads.filter(o=>abs(o.m.x+o.m.w/2-m.x-m.w/2)>m.w*.3||abs(o.m.y+o.m.h/2-m.y-m.h/2)>m.h*.3)
 if(w>40&&h>40)heads.push({m,l,t,w,h,inside:c.getTransform().inverse(),x,y,r,ry,was:c.getImageData(l,t,w,h).data})
}
/** The part of a face hidden by later drawing. Light that washes evenly over the whole face is allowed for. */
function covered({l,t,w,h,inside:q,x,y,r,ry,was}){
 const now=c.getImageData(l,t,w,h).data,step=max(1,floor(sqrt(w*h/5000))),at=[]
 for(let j=0;j<h;j+=step)for(let i=0;i<w;i+=step){
  const px=l+i,py=t+j,u=(q.a*px+q.c*py+q.e-x)/r,v=(q.b*px+q.d*py+q.f-y)/ry
  if(u*u+v*v<.64)at.push((j*w+i)*4)
 }
 if(at.length<200)return 0
 let ok=at,off=at.map(()=>0)
 for(let round=0;round<3;round++){
  off=at.map(()=>0)
  for(let ch=0;ch<3;ch++){
   let n=0,sx=0,sy=0,sxx=0,sxy=0
   for(const k of ok){const a=was[k+ch],b=now[k+ch];n++;sx+=a;sy+=b;sxx+=a*a;sxy+=a*b}
   const d=n*sxx-sx*sx,k1=d>1?(n*sxy-sx*sy)/d:1,k0=(sy-k1*sx)/n
   at.forEach((k,i)=>{off[i]=max(off[i],abs(now[k+ch]-k0-k1*was[k+ch]))})
  }
  const keep=at.filter((_,i)=>off[i]<30);if(keep.length<at.length*.3)return 1
  ok=keep
 }
 return off.filter(v=>v>34).length/at.length
}
const lime='#dcfc5d',ice='#80ffff',ink='#110a43',cream='#fff5ce',coral='#ff624a';
const dust=into(layer(512,512),()=>{let R=rnd(97),px=c.createImageData(512,512);for(let i=0;i<px.data.length;i+=4){let a=R();px.data[i]=px.data[i+1]=px.data[i+2]=a>.5?255:0;px.data[i+3]=round(abs(a-.5)*19)}c.putImageData(px,0,0)})
function grain(){save();rect(0,0,W,H,c.createPattern(dust,'repeat'));end()}
function space(t,drift=0,zoom=1){
 rect(-600,-600,W+1200,H+1200,grad(130,0,1580,1080,'#100935','#05041f','#100838'))
 glow(60,980,1190,'#2821a3',.44);glow(1750,160,820,'#351068',.44)
 let R=rnd(723)
 for(let i=0;i<740;i++){
 let d=R()**3,x=mod((R()-.5)*2440*(1+(zoom-1)*d)-drift*(.3+.7*d)+1100,2200)-140,y=mod((R()-.5)*1480*(1+(zoom-1)*d)+650,1300)-110,l=R(),size=(.5+2.1*d)*(.82+.17*sin(2*t+20*l)),f=['#5551b3','#444b99','#a398ff','#90eaff','#fee7ac'][i%5]
 if(i%27===0){glow(x,y,21,f,.23);shine(x,y,size*4.1,f)}else dot(x,y,size,f)
 }
}
// Paint the equirectangular maps once, then project and light the visible hemisphere per frame.
const maps={}
function paintMap(type){
 let R=rnd(1167),a=layer(2048,1024)
 into(a,()=>{
 if(type===0){
 rect(0,0,2048,1024,grad(0,0,0,1024,'#17dfe4','#0e64c6','#1835a8','#086dde','#00cdd9'))
 for(let i=0;i<900;i++)dot(R()*2048,R()*1024,8+R()*88,['#244ac680','#038ddb80','#03258e40'][i%3],1+R()*6)
 c.save();c.scale(2048/360,-1024/180);c.translate(180,-90);c.beginPath()
 for(const p of COASTS){c.moveTo(...p.slice(0,2));for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.closePath()}
 pen('#5ef2c9',1.9);pen('#37cbaa',1);fill('#2fdb9e');c.clip();c.setTransform(1,0,0,1,0,0)
 for(let i=0;i<2800;i++){
 let x=R()*2048,y=R()*1024;dot(x,y,6+28*R(),['#12b994','#64e989','#0ea392','#a1ed78','#50d683'][i%5],4+11*R(),.6*sin(x/85))
 }
 for(let i=0;i<260;i++){let x=R()*2048,y=R()*1024;poly([x-9,y+9,x,y-8,x+9,y+9],'#1db687');poly([x-9,y+9,x,y-8,x+3,y+4],'#b6f870')}
 c.restore()
 for(let i=0;i<230;i++){let x=R()*2048,y=R()*1024;save(x,y,.17*sin(y/50),R()*.85+.25);path('M-66 3 Q-40 -4 -13 -3 Q-9 -12 4 -9 Q12 -7 26 -10 Q32 -10 27 -5 L73 -7 Q83 -5 62 -3 L34 0 Q17 6 0 6Z','#deffffdd');dot(42,5,25,'#c6f8ffbb',2);end()}
 }else if(type===1){
 rect(0,0,2048,1024,'#ef8650')
 for(let i=0;i<1250;i++){let x=R()*2048,y=R()*1024;dot(x,y,5+R()**3*97,['#f59d58','#d66551','#fcb359','#e6754a'][i%4],3+R()*29)}
 for(let i=0;i<780;i++){let x=R()*2100-30,y=R()*1024,r=1.6+R()**4*42
 save(x,y,0,1+.4*abs(y-512)/512,1)
 dot(1,r*.14,r*1.1,'#ffc768');dot(0,0,r*1.09,'#c34f54');dot(0,0,r,grad(0,-r,0,r,'#a13456','#eb6b4c','#ffb653'))
 arc(0,0,r,.92*pi,1.79*pi,'#ffe082',max(1,r*.12));if(r>15)dot(0,3,r*.35,'#e7784d');end()}
 }else{
 rect(0,0,2048,1024,grad(0,0,0,1024,'#0a4d9d','#27cfde','#039ebb','#5be9c4','#1547a1'))
 for(let i=0;i<320;i++){let x=R()*2048,y=R()*1024;save(x,y,sin(y/50)*.035,R()+.3)
 path('M-180 4 Q-65 2 -45 -8 T60 -7 L210 -4 Q70 -1 21 5 T-180 4',['#80f6ca','#136bc0','#24cdd0','#2feeda','#0476af'][i%5]);end()}
 for(let i=0;i<40;i++){let x=R()*2048,y=R()*1024;dot(x,y,47,'#4de5bf',12);dot(x-7,y,36,'#009cb2',9);dot(x-10,y,19,'#1476ae',5)}
 }
 })
 return cRead(a)
}
function cRead(a){return a.getContext('2d').getImageData(0,0,a.width,a.height).data}
const spheres={}
function ball(type,x,y,r,rot,tilt,quality=900){
 let n=min(quality,max(220,round(r*2/96)*96)),key=type+'-'+n
 if(!maps[type])maps[type]=paintMap(type)
 if(!spheres[key]){
 const a=layer(n,n),ct=a.getContext('2d'),px=ct.createImageData(n,n),uv=new Int32Array(n*n),sh=new Uint8ClampedArray(n*n),rim=new Uint8ClampedArray(n*n)
 for(let i=0;i<n*n;i++){let X=((i%n)+.5)*2/n-1,Y=(floor(i/n)+.5)*2/n-1,D=X*X+Y*Y;if(D>1)continue
 let Z=sqrt(1-D),l=-.79*X-.55*Y+.19*Z,u=round(1024+Math.atan2(X,Z)*1024/pi),v=round(511.5+Math.asin(Y)*1023/pi)
 uv[i]=u+(v<<11);sh[i]=255*sat(.40+.36*l+.24*S(-.16,-.04,l)+.11*S(.34,.39,l));rim[i]=255*(1-Z)**3*sat(.4+l)
 px.data[i*4+3]=255}
 if(Object.keys(spheres).length>8)delete spheres[Object.keys(spheres)[0]]
 spheres[key]={a,ct,px,uv,sh,rim}
 }
 const {a,ct,px,uv,sh,rim}=spheres[key],src=maps[type],data=px.data,shift=round(rot*2048/tau),purple=type===1?35:9
 for(let i=0,j=0;i<n*n;i++,j+=4){let uvp=uv[i];if(!uvp)continue
 let k=((uvp&~2047)|((uvp+shift)&2047))*4,q=sh[i]/255,l=rim[i]
 data[j]=purple+(src[k]-purple)*q+l*.86
 data[j+1]=9+(src[k+1]-9)*q*q+l*.89
 data[j+2]=67+(src[k+2]-67)*q+l*.67
 }
 ct.putImageData(px,0,0);save(x,y,tilt);c.drawImage(a,-r,-r,2*r,2*r);end()
}
function singularity(x,y,r,t,p=1,angle=-.27){
 if(r<.05)return
 save(x,y,angle);glow(0,0,r*3.9,'#ff4380',.33*p);glow(0,0,2*r,'#ffc841',.67*p)
 // Lensed hot disk behind the photon sphere and its brighter near side
 for(let j=0;j<2;j++){
 if(j===1){
 dot(0,0,r*1.08,'#fff9bf');dot(0,0,r,'#04021a')
 arc(0,0,r*1.16,pi+.28,tau-.27,'#ffac36',r*.105);arc(0,0,r*1.29,3.23,5.49,'#ff6577',r*.055)
 }
 for(let i=0;i<7;i++){
 let s=1.06+i*.26,A=(i%2?1:-1)*.01
 arc(0,0,r*s,j?0:pi,j?pi:tau,['#ffffc3','#fff2a0','#ffcd4b','#ff8739','#ff555d','#ff525590','#fb52974d'][i],r*(.12-.012*i),r*(.12+.054*i),A)
 }
 }
 for(let i=0;i<26;i++){
 let a=t*(.85+i%6*.53)+i*6.8,b=1.9+i%8*.2
 if(sin(a)<0&&abs(cos(a)*b)<1.25)continue
 arc(0,0,r*b,a,a+.045+i%3*.07,i%2?'#fffaa1':'#ff9563',max(1,r*.021),r*b*.16)}
 glow(-1.55*r,0,.61*r,'#fff490',.73);shine(-1.68*r,0,r*.32,cream)
 end()
}
function badge(x,y,txt,u,col=lime,sz=46){
 txt=String(txt??'');if(!(u>0)||!txt.trim())return
 save(x,y+(1-u)*16,0,.85+.15*u);fade(u)
 c.font='800 '+sz+'px '+FONT
 const w=c.measureText(txt).width+sz*1.36,h=sz*1.7
 rect(-w/2,-h/2,w,h,'#0b082ee8',sz*.55);pen(col,3)
 quiet=true;text(txt,0,sz*.34,sz,col,'center',800);quiet=false
 if(marks)mark('label',txt,-w/2,-h/2,w,h,true);end()
}
function tag(x,y,t,start,finish,txt,dx,dy,col=ice){
 let u=ramp(t,start,start+.48,finish-.23,finish)
 if(!(u>0)||!String(txt??'').trim())return
 save(x,y);fade(u)
 let v=out(u)
 poly([0,0,dx*v,dy*v,dx*v+43,dy*v],col,3.7);dot(0,0,8,col)
 badge(dx,dy-37,txt,u,col,49)
 end()
}
function asteroid(x,y,r,rot,seed,palette=0){
 let R=rnd(seed*3321+571),p=[]
 for(let i=0;i<7;i++){let a=(i+.2*R())*tau/7,d=(.73+.36*R());p.push(d*cos(a),d*sin(a))}
 let cols=[['#2a1779','#4031ad','#4fb9f3','#7066ef'],['#5b105c','#a1215c','#ff9e32','#ec3b53'],['#04499e','#0996bd','#dcffac','#28dfbc'],['#231345','#411863','#ec5281','#9b2986']][palette]
 save(x,y,rot,r,r*(.56+.38*R()));poly(p,cols[0])
 poly([...p.slice(4,14),.29,-.06],cols[1]);poly([...p.slice(6,12),-.11,.21],cols[3]);poly([...p.slice(8,14),-.32,-.32],cols[2])
 if(r>10){dot(.25,.05,.16,cols[0],.09);dot(-.3,-.21,.12,cols[1],.06)}
 end()
}
const cross=layer()
function overlay(alpha,fn){
 if(alpha<=0)return
 if(alpha>=.999){fn();return}
 into(cross,()=>{c.clearRect(0,0,W,H);fn()})
 save();fade(alpha);c.drawImage(cross,0,0);end()
}

// ───────────── running a shot ─────────────
// Drawing code sees `c` as one steady object, while the engine swaps the canvas behind it (into, overlay, transitions).
const live={}
for(const [k,d] of Object.entries(Object.getOwnPropertyDescriptors(CanvasRenderingContext2D.prototype)))
 if(typeof d.value==='function')live[k]=(...a)=>c[k](...a)
 else if(d.get)Object.defineProperty(live,k,{get:()=>c[k],set:v=>{c[k]=v}})
const api={c:live,W,H,pi,tau,sin,cos,abs,sqrt,pow,exp,floor,max,min,round,atan2,hypot,sat,mix,lin,ss,S,ramp,bell,out,mod,rnd,layer,into,save,end,fade,fill,pen,
 el,dot,ring,arc,rect,poly,path,grad,radial,glow,shine,text,face,lime,ice,ink,cream,coral,space,ball,singularity,badge,tag,asteroid,overlay,Math:PureMath}
const names=Object.keys(api),values=Object.values(api)
/** World code (shared drawings) + one shot's body → draw(t, s, u, d, at, L). Each level may shadow the names above it. */
function compile(world,draw){
 return new Function(...names,...HIDDEN,'"use strict";return (function(){'+world+'\n;return function(t,s,u,d,at,L){'+draw+'\n}})()')(...values)
}
const A=layer(),B=layer(),blend=layer()
function shot(p,t){
 const s=t-p.start,d=p.end-p.start
 save();rect(0,0,W,H,ink);p.draw(t,s,sat(s/d),d,p.at,p.labels);end()
}
// The camera carries across the cut: the last shot keeps moving while the new one arrives.
const CUT={cut:0,fade:.5,dive:.62,pull:.62,whip:.46,flash:.4}
function frame(film,t){
 let i=0;while(i<film.length-1&&t>=film[i+1].start)i++
 const p=film[i],k=p.enter?.kind??'cut',w=i?min(CUT[k]??0,(p.end-p.start)*.5):0,q=w?(t-p.start)/w:1
 if(q>=1){shot(p,t);return i}
 const x=p.enter.x??960,y=p.enter.y??540,e=ss(sat(q))
 into(A,()=>shot(film[i-1],t));into(B,()=>shot(p,t))
 const put=(a,z,dx=0)=>{save(x+dx,y,0,z);c.drawImage(a,-x,-y);end()}
 const hole=(a,r,z)=>{into(blend,()=>{c.clearRect(0,0,W,H);put(a,z);c.globalCompositeOperation='destination-in';rect(0,0,W,H,radial(x,y,r,'#000','#000','#000d','#0000'))});c.drawImage(blend,0,0)}
 rect(0,0,W,H,ink)
 // The camera falls into the point first; the next picture opens there once it fills the view.
 if(k==='dive'){put(A,1+9*e*e);hole(B,2300*e**3+1,1.22-.22*out(q))}
 else if(k==='pull'){put(B,1.3-.3*out(q));hole(A,2300*(1-e)**1.7+1,1-.5*e)}
 else if(k==='whip'){const v=p.enter.x!=null&&p.enter.x<960?1:-1;save(v*W*e,0);c.drawImage(A,0,0);end();save(v*W*(e-1),0);c.drawImage(B,0,0);end()}
 else if(k==='flash'){put(B,1.06-.06*out(q));glow(x,y,2200,'#fff3d0',(1-q)**2);save();fade((1-q)**3);rect(0,0,W,H,'#fff6dc');end()}
 else{put(A,1);save();fade(e);c.drawImage(B,0,0);end()}
 return i
}
/** One finished frame. Fast moves (cuts and the shot's own blur windows) average three exposures, like a real shutter. */
function expose(film,t){
 const fast=film.some((p,i)=>(i&&p.enter&&CUT[p.enter.kind]&&t>=p.start&&t<p.start+CUT[p.enter.kind])||p.blur?.some(([a,b])=>t>a&&t<b))
 const n=fast?3:1;let i=0
 for(let k=0;k<n;k++){
  i=frame(film,max(0,t+(n>1?((k+.5)/n-.5)*.018:0)))
  if(n>1)into(temporal,()=>{fade(1/(1+k));c.drawImage(movie,0,0)})
 }
 if(n>1)c.drawImage(temporal,0,0)
 grain()
 return i
}
const temporal=layer()
/** For the check: draw one shot alone and report label and face boxes and whether every save met its end. */
function probe(p,t){
 marks=[];heads=[];quiet=false
 let depth=0;const s=c.save,r=c.restore
 c.save=function(){depth++;return s.call(this)};c.restore=function(){depth--;return r.call(this)}
 try{shot(p,t);for(const f of heads)f.m.covered=covered(f);return {marks,depth}}
 finally{delete c.save;delete c.restore;while(depth-->0)c.restore();marks=null;heads=[]}
}
return {compile,expose,probe,movie}
}
