import { useTranslation } from 'react-i18next';

export function PagePlaceholder({ title, description }: { title: string; description: string }) {
  const { t } = useTranslation();

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">{description}</p>
      </header>
      <section
        aria-labelledby="pending-section-title"
        className="rounded-lg border border-dashed border-border bg-surface p-5"
      >
        <h2 id="pending-section-title" className="text-sm font-medium">
          {t('common.pendingTitle')}
        </h2>
        <p className="mt-1 text-sm text-text-muted">{t('common.pendingDescription')}</p>
      </section>
    </div>
  );
}
