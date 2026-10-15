import { expect, it } from 'vitest';
import { readAllRows } from './read-all';

it('includes rows beyond the API cap and propagates failures', async () => {
  const rows = Array.from({ length: 1001 }, (_, id) => ({ id }));
  expect(await readAllRows({ range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }) })).toEqual(rows);
  await expect(readAllRows({ range: async () => ({ data: null, error: { message: 'unavailable' } }) })).rejects.toThrow('unavailable');
  const fullBatch = rows.slice(0, 500);
  expect(await readAllRows({ range: async (from) => from === 0
    ? { data: fullBatch, error: null }
    : { data: null, error: { code: 'PGRST103', message: 'Range not satisfiable' } },
  })).toEqual(fullBatch);
});
