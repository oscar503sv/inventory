import { CircleUser } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSession } from '@/shared/auth/session-context';

export function AccountMenu() {
  const { t } = useTranslation();
  const { session, logout } = useSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const { key } = useLocation();

  if (session.status !== 'authenticated') return null;

  async function handleSignOut() {
    setIsSigningOut(true);
    await logout(key);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={isSigningOut}
          aria-label={t('account.menu')}
        >
          <CircleUser aria-hidden="true" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="break-words">
          <p>{session.user.fullName}</p>
          <p className="text-xs font-normal text-text-muted">{session.user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/account">{t('auth.profile')}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void handleSignOut()}>
          {t('account.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
