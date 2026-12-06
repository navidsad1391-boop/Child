'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { resolveLocal } = require('../desktop/local-route');
const root = path.resolve('/tmp/niniyar-web');
assert.equal(resolveLocal(root, 'niniyar://app/'), path.join(root, 'index.html'));
assert.equal(resolveLocal(root, 'niniyar://app/css/style.css'), path.join(root, 'css/style.css'));
assert.equal(resolveLocal(root, 'niniyar://app/assets/fonts/Vazirmatn-Regular.woff2'), path.join(root, 'assets/fonts/Vazirmatn-Regular.woff2'));
for (const bad of ['https://app/index.html', 'niniyar://other/index.html', 'niniyar://app/%2e%2e%2fsecret', 'niniyar://app/assets/%2e%2e%2fsecret', 'niniyar://app/assets/%5csecret', 'niniyar://app/secret', 'niniyar://user:pass@app/index.html']) {
  assert.equal(resolveLocal(root, bad), null, bad);
}
console.log('Desktop route security checks passed');
