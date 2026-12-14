import { useTranslation } from 'react-i18next';

import { useSession } from '@/shared/auth/session-context';
import { usePageTitle } from '@/shared/components/use-page-title';

export default function AccountPage() {
  const { t } = useTranslation();
  const { session } = useSession();
  const title = t('auth.profile');
  usePageTitle(title);

  if (session.status !== 'authenticated') return null;

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
      <dl className="max-w-lg space-y-4 rounded-lg border border-border bg-surface p-5 text-sm">
        <div>
          <dt className="text-text-muted">{t('auth.name')}</dt>
          <dd className="break-words font-medium">{session.user.fullName}</dd>
        </div>
        <div>
          <dt className="text-text-muted">{t('auth.email')}</dt>
          <dd className="break-words font-medium">{session.user.email}</dd>
        </div>
      </dl>
    </div>
  );
}
