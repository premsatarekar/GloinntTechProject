import { MutationCache, QueryClient } from '@tanstack/react-query';
import { toast } from '../utils/toast';

const isTemporary = (error) => error.code === 'NETWORK_ERROR';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      retry: (count, error) => isTemporary(error) && count < 2,
      refetchOnWindowFocus: false,
    },
  },
  // Success and error toasts for every change in the app come from here.
  mutationCache: new MutationCache({
    onSuccess: (data, variables, context, mutation) => {
      if (mutation.meta?.successMessage) toast.success(mutation.meta.successMessage);
    },
    onError: (error) => toast.apiError(error),
  }),
});
