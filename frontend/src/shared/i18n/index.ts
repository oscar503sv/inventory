export const supportedLanguages = ['es', 'en'] as const;
export type Language = (typeof supportedLanguages)[number];

export const defaultLanguage: Language = 'es';

export function isSupportedLanguage(value: string | null): value is Language {
  return supportedLanguages.some((language) => language === value);
}

export function resolveLanguage(language: string | undefined): Language {
  const value = language ?? null;
  return isSupportedLanguage(value) ? value : defaultLanguage;
}
