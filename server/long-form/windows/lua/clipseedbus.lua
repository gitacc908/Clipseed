-- Only loaded in Clipseed's isolated filming session.
local M = {}
local dir = '/temp/clipseed/'
local id, reply, clock, nextPoll, frames, rig = nil, {}, 0, 0, 0, nil
local function state()
  local pl = be:getPlayerVehicle(0)
  local data = {ack=id,done=reply,clock=clock,frames=frames,level=getMissionFilename(),physics=be:getPhysicsRunning(),player=pl and pl:getID() or -1}
  if rig and rig.status then data.show=rig.status() end
  return data
end
local function cmd(c)
  if c.op == 'check' then return {ok=true}
  elseif c.op == 'reload' then
    local f,err = loadfile('/scripts/clipseedbus/director.lua')
    if not f then error(err) end
    local fresh=f()
    if rig and rig.suspend then rig.suspend() end
    rig=fresh
    return {director=rig.version}
  elseif c.op == 'resume' then be:setPhysicsRunning(true) return {ok=true}
  elseif rig then return rig.command(c)
  else error('Load the director first') end
end
local function loop(dr,ds,raw)
  clock=clock+dr
  frames=frames+1
  if rig and rig.update then rig.update(dr,ds,raw) end
  if clock<nextPoll then return end
  nextPoll=clock+0.065
  local request=dir..'cue.json'
  if FS:fileExists(request) then
    local c=jsonReadFile(request)
    if c and c.id~=id then
      id=c.id
      local ok,data=pcall(cmd,c)
      if not ok then reply={error=tostring(data)} else reply=data or {ok=true} end
    end
  end
  jsonWriteFile(dir..'state.json',state(),false)
end
local function onUpdate(dr,ds,raw)
  local ok,msg=pcall(loop,dr,ds,raw)
  if not ok then
    log('E','clipseedbus',tostring(msg))
    rig=nil
    reply={error=tostring(msg)}
    jsonWriteFile(dir..'state.json',{ack=id,done=reply},false)
  end
end
M.onExtensionLoaded=function() log('I','clipseedbus','Film session ready') end
M.onUpdate=onUpdate
return M
