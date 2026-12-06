'use strict';
const path = require('path');
function resolveLocal(root, requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch (_) { return null; }
  if (url.protocol !== 'niniyar:' || url.hostname !== 'app' || url.port || url.username || url.password) return null;
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch (_) { return null; }
  if (pathname.includes('\\') || pathname.includes('\0')) return null;
  if (pathname === '/') pathname = '/index.html';
  const segments = pathname.split('/').filter(Boolean);
  if (segments.some(part => part === '..' || part === '.')) return null;
  const name = segments.join('/');
  if (!/^(?:index\.html|manifest\.json|(?:css|js|assets)\/[a-zA-Z0-9_./-]+)$/.test(name)) return null;
  const target = path.resolve(root, ...segments);
  const relative = path.relative(path.resolve(root), target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return target;
}
module.exports = { resolveLocal };
