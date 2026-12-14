import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <main
      id="main-content"
      className="grid min-h-dvh place-items-center bg-canvas px-4 py-10 text-text"
    >
      <div className="max-w-md text-center">
        <p className="text-xs font-medium tracking-wide text-text-muted uppercase">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{t('notFound.title')}</h1>
        <p className="mt-2 text-sm text-text-muted">{t('notFound.description')}</p>
        <Button asChild size="sm" className="mt-5">
          <Link to="/">{t('notFound.action')}</Link>
        </Button>
      </div>
    </main>
  );
}
