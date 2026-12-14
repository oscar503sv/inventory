import { useTranslation } from 'react-i18next';

import { usePageTitle } from '@/shared/components/use-page-title';

export function ForbiddenPage() {
  const { t } = useTranslation();
  const title = t('forbidden.title');
  usePageTitle(title);

  return (
    <section aria-labelledby="forbidden-title" className="mx-auto w-full max-w-5xl">
      <h1 id="forbidden-title" className="text-xl font-semibold tracking-tight md:text-2xl">
        {title}
      </h1>
      <p className="mt-2 text-sm text-text-muted">{t('errors.status.forbidden')}</p>
    </section>
  );
}
