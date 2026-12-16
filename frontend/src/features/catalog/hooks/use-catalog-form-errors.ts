import { useTranslation } from 'react-i18next';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';

import { ApiError } from '@/shared/api/api-error';
import { classifyApiFailure } from '@/shared/api/api-failure';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';

export function useCatalogFormErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  fields: readonly FieldPath<T>[],
) {
  const { t } = useTranslation();
  const messageForError = useApiErrorMessage();

  function focusFirst() {
    const first = fields.find((name) => form.getFieldState(name).invalid);
    if (first) form.setFocus(first);
  }

  function handleError(
    error: unknown,
    conflicts: ReadonlyArray<{ field: FieldPath<T>; detail: RegExp; code: string }>,
  ) {
    const failure = classifyApiFailure(error);
    if (failure === 'validation' && error instanceof ApiError) {
      const paths = Object.keys(error.problem?.errors ?? {}).map((key) =>
        key.replace(/^\$\.?/, '').toLowerCase(),
      );
      const matched = fields.filter((field) => paths.includes(field.toLowerCase()));
      if (matched.length > 0) {
        for (const name of matched) form.setError(name, { type: 'server', message: 'serverField' });
        return;
      }
    }

    if (failure === 'conflict' && error instanceof ApiError) {
      // The API currently reports duplicate keys using English detail text.
      const match = conflicts.find(
        ({ code, detail }) =>
          error.problem?.code === code || detail.test(error.problem?.detail ?? ''),
      );
      if (match) {
        form.setError(match.field, { type: 'server', message: 'duplicate' });
        return;
      }
      form.setError('root', { message: t('catalog.errors.conflict') });
      return;
    }
    form.setError('root', { message: messageForError(error) });
  }

  return { handleError, focusFirst };
}
