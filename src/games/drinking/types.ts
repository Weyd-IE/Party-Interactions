export type PromptType = 'question' | 'dare' | 'instruction';
export type DrinkingMode = 'punishment' | 'relation';

export interface Category {
  id: string;
  name: string;
  mode: DrinkingMode;
  isMature: boolean;
  isCustom: boolean;
  enabled: boolean;
}

export interface PromptEntry {
  id: string;
  categoryId: string;
  type: PromptType;
  modes: DrinkingMode[];
  text: string;
  drinkingPenalty?: string;
  nonAlcoholicPenalty?: string;
  isCustom: boolean;
  enabled: boolean;
  createdAt: number;
}

export interface DrinkingGameStorage {
  schemaVersion: 1;
  ageVerified18Plus: boolean;
  preferences: {
    nonAlcoholicMode: boolean;
    disabledBuiltInCategoryIds: string[];
    disabledBuiltInEntryIds: string[];
  };
  customCategories: Category[];
  customEntries: PromptEntry[];
}

export interface PlayerScore {
  id: string;
  name: string;
  completed: number;
  penalties: number;
}
