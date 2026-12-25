import { COLORS } from "../../shared/ifyou";
export const INK = "#1C1826";
export const color = (name: string | undefined, fallback: string) => (name && COLORS[name]) || (name?.startsWith("#") ? name : fallback);
/** Lighter (k > 0) or darker (k < 0) version of a hex colour. */
export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), to = k > 0 ? 255 : 12;
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * Math.abs(k)));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}
/** A repeatable 0..1 value. */
export const noise = (i: number, k = 0) => { const v = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
