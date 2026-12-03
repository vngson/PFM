'use client';

// OnboardingWizard: 3-step first-time user onboarding.
// Step 1: Welcome + intro.
// Step 2: Create first account.
// Step 3: Create first category (optional, can skip).
// Sau khi complete: lưu flag vào localStorage để không hiện lại.
//
// Chỉ hiện khi user chưa có account + category (DB-derived).
// Full i18n — toàn bộ UI text qua Paraglide messages.
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PartyPopper, Wallet, Tag, ArrowRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { notify } from '@/lib/toast';
import { buildLocalizedHref, getLocale } from '@/lib/i18n/locale-path';
import * as m from '@/paraglide/messages';

const STORAGE_KEY = 'pfm:onboarded';

interface AccountOption {
  id: string;
  name: string;
  currency_code: string;
  color: string | null;
  icon_name: string | null;
}

interface CategoryOption {
  id: string;
  name: string;
  type: 'income' | 'expense';
  icon_name: string;
  color: string;
}

interface OnboardingWizardProps {
  accounts: AccountOption[];
  categories: CategoryOption[];
}

type Step = 1 | 2 | 3 | 'done';

export function OnboardingWizard({ accounts, categories }: OnboardingWizardProps) {
  const router = useRouter();
  // dismissed lưu trong React state (sync từ localStorage qua lazy init).
  // Lazy init chỉ chạy 1 lần trên client; server render trả false để tránh
  // hydration mismatch (server không có localStorage).
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  });

  // Hiển thị wizard khi user chưa có account/category và chưa từng đóng.
  // Derive mỗi render thay vì effect để tránh setState-in-effect.
  const open = !dismissed && accounts.length === 0 && categories.length === 0;
  const [step, setStep] = useState<Step>(1);

  function dismiss() {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, '1');
    }
    setDismissed(true);
  }

  function next() {
    if (step === 1) setStep(2);
    else if (step === 2) setStep(3);
    else if (step === 3) {
      // Nếu user vừa tạo account/category qua quick action → reload để fetch lại.
      if (accounts.length > 0 || categories.length > 0) {
        notify.success(m.onboarding_done_toast());
        setStep('done');
        dismiss();
        router.refresh();
      } else {
        // User skip hết → cũng dismiss.
        dismiss();
      }
    }
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-brutal-lg">
        {/* Close button */}
        <button
          type="button"
          aria-label={m.onboarding_close_aria()}
          onClick={dismiss}
          className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
        >
          <X className="size-4" />
        </button>

        {/* Step indicator */}
        <div className="mb-4 flex items-center gap-1.5 pr-10">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 flex-1 ${
                typeof step === 'number' && step >= s ? 'bg-secondary' : 'bg-muted'
              }`}
            />
          ))}
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <div className="inline-flex size-12 items-center justify-center rounded-lg border border-border bg-secondary shadow-brutal-sm">
              <PartyPopper className="size-6" />
            </div>
            <h2
              id="onboarding-title"
              className="font-heading text-2xl font-bold"
            >
              {m.onboarding_step1_title()}
            </h2>
            <p className="text-sm text-muted-foreground">
              {m.onboarding_step1_body()}
            </p>
            <Button onClick={next} className="w-full gap-2">
              {m.onboarding_step1_cta()} <ArrowRight className="size-4" />
            </Button>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="inline-flex size-12 items-center justify-center rounded-lg border border-border bg-secondary shadow-brutal-sm">
              <Wallet className="size-6" />
            </div>
            <h2 id="onboarding-title" className="font-heading text-2xl font-bold">
              {m.onboarding_step2_title()}
            </h2>
            <p className="text-sm text-muted-foreground">
              {m.onboarding_step2_body()}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={next}
                className="flex-1"
              >
                {m.onboarding_step2_skip()}
              </Button>
              <Link
                href={buildLocalizedHref("/accounts", getLocale())}
                onClick={dismiss}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-primary px-4 font-heading text-xs font-semibold text-primary-foreground shadow-brutal-sm transition-all hover:shadow-brutal"
              >
                {m.onboarding_step2_cta()} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div className="inline-flex size-12 items-center justify-center rounded-lg border border-border bg-secondary shadow-brutal-sm">
              <Tag className="size-6" />
            </div>
            <h2 id="onboarding-title" className="font-heading text-2xl font-bold">
              {m.onboarding_step3_title()}
            </h2>
            <p className="text-sm text-muted-foreground">
              {m.onboarding_step3_body()}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={next}
                className="flex-1"
              >
                {m.onboarding_step3_skip()}
              </Button>
              <Link
                href={buildLocalizedHref("/categories", getLocale())}
                onClick={dismiss}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-primary px-4 font-heading text-xs font-semibold text-primary-foreground shadow-brutal-sm transition-all hover:shadow-brutal"
              >
                {m.onboarding_step3_cta()} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
