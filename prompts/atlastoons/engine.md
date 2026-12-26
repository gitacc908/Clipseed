# The Atlas Toons engine in Studio

Studio's version of the toolkit in example/redo.js. Units are roughly metres: a person is about 2.3 tall, y is up, the ground is y = 0, and the camera usually looks towards −z from +z. The frame is vertical, 9:16. Angles are radians.

## How a scene runs

A scene's code runs once to build everything, then returns the function that poses it for any moment:

```js
light({sky:0x97dafc,fog:0xffdfb8,density:.03});
const set=quay(null), guard=officer(null), crate=parcel(guard.hold);
const box=group(null); // null puts it in the scene
return (s,u,n,v)=>{
  if(n===0){guard.pose({x:-.4,yaw:.2,mood:'sly',lift:S(0,.4,s-at.paid)});look(-1.2+2*v,1.5,6.4,0,1.5)}
  else{guard.pose({x:.8,yaw:-.5,mood:'shock'});look(.4,2.1,4.2-.5*v,.7,2)}
}
```

s: seconds since the scene began. u: 0 to 1 through the scene. n: which view is on screen, 0 first, then one more at every cue marked cut. v: 0 to 1 through that view. d: the scene's length in seconds. at.<cue>: the second the narrator says that cue's words. L.<label>: planned on-screen words. The update must give the same picture for the same s, whatever was drawn before: set every position, scale and visibility from s, u, n and v, and never accumulate. Build no objects inside it.

Different views may show different places: build each place as a group and switch group.visible by n. Give each place its own area of the world if their lights or sizes differ, and call light(...) again in the update to change the time of day.

## Shapes: parent first, then material, then centre position

p is a parent group, or null for the scene. m is a colour number such as 0xff6520, a paint(...) texture, or mat(...). Every call returns the object, so .rotation, .position, .scale and .visible can be set.

- group(p,x,y,z,scale) — an empty holder. O(p,m,x,y,z,rx,ry,rz) — ball or ellipsoid. B(p,m,x,y,z,w,h,d,corner) — box, rounded if corner is given. C(p,m,x,y,z,r,h,topRadius) — upright cylinder. cone(p,m,x,y,z,r,h). torus(p,m,x,y,z,R,r,arc). plane(p,m,x,y,z,w,h) faces +z.
- line(p,m,[x,y,z],[x,y,z],r) — a rod between two points. tube(p,m,[[x,y,z],…],r,closed) — a smooth pipe, rope or tail. lathe(p,m,[[radius,y],…]) — turned shapes: vases, domes, funnels. extrude(p,m,[[x,y],…],depth,x,y,z,bevel) — a cut-out with thickness, good for hulls, roofs and silhouettes. span(rod,vectorA,vectorB) re-aims a C of radius r and height 1 in the update.
- edge(object,1.05) gives it the dark cartoon outline: use it on every character and hero prop. glow(p,x,y,z,size,colour,opacity) — soft light. shadow(p,w,d) — contact shadow on the ground. lamp(p,x,y,z,colour,power,reach) — a lantern with real light; at most four in a scene.
- mat(colour,{rough,metal,glow,opacity,map,flat,both}): glow makes it shine by itself, flat ignores light, both shows two sides. paint(w,h,g=>{…}) — draws a texture with the 2D canvas calls of g: planks, stripes, maps, posters. tiled(p,y,colour,grout) — a paved floor. label(p,string,x,y,z,w,h,ink,board) — a real sign in the scene; its string comes from L.
- batch(group) joins a still set into few meshes. Call it on every finished set, never on anything that moves or has a moving child.
- obj(p,geometry,m,x,y,z,sx,sy,sz) with T.* for anything else: T has the Three.js geometries, materials, curves, lights, InstancedMesh, Vector3, Color and Shape. V(x,y,z) is a Vector3.

## Cast

- person(p,{coat,trim,skin,limbs,buttons,collar,badge,moustache,hat,hatColor,band}): the white ball-headed player. Colours are numbers, buttons, collar and badge may be null, hat is none, cap, beret, beanie, top, straw or helmet. It returns {root,body,head,crown,hold,holdLeft,pose}. Parent props to hold (the hand on the viewer's right when it faces the camera) or holdLeft. Add hair, glasses or a special hat to crown, a group on top of the head, and clothes to body. Keep the front of the head clear.
- pose({x,y,z,yaw,mood,lift,liftLeft,reach,reachLeft,walk,duck,lean,turn,nod,talk,eyes,blink}): yaw 0 faces the camera, +1.57 faces right. mood is happy, sly, flat, shock, scared, sad or angry. lift 0..1 raises a hand; reach:[x,y,z] places it in the person's own space (chest is about [.3,1.4,.6]). walk is the number of steps taken: tie it to distance, about one step per .7 units, so feet do not slide. duck 0..1 crouches. turn and nod move the head before the body. eyes:[x,y] −1..1 aims the gaze. talk 0..1 moves the mouth.
- critter(p,{fur,belly,pink,tail,ears}): the small animal, facing +x, about 1.5 long. pose({x,y,z,yaw,k,run,stride}): k is its size, run 0..1, stride the distance it has travelled.
- face(object,radius,x,y,z): call it once on the head of any other creature you build, so that captions stay off its face.

## Light and camera

- light({sky,fog,density,sun,power,from,ambient,above,ground,rim,rimPower,rimFrom,area,at}): the sky colour, haze, warm key light with shadows, fill, and light from behind. Day: the defaults. Night: sky 0x122261, fog 0x271157, sun 0x538bff, power .8, ambient 1.05, above 0x5279ff, rimPower .72, plus lamps. Inside: power 3, dark warm sky. area is half the width of the shadow area (8); for large scenes use a small model world and keep the area under 20. at moves the lights to where the action is.
- look(x,y,z, aimX,aimY,aimZ, fov=44, roll=0): call it in every update. The frame is narrow: at fov 44 a camera 6 units away sees about 2.7 units across and 4.8 up; at 10 units, 4.5 across and 8 up. A person fills the frame at 5 to 7 units. For a wide subject such as a ship, look along it from the front quarter, or move back.
- cam and scene are there for anything else.

## Over the picture

- Captions are automatic. Studio puts the spoken words in the lower third, and moves them if a face is there. Leave the band between 62% and 78% of the frame height free of faces and key action in at least most of each view.
- text(L.x,u,y=294,size=52): a short title near the top, for a place, a date or one number. arrow([x,y,z],u,angle): a red arrow whose tip points down at that point in the world. Both last only while the update calls them, and u 0..1 fades them in.

## Helpers

S(a,b,x) smooth 0→1 between a and b, lin(a,b,x) linear, sm(x), out(x) ease-out, back(x) overshoot, bell(x,centre,width), mix(a,b,u), cl(x,lo=0,hi=1), rnd(seed) → a function giving repeatable numbers 0..1. sin cos tan abs sqrt pow exp floor ceil round atan2 hypot max min PI tau Math (no random).

No browser objects, loaders, timers, dates, imports, async, while loops or state kept between frames. Never use the words parent, top, self, name-like globals such as window or document, constructor, canvas, performance, history, location or reset, even as property names. Balance { and } everywhere, comments included.
