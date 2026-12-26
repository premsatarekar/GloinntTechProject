import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AFFECTED_BY } from '../api/queryKeys';

/** Loads a paged list. The old page stays visible while the next one loads. */
export const useList = (key, fetchList, params, options) =>
  useQuery({
    queryKey: [key, 'list', params],
    queryFn: ({ signal }) => fetchList(params, signal),
    placeholderData: keepPreviousData,
    ...options,
  });

/** Loads one record or one report. `key` can be a list, such as ['reports', 'costs']. */
export const useOne = (key, fetchOne, params, options) =>
  useQuery({ queryKey: [...[key].flat(), 'one', params], queryFn: ({ signal }) => fetchOne(params, signal), ...options });

/**
 * Runs a change, then refreshes everything it can affect.
 * It refreshes after an error too, so a stale record is replaced by the latest one.
 */
export function useChange(area, change, successMessage) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    meta: { successMessage },
    onSettled: () => Promise.all(AFFECTED_BY[area].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  });
}
