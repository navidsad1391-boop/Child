'use strict';
const assert = require('node:assert/strict');
const { checkLicense } = require('../ahkam-windows/license');
const today = new Date(2026, 11, 5, 17, 0, 0);
const licenses = { licenses: [
  { code: 'TEST-123', active: true, expires: '2026-12-05' },
  { code: 'OFF', active: false, expires: '2099-12-31' },
  { code: 'OLD', active: true, expires: '2026-12-04' },
  { code: 'BAD', active: true, expires: '2026-02-30' },
] };
assert.deepEqual(checkLicense(licenses, ' test-123 ', today), { ok: true });
assert.equal(checkLicense(licenses, '', today).reason, 'empty');
assert.equal(checkLicense(licenses, 'missing', today).reason, 'invalid');
assert.equal(checkLicense(licenses, 'off', today).reason, 'inactive');
assert.equal(checkLicense(licenses, 'old', today).reason, 'expired');
assert.equal(checkLicense(licenses, 'bad', today).reason, 'invalid-data');
assert.equal(checkLicense({}, 'x', today).reason, 'invalid-data');
console.log('Ahkam license tests passed');
