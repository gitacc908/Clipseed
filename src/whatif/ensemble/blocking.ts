// Positions are in the vertical action plane, 320 units per metre. The director
// owns time and intent. Only the choreography changes these coordinates.
import type {Beat,Scene,Score,Side} from "../../../shared/whatif-ensemble.ts";
export type Point=[number,number];
export const floor=620, wheel:Point=[484,430], radius=139, caseHeight=172;
export const {sin,cos,PI,abs,min,max,round}=Math;
export const unit=(x:number)=>max(0,min(1,x));
export const mix=(a:number,b:number,p:number)=>a+(b-a)*p;
export const lerp=(a:Point,b:Point,p:number):Point=>[mix(a[0],b[0],p),mix(a[1],b[1],p)];
export const ease=(p:number)=>.5-.5*cos(PI*unit(p));
export const ramp=(p:number,a:number,b:number)=>ease((p-a)/(b-a));
export const pulse=(p:number,a:number,b:number,c:number)=>ramp(p,a,b)-ramp(p,b,c);
export const other=(side:Side):Side=>side==="hero"?"partner":"hero";
export const sides:Side[]=["partner","hero"];
export const handle=(a:number):Point=>[610+52*cos(a),438+52*sin(a)];
export function dancer(x:number,dir:number){
 return {x,dir,step:0,run:0,hop:0,bend:0,lean:0,tilt:0,spread:0,fall:0,back:0,grip:0,rim:0,crank:0,
 embrace:0,open:0,reach:0,push:0,shock:0,effort:0,motion:0,gesture:"",arm:0,wet:0,
 mood:"calm",from:"calm",feeling:1,aim:"other",gaze:0,priorAim:"other",look:1};
}
export type Dancer=ReturnType<typeof dancer>;
export function setup(s:Scene){
 const machine=s.kit==="winch", kitchen=s.kit==="churn", tray=s.kit==="tray";
 return {scene:s, hero:dancer(machine?756:kitchen?785:tray?905:824,-1),
 partner:dancer(machine?218:kitchen?291:tray?295:456,1),
 bag:{x:machine?1030:640,y:floor-caseHeight,angle:0,opened:0,sticker:0,peel:0},
 wheel:0,travel:0,brake:0,alarm:0,cap:1,door:0,
 churn:0,sugar:0,spill:0,tilt:0,wind:0,served:0,glass:0,
 receiver:0,bell:0,parcelY:0,parcelArc:0,
 };
}
export type World=ReturnType<typeof setup>;
function step(a:Dancer,b:Dancer,x:number,p:number,running=false){
 const dx=x-b.x;
 if(abs(dx)<2)return;
 const m=ramp(p,0,1);
 a.x=mix(b.x,x,m);
 a.step=m*max(2,round(abs(dx)/(running?182:106)));
 a.motion=unit(min(m,1-m)*8);
 a.run=running?a.motion:0;
 a.lean+=Math.sign(dx)*a.motion*(running?.26:.105);
}
function pair(a:Dancer,b:Dancer,distance:number,p:number,center=640){
 const mid=(a.x+b.x)/2;
 const side=Math.sign(a.x-b.x);
 const left={...a},right={...b};
 step(a,left,center+side*distance/2,p);
 step(b,right,center-side*distance/2,p);
 if(abs(mid-center)>200)b.lean*=.8;
}
function reset(a:Dancer){
 return {...a,lean:0,bend:0,tilt:0,hop:0,step:0,run:0,spread:0,open:0,effort:0,shock:0,
 gesture:"",arm:0,motion:0,reach:0,push:0};
}
export function play(w:World,e:Beat,p:number):World{
 const m=e.action, side=e.subject, peer=other(side), d={...w,bag:{...w.bag},hero:reset(w.hero),partner:reset(w.partner)};
 const a=d[side], b=d[peer], u=w[side],v=w[peer], dir=u.dir;
 const r=(x:number,y:number)=>ramp(p,x,y), hit=(x:number,y:number,z:number)=>pulse(p,x,y,z);
 const bag=d.bag, winch=w.scene.kit==="winch";
 for(const who of sides){
   const f=d[who], prev=w[who], lead=who===side;
   f.from=prev.mood;
   f.mood=lead?e.mood:e.reaction??prev.mood;
   const response=lead?0:["topple","spill","sugar","kickback","loseGrip","drop","unzip","throw","collide"].includes(m)?.51:.24;
   f.feeling=r(response,response+(lead?.35:.37));
   f.priorAim=prev.aim;
   f.aim=lead?e.aim??(["grip","strain","peel","lift","drop","lower","topple","push","pull","hook","loseGrip","wind","dock","crank","jam","sugar","taste","balance","spill","serve","catch","unzip","show","ring","fumble"].includes(m)?"prop":"other"):"other";
   f.look=r(response,response+.18);
 }
 a.gesture=m;
 a.arm=hit(.02,.4,1);
 if(m==="turn")a.back=mix(u.back,1-u.back,r(.14,.82));
 if(m==="nod")a.tilt=hit(.15,.49,.88)*.26*dir;
 if(m==="bow"){a.lean=dir*.81*hit(.07,.51,.95);a.tilt=dir*.28*hit(.1,.58,1);a.bend=22*hit(.12,.51,.9)}
 if(m==="hesitate"){a.lean=dir*(.17*hit(0,.32,.74)-.12*hit(.41,.76,1));a.arm=hit(.14,.42,.9)}
 if(m==="laugh")a.lean=-dir*.18*sin(PI*p);
 if(m==="walk"||m==="run"){
   const distance=m==="run"?361:217;
   const toward=abs(u.x-v.x)>distance+230||w.scene.partner==="solo";
   const delta=toward?dir:-dir;
   const dest=min(1110,max(170,u.x+delta*distance));
   step(a,u,dest,p,m==="run");
 }
 if(m==="jump"){
   a.bend=40*hit(0,.19,.36)+52*hit(.72,.82,1);
   const t=unit((p-.22)/.54);
   a.hop=4*t*(1-t)*121;
   a.arm=hit(.15,.42,.83);
 }
 if(m==="slip"||m==="topple"){
   const load=hit(0,.23,.56);
   a.grip=m==="slip"?u.grip:(1-r(.35,.46))*(u.grip||r(.02,.22));
   a.effort=load;
   a.fall=r(.32,.615)-.09*hit(.615,.69,.8);
   a.x=u.x-dir*(49*r(.27,.59)-8*hit(.61,.7,.84));
   a.lean=dir*.25*load;
   a.bend=27*load;
   a.shock=hit(.32,.55,.97);
   if(m==="topple"){
     bag.y=floor-caseHeight-18*hit(.17,.32,.43)+4*hit(.43,.45,.49);
     bag.sticker=r(.44,.7);
   }
 }
 if(m==="recover"){
   a.fall=u.fall*(1-r(.12,.81));
   a.bend=62*hit(.3,.64,1);a.lean=dir*.48*hit(.25,.65,.99);
   a.x=u.x+dir*48*r(.23,.8);
 }
 if(m==="peel"){bag.peel=r(.13,.83);bag.sticker=1-r(.32,.78);a.lean=dir*.29*hit(.17,.71,.99)}
 if(m==="collide"||m==="greet"||m==="hug"||m==="touch"||m==="part"){
   const hug=m==="hug", part=m==="part", crash=m==="collide";
   const approach=r(.03,.5),bounce=r(.55,.9);
   const distance=part?395:hug?188:crash?216+124*bounce:m==="greet"?272:251;
   pair(a,b,distance,part?r(.25,1):approach);
   if(crash){
     a.shock=hit(.39,.55,1); b.shock=hit(.48,.63,1);
     a.lean=-dir*.24*a.shock;b.lean=dir*.36*b.shock;
     a.bend=41*a.shock;b.bend=54*b.shock;
     a.x-=dir*55*hit(.52,.69,1);b.x-=dir*84*hit(.52,.74,1);
   }else if(hug||part){
     a.embrace=part?u.embrace*(1-r(.05,.56)):r(.23,.56);
     b.embrace=part?v.embrace*(1-r(.08,.68)):r(.45,.75);
     a.bend=17*hit(.45,.56,.88);b.bend=11*hit(.49,.63,.91);
   }else{
     a.reach=hit(.1,.48,.94);b.reach=m==="touch"?0:hit(.21,.48,.89);
     b.bend=11*hit(.46,.56,.98);
   }
 }
 if(m==="grip"||m==="lift"||m==="strain"||m==="push"||m==="pull"||m==="carry"||m==="unzip"){
   a.grip=u.grip||r(.04,m==="grip"?.68:.28);
   const force=hit(.18,.59,.95);
   a.lean=dir*(.17*hit(.03,.29,.63)+(m==="push"?.32:m==="strain"?-.29:.04)*force);
   a.bend=hit(.02,.29,.69)*39+force*14;
   a.effort=force;
   if(m==="lift"){bag.y-=77*r(.34,.85)+7*hit(.74,.87,1)}
   if(m==="strain")a.x-=dir*24*force;
   if(["push","pull","carry"].includes(m)){
     const dx=dir*(m==="push"?131:m==="pull"?-128:-205);
     const move=r(.12,.96);
     step(a,u,u.x+dx,move);
     bag.x+=a.x-u.x;
     bag.angle=sin(a.step*PI)*4*a.motion;
     if(m==="carry")bag.y-=6*a.motion*abs(sin(a.step*PI));
   }
   if(m==="unzip"){bag.opened=r(.23,.78);a.grip*=1-r(.57,.81);a.shock=hit(.56,.71,1)}
 }
 if(m==="catch"||m==="lower"||m==="drop"){
   const stop=m==="lower"?.72:m==="drop"?.45:.51;
   const t=unit((p-.08)/(stop-.08));
   const caught=m==="catch";
   bag.y=mix(w.bag.y,floor-caseHeight-(caught?9:0),m==="lower"?ease(t):t*t)-(caught?50*r(.61,.96):6*hit(stop,stop+.07,stop+.16));
   a.grip=caught?u.grip*(1-hit(.12,.29,stop)):u.grip*(1-r(stop+.04,.99));
   a.bend=hit(.14,stop+.05,.97)*(caught?58:39);
   a.lean=dir*hit(.14,stop+.08,.98)*.31;
 }
 if(m==="pass"||m==="give"||m==="offer"||m==="throw"){
   const toss=m==="throw";
   const give=r(.25,.75);
   if(m==="pass"){
     a.grip=1-r(.6,.85); b.grip=r(.17,.44);
     a.bend=12*hit(.2,.57,.94);b.bend=24*hit(.31,.66,1);
     bag.y+=11*hit(.3,.67,1);
   }else{
     const fly=unit((p-.3)/.37);
     d.receiver=mix(w.receiver,side==="hero"?1:0,toss?fly:give);
     d.parcelArc=toss?4*fly*(1-fly)*174:0;
     a.lean=dir*(.28*hit(.18,.36,.73)-.19*hit(0,.17,.33));
     b.lean=-dir*-.24*hit(.58,.72,1);b.bend=22*hit(.64,.75,1);
   }
 }
 if(m==="fumble")d.parcelY=124*hit(.14,.54,.94);
 if(m==="ring")d.bell=hit(.27,.33,.43)+hit(.48,.54,.64)+hit(.69,.75,.86);
 if(m==="crank"||m==="jam"||m==="sugar"||m==="taste"){
   const dir=m==="sugar"?-1:1;
   a.crank=u.crank||r(0,.21);
   d.churn+=m==="jam"?.21*sin(p*PI):dir*PI*2*(m==="taste"?2:1)*r(.21,.94);
   a.lean=-.16*hit(0,.22,.66)+.27*hit(.29,.63,.94);
   a.bend=29*hit(.34,.6,.93);
   a.effort=m==="taste"?0:hit(.14,.51,.85);
   if(m==="sugar"){
     d.sugar=r(.45,.8);a.crank*=1-r(.37,.48);
     a.lean=.43*hit(.32,.52,.98);a.shock=hit(.42,.6,1);
   }
 }
 if(m==="spill"||m==="balance"){
   d.wind=hit(0,.34,.97);
   const tip=hit(.19,.48,.84);
   d.tilt=tip*(m==="spill"?27:6)-6*hit(.56,.78,.99);
   a.lean=.48*tip-.29*hit(.51,.76,1);a.spread=49*tip;a.bend=45*tip;
   if(m==="spill"){d.spill=unit((p-.46)/.44);a.wet=r(.77,.87);a.shock=hit(.54,.84,1)}
 }
 if(m==="serve"){d.served=r(.37,.75);b.reach=hit(.12,.43,.85);a.lean=-.21*hit(.12,.5,.99)}
 if(m==="alarm"){d.alarm=r(.14,.33);d.cap=1-r(.15,.76);a.shock=hit(.19,.37,.88)}
 if(m==="loseGrip"||m==="kickback"||m==="wind"||m==="dock"){
   const slip=m==="loseGrip", fail=slip||m==="kickback";
   a.rim=u.rim||r(.025,.2);
   const push=hit(.12,.46,.76);
   const recoil=hit(.48,.62,.91);
   const cycle=(x:number)=>.09*r(x,x+.05)+.91*r(x+.05,x+.19);
   const effort=(cycle(.19)+cycle(.42)+cycle(.65))/3;
   d.travel+=fail?.19*r(.23,.48)-.19*r(.5,.71):(m==="dock"?1-w.travel:min(.39,.88-w.travel))*effort;
   d.wheel=(d.travel-w.travel)*PI*3.5+w.wheel;
   a.bend=29*push+(fail?47*recoil:18*sin(effort*PI*6)*hit(.16,.37,.96));
   a.lean=dir*(.21*push-(fail?.48*recoil:.22*sin(effort*PI*6)*hit(.2,.5,.9)));
   a.effort=hit(.12,.47,.75)+(fail?0:.82*hit(.65,.76,.96));
   if(fail){
     a.rim*=1-r(.49,.6);a.shock=recoil;
     a.x-=dir*(slip?47:94)*r(.5,.69);
   }
   if(m==="dock"){a.rim*=1-r(.83,.99);d.alarm*=1-r(.8,.95)}
 }
 if(m==="hook"&&winch){
   const load=r(.63,.77);
   a.rim*=1-r(0,.11);
   a.grip=hit(.12,.28,.45)*(1-r(.78,.96))+r(.28,.45)*(1-r(.78,.96));
   a.grip=unit(a.grip);
   a.bend=46*hit(.03,.22,.44)+29*hit(.56,.8,.98);
   a.lean=.21*hit(.08,.25,.5)-.23*hit(.47,.66,.91);
   a.effort=hit(.18,.44,.85);
   a.dir=1-2*r(.81,.99);
   bag.x=mix(w.bag.x,916,r(.35,.61));
   d.brake=load+.044*hit(.75,.79,.86);
   bag.y=mix(floor-caseHeight,330,r(.23,.47))+31*r(.52,.65)+78*d.brake;
 }
 if(m==="arrive"||m==="leave"){
   const exit=m==="leave";
   d.door=exit?1-r(.52,.95):r(.06,.47);
   step(b,v,exit?316:449,exit?r(.03,.48):r(.49,.96));
   b.back=exit?hit(.04,.37,.95):0;
 }
 return d;
}
