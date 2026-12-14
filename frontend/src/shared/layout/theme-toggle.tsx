import { Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { useTheme } from '@/shared/theme/theme-provider';
import type { ThemeMode } from '@/shared/theme/theme-provider';

const nextMode: Record<ThemeMode, ThemeMode> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

const modeLabelKeys = {
  light: 'theme.modes.light',
  dark: 'theme.modes.dark',
  system: 'theme.modes.system',
} as const;

const modeIcons = {
  light: Sun,
  dark: Moon,
  system: Monitor,
} as const;

export function ThemeToggle() {
  const { t } = useTranslation();
  const { mode, setMode } = useTheme();
  const Icon = modeIcons[mode];
  const label = t('theme.current', { mode: t(modeLabelKeys[mode]) });

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={() => setMode(nextMode[mode])}
      aria-label={`${t('theme.toggle')} · ${label}`}
      title={label}
    >
      <Icon aria-hidden="true" className="size-4" />
      <span className="sr-only">{label}</span>
    </Button>
  );
}
