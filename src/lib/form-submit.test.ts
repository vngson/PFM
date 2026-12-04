import { afterEach, expect, it, vi } from 'vitest';
import type { FormEvent } from 'react';
import { submitPreservingValues } from './form-submit';

afterEach(() => vi.unstubAllGlobals());

it('keeps the form values and submitter while dispatching the action once', () => {
  const snapshot = new FormData();
  snapshot.set('note', 'Keep this draft');
  const capture = vi.fn(function () { return snapshot; });
  vi.stubGlobal('FormData', capture);
  const form = { reset: vi.fn() };
  const submitter = {};
  const event = {
    preventDefault: vi.fn(), currentTarget: form, nativeEvent: { submitter },
  } as unknown as FormEvent<HTMLFormElement>;
  const action = vi.fn();

  submitPreservingValues(event, action);

  expect(event.preventDefault).toHaveBeenCalledOnce();
  expect(capture).toHaveBeenCalledWith(form, submitter);
  expect(action).toHaveBeenCalledExactlyOnceWith(snapshot);
  expect(snapshot.get('note')).toBe('Keep this draft');
  expect(form.reset).not.toHaveBeenCalled();
});

it('also handles Enter submission without a submitter', () => {
  const snapshot = new FormData();
  const capture = vi.fn(function () { return snapshot; });
  vi.stubGlobal('FormData', capture);
  const form = {};
  const event = {
    preventDefault: vi.fn(), currentTarget: form, nativeEvent: { submitter: null },
  } as unknown as FormEvent<HTMLFormElement>;
  const action = vi.fn();
  submitPreservingValues(event, action);
  expect(capture).toHaveBeenCalledWith(form, null);
  expect(action).toHaveBeenCalledExactlyOnceWith(snapshot);
});
