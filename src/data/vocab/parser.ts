import { HSKLevel, VocabWord } from "../../types/hsk";

export function parseVocabBlock(
  level: HSKLevel,
  raw: string,
  curatedWords: VocabWord[] = [],
  limit = 500
): VocabWord[] {
  const seen = new Set<string>();
  const usedIds = new Set<string>();
  const result: VocabWord[] = [];

  for (const word of curatedWords) {
    if (word.level !== level) continue;
    const hanzi = word.hanzi.trim();
    if (!hanzi || seen.has(hanzi)) continue;
    seen.add(hanzi);
    usedIds.add(word.id);
    result.push(word);
    if (result.length >= limit) {
      return result;
    }
  }

  const lines = raw
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  let seq = result.length + 1;

  for (let i = 0; i < lines.length && result.length < limit; i++) {
    const parts = lines[i].split("|");
    if (parts.length < 7) continue;

    const hanzi = parts[0].trim();
    if (!hanzi || seen.has(hanzi)) continue;

    const pinyin = parts[1].trim();
    const meaning = parts[2].trim();
    const partOfSpeech = parts[3].trim();
    const exampleHanzi = parts[4].trim();
    const examplePinyin = parts[5].trim();
    const exampleMeaning = parts[6].trim();

    if (
      !pinyin ||
      !meaning ||
      !partOfSpeech ||
      !exampleHanzi ||
      !examplePinyin ||
      !exampleMeaning
    ) {
      continue;
    }

    seen.add(hanzi);

    let candidateId = `h${level}-${seq}`;
    while (usedIds.has(candidateId)) {
      seq += 1;
      candidateId = `h${level}-${seq}`;
    }
    usedIds.add(candidateId);
    seq += 1;

    const charCount =
      Array.from(hanzi).filter((c) => /[\u4e00-\u9fff]/.test(c)).length || 1;

    result.push({
      id: candidateId,
      level,
      hanzi,
      pinyin,
      meaning,
      partOfSpeech,
      radicalNote: `Từ gồm ${charCount} chữ Hán (${Array.from(hanzi).join(" · ")}). Bấm từng chữ ở khung bên để xem chi tiết nét viết.`,
      strokesCount: charCount * 7,
      writingTip:
        "Tuân thủ quy tắc bút thuận: Ngang trước sổ sau, phẩy trước mác sau, trên trước dưới sau, trái trước phải sau.",
      exampleHanzi,
      examplePinyin,
      exampleMeaning,
    });
  }

  return result;
}
