// The GainScan family's style IDs and names in the renderer and Motion Lab (the catalog is server/gainscan-looks.js).
export const GAINSCAN_TITLES: Record<string, string> = {
  gainscan: "GainScan Variation 0",
  gainscan2: "GainScan Variation 2 · Clay Home Gym",
  gainscan3: "GainScan Variation 3 · Anime Rooftop",
  gainscan6: "GainScan Variation 6 · Editorial Flat",
  gainscan7: "GainScan Variation 7 · Gorilla Coach",
};
export type GainScanStyle = "gainscan" | `gainscan${2 | 3 | 6 | 7}`;
export const isGainScanTheme = (theme?: string): theme is GainScanStyle => !!theme && Object.hasOwn(GAINSCAN_TITLES, theme);
