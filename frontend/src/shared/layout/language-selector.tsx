import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Globe } from 'lucide-react';

import { resolveLanguage, supportedLanguages } from '@/shared/i18n';
import type { Language } from '@/shared/i18n';

const languageNames: Record<Language, string> = {
  es: 'Español',
  en: 'English',
};

export function LanguageSelector() {
  const { t, i18n } = useTranslation();
  const current = resolveLanguage(i18n.resolvedLanguage ?? i18n.language);

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    void i18n.changeLanguage(resolveLanguage(event.target.value));
  };

  return (
    <div className="relative flex items-center">
      <Globe
        aria-hidden="true"
        className="pointer-events-none absolute left-2 size-4 text-text-muted"
      />
      <label htmlFor="app-language" className="sr-only">
        {t('common.language')}
      </label>
      <select
        id="app-language"
        value={current}
        onChange={handleChange}
        className="h-8 cursor-pointer appearance-none rounded-md border border-input bg-transparent pr-7 pl-8 text-sm text-text transition-colors duration-(--duration-fast) ease-(--ease-standard) hover:bg-surface-muted"
      >
        {supportedLanguages.map((language) => (
          <option key={language} value={language}>
            {languageNames[language]}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2 size-3.5 text-text-muted"
      />
    </div>
  );
}
