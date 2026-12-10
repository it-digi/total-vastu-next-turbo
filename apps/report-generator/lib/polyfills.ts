/**
 * Client-side browser polyfills for Safari / WebKit and older browser engines.
 * 
 * Specifically addresses:
 * 1. ReadableStream[Symbol.asyncIterator] for PDF.js (pdfjs-dist) getTextContent() 'for await (... of stream)'
 * 2. Promise.withResolvers() for modern async libraries in Safari < 17.4
 */

export function ensureBrowserPolyfills() {
  const globalScope: any =
    typeof globalThis !== 'undefined'
      ? globalThis
    : typeof window !== 'undefined'
      ? window
    : typeof self !== 'undefined'
      ? self
    : null;

  if (!globalScope) return;

  // 1. ReadableStream async iterator polyfill (Safari WebKit fix)
  if (
    typeof globalScope.ReadableStream !== 'undefined' &&
    !(globalScope.ReadableStream.prototype as any)[Symbol.asyncIterator]
  ) {
    (globalScope.ReadableStream.prototype as any)[Symbol.asyncIterator] = async function* () {
      const reader = this.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) return;
          yield value;
        }
      } finally {
        reader.releaseLock();
      }
    };
  }

  // 2. Promise.withResolvers polyfill
  if (
    typeof globalScope.Promise !== 'undefined' &&
    typeof (globalScope.Promise as any).withResolvers !== 'function'
  ) {
    (globalScope.Promise as any).withResolvers = function <T>() {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: any) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
  }
}

// Auto-execute on module import in any runtime environment
ensureBrowserPolyfills();
