// The GainScan family's style IDs and names in the renderer and Motion Lab (the catalog is server/gainscan-looks.js).
export const GAINSCAN_TITLES: Record<string, string> = {
  gainscan: "GainScan Variation 0",
  gainscan1: "GainScan Variation 1 · Chrome Coach",
  gainscan2: "GainScan Variation 2 · Clay Home Gym",
  gainscan3: "GainScan Variation 3 · Anime Rooftop",
  gainscan4: "GainScan Variation 4 · Retro Aerobics",
  gainscan5: "GainScan Variation 5 · Pixel Arcade",
  gainscan6: "GainScan Variation 6 · Editorial Flat",
  gainscan7: "GainScan Variation 7 · Gorilla Coach",
  gainscan8: "GainScan Variation 8 · Pop-Art Comic",
  gainscan9: "GainScan Variation 9 · Hologram",
};
export type GainScanStyle = "gainscan" | `gainscan${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
export const isGainScanTheme = (theme?: string): theme is GainScanStyle => !!theme && Object.hasOwn(GAINSCAN_TITLES, theme);
