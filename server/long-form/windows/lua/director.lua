-- Clipseed filming, local to a dedicated launch with a fresh player.
local M={version=3}
local f=vec3(323.932,234.999,0):normalized()
local r=vec3(f.y,-f.x,0)
local z=vec3(0,0,1)
local origin=vec3(-192.25,-154.125,119.38419)+f*125
local function point(a,b,h)
 if type(a)=='table' then b,h,a=a[2],a[3],a[1] end
 return origin+f*(a or 0)+r*(b or 0)+z*(h or 0)
end
local function localize(v,dir)
 if not dir then v=v-origin end
 return {v:dot(f),v:dot(r),v.z}
end
local function aim(a,b,fov)
 local pos=point(a)
 local q=quatFromDir(point(b)-pos,z)
 core_camera.setPosRot(0,pos.x,pos.y,pos.z,q.x,q.y,q.z,q.w)
 core_camera.setFOV(0,fov or 44)
end
local function settingsUp()
 settings.setValue('onlineFeatures','disable')
 settings.setValue('telemetry','disable')
 settings.setValue('AudioMuteOnWindowLoseFocus',false)
 settings.setValue('AudioMusicVol',0)
 settings.setValue('AudioUiVol',0)
 settings.setValue('showMissionMarkers',false)
 settings.setValue('fpsLimitBackgroundEnabled',false)
 Engine.Audio.setChannelVolume('AudioChannelMusic',0)
 Engine.Audio.setChannelVolume('AudioChannelUi',0)
 extensions.ui_visibility.set(false)
 be:setPhysicsRunning(true)
 simTimeAuthority.setInstant(1)
 commands.setFreeCamera()
end
local function obj(id)
 local o=getObjectByID(id)
 if not o or id==be:getPlayerVehicleID(0) then error('Expected a film prop') end
 return o
end
local function info(id)
 local o=obj(id)
 local bb=o:getSpawnWorldOOBB()
 local ext=bb:getHalfExtents()
 return {id=id,model=o:getJBeamFilename(),pos=localize(o:getPosition()),dir=localize(o:getDirectionVector(),true),up=localize(o:getDirectionVectorUp(),true),center=localize(bb:getCenter()),extent={ext.x,ext.y,ext.z},vel=localize(o:getVelocity(),true)}
end
local valid={pigeon=true,scintilla=true,pickup=true,van=true,covet=true,citybus=true,blockwall=true,metal_ramp=true,barrier_plastic=true,cones=true,barrier=true,
 trafficbarrel=true,barrels=true,fridge=true,piano=true,porta_potty=true,couch=true}
local function spawnActor(c)
 assert(valid[c.model],'Invalid model')
 local p=point(c.p)
 local rad=math.rad(c.yaw or 0)
 local d=f*math.cos(rad)+r*math.sin(rad)
 local q=quatFromDir(d,z)
 local opts={config=c.cfg,autoEnterVehicle=false,pos=p,rot=q,cling=false,vehicleName=nil,removeTraffic=false}
 if c.color then
  local rgb=c.color
  opts.paint={baseColor={rgb[1],rgb[2],rgb[3],1},metallic=0.2,roughness=0.34,clearcoat=1,clearcoatRoughness=0.05}
 end
 local v=core_vehicles.spawnNewVehicle(c.model,opts)
 if not v then error('Spawn failed for '..c.model) end
 return {id=v:getID()}
end
local function move(c)
 local v=obj(c.v)
 local p=point(c.p)
 local rad=math.rad(c.yaw or 0)
 local d=f*math.cos(rad)+r*math.sin(rad)
 local q=quatFromDir(-d,z)
 v:setPositionRotation(p.x,p.y,p.z,q.x,q.y,q.z,q.w)
 return {id=c.v}
end
local function speed(v,s)
 v:queueLuaCommand(string.format('thrusters.applyVelocity(vec3(%.6f,%.6f,0),0.04)',f.x*s,f.y*s))
end
local function box(v)
 local center=localize(v:getSpawnWorldOOBB():getCenter())
 local base=localize(v:getPosition())
 local bounds={x0=1e5,x1=-1e5,z0=1e5,z1=-1e5}
 local count=v:getNodeCount()
 for i=0,count-1 do
  local p=v:getNodePosition(i)
  local x=base[1]+p.x*f.x+p.y*f.y
  local h=base[3]+p.z
  if math.abs(x-center[1])<5 then
   bounds.x0=math.min(bounds.x0,x)
   bounds.x1=math.max(bounds.x1,x)
   bounds.z0=math.min(bounds.z0,h)
   bounds.z1=math.max(bounds.z1,h)
  end
 end
 return bounds
end
local function measure(t,v)
 local d=map.objects[t.v]
 if d and d.objectCollisions then
  for id,flag in pairs(d.objectCollisions) do
   local key=t.cast[tostring(id)]
   if key and not t.hits[key] then t.hits[key]=t.time end
  end
 end
 return d and d.damage or -1
end
local run=nil
local finished=nil
local function signals(v,throttle,brake,parking)
 v:queueLuaCommand(string.format([[input.event('throttle',%.3f,1);input.event('brake',%.3f,1);input.event('parkingbrake',%.3f,1)]],throttle,brake,parking))
end
local function closeRun()
 if not run then return end
 local t=run
 run=nil
 simTimeAuthority.setInstant(1)
 t.bounds=box(obj(t.v))
 t.final={}
 for id,name in pairs(t.cast) do
  if name~='car' then t.final[name]=info(tonumber(id)).center end
 end
 finished={name=t.name,n=#t.trace,done=true}
 jsonWriteFile('/temp/clipseed/last.json',t,false)
end
function M.suspend() closeRun() end
local function mix(a,b,s) return a+(b-a)*s end
local function slope(a,b,s)
 local k=math.max(0,math.min(1,(s-a)/(b-a)))
 return k*k*(3-2*k)
end
local function tween(a,b,k)
 return {mix(a[1],b[1],k),mix(a[2],b[2],k),mix(a[3],b[3],k)}
end
local function compose(t)
 local frames=t.dolly
 local a=frames[1]
 local b=frames[#frames]
 local q=math.max(0,math.min(1,(t.time-t.go)/(t.length-t.go)))
 if t.smooth then q=q*q*(3-2*q) end
 if #frames==3 then
  local m=frames[2]
  return aim(tween(tween(a[1],m[1],q),tween(m[1],b[1],q),q),tween(tween(a[2],m[2],q),tween(m[2],b[2],q),q),mix(a[3],b[3],q))
 end
 return aim(tween(a[1],b[1],q),tween(a[2],b[2],q),mix(a[3],b[3],q))
end
local function cam(t,pos,dir,up)
 if t.dolly then return compose(t) end
 local x,y,h=unpack(pos)
 local a=t.views or {}
 t.vi=t.vi or 0
 t.cuts=t.cuts or {}
 t.maxx=math.max(t.maxx or x,x)
 while a[t.vi+1] and ((a[t.vi+1][1]>=-200 and t.maxx>=a[t.vi+1][1]) or (a[t.vi+1][1]<-200 and t.time>=-a[t.vi+1][1]-1000)) do
  t.vi=t.vi+1
  t.cutAt=t.time
  t.cuts[t.vi]={time=t.time,x=x,key=a[t.vi][2]}
 end
 if not a[t.vi] then
  local p=t.cam or {-9,5.8,3.2}
  local at=t.at or {1,0,.33}
  aim({x+p[1],y+p[2],p[3]+(h-.65)*.83},{x+at[1],y+at[2],h+at[3]},t.fov or 43)
  return
 end
 local v=a[t.vi]
 local mode=v[2]
 local side=v[3] or 1
 local zoom=v[4] or 1
 local tm=t.time-t.cutAt
 local scale=(t.model=='van' or t.model=='pickup') and 1.19 or t.model=='pigeon' and .94 or 1
 local bbheight=(t.model=='van' and 1.10 or t.model=='pickup' and 1.04 or t.model=='pigeon' and .79 or t.model=='covet' and .66 or .60)
 local ground=h-bbheight
 local down=math.max(0,ground)
 local s=slope(0,5,tm)
 local aimx, aimy, aimz=x,y,h
 local function frame(p,target,fov) aim(p,target,fov*zoom) end
 if t.rack and t.model=='citybus' then
  -- Frame the front axle during impact. A full city bus needs a wider
  -- lens and a much longer follow distance than a passenger car.
  if mode=='longfront' then
   return frame({x+14.8+.25*tm,y+side*(12.5-.5*tm),3.7+.5*tm},{x+1.9,y,1.36},31)
  elseif mode=='longrear' then
   return frame({x-14.2,y+side*(9.9-.5*tm),8.2+.29*tm},{x+3.9,y*.55,.82},36)
  elseif mode=='longside' then
   return frame({x+4.5-1.5*tm,side*20.5,2.25+.81*tm},{x+.65,y,1.52},28)
  elseif mode=='longlane' then
   return frame({x+3.5,side*.55,3.52},{x+18.2,y*.38,.78},47)
  elseif mode=='longend' then
   return frame({x+12.7+.26*tm,y+side*(11.2+.56*tm),5.45+.41*tm},{x+1.8,y,1.4},34)
  end
  x=x+4.5
  zoom=zoom*1.2
 end
 if mode=='pins' then
  local wide=t.spread or 1.35
  frame({-.99-4.5*wide,side*.5,wide*5.65+.8+.37*tm},{1.37*wide+.15,0,.5},34)
 elseif mode=='alley' then
  local u=math.max(-5,math.min(11,x))
  frame({-9+.54*u,side*(7.4+.54*tm),7.8+.3*tm},{1.7+.66*u,y*.38,.63},34)
 elseif mode=='pocket' then
  local u=math.max(-5,math.min(13,x))
  frame({10.65+.43*u,side*(6.49+.31*tm),2.9+tm*.58},{.74+.61*u,y*.36,1.01},32)
 elseif mode=='rail' then
  frame({.2+.47*x,side*(13.1-.35*tm),2.5+.36*tm},{1.7+.68*x,y*.35,1.03},33)
 elseif mode=='pinfall' then
  local u=math.max(-8,math.min(22,x))
  frame({-1.1+.59*u,side*(1.02+.38*tm),15.5+.66*tm},{2.1+.74*u,y*.56,.52},36)
 elseif mode=='spill' then
  local u=math.max(-2,math.min(20,x))
  frame({10.76+.52*u,side*(11.9+.63*tm),8.2+.9*tm},{.47+.74*u,y*.22,.77},38)
 elseif mode=='lane' then
  frame({x-8.3*scale,y+side*1.81,5.17+tm*.7},{x+6.52,y*.54,.37},37)
 elseif mode=='behind' then
  frame({x-9.8*scale,y+side*(3.81-.26*tm),3.73+tm*.45},{x+2.95,y*.72,.61},39)
 elseif mode=='lead' then
  frame({x+(7.1+.25*tm)*scale, y+(4.7-.31*tm)*side*scale, 1.03+.3*tm+down},{x+.25,y,h+.12},32)
 elseif mode=='tyre' then
  frame({x+(.5+1.65*tm)*scale, y+4.5*side*scale, .39+tm*.18+down},{x+.62*scale,y,h-.04},31)
 elseif mode=='nose' then
  frame({x+9.1*scale, y+side*(1.7-.36*tm), .51+.22*tm+down},{x,y,h+.30},27)
 elseif mode=='push' then
  frame({x-7.6*scale,y+side*(4.3-.58*tm),2.1+.54*tm+down},{x+2.1,y,h+.38},41)
 elseif mode=='sprint' then
  frame({x+2.6-tm*2.07,y+side*6.95*scale,1+.3*tm+down},{x+.42,y,h+.11},28)
 elseif mode=='roof' then
  local a=dir or {1,0,0}
  frame({x-.1,y,h+bbheight+.32},{x+21,y+a[2]*16,h+bbheight+.45+a[3]*12.5},55)
 elseif mode=='chase' then
  frame({x-7.85*scale,y+side*3.52,2.65+down+.58*math.sin(.57*tm)},{x+1.9,y,h+.19},42)
 elseif mode=='follow' then
  frame({x-9*scale,y+side*5.8,4.6+down+.37*math.sin(.5*tm)},{x+1.2,y,h+.44},36)
 elseif mode=='drone' then
  frame({x-10,y+side*8.4,13.7+down*.48},{x+2,y,h*.60+.03},36)
 elseif mode=='above' then
  frame({x+1,y+side*1.6,19+.6*tm+down},{x+1.4,y,h*.6},39)
 elseif mode=='side' then
  frame({x+3-1.6*tm,side*(14.8+1.5*scale),4.55+.19*tm},{x+1.55,y*.75,h*.78+.75},32)
 elseif mode=='sideline' then
  local u=math.max(-9,math.min(38,x))
  frame({10+u*.30,side*23,4.5+.12*tm},{x+1.65,y,h*.56+1.5},30)
 elseif mode=='broad' then
  frame({11+.26*x,side*29,8.8+.28*tm},{x*.78+4,y,h*.42+2},30)
 elseif mode=='air' then
  frame({x-5.7*scale,y+side*9.6*scale,4.05+down*.50},{x+.88,y,h+.02},34)
 elseif mode=='float' then
  frame({x+9.8*scale,y+side*6.2,3.85+.36*down},{x-.5,y,h+.12},33)
 elseif mode=='floor' then
  frame({x+.5,y+side*13.6,1.15+.24*tm},{x+1.5,y,math.max(3.1,h*.8+.28)},40)
 elseif mode=='boom' then
  frame({18+2.1*tm,side*(17.9+.4*tm),10.8-.62*tm},{x+2,y,h*.61+1.12},33)
 elseif mode=='land' then
  local k=slope(20,57,x)
  frame({55+7*k,side*6.6,1.02+1*k},{x,y,h+.38},mix(15,28,k))
 elseif mode=='under' then
  local ax=3*math.sin(.42*tm)
  frame({x+ax,y+side*8.6*scale,1.4+math.max(0,3.1*math.sin(math.min(3.14,.6*tm)))},{x+.6,y,h+.16},39)
 elseif mode=='pan' then
  local u=math.max(0,math.min(1,(x-22)/37))
  frame({54+u*3,side*13.9,3.8+.38*math.sin(tm)},{x+1.25,y,h+.41},mix(22,32,u))
 elseif mode=='stop' then
  frame({x-7.65*scale,y*.62+side*4.3,2.53+.46*down+.11*tm},{x+.79,y,h+.22},41)
 elseif mode=='finish' then
  frame({x-3.7-.35*tm,side*11.65,2.47+.17*tm},{x+1.55,y,h+.34},35)
 elseif mode=='corner' then
  frame({66+tm*.68,side*13,4.8+.26*tm},{x+1.5,y,h+.34},30)
 elseif mode=='wall' then
  frame({56+tm*.4,side*9.85,1.84+.12*tm},{x+1.5,y,h+.28},39)
 elseif mode=='break' then
  frame({75,side*(5.3+.52*tm),3.35+.16*tm},{math.max(63,x-.65),y*.58,h+.39},45)
 elseif mode=='sweep' then
  local d=math.min(1.56,.32*tm)
  frame({x-(7.74*math.cos(d))*scale,y+side*(3.52+math.sin(d)*5.9),2.1+.25*tm+down*.87},{x+.46,y,h+.28},38)
 elseif mode=='vista' then
  frame({26.5+.31*tm,side*16.6,3.8+.25*tm},{x+.15,y,h*.55+1.3},32)
 elseif mode=='sail' then
  frame({x+4.2+tm*.9,side*12.2,3.25+.18*tm},{x+.12,y,h*.64+1.4},29)
 elseif mode=='tail' then
  frame({x-6.65*scale,y+side*(1.9+tm*.73),1.23+down+.2*tm},{x+.15,y,h+.38},37)
 elseif mode=='wheels' then
  frame({x+scale*(3.99-tm*.93),y+side*3.1*scale,.42+.04*tm+down},{x+1.12*scale,y,h-.02},28)
 elseif mode=='cat' then
  frame({x-2.7+tm*.6,side*21.7,3.25+tm*.14},{x+1.8,y,h*.5+1.6},28)
 elseif mode=='bustop' then
  frame({18.24,side*(2.85+.48*tm),3.82},{x,y,h+.16},56)
 elseif mode=='drift' then
  frame({x+4.62*scale,y+side*(6.22+.94*tm)*scale,1.21+down*.47},{x-.29,y,h+.04},31)
 elseif mode=='high' then
  frame({x-1.2,side*3.01,24.7-1.8*tm},{x+2.34,y,1.22},36)
 elseif mode=='home' then
  local k=slope(38,61,x)
  frame({64.18,side*mix(5.4,11.6,k),1.04+1.52*k},{x+.9,y,h+.28},mix(21,30,k))
 elseif mode=='cable' then
  frame({x-.26,side*16.3,11.56-.86*tm},{x+1.77,y,h+.48},28)
 elseif mode=='verdict' then
  local mid=math.min(64.82,.5*(64.82+x+scale*1.08))
  local distance=math.max(9, math.abs(65-x)*1.27)
  frame({mid-.57-.52*tm,y*.46+distance*side,1.35+.34*tm},{mid,y*.69,h+.18},32)
 elseif mode=='rim' then
  frame({x+.21,y+side*8.1*scale,.49+.28*tm+down*.23},{x+.5,y,h+.36},28)
 elseif mode=='macro' then
  local mid=math.min(64.04,.5*(64.82+x+scale*1.18))
  frame({mid-1.68+.24*tm,y+side*(5.81-.32*tm),1.42+.24*tm},{mid-.14,y+.12,h+.01},31)
 elseif mode=='ruler' then
  local mid=math.min(64.37,.5*(64.82+x+.8))
  frame({mid-.65,y+side*.39,11.25-.74*tm},{mid,y,h-.22},35)
 elseif mode=='star' then
  frame({31+tm*.4,side*20,5.2+tm*.22},{18.1,0,3.6},30)
 elseif mode=='poster' then
  frame({x+6.6*scale,y+side*(8.65+.72*tm)*scale,4.53+.25*tm},{x-.53,y,h*.77+.44},28)
 elseif mode=='eternal' then
  frame({x+6.98*scale,y+side*(4.76+.27*tm)*scale,h-.25-.55*tm},{x-.35,y,h-.72},30)
 elseif mode=='magic' then
  frame({x+5.9-1.6*tm,y+side*(7.7+tm)*scale,4.12+.32*tm},{x-.45,y,h-.76},36)
 elseif mode=='sidecover' then
  frame({23+tm*.35,side*24,4.14+.32*tm},{18,0,3.79},26)
 elseif mode=='cover' then
  frame({38-.4*tm,side*(21.5-.42*tm),5.98},{17.4,0,3.8},27)
 elseif mode=='airshow' then
  frame({x+4.8-.6*tm,side*13.1,3.79+.17*tm},{x+.1,y,h*.6+1.18},34)
 elseif mode=='bomber' then
  frame({x-4.7+tm*.52,side*(6.94+.71*tm)*scale,h+1.1},{x+.14,y,h-.71},35)
 elseif mode=='circle' then
  local d=tm*.46+.48
  frame({x+(8.8*math.cos(d))*scale,y+side*9.7*math.sin(d)*scale,h-1.8+.21*tm},{x,y,h-.6},31)
 elseif mode=='taxi' then
  frame({x+6.2-.94*tm,side*(9.7+.15*tm),1.23+.22*tm},{x-.23,0,1.56},32)
 elseif mode=='escape' then
  frame({-40,side*10.1,2.9+.22*tm},{x+.3,0,1.27},36)
 elseif mode=='billboard' then
  local shots={
   {{23.5,16.84,2.1},{18.1,1.2,3.45},31},
   {{26,19.2,2.95},{18,1.7,3.46},29.2},
   {{32.4,19.23,2.45},{18.4,1.95,3.32},26},
   {{36.7,17.96,2.31},{18.04,2.04,3.6},25},
   {{24.55,16.33,4.32},{17.83,1.63,3.83},32.7},
   {{33.75,18.44,4.19},{18.07,2.35,3.53},27.2},
   {{33.61,16.25,3.72},{17.87,2.31,3.58},28.6},
   {{35.9,15.5,3.14},{17.3,2.05,3.68},27.1},
   {{32.56,11.86,3.6},{18.32,2.25,3.62},31},
   {{30.2,15.3,3.55},{18,2.31,3.66},28.8},
  }
  local shot=shots[side] or shots[1]
  frame(shot[1],shot[2],shot[3])
 elseif mode=='map' then
  frame({x-3,side*16,23+down},{x+4,0,1},42)
 else error('Unknown camera '..mode) end
end
local function start(c)
 if run then closeRun() end
 if not commands.isFreeCamera() then commands.setFreeCamera() end
 local v=obj(c.v)
 simTimeAuthority.setInstant(1)
 if c.thaw then
  v:queueLuaCommand('controller.setFreeze(0);electrics.setIgnitionLevel(2)')
 end
 c.time=0
 c.sim=0
 c.trace={}
 c.cast=c.cast or {}
 c.hits={}
 c.initial={}
 for id,name in pairs(c.cast) do c.initial[name]=info(tonumber(id)).center end
 if c.rack then
  c.pinTrace={}
  c.pins={}
  for id,name in pairs(c.cast) do
   local i=name:match('^pin(%d+)$')
   if i then c.pins[tonumber(i)]=tonumber(id) end
  end
  assert(#c.pins==10,'Each bowling shot needs ten pins')
 end
 c.factor=1
 c.go=c.go or .4
 c.length=c.length or 10
 run=c
 cam(c,localize(v:getSpawnWorldOOBB():getCenter()))
end
function M.update(dr,ds,raw)
 local t=run
 if not t then return end
 t.time=t.time+dr
 t.sim=t.sim+ds
 local v=obj(t.v)
 local pos=localize(v:getSpawnWorldOOBB():getCenter())
 local vel=localize(v:getVelocity(),true)
 local dir=localize(v:getDirectionVector(),true)
 local up=localize(v:getDirectionVectorUp(),true)
 local x=pos[1]
 if t.dolly then
  compose(t)
  if t.time>=t.length then closeRun() end
  return
 end
 if t.prime and not t.rolling and t.time>.15 then
  t.rolling=true
  v:queueLuaCommand('controller.mainController.setGearboxMode("arcade");electrics.setIgnitionLevel(2)')
  signals(v,t.prime,0,0)
 end
 if t.time>=t.go and not t.launched then
  t.launched=t.time
  v:queueLuaCommand('controller.mainController.setGearboxMode("arcade");electrics.setIgnitionLevel(2)')
  if t.neutral then v:queueLuaCommand('controller.mainController.setGearboxMode("realistic");controller.mainController.shiftToGearIndex(0)') end
  signals(v,t.throttle or .31,0,0)
  if t.speed>0 then speed(v,t.speed) end
 end
 if t.launched and t.kmh and t.time-t.launched>.48 and x< -20 and (not t.controlled or t.sim-t.controlled>.11) then
  local delta=t.kmh/3.6-vel[1]
  if math.abs(delta)>.06 then speed(v,vel[1]+math.max(-2.8,math.min(2.8,delta*.9))) end
  t.controlled=t.sim
 end
 if t.stunt and not t.curve and x>-36 then
  v:queueLuaCommand(string.format("input.event('steering',%.4f,1)",t.stunt))
  t.curve=t.time
 end
 if t.stunt and t.curve and not t.curveout and x>-10 then
  v:queueLuaCommand("input.event('steering',0,1)")
  t.curveout=t.time
 end
 if t.launched and not t.off and x> -18 then
  t.off=t.time
  signals(v,0,0,0)
 end
 if t.launched and not t.braked and x>=(t.brake or 4) then
  t.braked=t.time
  v:queueLuaCommand('controller.mainController.setGearboxMode("realistic")')
  signals(v,0,1,0)
 end
 if t.rates then
  for i,k in ipairs(t.rates) do
   if not k[3] and ((k[1]>=-200 and x>=k[1]) or (k[1]<-200 and t.time>=-k[1]-1000)) then
    t.target=k[2]
    t.rateAt=t.time
    t.was=t.factor
    k[3]=t.time
   end
  end
 end
 if t.target then
   local m=slope(0,t.fade or .32,t.time-t.rateAt)
   t.factor=mix(t.was,t.target,m)
   simTimeAuthority.setInstant(t.factor)
   if m>=1 then t.target=nil end
 end
 local damage=measure(t,v)
 if t.pins and (x>-26 or #t.pinTrace>0) then
  -- Ground distance from the settled centre. A spinning pin that stays
  -- on the same spot earns no point. Keep timing in the filmed clock.
  local distances={t.time}
  for i,id in ipairs(t.pins) do
   local a=t.initial['pin'..i]
   local b=localize(obj(id):getSpawnWorldOOBB():getCenter())
   distances[i+1]=math.sqrt((a[1]-b[1])^2+(a[2]-b[2])^2)
  end
  table.insert(t.pinTrace,distances)
  if not t.pinAt and next(t.hits) then
   t.pinAt=t.time
   -- Use the actual first contact for each cut. The bus has a longer
   -- nose than the Pigeon, and a crash can leave the car at the line.
   for _,cue in ipairs(t.afterPins or {}) do
    table.insert(t.views,{-1000-t.time-cue[1],cue[2],cue[3],cue[4]})
   end
   for _,cue in ipairs(t.afterRates or {}) do
    table.insert(t.rates,{-1000-t.time-cue[1],cue[2]})
   end
  end
 end
 table.insert(t.trace,{t.time,t.sim,x,pos[2],pos[3],vel[1],vel[2],vel[3],up[3],dir[3],dir[2],t.factor,damage})
 cam(t,pos,dir,up)
 t.pos=pos
 if t.time>=t.length then closeRun() end
end
function M.status()
 if not run then return finished or {version=M.version} end
 return {time=run.time,sim=run.sim,name=run.name,pos=run.pos}
end

function M.command(c)
 local op=c.op
 if op=='prepare' then
  settingsUp()
  aim({-36,8,15},{0,0,0},46)
  return {ui=extensions.ui_visibility.get(),audio=settings.getValue('AudioMuteOnWindowLoseFocus'),vol=settings.getValue('AudioMusicVol'),timeScale=be:getSimulationTimeScale(),camera=commands.isFreeCamera(),tod=core_environment.getTimeOfDay()}
 elseif op=='surface' then
  local hs={}
  for i,a in ipairs(c.rows) do
    local row={}
    for j,b in ipairs(c.cols) do row[j]=be:getSurfaceHeightBelow(point(a,b,c.h or 5))-origin.z end
    hs[i]=row
  end
  return {heights=hs}
 elseif op=='cam' then
  if not commands.isFreeCamera() then commands.setFreeCamera() end
  aim(c.a,c.b,c.fov)
 elseif op=='hud' then extensions.ui_visibility.set(c.visible==true)
 elseif op=='spawn' then return spawnActor(c)
 elseif op=='move' then return move(c)
 elseif op=='info' then
  local list={}
  for i,id in ipairs(c.ids) do list[i]=info(id) end
  return list
 elseif op=='hold' then
  obj(c.v):queueLuaCommand('electrics.setIgnitionLevel(0);controller.setFreeze(1);input.event("parkingbrake",1,1);input.event("brake",1,1)')
 elseif op=='run' then start(c)
 elseif op=='halt' then closeRun()
 elseif op=='launch' then speed(obj(c.v),c.speed)
 elseif op=='remove' then obj(c.v):delete()
 elseif op=='sun' then
  local tod=core_environment.getTimeOfDay()
  tod.time=c.hour
  tod.play=false
  core_environment.setTimeOfDay(tod)
 elseif op=='time' then simTimeAuthority.setInstant(c.scale)
 else error('Unknown cue '..tostring(op)) end
 return {ok=true}
end
return M
