'use strict';
// Pure mock state machine; never use this as evidence of a real entitlement.
(function (root) {
  function transition(state, action) {
    const purchased = state && state.purchased === true;
    switch (action) {
      case 'success': return { purchased: true, message: 'خرید ساختگی موفق شد؛ دسترسی واقعی ایجاد نشده است.' };
      case 'failed': return { purchased, message: 'خرید ساختگی ناموفق بود؛ هزینه‌ای دریافت نشد.' };
      case 'restore': return { purchased, message: purchased ? 'خرید ساختگی این مرورگر بازیابی شد؛ دسترسی واقعی نیست.' : 'خرید ساختگی در این مرورگر پیدا نشد.' };
      case 'reset': return { purchased: false, message: 'اطلاعات آزمایشی این مرورگر پاک شد.' };
      default: throw new Error('Unknown simulation action');
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { transition };
  else root.trainingSimulation = { transition };
})(typeof window === 'undefined' ? globalThis : window);
