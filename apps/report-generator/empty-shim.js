/**
 * General shim for node builtins that also provides basic path methods to prevent runtime errors.
 */

export const sep = '/';
export const delimiter = ':';

export const join = (...args) => {
  return args
    .filter(arg => typeof arg === 'string' && arg.length > 0)
    .join('/')
    .replace(/\/+/g, '/');
};

export const resolve = (...args) => join(...args);

export const normalize = (p) => (typeof p === 'string' ? p.replace(/\/+/g, '/') : '');

export const isAbsolute = (p) => typeof p === 'string' && p.startsWith('/');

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

export const posix = {
  join,
  resolve,
  normalize,
  isAbsolute,
  dirname,
  basename,
  extname,
  sep,
  delimiter,
};

export const win32 = posix;

const emptyShim = {
  join,
  resolve,
  normalize,
  isAbsolute,
  dirname,
  basename,
  extname,
  posix,
  win32,
  sep,
  delimiter,
  // dummy fs methods if called
  existsSync: () => false,
  readFileSync: () => '',
  statSync: () => ({ isDirectory: () => false, isFile: () => false }),
  promises: {
    readFile: async () => '',
    stat: async () => ({ isDirectory: () => false, isFile: () => false }),
  },
};

export default emptyShim;
