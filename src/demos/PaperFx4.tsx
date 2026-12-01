// Демо этапа 4: газетная вырезка, ярлык Dymo, стикер, пометки маркером, двухцветное фото.
import type { FC } from "react";
import { Stage, Shot, Scrap, CutOut, Pic, COLORS, useUnits } from "../kit";
import { CamPath, Foreground } from "../kit/motion";
import { Newspaper, Dymo, Sticky, MarkerCircle, MarkerArrow, Strike, HandNote } from "../kit/paper";
import { OilBarrel, Container } from "../kit/icons";
import type { BaseProps } from "../types";

export const PaperFx4Demo: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  return (
    <Stage theme="paper">
      <Shot from={0} to={6} transition="none">
        <CamPath keys={[{ t: 0, x: W / 2, y: H / 2, zoom: 1.04 }, { t: 6, x: W * 0.52, y: H * 0.5, zoom: 1 }]}>
          <Scrap x={W / 2} y={H / 2} w={W * 1.3} h={H * 1.3} color="#D9CDB4" pattern="dots" rim={false} flat seed="bg" depth={0.8} />
          <Newspaper x={W * 0.28} y={H * 0.47} w={640} h={520} headline="Oil prices quadruple" paper="THE DAILY GAZETTE" date="OCTOBER 17, 1973" at={0.3} rot={-4}>
            <OilBarrel />
          </Newspaper>
          <MarkerCircle x={W * 0.28} y={H * 0.36} w={540} h={110} at={2.0} />
          <HandNote x={W * 0.13} y={H * 0.12} text="x4 !!" at={2.6} size={80} />
          <Dymo x={W * 0.7} y={H * 0.2} text="SANCTIONED" at={1.0} rot={-3} />
          <CutOut x={W * 0.68} y={H * 0.55} w={430} h={300} at={1.5}><Container text="IMPORT" fill={COLORS.blue} /></CutOut>
          <Sticky x={W * 0.88} y={H * 0.78} text={"Why\nnow?"} w={250} at={2.8} />
          <MarkerArrow from={[W * 0.84, H * 0.68]} to={[W * 0.75, H * 0.62]} at={3.4} bend={-40} />
          <Strike x={W * 0.68} y={H * 0.55} w={430} h={300} at={4.2} kind="cross" />
          <Foreground at={0} seed="f4" count={2} />
        </CamPath>
      </Shot>
      <Shot from={6} to={11} transition="curl">
        <Scrap x={W / 2} y={H / 2} w={W * 1.1} h={H * 1.1} color="#EFE6D2" pattern="grid" rim={false} flat seed="bg2" />
        <Pic x={W * 0.34} y={H * 0.48} w={640} h={430} src="assets/_demo_photo.jpg" duo={["#1E2A44", "#F2B632"]} caption="Strait of Hormuz, 1988" at={6.3} rot={-3} />
        <Dymo x={W * 0.72} y={H * 0.3} text="21 MB/D" at={7.0} color={COLORS.red} size={64} />
        <HandNote x={W * 0.72} y={H * 0.5} text="a fifth of the world's oil" at={7.8} size={52} underline rot={-2} />
        <Strike x={W * 0.72} y={H * 0.68} w={360} h={70} at={9.0} kind="line" />
        <HandNote x={W * 0.72} y={H * 0.68} text="no way around" at={8.4} size={52} color={COLORS.ink} rot={1} />
      </Shot>
    </Stage>
  );
};
