'use strict';
const KEY = 'niniyar-training-purchase-simulation-v1';
let purchased = false;
try { purchased = sessionStorage.getItem(KEY) === 'true'; } catch (_) {}
const status = document.getElementById('status');
for (const action of ['success', 'failed', 'restore', 'reset']) {
  document.getElementById(action).addEventListener('click', () => {
    const result = trainingSimulation.transition({ purchased }, action);
    purchased = result.purchased;
    try { sessionStorage.setItem(KEY, String(purchased)); } catch (_) {}
    status.textContent = result.message;
  });
}
