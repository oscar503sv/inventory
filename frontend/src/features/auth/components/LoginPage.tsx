import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/shared/api/api-error';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';
import { safeNextPath } from '@/shared/auth/next-path';
import { useSession } from '@/shared/auth/session-context';
import { usePageTitle } from '@/shared/components/use-page-title';
import { LanguageSelector } from '@/shared/layout/language-selector';
import { ThemeToggle } from '@/shared/layout/theme-toggle';

import { LoginForm } from './LoginForm';

export default function LoginPage() {
  const { t } = useTranslation();
  const { session } = useSession();
  const apiErrorMessage = useApiErrorMessage();
  const [search] = useSearchParams();
  const title = t('auth.signIn');
  usePageTitle(title);

  if (session.status === 'authenticated') {
    return <Navigate to={safeNextPath(search.get('next')) ?? '/'} replace />;
  }

  const notice =
    session.status === 'unauthenticated'
      ? session.error instanceof ApiError && session.error.status === 429
        ? apiErrorMessage(session.error)
        : session.reason === 'expired'
          ? t('auth.sessionExpired')
          : session.reason === 'logout' && session.error
            ? t('auth.signOutFailed')
            : null
      : null;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-text">
      <header className="flex h-(--header-height) items-center justify-end gap-2 px-4">
        <LanguageSelector />
        <ThemeToggle />
      </header>
      <main className="grid flex-1 place-items-center px-4 pt-4 pb-16">
        <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 sm:p-8">
          <p className="text-sm font-medium text-text-muted">{t('common.appName')}</p>
          <h1 className="mt-1 mb-6 text-2xl font-semibold tracking-tight">{title}</h1>
          {session.status === 'loading' ? (
            <p role="status" className="text-sm text-text-muted">
              {t('common.loading')}
            </p>
          ) : (
            <>
              {notice && (
                <p role="alert" className="mb-4 text-sm text-destructive">
                  {notice}
                </p>
              )}
              <LoginForm />
            </>
          )}
        </div>
      </main>
    </div>
  );
}
