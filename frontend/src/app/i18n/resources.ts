import administrationEn from '@/features/administration/locales/en.json';
import administrationEs from '@/features/administration/locales/es.json';
import authEn from '@/features/auth/locales/en.json';
import authEs from '@/features/auth/locales/es.json';
import catalogEn from '@/features/catalog/locales/en.json';
import catalogEs from '@/features/catalog/locales/es.json';
import inventoryEn from '@/features/inventory/locales/en.json';
import inventoryEs from '@/features/inventory/locales/es.json';
import sharedEn from '@/shared/locales/en.json';
import sharedEs from '@/shared/locales/es.json';

export const defaultNamespace = 'translation';

export const resources = {
  es: {
    translation: {
      ...sharedEs,
      ...authEs,
      ...inventoryEs,
      ...catalogEs,
      ...administrationEs,
    },
  },
  en: {
    translation: {
      ...(sharedEn satisfies typeof sharedEs),
      ...(authEn satisfies typeof authEs),
      ...(inventoryEn satisfies typeof inventoryEs),
      ...(catalogEn satisfies typeof catalogEs),
      ...administrationEn,
    },
  },
} as const;
