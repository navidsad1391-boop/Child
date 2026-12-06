'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const target = path.join(__dirname, 'web');
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });
for (const entry of ['index.html', 'manifest.json', 'css', 'js', 'assets']) {
  fs.cpSync(path.join(root, entry), path.join(target, entry), { recursive: true });
}
