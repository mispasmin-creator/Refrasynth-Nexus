export interface QueryReads {
 read<T>(key: readonly unknown[], fetcher: () => T | PromiseLike<T>): Promise<T>;
 clear(): void;
}
export function createQueryReads(options?: {ttl?: number}): QueryReads;
