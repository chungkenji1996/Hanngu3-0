import { DialogueScenario, DialogueTurn, HSKLevel } from "../../types/hsk";

/**
 * Compact parser for pipe-delimited HSK dialogue scenarios.
 * Format:
 *   @id|title|context
 *   A|speakerName|hanzi|pinyin|meaning[|blankPrompt]
 *   B|speakerName|hanzi|pinyin|meaning[|blankPrompt]
 */
export function parseDialogueBlock(level: HSKLevel, raw: string): DialogueScenario[] {
  const lines = raw.split(/\r?\n/);
  const scenarios: DialogueScenario[] = [];
  let current: DialogueScenario | null = null;
  let turnIndex = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("@")) {
      const parts = line.slice(1).split("|");
      if (parts.length < 3) continue;
      if (current && current.turns.length > 0) {
        scenarios.push(current);
      }
      current = {
        id: parts[0].trim(),
        level,
        title: parts[1].trim(),
        context: parts.slice(2).join(" · ").trim(),
        turns: [],
      };
      turnIndex = 0;
      continue;
    }

    if (!current) continue;
    const parts = line.split("|");
    if (parts.length < 5) continue;

    turnIndex += 1;
    const speaker = parts[0].trim() === "B" ? "B" : "A";
    const speakerName = parts[1].trim();
    const hanzi = parts[2].trim();
    const pinyin = parts[3].trim();
    const meaning = parts[4].trim();
    const blankPrompt = parts[5]?.trim();

    const turn: DialogueTurn = {
      id: `${current.id}-t${turnIndex}`,
      speaker,
      speakerName,
      hanzi,
      pinyin,
      meaning,
      ...(blankPrompt ? { isBlank: true, blankPrompt } : {}),
    };
    current.turns.push(turn);
  }

  if (current && current.turns.length > 0) {
    scenarios.push(current);
  }
  return scenarios;
}

/**
 * Parses pipe-delimited continuation turns keyed by `@scenarioId`:
 *   @dlg-h1-3
 *   B|Bạn (Học viên)|...|...|...[|blankPrompt]
 *   A|Lý Lan (李兰)|...|...|...
 */
export function parseContinuationBlock(
  raw: string
): Record<string, Omit<DialogueTurn, "id">[]> {
  const lines = raw.split(/\r?\n/);
  const map: Record<string, Omit<DialogueTurn, "id">[]> = {};
  let currentId: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("@")) {
      currentId = line.slice(1).split("|")[0].trim();
      if (!map[currentId]) {
        map[currentId] = [];
      }
      continue;
    }

    if (!currentId) continue;
    const parts = line.split("|");
    if (parts.length < 5) continue;

    const speaker = parts[0].trim() === "B" ? "B" : "A";
    const speakerName = parts[1].trim();
    const hanzi = parts[2].trim();
    const pinyin = parts[3].trim();
    const meaning = parts[4].trim();
    const blankPrompt = parts[5]?.trim();

    map[currentId].push({
      speaker,
      speakerName,
      hanzi,
      pinyin,
      meaning,
      ...(blankPrompt ? { isBlank: true, blankPrompt } : {}),
    });
  }

  return map;
}

export function extendScenariosWithTurns(
  scenarios: DialogueScenario[],
  extensions: Record<string, Omit<DialogueTurn, "id">[]>
): DialogueScenario[] {
  return scenarios.map((scen) => {
    const extra = extensions[scen.id];
    if (!extra || extra.length === 0) return scen;
    const baseLen = scen.turns.length;
    const appended: DialogueTurn[] = extra.map((turn, idx) => ({
      ...turn,
      id: `${scen.id}-t${baseLen + idx + 1}`,
    }));
    return {
      ...scen,
      turns: [...scen.turns, ...appended],
    };
  });
}

