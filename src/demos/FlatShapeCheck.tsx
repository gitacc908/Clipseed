// Проверка <Shape> «Плоского»: перетекание форм в мире — капля → лёд, звезда → вспышка → точка, щит со свечением; камера стоит.
import type { FC } from "react";
import { FLAT, FlatStage, Space, Shape, Pop } from "../flat";
import type { BaseProps } from "../types";

export const FlatShapeCheck: FC<BaseProps> = () => (
  <FlatStage cam={[{ t: 0, x: 960, y: 540, z: 1 }]}>
    <Space>
      <Shape x={420} y={520} r={150} shapes={["drop", "hexagon"]} times={[0.3, 2]} colors={[FLAT.ocean, FLAT.ice]} spin={30} />
      <Shape x={960} y={520} r={150} shapes={["star", "burst", "circle"]} times={[0.6, 2.4, 4.4]} colors={[FLAT.sun, FLAT.sun2, FLAT.moon]} glow spin={45} out={8.5} />
      <Shape x={1500} y={520} r={150} shapes={["circle", "shield"]} times={[0.9, 3]} colors={[FLAT.mars, FLAT.teal]} glow light={-0.6} />
    </Space>
    <Pop text="SHAPE MORPH" at={0.4} size={90} y={940} mark={{ MORPH: FLAT.sun }} />
  </FlatStage>
);
