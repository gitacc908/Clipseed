// One selection for the storyboard, the Assets window and Studio's startup checks.
export const coachArtProvider = () => process.env.COACH_ART_PROVIDER === "muapi" ? "muapi" : "codex";
