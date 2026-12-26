/**
 * Runs a list query with paging, sorting and a total count.
 * `sortColumns` maps the allowed sort names to real columns.
 */
export async function paginate(query, { page, pageSize, sortBy, sortOrder }, { columns, sortColumns, tieBreaker }) {
  const countRow = await query.clone().clearSelect().clearOrder().count({ total: '*' }).first();
  const total = Number(countRow.total);

  const rows = await query
    .select(columns)
    .orderBy([
      { column: sortColumns[sortBy], order: sortOrder },
      { column: tieBreaker, order: sortOrder },
    ])
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return { rows, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

/** Makes % and _ normal characters in a LIKE search. */
export const likeText = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
