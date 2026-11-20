/**
 * Browser-compatible POSIX path shim for client bundles.
 */

export const sep = '/';
export const delimiter = ':';

export const join = (...args) => {
  return args
    .filter(arg => typeof arg === 'string' && arg.length > 0)
    .join('/')
    .replace(/\/+/g, '/');
};

export const resolve = (...args) => {
  return join(...args);
};

export const normalize = (p) => {
  if (typeof p !== 'string') return '';
  return p.replace(/\/+/g, '/');
};

export const isAbsolute = (p) => {
  return typeof p === 'string' && p.startsWith('/');
};

export const dirname = (p) => {
  if (typeof p !== 'string' || !p) return '.';
  const normalized = p.replace(/\/+$/, '');
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) return '.';
  if (lastSlash === 0) return '/';
  return normalized.slice(0, lastSlash);
};

export const basename = (p, ext) => {
  if (typeof p !== 'string' || !p) return '';
  const normalized = p.replace(/\/+$/, '');
  const lastSlash = normalized.lastIndexOf('/');
  let base = lastSlash === -1 ? normalized : normalized.slice(lastSlash + 1);
  if (ext && base.endsWith(ext)) {
    base = base.slice(0, -ext.length);
  }
  return base;
};

export const extname = (p) => {
  if (typeof p !== 'string') return '';
  const base = basename(p);
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return '';
  return base.slice(idx);
};

export const parse = (p) => ({
  root: typeof p === 'string' && p.startsWith('/') ? '/' : '',
  dir: dirname(p),
  base: basename(p),
  ext: extname(p),
  name: basename(p, extname(p)),
});

export const format = (obj) => {
  if (!obj) return '';
  const dir = obj.dir || obj.root || '';
  const base = obj.base || (obj.name || '') + (obj.ext || '');
  if (!dir) return base;
  return dir.endsWith('/') ? dir + base : dir + '/' + base;
};

export const posix = {
  join,
  resolve,
  normalize,
  isAbsolute,
  dirname,
  basename,
  extname,
  parse,
  format,
  sep,
  delimiter,
};

export const win32 = posix;

const pathShim = {
  join,
  resolve,
  normalize,
  isAbsolute,
  dirname,
  basename,
  extname,
  parse,
  format,
  posix,
  win32,
  sep,
  delimiter,
};

export default pathShim;
