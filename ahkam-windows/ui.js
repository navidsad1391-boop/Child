'use strict';
const $ = id => document.getElementById(id);
let running = false;
const errors = {
  empty: 'لطفاً کد را وارد کنید.', invalid: 'کد معتبر پیدا نشد.', inactive: 'این کد فعال نیست.',
  expired: 'اعتبار این کد تمام شده است.', network: 'اتصال به اینترنت یا بررسی کد انجام نشد. دوباره تلاش کنید.',
  'invalid-data': 'اطلاعات کدها معتبر نیست؛ با مدیر برنامه تماس بگیرید.'
};
$('pasteCode').addEventListener('click', async () => {
  try {
    const text = (await window.robot.paste()).trim();
    if (!text) { $('activationMessage').textContent = 'متنی برای چسباندن پیدا نشد؛ اول کد را کپی کنید.'; return; }
    $('code').value = text;
    $('activationMessage').textContent = '';
    $('code').focus();
  } catch (_) { $('activationMessage').textContent = 'چسباندن انجام نشد؛ دوباره تلاش کنید.'; }
});
$('licenseForm').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('activateButton'); button.disabled = true;
  $('activationMessage').textContent = 'در حال بررسی…';
  try {
    const result = await window.robot.activate($('code').value);
    if (!result.ok) { $('activationMessage').textContent = errors[result.reason] || 'بررسی انجام نشد.'; return; }
    $('code').value = '';
    $('activation').hidden = true;
    $('controls').hidden = false;
  } catch (_) { $('activationMessage').textContent = 'بررسی انجام نشد؛ دوباره تلاش کنید.'; }
  finally { button.disabled = false; }
});
$('toggle').addEventListener('click', async () => {
  if (running) await window.robot.stop();
  else await window.robot.start($('mode').value);
});
$('reload').addEventListener('click', () => window.robot.reload());
window.robot.onStatus(status => {
  running = status.running;
  $('status').textContent = status.message;
  $('toggle').textContent = running ? '■ توقف ربات' : '▶ شروع ربات';
  $('toggle').classList.toggle('stop', running);
  $('mode').disabled = running;
});
