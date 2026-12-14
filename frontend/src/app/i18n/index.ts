import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import {
  defaultLanguage,
  isSupportedLanguage,
  resolveLanguage,
  supportedLanguages,
} from '@/shared/i18n';
import { readStorage, writeStorage } from '@/shared/lib/storage';

import { resources } from './resources';

const LANGUAGE_STORAGE_KEY = 'inventory.language';

function storedLanguage() {
  const stored = readStorage(LANGUAGE_STORAGE_KEY);
  return isSupportedLanguage(stored) ? stored : defaultLanguage;
}

void i18n.use(initReactI18next).init({
  resources,
  lng: storedLanguage(),
  fallbackLng: defaultLanguage,
  supportedLngs: [...supportedLanguages],
  // Resources are bundled, so initialising synchronously avoids an empty first render.
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});

i18n.on('languageChanged', (language) => {
  const resolved = resolveLanguage(language);
  writeStorage(LANGUAGE_STORAGE_KEY, resolved);
  document.documentElement.lang = resolved;
  document.title = i18n.t('common.appName');
});

document.documentElement.lang = resolveLanguage(i18n.language);
document.title = i18n.t('common.appName');

export default i18n;
