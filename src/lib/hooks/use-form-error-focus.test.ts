import { expect, it, vi } from 'vitest';
import { focusFormError } from './use-form-error-focus';

function control(name: string, visible = true, disabled = false) {
  const group = { scrollIntoView: vi.fn() };
  return {
    id: name,
    getAttribute: () => name,
    hasAttribute: () => disabled,
    getClientRects: () => visible ? [{}] : [],
    focus: vi.fn(),
    closest: () => group,
    group,
  };
}

it('reveals the first error in form order, including its inline explanation', () => {
  const email = control('email');
  const password = control('password');
  const form = { querySelectorAll: () => [email, password] } as unknown as HTMLFormElement;
  focusFormError(form, { password: ['Required'], email: ['Invalid'] });
  expect(email.focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(email.group.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  expect(password.focus).not.toHaveBeenCalled();
});

it('skips hidden, disabled and valid controls and supports ID-based picker triggers', () => {
  const hidden = control('hidden', false);
  const disabled = control('disabled', true, true);
  const valid = control('valid');
  const picker = control('occurred_at');
  picker.getAttribute = () => '';
  const form = { querySelectorAll: () => [hidden, disabled, valid, picker] } as unknown as HTMLFormElement;
  focusFormError(form, { hidden: ['Invalid'], disabled: ['Invalid'], occurred_at: ['Invalid date'] });
  expect(picker.focus).toHaveBeenCalledOnce();
  expect(hidden.focus).not.toHaveBeenCalled();
  expect(disabled.focus).not.toHaveBeenCalled();
  expect(valid.focus).not.toHaveBeenCalled();
});

it('does not move focus without a mounted form or matching field error', () => {
  const email = control('email');
  const form = { querySelectorAll: () => [email] } as unknown as HTMLFormElement;
  focusFormError(null, { email: ['Invalid'] });
  focusFormError(form, undefined);
  focusFormError(form, { email: [] });
  focusFormError(form, { unknown: ['Invalid'] });
  expect(email.focus).not.toHaveBeenCalled();
});

it('scrolls a standalone invalid checkbox when there is no field group', () => {
  const checkbox = { ...control('consent'), closest: () => null, scrollIntoView: vi.fn() };
  const form = { querySelectorAll: () => [checkbox] } as unknown as HTMLFormElement;
  focusFormError(form, { consent: ['Consent is required'] });
  expect(checkbox.focus).toHaveBeenCalledOnce();
  expect(checkbox.scrollIntoView).toHaveBeenCalledOnce();
});

it('focuses and reveals server errors, including repeated identical responses', () => {
  const alert = { ...control('alert'), closest: () => null, scrollIntoView: vi.fn() };
  const form = { querySelectorAll: () => [], querySelector: () => alert } as unknown as HTMLFormElement;
  focusFormError(form, undefined, 'Save failed');
  focusFormError(form, undefined, 'Save failed');
  expect(alert.focus).toHaveBeenCalledTimes(2);
  expect(alert.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
});
