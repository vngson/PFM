import { cache } from 'react';
import { headers } from 'next/headers';
import { baseLocale, isKnownLocale } from './locale-path';

// Layouts do not rerun on every soft navigation; never use their global locale for RSCs.
export const getServerLocale = cache(async () => {
  const locale = (await headers()).get('x-paraglide-locale') ?? undefined;
  return isKnownLocale(locale) ? locale : baseLocale;
});
