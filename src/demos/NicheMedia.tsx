// Проверка материалов ниш (src/kit/media.tsx). Тексты нейтральные — проверяется только вид и тайминг.
// MediaTechCheck — синька: терминал, браузер с пометкой в адресе и кликом, печать и шифр.
// MediaFinanceCheck — гроссбух: бегущая лента, приложение банка в телефоне, источник, названия компаний. По 3 сцены по 4 с.
import type { FC } from "react";
import { Stage, Shot, Captions, LEDGER, useUnits } from "../kit";
import { Terminal, Screen, Typing, Scramble, Ticker, Source, Wordmark } from "../kit/media";
import { FlipCounter } from "../kit/paper";
import type { BaseProps } from "../types";

const D = 4;

export const MediaTechCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const segs = [
    { text: "The build finishes in a few seconds.", start: 0, end: D },
    { text: "Always check the address before you sign in.", start: D, end: D * 2 },
    { text: "Encrypted text turns back into words.", start: D * 2, end: D * 3 },
  ];
  return (
    <Stage theme="paper" niche="tech">
      <Shot from={0} to={D} transition="none">
        <Terminal x={W * 0.5} y={H * 0.42} w={1100} h={560} title="bash" at={0.1} lines={[
          { t: 0.4, text: "$ npm run build" },
          { t: 1.4, text: "compiling 128 files…", kind: "dim" },
          { t: 2.0, text: "warning: 2 unused imports", kind: "warn" },
          { t: 2.6, text: "BUILD OK in 3.2 s", kind: "ok" },
        ]} />
      </Shot>
      <Shot from={D} to={D * 2} transition="tear">
        <Screen x={W * 0.5} y={H * 0.42} w={1080} kind="browser" url="example-bank.com/sign-in" mark="example-bank" markAt={D + 2.2} at={D + 0.1} rows={[
          { kind: "title", text: "Example Bank" },
          { kind: "field", text: "Email", value: "anna@mail.com", t: D + 0.6 },
          { kind: "field", text: "Password", value: "••••••••", t: D + 1.4 },
          { kind: "button", text: "SIGN IN", click: D + 3.0 },
        ]} />
      </Shot>
      <Shot from={D * 2} to={D * 3} transition="cover">
        <Scramble x={W * 0.5} y={H * 0.3} text="HELLO, WORLD" at={D * 2 + 0.4} dur={1.4} size={96} />
        <Typing x={W * 0.5} y={H * 0.56} text="key = 4F2A-91C0" at={D * 2 + 1.2} size={72} />
      </Shot>
      <Captions segments={segs} delay={0} />
    </Stage>
  );
};

export const MediaFinanceCheck: FC<BaseProps> = () => {
  const { W, H } = useUnits();
  const segs = [
    { text: "Markets moved all day.", start: 0, end: D },
    { text: "Your banking app shows the transfer.", start: D, end: D * 2 },
    { text: "Three companies, three different stories.", start: D * 2, end: D * 3 },
  ];
  return (
    <Stage theme="paper" niche="finance">
      <Ticker items={["S&P 500 ▲ 1.2%", "BTC ▼ 3.4%", "GOLD ▲ 0.5%", "CPI +7.4%", "EUR/USD ▼ 0.3%"]} at={0.2} />
      <Shot from={0} to={D} transition="none">
        <FlipCounter x={W * 0.5} y={H * 0.45} from={4100} to={4785} dur={1.6} at={0.6} size={130} />
        <Source x={W * 0.5} y={H * 0.68} text="S&P DOW JONES, 2024" at={1.4} />
      </Shot>
      <Shot from={D} to={D * 2} transition="curl">
        <Screen x={W * 0.32} y={H * 0.44} w={460} kind="phone" app="My Bank" accent={LEDGER.navy} at={D + 0.1} rows={[
          { kind: "notify", text: "Transfer received: $250", t: D + 1.0 },
          { kind: "title", text: "$1,250.00" },
          { kind: "text", text: "Available balance" },
          { kind: "ok", text: "Salary  +$2,000", t: D + 1.6 },
          { kind: "button", text: "SEND", click: D + 3.0 },
        ]} />
        <Source x={W * 0.7} y={H * 0.62} text="DEMO DATA" at={D + 1.8} />
      </Shot>
      <Shot from={D * 2} to={D * 3} transition="cover">
        <Wordmark x={W * 0.27} y={H * 0.4} name="ACME" font="sans" color={LEDGER.navy} at={D * 2 + 0.2} />
        <Wordmark x={W * 0.55} y={H * 0.3} name="Northwind" font="serif" color={LEDGER.green} at={D * 2 + 0.6} />
        <Wordmark x={W * 0.75} y={H * 0.55} name="GLOBEX" font="wide" color={LEDGER.red} at={D * 2 + 1.0} />
      </Shot>
      <Captions segments={segs} delay={0} />
    </Stage>
  );
};
