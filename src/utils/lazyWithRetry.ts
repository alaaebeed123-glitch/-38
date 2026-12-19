import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export async function importWithRetry<T>(
  importer: () => Promise<T>,
  retries = 2,
  delayMs = 350
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await importer();
    } catch (error) {
      lastError = error;
      if (attempt < retries && typeof window !== 'undefined') {
        await sleep(delayMs * (attempt + 1));
      }
    }
  }
  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 2,
  delayMs = 350
): LazyExoticComponent<T> {
  return lazy(() => importWithRetry(importer, retries, delayMs));
}

export function safePrefetchImport<T = unknown>(
  importer: () => Promise<T>,
  onSuccess?: (mod: T) => void,
  onError?: () => void
): void {
  void importer()
    .then((mod) => {
      onSuccess?.(mod);
    })
    .catch(() => {
      onError?.();
    });
}
