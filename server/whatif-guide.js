import fs from "node:fs";

export function whatIfGuide(...sections) {
  return sections
    .map((name) =>
      fs
        .readFileSync(
          new URL("../prompts/whatif/" + name + ".md", import.meta.url),
          "utf8",
        )
        .trim(),
    )
    .join("\n");
}
