// Проверка портрета «Хроники»: фото из Commons (Бруньяро) справа и плашка без фото (Мацакурати) слева. Нужен сервер.
import type { FC } from "react";
import { AbsoluteFill } from "remotion";
import { Portrait } from "../stock";
import type { BaseProps } from "../types";

export const StockPortraitCheck: FC<BaseProps> = () => (
  <AbsoluteFill style={{ background: "linear-gradient(135deg, #2b3a4a, #0e1117)" }}>
    <Portrait name="Луиджи Бруньяро" photo="Luigi Brugnaro" role="мэр Венеции" at={0.3} until={4.6} />
    <Portrait name="Джованни Мацакурати" photo="Giovanni Mazzacurati" role="глава консорциума, арестован в 2013" at={5} until={9.6} side="left" />
  </AbsoluteFill>
);
