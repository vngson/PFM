'use client';

import { useEffect, useRef } from 'react';

type FieldErrors = Record<string, string[] | undefined> | undefined;

export function focusFormError(form: HTMLFormElement | null, errors: FieldErrors, serverError?: string) {
  if (!form || (!errors && !serverError)) return;
  const controls = form.querySelectorAll<HTMLElement>('input:not([type="hidden"]),select,textarea,button[id]');
  const control = serverError ? form.querySelector<HTMLElement>('[role="alert"]') : Array.from(controls).find((element) =>
    !element.hasAttribute('disabled') &&
    element.getClientRects().length > 0 &&
    (errors?.[element.getAttribute('name') || element.id]?.length ?? 0) > 0,
  );
  if (!control) return;
  control.focus({ preventScroll: true });
  // Scroll the label and inline error together with their input.
  (control.closest('.space-y-2') ?? control).scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function useFormErrorFocus(errors: FieldErrors, state?: { error?: string } | null) {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => focusFormError(formRef.current, errors, state?.error), [errors, state]);
  return formRef;
}
