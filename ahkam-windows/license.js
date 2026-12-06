'use strict';
// The published JSON is readable by anyone. This checks it locally only;
// it does not consume or lock a license on the server.
function checkLicense(list, input, now = new Date()) {
  const code = String(input || '').trim().toUpperCase();
  if (!code) return { ok: false, reason: 'empty' };
  if (!list || !Array.isArray(list.licenses)) return { ok: false, reason: 'invalid-data' };
  const license = list.licenses.find(item => item && typeof item.code === 'string' && item.code.trim().toUpperCase() === code);
  if (!license) return { ok: false, reason: 'invalid' };
  if (license.active !== true) return { ok: false, reason: 'inactive' };
  const expires = license.expires;
  if (typeof expires !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { ok: false, reason: 'invalid-data' };
  const [y, m, d] = expires.split('-').map(Number);
  const expiry = new Date(y, m - 1, d);
  if (expiry.getFullYear() !== y || expiry.getMonth() !== m - 1 || expiry.getDate() !== d) return { ok: false, reason: 'invalid-data' };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (expiry < today) return { ok: false, reason: 'expired' };
  return { ok: true };
}
module.exports = { checkLicense };
