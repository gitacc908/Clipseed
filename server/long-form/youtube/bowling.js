import { racks, pinDistance } from '../../../ui/long-form/bowling.js';

export const bowlingRules =
  'Each pin scores once if its center moves at least one meter across the road within four seconds of footage from first contact. All ten is a strike. Add the points across racks. A crash still counts.';

// The rounded margin is an annotation only. The measured crossing time
// determines the score, even for a miss smaller than one centimeter.
export function nearMiss(rack) {
  let nearest;
  for (const [i, d] of (rack?.furthest || []).entries()) {
    if (rack.times[i] !== null || !Number.isFinite(d) || d < pinDistance - 0.2) continue;
    const cm = Math.round((pinDistance - d) * 100);
    if (!nearest || cm < nearest.cm) nearest = { pin: i + 1, cm };
  }
  return nearest;
}

export function bowlingChoices(s) {
  const finale = s.chapters.at(-1).pins;
  const target = (racks[finale] || 'pins').toLowerCase();
  const piano = s.chapters.some((c) => c.pins === 'pianos');
  const props = piano ? 'pianos' : target;
  const end = piano ? s.chapters.findIndex((c) => c.pins === 'pianos') : s.n - 1;
  const hooks = [
    'Can you bowl a strike with a car if the pins are ten ' + props + '?',
    'I built a bowling alley in BeamNG. There’s just one problem with the pins.',
    'I brought a car to a bowling alley. Think I can move all ten?',
    'Which car would you pick to go bowling with ten ' + props + '?',
    'Forget the bowling ball. Can this car get a strike?',
  ];
  const titleProps = props.replace(/\b\w/g, (letter) => letter.toUpperCase());
  const titles = [
    ['Can a Car Bowl a Strike With 10 ' + titleProps + '?', 'ONE SHOT', end],
    ['I Built a Bowling Alley for Cars in BeamNG', 'TEN PINS', 0],
    ['Which Car Wins at Bowling in BeamNG?', 'PICK YOUR CAR'],
    ['I Replaced Bowling Pins With 10 ' + titleProps, 'STRIKE?', end],
    ['Car Bowling Gets Out of Hand in BeamNG', 'TOO HEAVY?'],
    ['Can You Bowl With a Car?', 'FULL THROTTLE'],
    ['I Turned a Drag Strip Into a Bowling Alley', 'NO BRAKES'],
    ['Who Can Get a Strike in BeamNG Car Bowling?', 'ONE LEFT?'],
    ['The BeamNG Car Bowling Tournament', 'PICK A LANE'],
    ['Ten Pins vs a Car in BeamNG.drive', 'STILL STANDING?'],
  ];
  return {
    hooks,
    pairs: titles.map(([title, thumb, chapter]) => ({ title, thumb, chapter })),
    intro: 'Move a pin one meter to score. Ten is a strike.',
    description:
      'I turned a drag strip into a bowling alley in BeamNG.drive. Can a car score a strike against ten ' +
      props +
      '?\n' +
      bowlingRules,
    tags: ['BeamNG.drive', 'car bowling', 'BeamNG', 'Beam NG', 'BeamNG car challenge'],
    queries: ['BeamNG car bowling', 'Bowling with cars in BeamNG.drive', 'BeamNG ' + props + ' crash test'],
    close: 'Which ten objects should I line up next?',
    duration: s.duration,
  };
}

export function standings(events) {
  const drivers = new Map();
  for (const e of events) {
    const f = e.facts;
    if (e.replay || !f?.bowling) continue;
    const d = drivers.get(f.car) || { vehicle: f.car, points: 0, turns: 0, strikes: 0 };
    d.turns++;
    d.points += f.bowling.points;
    if (f.bowling.points === 10) d.strikes++;
    drivers.set(f.car, d);
  }
  return [...drivers.values()].sort((a, b) => b.points - a.points);
}

const shortNames = {
  'H-Series van': 'van',
  'D-Series pickup': 'pickup',
  'Covet hatchback': 'hatchback',
  Scintilla: 'supercar',
  Pigeon: 'Pigeon',
  'City bus': 'bus',
};
const intros = {
  drums: 'Ten traffic barrels. I want to know who can move all ten.',
  chairs: 'Ten armchairs. Anybody need a lift?',
  oil: 'I filled the drums with oil. This might have been a mistake.',
  fridges: 'Ten refrigerators. I should probably have taken the shelves out.',
  toilets: 'Ten portable toilets. Please tell me they’re empty.',
  pianos: 'Here we go. Can we bowl a strike with ten pianos?',
};
const openers = {
  'City bus': 'There’s a reason you don’t see these in a bowling alley.',
  Pigeon: 'Three wheels. Ten pins. Come on, little guy.',
  Scintilla: 'I’m hoping that low nose can get underneath them.',
  'H-Series van': 'How many of these do you think would fit in the back?',
  'D-Series pickup': 'Watch the front tires. I’m worried we’ll drive right over them.',
  'Covet hatchback': 'I think the hatchback can sneak right down the middle.',
};

export function bowlingLine(beat, all) {
  const { car, bowling } = beat.facts;
  const prior = all.filter((b) => b.post && b.facts?.bowling && b.id < beat.id);
  const previous = prior.at(-1);
  const sameRack = prior.filter((b) => b.chapter === beat.chapter);
  const own = prior.filter((b) => b.facts.car === car);
  const name = shortNames[car] || car;
  // While the pins are still moving we know neither the final count nor
  // whether the vehicle will finish upright. Let most hits play on their own.
  if (beat.live) {
    if (sameRack.length === 1 && beat.chapter === 0) return 'Can we reach the corners?';
    if (sameRack.length === 4 && beat.chapter === 1) return 'Keep going!';
    return '';
  }
  if (beat.post) {
    if (beat === all.at(-1)) {
      const top = standings([...prior, beat]);
      if (top.length > 1 && top[0].turns > 1) {
        if (top[0].points === top[1]?.points) return 'A tie. Who gets the trophy?';
        return 'The ' + (shortNames[top[0].vehicle] || top[0].vehicle) + ' wins with ' + top[0].points + '.';
      }
    }
    if (!prior.length)
      return bowling.points === 10 ? 'First throw, first strike!' : 'Ten scores a strike. Totals decide.';
    if (bowling.inverted) return bowling.upright ? 'Wait. We landed that?' : 'I preferred it wheels down.';
    if (bowling.points === 10) {
      if (!prior.some((p) => p.facts.bowling.points === 10)) return 'There’s our first strike!';
      if (previous?.facts.bowling.points === 10) return 'Back to back strikes!';
      if (bowling.pins === 'pianos') return 'We got all ten pianos!';
      return 'A strike for the ' + name + '!';
    }
    const last = own.at(-1)?.facts.bowling.points;
    if (previous?.facts.bowling.points === bowling.points && sameRack.length)
      return 'Another ' + bowling.points + '.';
    if (bowling.points === 9) return 'One pin short.';
    if (last === 10) return 'I liked the strike better.';
    if (!bowling.upright) return 'Can somebody turn me over?';
    return bowling.points + ' for the ' + name + '.';
  }
  if (!previous) return 'One meter in four seconds earns a point. Ten is a strike.';
  if (!sameRack.length)
    return intros[bowling.pins] || 'Ten ' + bowling.name.toLowerCase() + '. The ' + name + ' goes first.';
  if (prior.length === 1) return 'Move each pin one meter in four seconds. That’s a point.';
  if (!own.length && openers[car]) return openers[car];
  const best = Math.max(...sameRack.map((b) => b.facts.bowling.points));
  const last = previous.facts.bowling.points;
  if (best === 10 && last === 10) return 'Can the ' + name + ' match that strike?';
  if (sameRack.length === 5 && best < 10)
    return 'Last chance for a strike on this rack. Come on, ' + name + '.';
  if (last === best && best > 0) return best + ' to beat. What do you think the ' + name + ' gets?';
  if (own.length && sameRack.length === 2)
    return 'Last time the ' + name + ' scored ' + own.at(-1).facts.bowling.points + '. I want more.';
  return 'I’m watching the back row. Can the ' + name + ' reach it?';
}
