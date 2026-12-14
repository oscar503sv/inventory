import { useEffect } from 'react';
import { Link, useRouteError } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';

export function RouteErrorPage({ standalone = false }: { standalone?: boolean }) {
  const { t } = useTranslation();
  const error = useRouteError();

  useEffect(() => {
    // Full detail stays in the console; users only see a localized, actionable message.
    console.error(error);
  }, [error]);

  const content = (
    <div className="mx-auto w-full max-w-lg">
      <h1 className="text-xl font-semibold tracking-tight">{t('errorBoundary.title')}</h1>
      <p className="mt-2 text-sm text-text-muted">{t('errorBoundary.description')}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RefreshCw aria-hidden="true" className="size-4" />
          {t('errorBoundary.reload')}
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link to="/">{t('errorBoundary.home')}</Link>
        </Button>
      </div>
    </div>
  );

  if (standalone) {
    return (
      <main
        id="main-content"
        className="grid min-h-dvh place-items-center bg-canvas px-4 py-10 text-text"
      >
        {content}
      </main>
    );
  }

  return content;
}
