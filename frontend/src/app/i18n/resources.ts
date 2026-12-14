import administrationEn from '@/features/administration/locales/en.json';
import administrationEs from '@/features/administration/locales/es.json';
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
      ...inventoryEs,
      ...catalogEs,
      ...administrationEs,
    },
  },
  en: {
    translation: {
      ...sharedEn,
      ...inventoryEn,
      ...catalogEn,
      ...administrationEn,
    },
  },
} as const;
