import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SearchPicker } from '@/shared/list/SearchPicker';
import type { PickerFieldProps } from '@/shared/list/SearchPicker';

import type { CatalogItem } from '../api/catalog';

export function ReferencePicker({
  label,
  items,
  value,
  onChange,
  onRetry,
  ...fieldProps
}: PickerFieldProps & {
  label: string;
  items: CatalogItem[];
  value: string;
  onChange: (id: string) => void;
  onRetry: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const options = items.map((item) => ({
    id: item.id,
    label:
      'code' in item ? t('catalog.unitOption', { name: item.name, code: item.code }) : item.name,
  }));
  const normalize = (text: string) =>
    text.toLocaleLowerCase(i18n.resolvedLanguage).normalize('NFD').replace(/\p{M}/gu, '');

  return (
    <SearchPicker
      {...fieldProps}
      label={label}
      placeholder={t('catalog.actions.choose')}
      value={options.find(({ id }) => id === value)}
      options={options.filter(({ label }) => normalize(label).includes(normalize(query.trim())))}
      query={query}
      onQuery={setQuery}
      onChange={(item) => onChange(item?.id ?? '')}
      onRetry={onRetry}
    />
  );
}
