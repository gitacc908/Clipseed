// A rack has one vehicle per turn, all with the same target speed.
// The starting vehicle is editable. The rest follow in the listed order.
export const bowlers = ['pigeon', 'covet', 'scintilla', 'pickup', 'van', 'citybus'];
export const racks = {
  drums: 'Traffic barrels',
  chairs: 'Armchairs',
  fridges: 'Refrigerators',
  oil: 'Oil drums',
  toilets: 'Portable toilets',
  pianos: 'Upright pianos',
};

export const pinClock = 4;
export const pinDistance = 1;

export function bowlingPlan(settings, chapter) {
  return Object.keys(racks).map((pins, i) => ({
    ...chapter(settings, 'bowling', i),
    name: 'Ten ' + racks[pins].toLowerCase(),
    pins,
    vehicle: ['pigeon', 'scintilla', 'van', 'citybus', 'pickup', 'pigeon'][i],
    speed: 22.22,
  }));
}

export function bowler(c, pass) {
  const first = bowlers.indexOf(c.vehicle);
  if (first < 0) return c.vehicle;
  return bowlers[(first + pass) % bowlers.length];
}
