/* ==========================================================================
   تحلیل صوتی گریه نوزاد
   استخراج ویژگی‌های صوتی با Web Audio و نگاشت به ۵ آوای روش دانستان:
     نِه (گرسنگی) · اُوه (خواب) · اِره (نفخ) · اِه (آروغ) · هِه (ناراحتی)
   مبنا: گام پایه (F0)، پایداری گام، برست‌ها (توقف‌های مکیدن)، روشنی/تیرگی صدا.
   ========================================================================== */
(function (global) {
  'use strict';

  let ctx = null, analyser = null, stream = null, buf = null, raf = null;
  let running = false;
  let recorder = null, chunks = [];

  const FEAT = {
    frames: [],
    f0: [],
    rms: [],
    centroid: [],
  };

  function supported() {
    return !!(global.AudioContext || global.webkitAudioContext);
  }

  function reset() {
    FEAT.frames = []; FEAT.f0 = []; FEAT.rms = []; FEAT.centroid = [];
  }

  /* F0 via autocorrelation on a window */
  function estimateF0(data, sampleRate) {
    const N = data.length;
    // remove mean
    let mean = 0;
    for (let i = 0; i < N; i++) mean += data[i];
    mean /= N;
    const x = new Float32Array(N);
    for (let i = 0; i < N; i++) x[i] = data[i] - mean;

    // energy gate
    let e = 0;
    for (let i = 0; i < N; i++) e += x[i] * x[i];
    if (e / N < 1e-7) return 0;

    const minLag = Math.floor(sampleRate / 900);   // 900 Hz
    const maxLag = Math.floor(sampleRate / 120);   // 120 Hz
    let bestLag = -1, bestCorr = 0, prev = 0, rising = false;
    for (let lag = minLag; lag <= Math.min(maxLag, N - 1); lag++) {
      let corr = 0;
      for (let i = 0; i < N - lag; i++) corr += x[i] * x[i + lag];
      corr /= (N - lag);
      if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
    }
    if (bestLag < 0 || bestCorr < 1e-5) return 0;
    return sampleRate / bestLag;
  }

  function spectralCentroid(data, sampleRate) {
    // small FFT-free approximation: zero-crossing rate → brightness proxy
    let zc = 0;
    for (let i = 1; i < data.length; i++) {
      if ((data[i - 1] >= 0) !== (data[i] >= 0)) zc++;
    }
    // ZCR * sampleRate / 2 ≈ mean frequency
    return zc * sampleRate / (2 * data.length);
  }

  function tick() {
    if (!running || !analyser) return;
    analyser.getFloatTimeDomainData(buf);
    const sr = ctx.sampleRate;

    let rms = 0;
    for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / buf.length);

    if (rms > 0.008) {   // آستانه صدا
      const f0 = estimateF0(buf, sr);
      const cent = spectralCentroid(buf, sr);
      if (f0 > 100 && f0 < 900) FEAT.f0.push(f0);
      FEAT.rms.push(rms);
      FEAT.centroid.push(cent);
      FEAT.frames.push({ t: performance.now(), rms, f0, cent });
    } else {
      FEAT.frames.push({ t: performance.now(), rms, f0: 0, cent: 0 });
    }
    raf = requestAnimationFrame(tick);
  }

  async function start() {
    if (!supported()) throw new Error('صدای مرورگر پشتیبانی نمی‌شود');
    const AC = global.AudioContext || global.webkitAudioContext;
    ctx = new AC();
    if (ctx.state === 'suspended') await ctx.resume();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const src = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.2;
    buf = new Float32Array(analyser.fftSize);
    src.connect(analyser);
    reset();
    running = true;
    tick();
    return true;
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (ctx) { try { ctx.close(); } catch (e) {} ctx = null; }
    analyser = null;
  }

  function isRunning() { return running; }

  /* سطح صدای لحظه‌ای برای نمایش موج */
  function level() {
    if (!FEAT.rms.length) return 0;
    const last = FEAT.rms.slice(-8);
    return last.reduce((a, b) => a + b, 0) / last.length;
  }

  function waves() {
    return FEAT.frames.slice(-90).map(f => f.rms);
  }

  /* ---------- تحلیل نهایی ---------- */
  function analyze() {
    const rms = FEAT.rms, f0 = FEAT.f0, cent = FEAT.centroid;
    if (rms.length < 12 || f0.length < 6) {
      return { ok: false, reason: 'صدای کافی ضبط نشد. دکمه را بزنید و نزدیک نوزاد نگه دارید.', seconds: FEAT.frames.length / 60 };
    }

    const median = (arr) => {
      const s = [...arr].sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    };
    const std = (arr, mean) => Math.sqrt(arr.reduce((a, v) => a + (v - mean) ** 2, 0) / arr.length);

    const f0med = median(f0);
    const f0std = std(f0, f0med);
    const f0cv = f0std / f0med;                 // ضریب تغییرات = پایداری
    const rmsMed = median(rms);
    const centMed = median(cent);
    const loudness = Math.min(1, rmsMed / 0.15);  // نرمال ۰..۱

    // برست‌ها: قله‌های صدا و فاصله‌شان (الگوی مکیدن)
    const thr = rmsMed * 1.25;
    let bursts = 0, inBurst = false, gaps = [], lastEnd = 0;
    FEAT.frames.forEach((f, i) => {
      const loud = f.rms > thr;
      if (loud && !inBurst) {
        bursts++;
        inBurst = true;
        if (lastEnd) gaps.push(i - lastEnd);
      } else if (!loud && inBurst) {
        inBurst = false; lastEnd = i;
      }
    });
    const gapMed = gaps.length ? median(gaps) : 0;   // فریم (~16ms)

    /* نگاشت امتیازها */
    // ۱) نِه / گرسنگی: گام پایین‌تر (~۳۰۰–۴۵۰)، برست‌های منظم کوتاه، صدا متوسط
    // ۲) اُوه / خواب: گام پایین و کشیده، پایداری زیاد، شدت کم
    // ۳) اِره / نفخ: شدت بالا، گام ناپایدار، برست‌های نامنظم و بلند
    // ۴) اِه / آروغ: صداهای کوتاه و خفیف، برست‌های خیلی کوتاه
    // ۵) هِه / ناراحتی: گام بالاتر، صدای تیزتر (centroid بالا)

    const S = {
      neh: 0, owh: 0, eairh: 0, eh: 0, heh: 0,
    };

    // گام: پایین < 400، متوسط 400–550، بالا > 550
    if (f0med < 400) { S.neh += 30; S.owh += 26; S.eh += 18; }
    else if (f0med < 550) { S.eh += 26; S.neh += 16; S.heh += 14; S.eairh += 12; }
    else { S.heh += 30; S.eairh += 18; }

    // پایداری: پایدار = خواب/گرسنگی، ناپایدار = درد
    if (f0cv < 0.10) { S.owh += 26; S.neh += 18; S.eh += 12; }
    else if (f0cv < 0.22) { S.neh += 12; S.eh += 10; S.eairh += 10; }
    else { S.eairh += 30; S.heh += 16; }

    // شدت
    if (loudness < 0.22) { S.owh += 22; S.eh += 20; S.neh += 8; }
    else if (loudness < 0.55) { S.neh += 22; S.eh += 16; S.owh += 10; }
    else { S.eairh += 26; S.heh += 18; }

    // الگوی برست
    if (bursts >= 3 && gapMed > 0 && gapMed < 22) { S.neh += 30; S.eh += 10; }   // مکیدن منظم و سریع
    else if (bursts >= 1 && bursts <= 3 && gapMed >= 22) { S.owh += 18; S.eh += 14; }
    else if (bursts > 5) { S.eairh += 20; S.heh += 14; }

    // روشنی صدا (تیرگی/نازکی)
    if (centMed > 2200) { S.heh += 20; S.eairh += 12; }
    else if (centMed < 700) { S.owh += 16; S.neh += 10; }

    const total = Object.values(S).reduce((a, b) => a + b, 0) || 1;
    const ranked = Object.keys(S).map(k => ({ key: k, score: S[k], conf: S[k] / total }))
      .sort((a, b) => b.score - a.score);

    return {
      ok: true,
      top: ranked[0],
      ranked,
      features: {
        f0: Math.round(f0med),
        stability: +(1 - Math.min(1, f0cv * 3)).toFixed(2),
        loudness: +loudness.toFixed(2),
        brightness: Math.round(centMed),
        bursts,
        gapMs: Math.round(gapMed * 16),
        seconds: +(FEAT.frames.length / 60).toFixed(1),
      },
    };
  }

  /* ضبط صدای گریه برای پخش مجدد */
  async function startRecording() {
    if (!global.MediaRecorder) return false;
    if (!stream) return false;
    chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.start();
    return true;
  }
  function stopRecording() {
    return new Promise((resolve) => {
      if (!recorder) return resolve(null);
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        recorder = null;
        resolve(URL.createObjectURL(blob));
      };
      try { recorder.stop(); } catch (e) { resolve(null); }
    });
  }

  global.CryAudio = { supported, start, stop, isRunning, analyze, level, waves, startRecording, stopRecording };
})(window);
