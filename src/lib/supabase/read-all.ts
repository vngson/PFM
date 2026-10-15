/** Read every row for financial totals instead of stopping at PostgREST's row cap. */
export async function readAllRows<T>(query: {
  range(from: number, to: number): PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>;
}): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await query.range(offset, offset + size - 1);
    if (error) {
      // PostgREST may return 416 instead of [] after an exact full batch.
      if (offset > 0 && error.code === 'PGRST103') return rows;
      throw new Error(error.message);
    }
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}
