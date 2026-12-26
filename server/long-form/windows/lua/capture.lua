obs=obslua
local home=script_path()
local until_ns=0
local last=''
local function status(msg)
 if last==msg then return end
 local fp=io.open(home..'status','w')
 if fp then fp:write(msg..'\n');fp:close();last=msg end
end
local function check()
 local src=obs.obs_get_source_by_name('BeamNG Window')
 if not src then status('no source');return end
 local w,h=obs.obs_source_get_width(src),obs.obs_source_get_height(src)
 obs.obs_source_release(src)
 local active=obs.obs_frontend_recording_active()
 local now=obs.os_gettime_ns()
 if active and until_ns>0 and now>=until_ns then
  obs.obs_frontend_recording_stop()
  until_ns=0
 end
 local fp=io.open(home..'request','r')
 if fp then
  local cmd=fp:read('*l') or ''
  fp:close()
  os.remove(home..'request')
  local t=tonumber(cmd:match('^take (%d+)$'))
  if t and t<=180 and t>0 and not active and w==1920 and h==1080 then
    obs.obs_frontend_recording_start()
    until_ns=now+t*1e9
  elseif cmd=='stop' and active then
   obs.obs_frontend_recording_stop()
   until_ns=0
  elseif cmd=='photo' then
   obs.obs_frontend_take_screenshot()
  end
 end
 status((active and 'recording ' or 'ready ')..w..'x'..h)
end
function script_description() return 'Timed local BeamNG takes and test frames. Only the game source is recorded.' end
function script_load(settings) status('startup');obs.timer_add(check,60) end
function script_unload() obs.timer_remove(check);status('offline') end
