// Проверка карты «Хроники»: перелёт Европа → Венеция, Италия подсвечена, метка с подписью; потом — весь Китай.
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { WorldMap } from "../stock";
import type { BaseProps } from "../types";

export const StockMapCheck: FC<BaseProps> = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <WorldMap at={0.2} until={5} from="Europe" to="Venice" km={500} highlight={["Italy"]} pins={[{ place: "Venice", label: "Венеция" }]} title="Италия" />
    <WorldMap at={5.2} until={9.8} to="China" highlight={["China"]} pins={[{ place: "Beijing", label: "Пекин" }, { place: "Shanghai", label: "Шанхай", at: 7.6 }]}
      route={["Beijing", "Shanghai"]} routeAt={6.4} />
  </AbsoluteFill>
);
