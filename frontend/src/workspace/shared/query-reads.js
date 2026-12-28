import { QueryClient } from '@tanstack/react-query';

// Adapter for existing services: no new polling, retries or authentication cache.
export function createQueryReads({ ttl = 0 } = {}) {
 const client = new QueryClient({defaultOptions:{queries:{
  retry: false, networkMode: 'always', gcTime: ttl, structuralSharing: false,
 }}});
 let generation = 0;
 return {
  read(key, fetcher) {
   return client.fetchQuery({
    queryKey: [generation, ...key],
    staleTime: query => {
     const cached = query.state.data;
     if (!cached?.value || cached.value.success === false) return 0;
     // Preserve the existing TTL measured from request start, not completion.
     return Math.max(0, cached.expiresAt - query.state.dataUpdatedAt);
    },
    queryFn: async () => {
     const expiresAt = Date.now() + ttl;
     return {value: await fetcher(), expiresAt};
    },
   }).then(result => result.value);
  },
  clear() {
   generation++;
   // Invalidate future reads without rejecting callers already waiting.
   client.removeQueries({predicate: query => query.state.fetchStatus === 'idle'});
  },
 };
}
