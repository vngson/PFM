import { expect, it } from 'vitest';
import { pageWindow, parsePage } from './pagination';

it('validates page numbers and clamps stale pages after filtering or deletion', () => {
  for (const value of [undefined, '', '0', '-1', '1.5', 'Infinity', 'abc', '9007199254740992']) {
    expect(parsePage(value)).toBe(1);
  }
  expect(parsePage('3')).toBe(3);
  expect(pageWindow(5, 51, 50)).toEqual({ page: 2, pageCount: 2, offset: 50 });
  expect(pageWindow(2, 0, 50)).toEqual({ page: 1, pageCount: 1, offset: 0 });
});
