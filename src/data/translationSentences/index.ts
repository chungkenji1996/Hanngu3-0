import { ReadingPassage } from "../../types/hsk";
import { parseTranslationSentences } from "./parser";
import { RAW_TRANSLATION_HSK_1 } from "./hsk1";
import { RAW_TRANSLATION_HSK_2 } from "./hsk2";
import { RAW_TRANSLATION_HSK_3 } from "./hsk3";
import { RAW_TRANSLATION_HSK_4 } from "./hsk4";
import { RAW_TRANSLATION_HSK_5 } from "./hsk5";
import { RAW_TRANSLATION_HSK_6 } from "./hsk6";
import { RAW_TRANSLATION_HSK_7 } from "./hsk7";
import { RAW_TRANSLATION_HSK_8 } from "./hsk8";
import { RAW_TRANSLATION_HSK_9 } from "./hsk9";

export const TRANSLATION_SENTENCES: ReadingPassage[] = [
  ...parseTranslationSentences(1, RAW_TRANSLATION_HSK_1),
  ...parseTranslationSentences(2, RAW_TRANSLATION_HSK_2),
  ...parseTranslationSentences(3, RAW_TRANSLATION_HSK_3),
  ...parseTranslationSentences(4, RAW_TRANSLATION_HSK_4),
  ...parseTranslationSentences(5, RAW_TRANSLATION_HSK_5),
  ...parseTranslationSentences(6, RAW_TRANSLATION_HSK_6),
  ...parseTranslationSentences(7, RAW_TRANSLATION_HSK_7),
  ...parseTranslationSentences(8, RAW_TRANSLATION_HSK_8),
  ...parseTranslationSentences(9, RAW_TRANSLATION_HSK_9),
];
