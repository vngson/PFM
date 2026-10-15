import { afterEach, expect, it, vi } from 'vitest';
import { trackFormViewport } from './form-viewport';

afterEach(() => vi.unstubAllGlobals());

it('fits the keyboard viewport, follows panning, and cleans up on close', () => {
  const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
  vi.stubGlobal('window', { visualViewport: viewport });
  const properties = new Map<string, string>();
  const element = {
    style: { setProperty: (key: string, value: string) => properties.set(key, value) },
  } as unknown as HTMLDivElement;

  const cleanup = trackFormViewport(element);
  expect(properties.get('--form-viewport-height')).toBe('844px');
  viewport.height = 400;
  viewport.dispatchEvent(new Event('resize'));
  expect(properties.get('--form-viewport-height')).toBe('400px');
  viewport.offsetTop = 120;
  viewport.dispatchEvent(new Event('scroll'));
  expect(properties.get('--form-viewport-top')).toBe('120px');

  cleanup?.();
  viewport.height = 844;
  viewport.offsetTop = 0;
  viewport.dispatchEvent(new Event('resize'));
  viewport.dispatchEvent(new Event('scroll'));
  expect(properties.get('--form-viewport-height')).toBe('400px');
  expect(properties.get('--form-viewport-top')).toBe('120px');
});

it('keeps the CSS fallback when visualViewport is unavailable', () => {
  vi.stubGlobal('window', {});
  expect(trackFormViewport({} as HTMLDivElement)).toBeUndefined();
  expect(trackFormViewport(null)).toBeUndefined();
});
