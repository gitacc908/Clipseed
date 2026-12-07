// The Lumean voice each style narrates with by default: an ElevenLabs library voice picked for the style's character and
// mood, with delivery settings to match (lower stability = more expressive; speed 0.7–1.2). Lumean voices are templates in
// the account that owns the key, so styleTemplates() finds or creates one template per style, named "Clipseed · <style>".
import { lumeanTemplates, createLumeanTemplate } from "./lumean.js";
import { STYLES } from "./styles.js";

const hype = { stability: 0.35, speed: 1.05 }, lively = { stability: 0.45, speed: 1.0 },
  steady = { stability: 0.55, speed: 1.0 }, calm = { stability: 0.65, speed: 0.95 };

export const STYLE_VOICES = {
  chalkgym: { voice: "wr2qZHfwPirr2yn3vP9O", name: "Dave - Coach", why: "male coach, clear and direct", ...steady },
  anime: { voice: "TmK7x2BFDD7TOVlR69J2", name: "Kimmy", why: "young, sweet female for Mira's anime explainers", ...lively },
  secondlook: { voice: "eCGXfCpGinKGrwYNoBuo", name: "Ethan - Mystery & Suspense", why: "smooth, low male mystery narrator", ...steady },
  gymmotion: { voice: "090Dmfuv9RdHjOyxdwPd", name: "Coach Kevin", why: "bold, direct, energetic male coach (Dex)", ...hype },
  gymcomic: { voice: "TxWZERZ5Hc6h9dGxVmXa", name: "Jerry B. - Gruff Commander", why: "gruff drill-coach male (Coach Goro)", ...lively },
  stickstory: { voice: "h2xIjZ55vV0VPubOhQSe", name: "Jesse - Warm Storyteller", why: "warm, grounded male storyteller (Daniel)", ...steady },
  chronicle: { voice: "KMLpM4tgKxYUlv81Ue0p", name: "Christian - Documentary", why: "warm baritone documentary narrator", ...calm },
  gainscan: { voice: "F3hPNAbHQ6mTZdjfgZdb", name: "Marcus - Powerful Motivational", why: "deep, commanding male for SCAN's dark neon gym", ...lively },
  gainscan1: { voice: "bAq8AI9QURijOtmeFFqT", name: "Sigma Centauri - AI Robot", why: "calm futuristic AI voice for the robot coach KILO", ...steady },
  gainscan2: { voice: "j0AZXresFSzazxkLuA7x", name: "Tatiana - Cheerful", why: "bright, upbeat young female for claymation POPPY", ...lively },
  gainscan3: { voice: "vGQNBgLaiM3EdZtxIiuY", name: "Aerisita - Bubbly", why: "bubbly, youthful anime-style female for AIKO", ...hype },
  gainscan4: { voice: "SA7eD52NRr8WAehitVt1", name: "Tyler Cruz - Energetic DJ", why: "excited FM-radio host for 80s aerobics RICKY", ...hype },
  gainscan5: { voice: "7zoixx2reelPHqsL6WsW", name: "Odom - Game Show Host", why: "upbeat, playful host for the pixel arcade BIT", ...hype },
  gainscan6: { voice: "l44xfhOdhk7oOVblkI8l", name: "Jessica - Calm British", why: "calm, polished British female for editorial MAYA", ...calm },
  gainscan7: { voice: "NuKmd2SdjmAFaiRGFW7W", name: "Maurice - Deep Bloke", why: "deep, slightly gruff, warm male for gorilla coach BRUNO", ...lively },
  gainscan8: { voice: "GajVvhZvi2sVN7lYuhtB", name: "Chris - Powerful Announcer", why: "bold, high-energy announcer for comic hero DASH", ...hype },
  gainscan9: { voice: "ckKmfA55w4oOeREP60LL", name: "Anastasia - Soft Meditation", why: "soft, grounding female for hologram NOVA's mobility reels", ...calm },
};

const templateName = (style) => `Clipseed · ${STYLES.find((s) => s.id === style)?.label ?? style}`;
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
      const name = templateName(style);
      const found = list.find((t) => t.voice === v.voice && t.name === name);
      out[style] = found?.id ?? (await createLumeanTemplate(v.voice, name, { stability: v.stability, speed: v.speed }, name)).id;
    }
    return out;
  })().finally(() => { pending = null; });
  return pending;
}
