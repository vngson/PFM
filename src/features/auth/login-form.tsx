'use client';

// Form login — dùng form action thuần với useActionState.
// Validation chạy hoàn toàn trong Server Action (loginAction).
// Không cần react-hook-form ở client: pattern chuẩn của React 19 + Next.js 16.
import { useActionState, useEffect } from 'react';
import Link from 'next/link';

import { BrandLogo } from '@/components/branding/brand-logo';
import { Button } from '@/components/ui/button';
import { useFormErrorFocus } from '@/lib/hooks/use-form-error-focus';
import { submitPreservingValues } from '@/lib/form-submit';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import { loginAction, type ActionState } from './actions';
import { buildLocalizedHref, getLocale } from '@/lib/i18n/locale-path';
import * as m from '@/paraglide/messages';

const initialState: ActionState = null;

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const formRef = useFormErrorFocus(state?.fieldErrors, state);

  // Helper lấy field error từ state.fieldErrors
  const fieldError = (key: string): string | undefined =>
    state?.fieldErrors?.[key]?.[0];

  // Shake form để báo lỗi xác thực từ server.
  useEffect(() => {
    if (state?.error && formRef.current) {
      formRef.current.classList.remove('animate-brutal-shake');
      // Re-trigger animation
      void formRef.current.offsetWidth;
      formRef.current.classList.add('animate-brutal-shake');
    }
  }, [formRef, state]);

  return (
    <Card className="w-full">
      <CardHeader className="text-center">
        <BrandLogo
          href={buildLocalizedHref('/login', getLocale())}
          className="mx-auto mb-4 [&_img]:size-14 [&>span]:text-3xl"
        />
        <CardTitle className="text-3xl">{m.auth_login_title()}</CardTitle>
        <CardDescription>{m.auth_login_subtitle()}</CardDescription>
      </CardHeader>

      <form ref={formRef} action={formAction} onSubmit={(event) => submitPreservingValues(event, formAction)} noValidate>
        <CardContent className="space-y-4">
          {state?.error ? (
            <Alert variant="destructive" tabIndex={-1}>
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={!!fieldError('email')}
              aria-describedby={fieldError('email') ? 'email-error' : undefined}
              required
            />
            {fieldError('email') ? (
              <p id="email-error" className="font-heading text-xs font-semibold text-destructive">
                ⚠ {fieldError('email')}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">{m.auth_password_label()}</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!fieldError('password')}
              aria-describedby={fieldError('password') ? 'password-error' : undefined}
              required
            />
            {fieldError('password') ? (
              <p id="password-error" className="font-heading text-xs font-semibold text-destructive">
                ⚠ {fieldError('password')}
              </p>
            ) : null}
          </div>
        </CardContent>

        <CardFooter className="mt-2 flex flex-col gap-3 bg-transparent">
          <Button type="submit" className="w-full" size="lg" disabled={pending}>
            {pending ? m.auth_login_pending() : m.auth_login_submit()}
          </Button>
          {/* Footer secondary actions.
              Mobile (390px): 2 dòng riêng để "Chưa có tài khoản? Đăng ký ngay"
              không bị wrap và đẩy "Quên mật khẩu?" xuống dòng 2.
              ≥sm: gộp lại 1 dòng justify-between cho desktop gọn. */}
          <div className="flex w-full flex-col items-center gap-2 text-center text-sm text-muted-foreground sm:flex-row sm:justify-between sm:gap-4 sm:text-left">
            <Link
              href={buildLocalizedHref("/forgot-password", getLocale())}
              className="font-medium text-foreground underline decoration-2 underline-offset-4 transition-colors hover:text-accent-foreground"
            >
              {m.auth_login_forgot_link()}
            </Link>
            <span>
              {m.auth_login_no_account()}{' '}
              <Link
                href={buildLocalizedHref("/signup", getLocale())}
                className="font-bold text-foreground underline decoration-2 underline-offset-4 transition-colors hover:text-accent-foreground"
              >
                {m.auth_login_signup_link()}
              </Link>
            </span>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
}
