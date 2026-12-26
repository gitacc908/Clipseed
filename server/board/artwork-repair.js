export function readBoardJSON(answer) {
  const raw = answer.trim();
  const text = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? raw;
  try { return JSON.parse(text); }
  catch (e) {
    // A reply with a sentence or a fenced block around the JSON still carries a usable board.
    const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) throw e;
    return JSON.parse(raw.slice(start, end + 1));
  }
}
