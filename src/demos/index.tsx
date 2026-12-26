import type { FC } from "react";
import { registerRoot } from "remotion";
import { SceneComposition } from "../SceneComposition";
import type { BaseProps } from "../types";
import { IconSheet, IconSheetNiche, IconSheetLine } from "../IconSheet";
import { PaperFxDemo } from "./PaperFx";
import { PaperFx3Demo } from "./PaperFx3";
import { PaperFx4Demo } from "./PaperFx4";
import { PaperFxMapsDemo } from "./PaperFxMaps";
import { PaperFx5Demo } from "./PaperFx5";
import { StickCheck } from "./StickCheck";
import { StickFx } from "./StickFx";
import { ClipCheck } from "./ClipCheck";
import { ExplainCheck } from "./ExplainCheck";
import { SceneCheck } from "./SceneCheck";
import { AnimalCheck } from "./AnimalCheck";
import { BackdropCheck } from "./BackdropCheck";
import { FixCheck } from "./FixCheck";
import { ActionCheck } from "./ActionCheck";
import { NicheCheck, NicheFinanceCheck } from "./NicheCheck";
import { MediaTechCheck, MediaFinanceCheck } from "./NicheMedia";
import { PilotFinance, PilotTech, PilotFinance2, PilotTech2, PilotCrime } from "./PilotC";
import { ChartFinanceCheck, ChartTechCheck } from "./ChartCheck";
import { NetTechCheck, MoneyFlowCheck } from "./FlowCheck";
import { AiTechCheck, AiPaperCheck } from "./AiCheck";
import { FlatPilot } from "./FlatPilot";
import { FlatCheck } from "./FlatCheck";
import { FlatMoon } from "./FlatMoon";
import { FlatSurface } from "./FlatSurface";
import { LayoutCheck } from "./LayoutCheck";
import { DossierPilot } from "./DossierPilot";
import { StickLive } from "./StickLive";
import { StickFix } from "./StickFix";
import { TacticalDemo } from "./Tactical";
import { MapCheck } from "./MapCheck";
import { AncientCheck } from "./AncientCheck";
import { TransitionCheck } from "./TransitionCheck";
import { SayCheck, SayCheckStick } from "./SayCheck";
import { FlatShapeCheck } from "./FlatShapeCheck";
import { PRIVATE_DEMOS } from "./private";
import { PaperShadowCheck } from "./PaperShadowCheck";
import { StickDrawCheck } from "./StickDrawCheck";
import { StockProto } from "./StockProto";
import { StockMapCheck } from "./StockMapCheck";
import { StockPortraitCheck } from "./StockPortraitCheck";
import { MysticCheck } from "./MysticCheck";
import { FunCheck } from "./FunCheck";
import { FunCollageCheck } from "./FunCollageCheck";
import { ChronicleFxCheck } from "./ChronicleFxCheck";
import { ChronicleFx2Check } from "./ChronicleFx2Check";
import { TacticalTextCheck } from "./TacticalTextCheck";
import { TacticalFlagCheck } from "./TacticalFlagCheck";
import { TacticalUnitsCheck } from "./TacticalUnitsCheck";
import { TerrainStylesCheck } from "./TerrainStylesCheck";
import { TerrainVectorCheck } from "./TerrainVectorCheck";
import { OffFrameCheck } from "./OffFrameCheck";
import { TacticalShortCheck } from "./TacticalShortCheck";
import { ColorInCheck } from "./ColorInCheck";
import { LessonCheck } from "./LessonCheck";
import { TerrainZoomCheck } from "./TerrainZoomCheck";
import { StickPoseCheck } from "./StickPoseCheck";
import { MapFixCheck } from "./MapFixCheck";

const COMPOSITIONS: Record<string, FC<BaseProps>> = {
  IconSheet, // превью всех иконок (src/kit/icons)
  IconSheetNiche, // иконки ниш цветными вырезками
  IconSheetLine, // иконки ниш «чертежом» на синьке
  PaperFxDemo, // демо эффектов бумаги (src/demos)
  PaperFx3Demo, // демо переходов и морфинга
  PaperFx4Demo, // демо материалов коллажа
  PaperFxMapsDemo, // демо карт
  PaperFx5Demo, // демо мелочей: пыль, смаз, табло
  StickCheck, // проверка стикманов: лист поз + сценка
  StickFx, // проверка эффектов «тушь»
  ClipCheck, // проверка клипартов «тушь»
  ExplainCheck, // проверка схем и шаблонов «стикманы» (36 с)
  SceneCheck, // проверка фонов «стикманы»
  AnimalCheck, // проверка животных-клипартов
  BackdropCheck, // проверка фонов и животных пользователя
  FixCheck, // проверка: глаза ×, сон, предметы в руке
  NicheCheck, // проверка ниши «технологии» (синька): тех-иконки, чертёж и вырезки
  PilotFinance, // этап C: заставка-газета, переходы stamp и shred
  PilotTech, // этап C: заставка — штамп чертежа, переходы glitch и scan
  AiTechCheck, // плата, нырок в чип, нейросеть с ответом и обучением (синька)
  AiPaperCheck, // нейросеть и зелёная плата на обычной бумаге
  NetTechCheck, // сеть: заражение, DDoS, разрыв связи (синька)
  MoneyFlowCheck, // поток денег между участниками (гроссбух)
  ChartFinanceCheck, // живой график: площадь с событиями, свечи (гроссбух)
  ChartTechCheck, // живой график: лог-шкала и полёт камеры вдоль линии (синька)
  PilotFinance2, // этап C: переходы receipt и riffle
  PilotTech2, // этап C: переход pixel
  PilotCrime, // досье: заставка — папка дела, иконки ниши, stamp «GUILTY»
  MediaTechCheck, // материалы ниши «технологии»: терминал, экран браузера, печать и шифр
  MediaFinanceCheck, // материалы ниши «финансы»: бегущая лента, телефон, источник, названия компаний
  NicheFinanceCheck, // проверка ниши «финансы» (гроссбух): табло, столбик, газета, слова
  StickLive, // стикманы: живые животные, пузыри речи и мыслей, действия выживания (24 с, нужен сервер)
  StickFix, // стикманы: правки по ролику «Ice Age» — пузырь, надписи на картинке, наложения, кресты, ряд клипартов (24 с, нужен сервер)
  TacticalDemo, // «Тактика»: Корея 1950 — рельеф, юниты, фронт, стрелки, портрет (нужен сервер: /terrain, интернет для плиток)
  TerrainZoomCheck, // «Тактика»: горы на сильном наезде — Монте-Кассино, focus 10 км (нужен сервер и интернет, durationInSeconds 5)
  LessonCheck, // «Урок»: все элементы набора (арабский, китайский), субтитры со вставками (без сервера, durationInSeconds 36)
  ColorInCheck, // ColorIn — карандаш раскрашивает рисунок: бумага (дом) и стикманы (клипарт) (нужен сервер, durationInSeconds 8)
  TacticalShortCheck, // «Тактика» в шортсе 9:16: карта с h, камера fit/focus, карточки столбиком (нужен сервер, 1080×1920, durationInSeconds 12)
  OffFrameCheck, // проверка [OFFFRAME]: надпись за краем кадра ловится, внутри камеры — нет (кадры 0–40, смотреть лог)
  TerrainVectorCheck, // «Тактика»: реки, берега, дороги вектором — общий план и наезд ×6 на Кан (нужен сервер и интернет, durationInSeconds 6)
  TerrainStylesCheck, // «Тактика»: Монте-Кассино в 4 видах рельефа по 2 с (нужен сервер и интернет, durationInSeconds 8)
  TacticalUnitsCheck, // «Тактика»: все значки войск крупно в трёх цветах сторон (кадр 30)
  TacticalFlagCheck, // «Тактика»: флаги при наезде камеры — FlagBox, синонимы кодов, неизвестный код (нужен сервер, durationInSeconds 6)
  TacticalTextCheck, // «Тактика»: длинный русский текст на плашках, цитате, портретах, дате и карточках; субтитры ниже (нужен сервер, durationInSeconds 12)
  MapFixCheck, // «Тактика»: правки карт — штриховка, цитата у края, названия областей, войска на подписи, море (нужен сервер)
  StickPoseCheck, // стикманы: позы и действия сверх ActionCheck/StickLive/StickFix — для сравнения кадров до/после правок stick.tsx (12 с, нужен сервер)
  StockPortraitCheck, // «Хроника»: портрет из Commons и плашка без фото (нужен сервер)
  StockMapCheck, // «Хроника»: карта — перелёт Европа → Венеция, подсветка страны, метки (без сервера)
  FunCollageCheck, // «Юмор-шортс», мем-коллаж: белые кадры с вырезками, крест и стрелка, мем в сцене и реакция на белом, жёлтый крючок (нужен сервер, 1080×1920, durationInSeconds 14)
  FunCheck, // «Хроника», ниша «Юмор-шортс»: картинка сверху + размытая копия, субтитры по слову, склейки встык (нужен сервер, 1080×1920, durationInSeconds 14)
  MysticCheck, // «Хроника», ниша «Мистика»: плёнка, ч/б, рамка, растворения 0.8 с, простые субтитры (нужен сервер, durationInSeconds 16)
  ChronicleFxCheck, // «Хроника»: счётчик лет Year и проявление ч/б → цвет (look "reveal") (нужен сервер, durationInSeconds 18)
  ChronicleFx2Check, // «Хроника»: карточка главы, Tag с надстрочкой, Fact, живой график Line (нужен сервер, durationInSeconds 17)
  StockProto, // прототип стиля «Стоки»: Венеция, 2 абзаца, видео и фото из стоков + графика (нужен сервер и segments в props)
  StickDrawCheck, // стикманы: прорисовка пером (appear="draw") и «кипящий» контур (нужен сервер)
  PaperShadowCheck, // «Бумага»: тени от лампы по месту листка и плану (depth 0.75 / 1 / 1.3)
  FlatShapeCheck, // «Плоский»: <Shape> — перетекание форм, двухтонная светотень, свечение (10 с)
  ...PRIVATE_DEMOS, // личная ниша hero «Герой» (src/demos/private.ts; у коллег — пусто)
  SayCheck, // <Say>: pop / rise / type / slam / mask, акцент и уход волной — «Бумага» (10 с)
  SayCheckStick, // то же в теме стикманов: подчёркивание акцента маркером
  TransitionCheck, // переходы <Shot transition>: все 18 подряд по 1.2 с (сравнение кадров до/после правок)
  AncientCheck, // «Тактика»: древние войска и знамёна (Канны) — общий план и крупный (нужен сервер)
  MapCheck, // «Тактика»: проверочный лист карт — 6 регионов × спутник/оперативная (scripts/map-check.mjs)
  DossierPilot, // ниша «Досье» (тру-крайм): пробковая доска, папка дела, полароиды, нить, цензура, лента, 22 с
  LayoutCheck, // раскладки кадра (src/kit/layout): 11 сцен по 2.4 с, в 16:9 и 9:16
  FlatPilot, // прототип стиля «Плоский» (наука и космос): «Что будет, если Солнце исчезнет?», 24 с
  FlatCheck, // набор «Плоского» стиля: все тела, эффекты и надписи в одном пролёте камеры, 30 с
  FlatMoon, // «Плоский» так, как пишет ИИ: абзацы, cue на словах, look / fit / hold, 24 с
  FlatSurface, // «Плоский» на Земле: переход из космоса, город, вулкан, цунами, ледник, космонавт, 26 с
  ActionCheck, // проверка действий: ест, пьёт, копает, собирает, крадётся, входит/уходит, «живость»
};

const DemoGallery = () => (
  <>
    {Object.entries(COMPOSITIONS).map(([id, component]) => (
      <SceneComposition key={id} id={id} component={component} />
    ))}
  </>
);

registerRoot(DemoGallery);
