// The Lumean voice each style narrates with by default: an ElevenLabs library voice picked for the style's character and
// mood, with delivery settings to match (lower stability = more expressive; speed 0.7–1.2). Lumean voices are templates in
// the account that owns the key, so styleTemplates() finds or creates one template per style, named "Clipseed · <style>".
import { lumeanTemplates, createLumeanTemplate } from "./lumean.js";
import { STYLES } from "./styles.js";

const hype = { stability: 0.35, speed: 1.05 }, lively = { stability: 0.45, speed: 1.0 },
  steady = { stability: 0.55, speed: 1.0 }, calm = { stability: 0.65, speed: 0.95 };

export const STYLE_VOICES = {
  gymmotion: { voice: "090Dmfuv9RdHjOyxdwPd", name: "Coach Kevin", why: "bold, direct, energetic male coach (Dex)", ...hype },
  gymcomic: { voice: "TxWZERZ5Hc6h9dGxVmXa", name: "Jerry B. - Gruff Commander", why: "gruff drill-coach male (Coach Goro)", ...lively },
  stickstory: { voice: "h2xIjZ55vV0VPubOhQSe", name: "Jesse - Warm Storyteller", why: "warm, grounded male storyteller (Daniel)", ...steady },
  tinycinema: { voice: "h2xIjZ55vV0VPubOhQSe", name: "Jesse - Warm Storyteller", why: "warm, grounded male storyteller for miniature films", stability: 0.5, speed: 1.05 },
  // The listing: "pairs clarity with a witty, conversational tone".
  atlastoons: { voice: "uPdPVJPZIryn3WAH8mKG", name: "Moses - Relatable, Engaging Storyteller", why: "young, witty male storyteller for fast 3D cartoons", stability: 0.42, speed: 1.08 },
  toontales: { voice: "h2xIjZ55vV0VPubOhQSe", name: "Jesse - Warm Storyteller", why: "warm, grounded male storyteller for cartoon tales", stability: 0.45, speed: 1.0, variant: "tales" },
  ifyou: { voice: "h2xIjZ55vV0VPubOhQSe", name: "Jesse - Warm Storyteller", why: "warm, grounded male storyteller with a dry delivery, read quickly", stability: 0.5, speed: 1.15, variant: "quick" },
  // Picked from three readings of the same passage with the expressive model: the clearest consonants with a lively pitch.
  inkstage: { voice: "evbdtmWHmrpiAYubOLzg", name: "Brian Faulkner - Calm storyteller", why: "calm, dry male storyteller with clear consonants for inked puppet films", stability: 0.42, speed: 1.0, model: "eleven_v4", variant: "inked v4 steady" },
  // Picked for the calm, wondering register of narrated science films. The listing: "calm, well spoken British narrator full of
  // intrigue and wonder ... Nature, Science, Mystery & History documentaries".
  kutzergast: { voice: "j9jfwdrw7BRfcR43Qohk", name: "Frederick Surrey - Calm British science narrator", why: "calm British documentary narrator with a sense of wonder", stability: 0.5, speed: 1.04 },
  flatscience: { voice: "l44xfhOdhk7oOVblkI8l", name: "Jessica - Calm British Narrator", why: "warm, clear delivery for science experiments", stability: 0.57, speed: 1.0 },
  chronicle: { voice: "KMLpM4tgKxYUlv81Ue0p", name: "Christian - Documentary", why: "warm baritone documentary narrator", ...calm },
  gainscan: { voice: "F3hPNAbHQ6mTZdjfgZdb", name: "Marcus - Powerful Motivational", why: "deep, commanding male for SCAN's dark neon gym", ...lively },
  gainscan2: { voice: "j0AZXresFSzazxkLuA7x", name: "Tatiana - Cheerful", why: "bright, upbeat young female for claymation POPPY", ...lively },
  gainscan3: { voice: "vGQNBgLaiM3EdZtxIiuY", name: "Aerisita - Bubbly", why: "bubbly, youthful anime-style female for AIKO", ...hype },
  gainscan6: { voice: "l44xfhOdhk7oOVblkI8l", name: "Jessica - Calm British", why: "calm, polished British female for editorial MAYA", ...calm },
  gainscan7: { voice: "NuKmd2SdjmAFaiRGFW7W", name: "Maurice - Deep Bloke", why: "deep, slightly gruff, warm male for gorilla coach BRUNO", ...lively },
};

const templateName = (style) => `Clipseed · ${STYLES.find((s) => s.id === style)?.label ?? style}`;
/** A style's own template ID, for a request that names no Lumean voice (the API, a scheduled run). */
export const styleTemplate = async (style) => (await styleTemplates())[style];
let pending = null;
/**
 * Style ID → Lumean template ID for every style in STYLE_VOICES, creating the missing templates once. A template whose
 * voice no longer matches (the pick changed) is replaced by a new one under the same name.
 */
export function styleTemplates(templates) {
  pending ??= (async () => {
    const list = templates ?? await lumeanTemplates();
    const out = {};
    for (const [style, v] of Object.entries(STYLE_VOICES)) {
      const name = templateName(style) + (v.variant ? ` · ${v.variant}` : "");
      const found = list.find((t) => t.voice === v.voice && t.name === name);
      out[style] = found?.id ?? (await createLumeanTemplate(v.voice, name, { stability: v.stability, speed: v.speed, model: v.model }, name)).id;
    }
    return out;
  })().finally(() => { pending = null; });
  return pending;
}
