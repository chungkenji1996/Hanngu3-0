import { parseDialogueBlock } from "./parser";
import { RAW_HSK1_PART_A } from "./hsk1_a";
import { RAW_HSK1_PART_B } from "./hsk1_b";
import { RAW_HSK1_PART_C } from "./hsk1_c";

export const EXTRA_DIALOGUES_HSK1 = [
  ...parseDialogueBlock(1, RAW_HSK1_PART_A),
  ...parseDialogueBlock(1, RAW_HSK1_PART_B),
  ...parseDialogueBlock(1, RAW_HSK1_PART_C),
];
