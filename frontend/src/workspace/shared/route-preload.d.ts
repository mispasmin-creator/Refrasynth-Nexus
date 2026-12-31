import type { ComponentType, LazyExoticComponent } from 'react';

export function createPreloadableLazy(lazy: typeof import('react').lazy):
 <T extends ComponentType<any>>(loader: () => Promise<{default: T}>) =>
 LazyExoticComponent<T> & {preload: () => Promise<{default: T}>};
export function installRoutePreloading(entries: Iterable<readonly [string, unknown]>, target?: Window): void;
