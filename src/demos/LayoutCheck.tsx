// Проверка раскладок кадра (src/kit/layout): 11 сцен по 2.4 с, в каждой своя раскладка, заполненная материалами «Бумаги».
// Кадры для листа — в конце каждой сцены (t = 2.4·i + 2.2). Для 9:16 рендери ту же композицию с width 1080, height 1920.
import type { FC } from "react";
import { Stage, Shot, Scrap, CutOut, Pic, Words, COLORS, useUnits } from "../kit";
import { Newspaper, Dymo, Sticky, MarkerArrow, MarkerCircle, HandNote } from "../kit/paper";
import { Factory, Globe, Ship, Building, Person, Coin, Money, Rocket, Phone } from "../kit/shapes";
import { OilBarrel, Bank, Wheat, GasFlame } from "../kit/icons";
import { layout, LAYOUTS, type Box } from "../kit/layout";
import type { BaseProps } from "../types";

const D = 2.4;
const card = (b: Box) => ({ x: b.x, y: b.y, w: b.w, h: b.h, rot: b.rot });
const sq = (b: Box) => { const s = Math.min(b.w, b.h); return { x: b.x, y: b.y, w: s, h: s, rot: b.rot, free: b.free }; };

export const LayoutCheck: FC<BaseProps> = () => {
  const u = useUnits();
  const L = (i: number) => layout(LAYOUTS[i], u, { seed: `chk${i}` });
  const t = (i: number) => i * D;
  const [hero, thirds, diag, pile, bleed, deck, frame, strip, split, voidL, orbit] = LAYOUTS.map((_, i) => L(i));
  return (
    <Stage theme="paper">
      <Shot from={t(0)} to={t(1)} transition="none">
        <Newspaper {...card(hero.hero)} headline="Oil prices quadruple" date="OCTOBER 17, 1973" at={t(0) + 0.1}><OilBarrel /></Newspaper>
        <Dymo x={hero.label.x} y={hero.label.y} text="1973" rot={hero.label.rot} at={t(0) + 0.5} size={70} />
        <Sticky x={hero.a.x} y={hero.a.y} text={"Why\nnow?"} w={hero.a.w} rot={hero.a.rot} at={t(0) + 0.8} />
        <HandNote x={hero.note.x} y={hero.note.y} text="x4 !!" size={84} at={t(0) + 1.1} rot={hero.note.rot} />
      </Shot>
      <Shot from={t(1)} to={t(2)} transition="none">
        <CutOut {...sq(thirds.hero)} at={t(1) + 0.1}><OilBarrel /></CutOut>
        <Dymo x={thirds.label.x} y={thirds.label.y} text="SANCTIONED" rot={thirds.label.rot} at={t(1) + 0.4} size={64} />
        <Scrap {...card(thirds.a)} color={COLORS.yellow} seed="th-a" at={t(1) + 0.7}>$140</Scrap>
        <HandNote x={thirds.note.x} y={thirds.note.y} text="per barrel, 2008" size={56} at={t(1) + 1.0} rot={thirds.note.rot} />
      </Shot>
      <Shot from={t(2)} to={t(3)} transition="none">
        <CutOut {...sq(diag.hero)} at={t(2) + 0.1}><Factory /></CutOut>
        <CutOut {...sq(diag.a)} at={t(2) + 0.4}><Globe /></CutOut>
        <MarkerArrow from={diag.arrow[0]} to={diag.arrow[1]} at={t(2) + 0.8} bend={-40} />
        <Dymo x={diag.label.x} y={diag.label.y} text="EXPORT" rot={diag.label.rot} at={t(2) + 0.9} size={64} />
        <HandNote x={diag.note.x} y={diag.note.y} text="1 in 5 jobs" size={60} at={t(2) + 1.1} rot={diag.note.rot} />
      </Shot>
      <Shot from={t(3)} to={t(4)} transition="none">
        <Newspaper {...card(pile.hero)} headline="Banks hid the losses" paper="THE LEDGER" date="MARCH 2008" at={t(3) + 0.1}><Bank /></Newspaper>
        <Pic {...card(pile.a)} src="assets/_demo_photo.jpg" duo={["#1E2A44", "#F2B632"]} caption="Wall St., 2008" at={t(3) + 0.4} />
        <Sticky x={pile.b.x} y={pile.b.y} text="Proof?" w={pile.b.w * 1.1} rot={pile.b.rot} at={t(3) + 0.7} />
        <Dymo x={pile.label.x} y={pile.label.y} text="LEAKED" rot={pile.label.rot} at={t(3) + 0.9} color={COLORS.red} size={60} />
        <MarkerCircle x={pile.hero.x} y={pile.hero.y - pile.hero.h * 0.2} w={pile.hero.w * 0.85} h={pile.hero.h * 0.3} at={t(3) + 1.2} />
      </Shot>
      <Shot from={t(4)} to={t(5)} transition="none">
        <CutOut {...sq(bleed.hero)} w={bleed.hero.w} h={bleed.hero.h} at={t(4) + 0.1}><Ship /></CutOut>
        <Dymo x={bleed.label.x} y={bleed.label.y} text="EVER GIVEN" rot={bleed.label.rot} at={t(4) + 0.4} size={60} />
        <Scrap {...card(bleed.a)} color={COLORS.blue} seed="bl-a" at={t(4) + 0.7}>400 M</Scrap>
        <HandNote x={bleed.note.x} y={bleed.note.y} text="taller than the Eiffel Tower" size={50} at={t(4) + 1.0} rot={bleed.note.rot} />
      </Shot>
      <Shot from={t(5)} to={t(6)} transition="none">
        {[deck.a, deck.hero, deck.b].map((b, i) => (
          <Scrap key={i} {...card(b)} color={[COLORS.cream, COLORS.yellow, COLORS.light][i]} seed={`dk${i}`} at={t(5) + 0.1 + i * 0.25}>{["DEBT", "RATES", "PANIC"][i]}</Scrap>
        ))}
        <Dymo x={deck.label.x} y={deck.label.y} text="THREE CAUSES" rot={deck.label.rot} at={t(5) + 0.9} size={60} />
        <HandNote x={deck.note.x} y={deck.note.y} text="in that order" size={52} at={t(5) + 1.2} rot={deck.note.rot} />
      </Shot>
      <Shot from={t(6)} to={t(7)} transition="none">
        <Pic {...card(frame.hero)} src="assets/_demo_photo.jpg" duo={["#2B1E3A", "#E8A33D"]} caption="Live, 21:04" at={t(6) + 0.1} />
        <Dymo x={frame.label.x} y={frame.label.y} text="LIVE" rot={frame.label.rot} at={t(6) + 0.4} color={COLORS.red} size={64} />
        <CutOut {...sq(frame.b)} at={t(6) + 0.6}><Phone /></CutOut>
        <Sticky x={frame.a.x} y={frame.a.y} text={"Fake?"} w={frame.a.w} rot={frame.a.rot} at={t(6) + 0.8} />
        <HandNote x={frame.note.x} y={frame.note.y} text="2M views" size={56} at={t(6) + 1.1} rot={frame.note.rot} />
      </Shot>
      <Shot from={t(7)} to={t(8)} transition="none">
        {[strip.hero, strip.a, strip.b, strip.c].map((b, i) => (
          <CutOut key={i} {...sq(b)} at={t(7) + 0.1 + i * 0.2}>{[<Coin key="c" />, <Money key="m" />, <Building key="b" />, <Rocket key="r" />][i]}</CutOut>
        ))}
        <Dymo x={strip.label.x} y={strip.label.y} text="1990 → 2024" rot={strip.label.rot} at={t(7) + 0.9} size={60} />
        <MarkerArrow from={strip.arrow[0]} to={strip.arrow[1]} at={t(7) + 1.1} bend={20} />
      </Shot>
      <Shot from={t(8)} to={t(9)} transition="none">
        <CutOut {...sq(split.hero)} at={t(8) + 0.1}><Bank /></CutOut>
        <CutOut {...sq(split.a)} at={t(8) + 0.4}><Person /></CutOut>
        <Dymo x={split.label.x} y={split.label.y} text="YOU" rot={split.label.rot} at={t(8) + 0.7} size={64} />
        <HandNote x={split.note.x} y={split.note.y} text="x1000 leverage" size={52} at={t(8) + 1.0} rot={split.note.rot} />
      </Shot>
      <Shot from={t(9)} to={t(10)} transition="none">
        <CutOut {...sq(voidL.hero)} at={t(9) + 0.1}><Person fill={COLORS.red} /></CutOut>
        <Words x={voidL.label.x} y={voidL.label.y} text="ALONE AGAINST THE MARKET" size={78} maxW={voidL.label.w} at={t(9) + 0.4} seed="vd" />
        <HandNote x={voidL.note.x} y={voidL.note.y} text="one trader" size={52} at={t(9) + 1.2} rot={voidL.note.rot} />
      </Shot>
      <Shot from={t(10)} to={t(11)} transition="none">
        <CutOut {...sq(orbit.hero)} at={t(10) + 0.1}><Globe /></CutOut>
        {[orbit.a, orbit.b, orbit.c, orbit.d].map((b, i) => (
          <CutOut key={i} {...sq(b)} at={t(10) + 0.4 + i * 0.15}>{[<OilBarrel key="o" />, <GasFlame key="g" />, <Wheat key="w" />, <Coin key="c" text="¥" />][i]}</CutOut>
        ))}
        <Dymo x={orbit.label.x} y={orbit.label.y} text="WHO NEEDS WHOM" rot={orbit.label.rot} at={t(10) + 1.0} size={56} />
      </Shot>
    </Stage>
  );
};
