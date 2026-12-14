import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/shared/api/api-error';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';
import { useSession } from '@/shared/auth/session-context';

const EMAIL_MAX_LENGTH = 256;
const PASSWORD_MAX_BYTES = 72;
const LOGIN_FIELDS = ['email', 'password'] as const;
const INVALID_FIELD_KEYS = {
  email: 'auth.invalidEmail',
  password: 'auth.invalidPassword',
} as const;
const INPUT_CLASS =
  'h-10 w-full rounded-md border border-input bg-canvas px-3 text-sm text-text aria-invalid:border-destructive';

const loginSchema = z.object({
  email: z.string().trim().max(EMAIL_MAX_LENGTH).pipe(z.email()),
  password: z
    .string()
    .min(1)
    .refine((password) => new TextEncoder().encode(password).length <= PASSWORD_MAX_BYTES),
});

export function LoginForm() {
  const { t } = useTranslation();
  const apiErrorMessage = useApiErrorMessage();
  const { login } = useSession();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [submitError, setSubmitError] = useState<{ cause: unknown } | null>(null);
  const {
    register,
    handleSubmit,
    clearErrors,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const submit = handleSubmit(
    async (values) => {
      setSubmitError(null);
      try {
        await login(values);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 400 && cause.problem?.errors) {
          const fieldErrors = Object.keys(cause.problem.errors).map((key) =>
            key.toLowerCase().replace(/^\$\./, ''),
          );
          const fields = LOGIN_FIELDS.filter((field) => fieldErrors.includes(field));
          for (const field of fields) setError(field, { type: 'server' });
          if (
            fields.length > 0 &&
            fieldErrors.every((key) => fields.some((field) => field === key))
          )
            return;
        }
        setSubmitError({ cause });
      }
    },
    () => setSubmitError(null),
  );

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      {submitError && (
        <FieldError id="login-error" shouldFocus>
          {submitError.cause instanceof ApiError && submitError.cause.status === 401
            ? t('auth.invalidCredentials')
            : apiErrorMessage(submitError.cause)}
        </FieldError>
      )}

      <div className="space-y-1.5">
        <label htmlFor="login-email" className="block text-sm font-medium">
          {t('auth.email')}
        </label>
        <input
          {...register('email', { onChange: () => clearErrors('email') })}
          id="login-email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          required
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'login-email-error' : undefined}
          className={INPUT_CLASS}
        />
        {errors.email && (
          <FieldError id="login-email-error" shouldFocus={errors.email.type === 'server'}>
            {t(INVALID_FIELD_KEYS.email)}
          </FieldError>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="login-password" className="block text-sm font-medium">
          {t('auth.password')}
        </label>
        <div className="relative">
          <input
            {...register('password', { onChange: () => clearErrors('password') })}
            id="login-password"
            type={isPasswordVisible ? 'text' : 'password'}
            autoComplete="current-password"
            required
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'login-password-error' : undefined}
            className={INPUT_CLASS + ' pr-11'}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute inset-y-1 right-1"
            aria-label={t(isPasswordVisible ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setIsPasswordVisible((value) => !value)}
          >
            {isPasswordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
        {errors.password && (
          <FieldError
            id="login-password-error"
            shouldFocus={errors.password.type === 'server' && errors.email?.type !== 'server'}
          >
            {t(
              errors.password.type === 'too_small'
                ? 'auth.passwordRequired'
                : INVALID_FIELD_KEYS.password,
            )}
          </FieldError>
        )}
      </div>

      <Button type="submit" disabled={isSubmitting} className="h-10 w-full">
        {t(isSubmitting ? 'auth.signingIn' : 'auth.signIn')}
      </Button>
    </form>
  );
}

function FieldError({
  id,
  children,
  shouldFocus = false,
}: {
  id: string;
  children: string;
  shouldFocus?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (shouldFocus) ref.current?.focus();
  }, [children, shouldFocus]);
  return (
    <m.p
      ref={ref}
      id={id}
      role="alert"
      tabIndex={shouldFocus ? -1 : undefined}
      initial={prefersReducedMotion ? false : { opacity: 0, x: -2 }}
      animate={{ opacity: 1, x: 0 }}
      className="text-sm text-destructive"
    >
      {children}
    </m.p>
  );
}
