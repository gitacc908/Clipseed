// Every view names an animation, never executable code from a writer.
export const views = {
  plunge: "wide · a bright research capsule falling past the dark shadow of a quiet black hole",
  beacon: "close · a lamp in the cabin sends a flash, its pulse number is the label",
  boundary: "side diagram · the capsule crosses a dashed horizon without a jolt",
  approach: "wide · an outgoing pulse travels from the falling ship toward home",
  logbook: "tabletop · a pencil records the latest arrival on paper, use the last pulse number as label",
  quiet: "close · a quiet spherical black hole, no glowing gas or spin",
  galaxy: "zoom · spiral galaxy, mark the compact central object",
  city: "scale · city skyline and diameter of a stellar black hole",
  suns: "scale · row of Suns spans a giant hole, give number of Suns in count",
  compare: "two black holes, tiny and giant, with a capsule between",
  tides: "side diagram · astronaut feet first, unequal pull arrows",
  tear: "small hole tears a falling capsule into a stream of fragments",
  radius: "cutaway · radius from center of giant hole to its horizon",
  cabin: "interior · pencil in free fall against a big cabin window, no jolt",
  window: "through the ship window · expanding black shadow against stars",
  capture: "optics · a fan of starlight, inner rays disappear, outer ones bend",
  shadow: "scale · compare apparent width of shadow with true horizon diameter",
  horizon: "two nested circles · reveal the hidden horizon inside the apparent shadow",
  lens: "side diagram · two paths of a star's light bend around a black hole",
  ring: "head on · multiple bright arcs merge into an Einstein ring",
  disk: "overhead · show the flat, hot orbiting disk around a feeding black hole",
  warp: "move edge on · light from the back of the disk appears above and below the shadow",
  glow: "close · Doppler brightening on one side of the warped disk",
  telescope: "radio dishes under the night sky, show two observed rings as illustrations",
  clock: "close · cabin clock and flashes at regular intervals",
  delays: "timing diagram · regular ticks at sender and increasingly separated arrivals at receiver",
  escape: "side view · falling capsule and its last light escaping toward a dish",
  spectrum: "graph · a short blue wave stretches to red and then infrared",
  fade: "distant view · the capsule's image reddens, dims, appears to slow",
  receive: "ground · a radio telescope listens, the last detection fades",
  crossing: "interior · working lamp and drifting pencil, label the outbound flash",
  trapped: "diagram · even outward light inside the horizon moves inward",
  paths: "diagram · several possible future paths converge inward",
  thrust: "power on · a capsule fires engines but still moves inward",
  countdown: "clock · shrinking time remaining in free fall, label the duration",
  squeeze: "tidal arrows · stretch a grid of test particles lengthwise and squeeze sideways",
  thread: "close · tidal forces stretch the hull of the spacecraft into a thin thread",
  singularity: "deep zoom · the grid funnels into a region of unknown physics",
  turn: "interior · unclip the lamp and turn it toward a gloved hand",
  wait: "close · a pencil hovers over the empty line following the last number (label)",
  palm: "interior · a flash illuminates the open glove at close range",
  planet: "planet with cloud bands and a moon in orbit",
  sun: "stellar surface with prominences and flowing particles",
  orbit: "plan view of planets orbiting a star",
  blood: "inside a vessel with flowing red cells",
  virus: "close · rotating spiked virus in blood",
  hunt: "a turquoise immune cell pursues a virus",
  engulf: "the cell surrounds a virus and draws it inside",
  antibody: "Y-shaped antibodies bind to spikes on a virus",
  coated: "opening close-up · rotating virus already covered in golden Y-shaped antibodies, tips attached and stems exposed",
  yshape: "macro · one large Y-shaped antibody, two gripping tips and a bare stem",
  binding: "detail · antibody tips catch the viral spikes needed for entry",
  tagged: "chase · a white blood cell approaches a virus coated in antibodies",
  grip: "macro · receptors on the immune cell catch several exposed antibody stems together",
  swallow: "the white blood cell wraps its membrane around an antibody-coated virus and encloses it in a bubble",
  digest: "cutaway · enzymes break the engulfed virus into fragments inside a compartment of the white blood cell",
  fed: "payoff · satisfied immune cell after engulfing the virus, fragments in its bubble",
  divide: "cell splits into two daughter cells",
  wave: "wave spreads through a field of particles",
  particles: "concentrated particles diffuse into a larger volume",
  collision: "two particles approach, collide and scatter",
  molecule: "molecules in motion and bonded atoms",
};
export type ScienceView = keyof typeof views;
export const sounds = ["blip", "pop", "whoosh_soft", "tick", "boom_low", "click", "swish", "pencil"] as const;
export type ScienceShot = {
  view: ScienceView;
  badge: string;
  cue: string;
  title?: string;
  label?: string;
  count?: number;
  sound?: (typeof sounds)[number];
  caption: string;
};
