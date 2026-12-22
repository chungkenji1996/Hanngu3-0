import { HSKLevel, ParagraphKeyVocab, ReadingPassage } from "../../types/hsk";

export function parseTranslationSentences(
  level: HSKLevel,
  raw: string
): ReadingPassage[] {
  const lines = raw
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  const result: ReadingPassage[] = [];
  const seenHanzi = new Set<string>();

  lines.forEach((line, index) => {
    const parts = line.split("|");
    if (parts.length < 5) return;

    const topic = parts[0].trim();
    const title = parts[1].trim();
    const hanzi = parts[2].trim();
    const pinyin = parts[3].trim();
    const meaning = parts[4].trim();
    const vocabRaw = (parts[5] || "").trim();

    if (!topic || !title || !hanzi || !pinyin || !meaning) return;
    if (seenHanzi.has(hanzi)) return;
    seenHanzi.add(hanzi);

    const keyVocabulary: ParagraphKeyVocab[] = [];
    if (vocabRaw) {
      for (const item of vocabRaw.split(";")) {
        const vParts = item.split("~").map((s) => s.trim());
        if (vParts.length >= 4 && vParts[0] && vParts[1] && vParts[3]) {
          keyVocabulary.push({
            hanzi: vParts[0],
            pinyin: vParts[1],
            sinoVietnamese: vParts[2] || "—",
            meaning: vParts[3],
            hskLevel: `HSK ${level}`,
          });
        }
      }
    }

    result.push({
      id: `ts-h${level}-${index + 1}`,
      level,
      kind: "sentence",
      title,
      topic,
      hanzi,
      pinyin,
      meaning,
      sentences: [
        {
          hanzi,
          pinyin,
          meaning,
        },
      ],
      keyVocabulary,
    });
  });

  return result;
}
