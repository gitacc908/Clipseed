/**
 * СТИЛЬ TACTICAL (военная история): рельефные карты, фишки NATO, стрелки манёвров, линии фронта, командиры с флагами,
 * гравированные подписи + «киношная» обёртка (карточки героя/главы/противостояния/фактов, архивные фото, окна под сток).
 *
 *   import { TerrainMap, PlaceLabel, City, Unit, Front, FrontLine, BattleArrow, Commander, Flag, Zone, Blast,
 *            HeroCard, ChapterCard, VersusCard, FactCard, ArchivePhoto, StockSlot } from "../src/kit/tactical";
 *
 * Код — по модулям в этой папке (base, terrain, labels, units, fronts, flags, portraits, territory, extras, cards);
 * этот файл только собирает их экспорты.
 *
 * Карта создаётся как обычно: const map = makeMap({ region: [запад, юг, восток, север], x: W/2, y: H/2, w: W * 1.4 });
 * Все x,y — единицы кадра (map.pt("Sedan") → [x, y]). Время — секунды (через cue()).
 */

export { TerrainMap } from "./terrain";
export { City, PlaceLabel } from "./labels";
export { Unit, type UnitKey, type UnitType } from "./units";
export { BattleArrow, Front, FrontLine, Swarm } from "./fronts";
export { Flag, type FlagCode } from "./flags";
export { Commander, PortraitFrame } from "./portraits";
export { Atlas, BattleGlow, CountryLabel, MapLine, TerrainLabel, Territory } from "./territory";
export { Blast, CometArrow, DateTag, QuoteNote, StatPlaque, Zone } from "./extras";
export { ArchivePhoto, ChapterCard, FactCard, HeroCard, StockSlot, VersusCard } from "./cards";
export { findPhoto, type PhotoTone } from "../people";
