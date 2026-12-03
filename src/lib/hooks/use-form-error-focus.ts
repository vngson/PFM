'use client';

import { useEffect, useRef } from 'react';

type FieldErrors = Record<string, string[] | undefined> | undefined;

export function focusFormError(form: HTMLFormElement | null, errors: FieldErrors) {
  if (!form || !errors) return;
  const controls = form.querySelectorAll<HTMLElement>('input:not([type="hidden"]),select,textarea,button[id]');
  const control = Array.from(controls).find((element) =>
    !element.hasAttribute('disabled') &&
    element.getClientRects().length > 0 &&
    (errors[element.getAttribute('name') || element.id]?.length ?? 0) > 0,
  );
  if (!control) return;
  control.focus({ preventScroll: true });
  // Scroll the label and inline error together with their input.
  (control.closest('.space-y-2') ?? control).scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function useFormErrorFocus(errors: FieldErrors) {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => focusFormError(formRef.current, errors), [errors]);
  return formRef;
}
