import { useTranslation } from 'react-i18next';

export function useInventoryFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const time = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return {
    quantity: number.format,
    date: (utc: string) => time.format(new Date(utc)),
  };
}
