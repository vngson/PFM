// Layout cho các trang auth (login, signup, check-email, error).
// A quiet ivory canvas keeps the auth form and Perlora identity in focus.
// LanguageSwitcher nằm cố định top-right để user đổi ngôn ngữ từ bất kỳ
// trang auth nào (login / signup / verify-otp / check-email / error).
'use client';

import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { trackFormViewport } from '@/lib/form-viewport';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div ref={trackFormViewport} className="perlora-auth relative flex min-h-dvh flex-1 items-center justify-center px-4 py-20 sm:px-6">
      {/* Locale switcher — fixed top-right, nằm trên layer decorative */}
      <div className="absolute top-3 right-3 z-20 sm:top-4 sm:right-4">
        <LanguageSwitcher />
      </div>

      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  );
}
