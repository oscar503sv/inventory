import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

export const CATALOG_INPUT_CLASS = FILTER_INPUT_CLASS + ' min-h-10';

export const CATALOG_FIELD_ERRORS = [
  'required',
  'tooLong',
  'minimumStock',
  'duplicate',
  'serverField',
] as const;
