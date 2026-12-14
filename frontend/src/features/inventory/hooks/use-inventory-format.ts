import { useTranslation } from 'react-i18next';

import { DEFAULT_CURRENCY } from '@/shared/lib/currency';

export function useInventoryFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const time = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  function formatCurrency(value: number, currency = DEFAULT_CURRENCY) {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(value);
  }

  return {
    formatCurrency,
    quantity: number.format,
    date: (utc: string) => time.format(new Date(utc)),
  };
}
