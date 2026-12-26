import { useState } from 'react';
import { useDebounce } from './useDebounce';

/** Page, sorting and filters of a list. Changing a filter goes back to page 1. */
export function useListParams(initial = {}) {
  const [params, setParams] = useState({ page: 1, pageSize: 10, ...initial });
  const search = useDebounce(params.search);

  return {
    values: params,
    params: { ...params, search },
    setFilter: (changes) => setParams((old) => ({ ...old, ...changes, page: 1 })),
    onTableChange: (pagination, _filters, sorter) =>
      setParams((old) => ({
        ...old,
        page: pagination.current,
        pageSize: pagination.pageSize,
        sortBy: sorter.order ? sorter.columnKey : initial.sortBy,
        sortOrder: sorter.order ? { ascend: 'asc', descend: 'desc' }[sorter.order] : initial.sortOrder,
      })),
  };
}
