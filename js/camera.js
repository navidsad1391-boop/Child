/* ==========================================================================
   دوربین + تحلیل رنگ پوست برای سنجش نسبی زردی
   روش: میانگین رنگ ناحیه مرکزی → تصحیح نور سفید → فضای رنگ CIELAB
        شاخص زردی = b* (محور زرد–آبی) و ITA° (Individual Typology Angle)
   توجه: اندازه‌گیری نسبی است، نه بیلی‌روبین سرم. ابزار غربالگری آموزشی.
   ========================================================================== */
(function (global) {
  'use strict';

  let stream = null;
  let videoEl = null;

  function supported() {
    return !!(global.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  let usedFacing = null;

  async function open(video, opts) {
    if (!supported()) throw new Error('دوربین پشتیبانی نمی‌شود');
    close();
    videoEl = video;
    const want = (opts && opts.facingMode) || 'environment';

    // تلاش ۱: دوربین پشتی با تنظیمات کامل
    const tries = [
      { audio: false, video: { facingMode: { ideal: want }, width: { ideal: 1280 }, height: { ideal: 720 } } },
      { audio: false, video: { facingMode: want } },
      { audio: false, video: true },   // هر دوربینی که موجود است
    ];
    let lastErr = null;
    for (const c of tries) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(c);
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
        // اگر کاربر اجازه نداد، تلاش بیشتر بی‌فایده است
        if (e.name === 'NotAllowedError' || e.name === 'SecurityError') break;
      }
    }
    if (!stream) throw lastErr || new Error('دوربینی پیدا نشد');

    video.srcObject = stream;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.muted = true;
    try { await video.play(); } catch (e) { /* iOS گاهی نیاز به تعامل دارد */ }

    // تشخیص جهت دوربین
    try {
      const track = stream.getVideoTracks()[0];
      const st = track.getSettings ? track.getSettings() : {};
      usedFacing = st.facingMode || want;
    } catch (e) { usedFacing = want; }

    // آماده‌شدن فریم اول
    await new Promise((res) => {
      if (video.readyState >= 2) return res();
      const onReady = () => { video.removeEventListener('loadeddata', onReady); res(); };
      video.addEventListener('loadeddata', onReady);
      setTimeout(res, 1500);
    });
    return stream;
  }

  function facing() { return usedFacing; }

  /* روشن‌بودن واقعی: track زنده و ابعاد ویدیو موجود */
  function isLive() {
    if (!stream) return false;
    const t = stream.getVideoTracks()[0];
    if (!t || t.readyState !== 'live') return false;
    if (!videoEl) return false;
    return videoEl.videoWidth > 0 && videoEl.videoHeight > 0;
  }

  function close() {
    if (stream) {
      stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
      stream = null;
    }
    if (videoEl) { try { videoEl.srcObject = null; } catch (e) {} }
  }

  function isOpen() { return !!stream; }

  function grab(w, h) {
    w = w || 240; h = h || 180;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx || !videoEl) return null;
    try {
      ctx.drawImage(videoEl, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h);
    } catch (e) { return null; }
  }

  /* ---------- color math ---------- */
  function srgbToLinear(v) {
    v = v / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function rgbToLab(r, g, b) {
    const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
    // sRGB D65
    let X = R * 0.4124564 + G * 0.3575761 + B * 0.1804375;
    let Y = R * 0.2126729 + G * 0.7151522 + B * 0.0721750;
    let Z = R * 0.0193339 + G * 0.1191920 + B * 0.9503041;
    X /= 0.95047; Y /= 1.00000; Z /= 1.08883;
    const f = (t) => t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116);
    const fx = f(X), fy = f(Y), fz = f(Z);
    return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
  }

  /* ITA° = arctan((L* − 50) / b*) × 180/π */
  function ita(lab) {
    if (Math.abs(lab.b) < 0.01) return 90;
    return Math.atan((lab.L - 50) / lab.b) * 180 / Math.PI;
  }

  /**
   * تحلیل ناحیه مرکزی تصویر
   * @param {ImageData} img
   * @param {object} opts { whiteRef: {r,g,b} | null, roi: 0.5 }
   */
  function analyze(img, opts) {
    opts = opts || {};
    const W = img.width, H = img.height, d = img.data;
    const cx = W / 2, cy = H / 2;
    const roi = opts.roi || 0.42;              // نیم‌عرض ناحیه نمونه
    const rx = W * roi / 2, ry = H * roi / 2;

    const px = [];
    let bright = [];
    for (let y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y += 2) {
      for (let x = Math.floor(cx - rx); x < Math.ceil(cx + rx); x += 2) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = (y * W + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 25) continue;                 // سایه
        if (lum > 250) continue;                // سوختگی نور
        px.push([r, g, b, lum]);
        if (lum > 170) bright.push([r, g, b, lum]);
      }
    }
    if (px.length < 60) {
      return { ok: false, reason: 'ناحیه کافی تشخیص داده نشد؛ دوربین را نزدیک‌تر و با نور یکنواخت بگیرید.' };
    }

    // مرجع سفید: کالیبراسیون دستی، وگرنه روشن‌ترین پیکسل‌ها (احتمال بازتاب/سفیدی)
    let ref;
    if (opts.whiteRef) {
      ref = { r: opts.whiteRef.r, g: opts.whiteRef.g, b: opts.whiteRef.b };
    } else {
      bright.sort((a, b2) => b2[3] - a[3]);
      const topN = Math.max(5, Math.floor(bright.length * 0.08));
      const top = bright.length ? bright.slice(0, topN) : px.slice(0, 10);
      let sr = 0, sg = 0, sb = 0;
      top.forEach(p => { sr += p[0]; sg += p[1]; sb += p[2]; });
      ref = { r: sr / top.length, g: sg / top.length, b: sb / top.length };
    }
    // جلوگیری از تقسیم بر صفر و اغراق
    const clampRef = (v) => Math.max(60, Math.min(255, v));
    const wr = clampRef(ref.r), wg = clampRef(ref.g), wb = clampRef(ref.b);

    // میانگین با تصحیح نور سفید (scale هر کانال نسبت به مرجع)
    let R = 0, G = 0, B = 0;
    px.forEach(p => {
      R += Math.min(255, p[0] * (255 / wr));
      G += Math.min(255, p[1] * (255 / wg));
      B += Math.min(255, p[2] * (255 / wb));
    });
    R /= px.length; G /= px.length; B /= px.length;

    const lab = rgbToLab(R, G, B);
    const angle = ita(lab);

    // شاخص زردی: b* پس از نرمال‌سازی
    const bNorm = Math.max(0, lab.b);
    // نقشه ۰..۱۰۰: b* ≈ ۸ (پوست روشن با زردی خفیف) تا ۳۴ (زردی مشخص)
    const score = Math.max(0, Math.min(100, (bNorm - 8) / 26 * 100));

    // اطلاعات کمکی کیفیت
    const rgb = { r: Math.round(R), g: Math.round(G), b: Math.round(B) };
    const lum = 0.299 * R + 0.587 * G + 0.114 * B;

    return {
      ok: true,
      rgb, lab: { L: +lab.L.toFixed(2), a: +lab.a.toFixed(2), b: +lab.b.toFixed(2) },
      ita: +angle.toFixed(1),
      score: +score.toFixed(1),
      luminance: +lum.toFixed(0),
      sample: px.length,
      ref,
      quality: lum < 60 ? 'نور کم است' : lum > 235 ? 'نور بیش از حد' : 'خوب',
    };
  }

  function band(score) {
    if (score < 22) return { key: 'low', label: 'زردی کم', tone: 'ok' };
    if (score < 45) return { key: 'mild', label: 'زردی خفیف', tone: 'ok' };
    if (score < 65) return { key: 'moderate', label: 'زردی متوسط', tone: 'warn' };
    if (score < 82) return { key: 'high', label: 'زردی قابل توجه', tone: 'warn' };
    return { key: 'veryhigh', label: 'زردی زیاد', tone: 'danger' };
  }

  global.Camera = { supported, open, close, isOpen, isLive, facing, grab, analyze, band, rgbToLab, ita };
})(window);
