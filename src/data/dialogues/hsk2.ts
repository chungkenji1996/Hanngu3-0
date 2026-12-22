import { parseDialogueBlock } from "./parser";
import { RAW_HSK2_PART_A } from "./hsk2_a";
import { RAW_HSK2_PART_B } from "./hsk2_b";
import { RAW_HSK2_PART_C } from "./hsk2_c";

export const EXTRA_DIALOGUES_HSK2 = [
  ...parseDialogueBlock(2, RAW_HSK2_PART_A),
  ...parseDialogueBlock(2, RAW_HSK2_PART_B),
  ...parseDialogueBlock(2, RAW_HSK2_PART_C),
];
