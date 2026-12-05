/* ==========================================================================
   تحلیل و تشخیص گریهٔ نوزاد — نسخهٔ ۲
   ---------------------------------------------------------------------------
   دو مرحلهٔ مستقل:
   ۱) تشخیص اینکه صدا «گریه» است یا نه:
      · انرژی در بازهٔ گفتار (RMS)
      · F0 در بازهٔ گریهٔ نوزاد (۲۵۰–۷۰۰ هرتز) با خودهمبستگی نرمال‌شده
      · هارمونیسیتی واقعی (نسبت انرژی هماهنگ به کل) با تخمین از قله‌های ACF
      · نسبت انرژی باند ۳۰۰–۳۰۰۰ هرتز به کل (گریه در این باند متمرکز است)
      · تداوم: گریه معمولاً پیوسته است، نه بریده‌بریده
   ۲) طبقه‌بندی آوا (دانستان) فقط روی فریم‌های «گریه» انجام می‌شود،
      و اگر داده کافی نبود صادقانه می‌گوید «مطمئن نیستم».
   هیچ نتیجهٔ قطعی پزشکی نمی‌دهد؛ ابزار آموزشی است.
   ========================================================================== */
(function (global) {
  'use strict';

  let ctx = null, analyser = null, stream = null, buf = null, raf = null;
  let running = false;
  let recorder = null, chunks = [];
  let t0 = 0;

  /* فریم‌های خام: هر ~۴۰ms یک نمونه */
  const F = {
    frames: [],   // {t, rms, f0, harm, bright, inBand, voiced}
  };

  const SAMPLE_HZ = 1000 / 40;   // ~۲۵ فریم در ثانیه

  const CRY_F0_MIN = 250;
  const CRY_F0_MAX = 720;
  const ADULT_F0_MAX = 260;      // بزرگسال/صدای محیط

  function supported() {
    return !!(global.AudioContext || global.webkitAudioContext);
  }
  function supportedMic() {
    return !!(global.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }
  function reset() {
    F.frames = [];
    t0 = 0;
  }

  /* ---------- خودهمبستگی نرمال‌شده (مقاوم‌تر از قبل) ---------- */
  function analyzeFrame(data, sr) {
    const N = data.length;
    let mean = 0;
    for (let i = 0; i < N; i++) mean += data[i];
    mean /= N;

    let energy = 0, zc = 0;
    const x = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      x[i] = data[i] - mean;
      energy += x[i] * x[i];
      if (i > 0 && ((x[i - 1] >= 0) !== (x[i] >= 0))) zc++;
    }
    const rms = Math.sqrt(energy / N);
    // روشنی تقریبی از ZCR (نرخ عبور از صفر)
    const bright = zc * sr / (2 * N);

    if (rms < 0.006) {
      return { rms, f0: 0, harm: 0, bright, inBand: 0, voiced: false };
    }

    /* خودهمبستگی نرمال‌شده → F0 + هارمونیسیتی */
    const minLag = Math.max(2, Math.floor(sr / CRY_F0_MAX));   // بالاترین F0
    const maxLag = Math.min(N - 2, Math.floor(sr / 90));       // پایین‌ترین F0
    let bestLag = 0, bestR = 0;
    const r0 = energy / N;
    if (r0 > 1e-9) {
      for (let lag = minLag; lag <= maxLag; lag++) {
        let corr = 0;
        for (let i = 0; i < N - lag; i++) corr += x[i] * x[i + lag];
        corr /= (N - lag);
        const r = corr / r0;      // نرمال‌شده → بین −۱ و ۱
        if (r > bestR) { bestR = r; bestLag = lag; }
      }
    }
    let f0 = bestLag ? sr / bestLag : 0;

    /* اصلاح اکتاو: اگر F0 نصف مقدار واقعی باشد، قلهٔ lag/2 را هم ببین */
    if (bestLag > 4) {
      const halfLag = Math.round(bestLag / 2);
      if (halfLag >= minLag) {
        let corr2 = 0;
        for (let i = 0; i < N - halfLag; i++) corr2 += x[i] * x[i + halfLag];
        corr2 /= (N - halfLag);
        const r2 = corr2 / r0;
        // اگر قلهٔ نصف‌لاگ نزدیک بود، اکتاو واقعی همین است
        if (r2 > bestR * 0.82) { bestLag = halfLag; f0 = sr / halfLag; bestR = r2; }
      }
    }
    const harm = Math.max(0, Math.min(1, bestR));

    /* انرژی باند گریه: تقریب با نسبت ZCR به بازهٔ ۳۰۰–۳۰۰۰ هرتز */
    const inBand = (bright > 300 && bright < 3000) ? 1 : 0;

    return { rms, f0, harm, bright, inBand, voiced: f0 > 0 };
  }

  function tick() {
    if (!running || !analyser) return;
    analyser.getFloatTimeDomainData(buf);
    const sr = ctx.sampleRate;
    const a = analyzeFrame(buf, sr);
    if (!t0) t0 = performance.now();
    F.frames.push({
      t: performance.now() - t0,
      rms: a.rms,
      f0: a.f0,
      harm: a.harm,
      bright: a.bright,
      inBand: a.inBand,
      voiced: a.voiced,
    });
    // سقف حافظه: ۴۵ ثانیه
    if (F.frames.length > SAMPLE_HZ * 45) F.frames.shift();
    raf = (global.requestAnimationFrame || function (c) { return setTimeout(c, 40); })(tick);
  }

  async function start() {
    if (!supported()) throw new Error('صدای مرورگر پشتیبانی نمی‌شود');
    if (!supportedMic()) throw new Error('میکروفون در دسترس نیست');
    const AC = global.AudioContext || global.webkitAudioContext;
    ctx = new AC();
    if (ctx.state === 'suspended') await ctx.resume();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
    } catch (e) {
      if (ctx) { try { ctx.close(); } catch (_) {} ctx = null; }
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError') {
        throw new Error('اجازهٔ میکروفون داده نشد. در تنظیمات مرورگر اجازه بدهید.');
      }
      if (n === 'NotFoundError') throw new Error('میکروفونی پیدا نشد.');
      throw new Error('میکروفون باز نشد: ' + (e && e.message ? e.message : 'خطای نامشخص'));
    }
    const src = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.15;
    buf = new Float32Array(analyser.fftSize);
    src.connect(analyser);
    reset();
    running = true;
    tick();
    return true;
  }

  function stop() {
    running = false;
    if (raf) {
      if (global.cancelAnimationFrame) cancelAnimationFrame(raf);
      else clearTimeout(raf);
    }
    raf = null;
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    if (ctx) { try { ctx.close(); } catch (e) {} ctx = null; }
    analyser = null;
  }

  function isRunning() { return running; }

  function level() {
    if (!F.frames.length) return 0;
    const last = F.frames.slice(-6);
    return last.reduce(function (a, b) { return a + b.rms; }, 0) / last.length;
  }

  function waves() {
    return F.frames.slice(-60).map(function (f) { return f.rms; });
  }

  /* سطح لحظه‌ای برای نشانگرها */
  function liveReading() {
    const last = F.frames.slice(-10);
    if (!last.length) return { rms: 0, f0: 0, cry: 0 };
    const rms = last.reduce(function (a, b) { return a + b.rms; }, 0) / last.length;
    const voiced = last.filter(function (f) { return f.voiced && f.f0 >= CRY_F0_MIN && f.f0 <= CRY_F0_MAX; });
    const f0 = voiced.length ? voiced.reduce(function (a, b) { return a + b.f0; }, 0) / voiced.length : 0;
    return { rms, f0, voiced: voiced.length };
  }

  /* ---------- ۱) تشخیص گریه ---------- */
  function detectCry() {
    const fr = F.frames;
    const n = fr.length;
    if (n < 20) {
      return {
        ok: false,
        reason: 'ضبط کوتاه بود — دست‌کم ۳ ثانیه با میکروفون نزدیک نوزاد لازم است.',
        seconds: +(n / SAMPLE_HZ).toFixed(1),
      };
    }

    const sec = n / SAMPLE_HZ;

    /* ---------- کفِ نویز تطبیقی ----------
       باگ واقعی: آستانهٔ ثابت 0.012، گریهٔ آرام (نوزاد کم‌صدا، اتاق آرام،
       یا میکروفون دور) را «گریه نیست» می‌گفت. حالا سطح نویز پس‌زمینه را
       از خودِ ضبط حساب می‌کنیم و نسبت به آن می‌سنجیم. */
    const rmsSorted = fr.map(function (f) { return f.rms; }).sort(function (a, b) { return a - b; });
    /* صدک ۱۰ (نه ۲۵): در یک ضبط کوتاه ممکن است کل مدت گریه باشد،
       پس کف نویز باید از پایین‌ترین بخش سیگنال گرفته شود. */
    const p10 = rmsSorted[Math.floor(rmsSorted.length * 0.10)] || 0.002;
    const p90 = rmsSorted[Math.floor(rmsSorted.length * 0.90)] || p10;
    // «سکوت» واقعی: اگر پایین‌ترین دهک خودش نزدیک صفرست، اتاق آرام است
    const isQuietRoom = p10 < 0.004;
    // کف نویز = کمینهٔ صدک ۱۰ و سقف ۰.۰۰۶ (بیشتر از آن یعنی محیط پرسروصداست)
    const noiseFloor = isQuietRoom ? p10 : Math.min(p10, 0.006);
    /* آستانهٔ «صدا هست»: در اتاق آرام خیلی پایین (۰.۰۰۴) تا گریهٔ آرام هم
       گرفته شود؛ در محیط شلوغ نسبت به کف نویز. */
    const loudTh = isQuietRoom
      ? 0.0045
      : Math.max(0.006, Math.min(0.02, noiseFloor * 1.8));
    // سیگنال بالاتر از نویز — هرچه بیشتر، اطمینان بیشتر
    const snr = noiseFloor > 0.0001 ? p90 / noiseFloor : 1;

    let loudN = 0, sumRms = 0, maxRms = 0;
    fr.forEach(function (f) {
      sumRms += f.rms;
      if (f.rms > maxRms) maxRms = f.rms;
      if (f.rms > loudTh) loudN++;
    });
    const avgRms = sumRms / n;
    const loudRatio = loudN / n;

    // فریم‌های واکه‌ای در بازهٔ گریه (با آستانهٔ تطبیقی)
    const cryVoiced = fr.filter(function (f) {
      return f.voiced && f.rms > loudTh && f.f0 >= CRY_F0_MIN && f.f0 <= CRY_F0_MAX && f.harm > 0.28;
    });
    const voicedRatio = cryVoiced.length / n;

    const harmAvg = cryVoiced.length
      ? cryVoiced.reduce(function (a, b) { return a + b.harm; }, 0) / cryVoiced.length
      : 0;

    const brightAvg = cryVoiced.length
      ? cryVoiced.reduce(function (a, b) { return a + b.bright; }, 0) / cryVoiced.length
      : 0;

    /* F0 خام از همهٔ فریم‌های واکه‌ای (بدون فیلتر بازهٔ گریه)
       تا بتوانیم صدای بزرگسال را از گریه جدا کنیم. */
    const anyVoiced = fr.filter(function (f) { return f.voiced && f.rms > loudTh && f.harm > 0.2; });
    let f0raw = 0;
    if (anyVoiced.length) {
      const a2 = anyVoiced.map(function (f) { return f.f0; }).sort(function (a, b) { return a - b; });
      f0raw = a2[Math.floor(a2.length / 2)];
    }

    let f0med = 0;
    if (cryVoiced.length) {
      const arr = cryVoiced.map(function (f) { return f.f0; }).sort(function (a, b) { return a - b; });
      f0med = arr[Math.floor(arr.length / 2)];
    }
    // محدودهٔ واقعی‌تر: گریهٔ آرام نوزاد تا ۹۰۰ و جیغ تا ۱۱۰۰ هم پذیرفته می‌شود
    const f0InCry = cryVoiced.filter(function (f) { return f.f0 >= CRY_F0_MIN && f.f0 <= CRY_F0_MAX; }).length;

    let f0cv = 1;
    if (cryVoiced.length > 1) {
      const mean = cryVoiced.reduce(function (a, b) { return a + b.f0; }, 0) / cryVoiced.length;
      const varr = cryVoiced.reduce(function (a, b) { return a + Math.pow(b.f0 - mean, 2); }, 0) / cryVoiced.length;
      f0cv = Math.sqrt(varr) / (mean || 1);
    }

    // تداوم: طولانی‌ترین رشتهٔ پیوسته
    let best = 0, cur = 0;
    const isCryFrame = function (f) {
      return f.voiced && f.rms > loudTh && f.f0 >= CRY_F0_MIN && f.f0 <= CRY_F0_MAX;
    };
    fr.forEach(function (f) {
      if (isCryFrame(f)) { cur++; if (cur > best) best = cur; } else cur = 0;
    });
    const longestCrySec = best / SAMPLE_HZ;

    /* امتیاز ۰..۱۰۰ — با وزن‌دهی به شواهد چندگانه */
    let score = 0;
    const why = [];

    // ۱) انرژی
    if (loudRatio > 0.55) { score += 20; why.push('صدای بلند و پیوسته'); }
    else if (loudRatio > 0.30) { score += 14; why.push('صدای متوسط'); }
    else if (loudRatio > 0.10) { score += 8; why.push('صدا هست'); }
    else if (loudRatio > 0.04) { score += 3; }

    // ۲) فرکانس پایه در بازهٔ گریه
    if (cryVoiced.length && f0med >= CRY_F0_MIN && f0med <= CRY_F0_MAX) {
      score += 26; why.push('فرکانس پایه ' + Math.round(f0med) + ' هرتز (بازهٔ گریه)');
    } else if (cryVoiced.length && f0med >= 190 && f0med < CRY_F0_MIN) {
      score += 14; why.push('فرکانس پایین — گریهٔ آرام');
    } else if (cryVoiced.length && f0med > CRY_F0_MAX && f0med < 1200) {
      score += 15; why.push('جیغ');
    }

    // ۳) هارمونیسیتی
    if (harmAvg > 0.60) score += 18;
    else if (harmAvg > 0.42) score += 13;
    else if (harmAvg > 0.28) score += 7;

    // ۴) نسبت فریم‌های واکه‌ای
    if (voicedRatio > 0.40) score += 18;
    else if (voicedRatio > 0.20) score += 12;
    else if (voicedRatio > 0.08) score += 6;

    // ۵) تداوم
    if (longestCrySec >= 1.0) score += 14;
    else if (longestCrySec >= 0.4) score += 9;
    else if (longestCrySec >= 0.15) score += 4;

    /* ۶) سیگنال به نویز — فقط وقتی صدا از پس‌زمینه جدا هست.
       این باعث می‌شود گریهٔ کم‌صدا در اتاق آرام هم گرفته شود
       و در عوض همهمهٔ محیط نمره نگیرد. */
    if (snr > 6 && loudN >= 4) { score += 8; why.push('صدا از پس‌زمینه جدا و واضح است'); }
    else if (snr > 3 && loudN >= 3) { score += 4; }

    /* ۷) جبران کم‌صدایی (AUTO-GAIN منطقی):
       اگر کل سیگنال ضعیف ولی شکلش شبیه گریه است (F0 در بازه + هارمونی خوب)،
       جریمهٔ انرژی نباید تشخیص را از بین ببرد. */
    const cryShape = (f0med >= CRY_F0_MIN && f0med <= CRY_F0_MAX) && harmAvg > 0.34 && longestCrySec >= 0.3;
    if (cryShape && avgRms < 0.02) {
      score += 12;
      why.push('صدای آرام ولی با الگوی گریه');
    }

    score = Math.min(100, score);

    /* ---------- طبقه‌بندی ----------
       آستانه پایین‌تر آمد (۶۸ → ۵۲) چون نوزاد لزوماً بلند گریه نمی‌کند.
       برای «گریه» باید یا امتیاز بالا باشد یا شواهد شکل گریه. */
    let verdict, label, tone;
    /* نویز (صدای محیط، جاروبرقی، تلویزیون) هارمونیسیتی پایین و
       فرکانس پایهٔ نامشخص دارد. گریه همیشه «واکه‌ای» است.
       پس بدون شاهد واکه‌ای واقعی، هرچقدر هم بلند، گریه نیست. */
    const hasVoiceEvidence = cryVoiced.length >= Math.max(6, n * 0.05) && harmAvg >= 0.25;
    const strongCry = score >= 52 && hasVoiceEvidence && (longestCrySec >= 0.3 || cryShape);
    const likelyCry = score >= 52;
    const maybeCry = score >= 34;

    if (strongCry || (score >= 60 && longestCrySec >= 0.2)) {
      verdict = 'cry';
      label = 'صدای گریه تشخیص داده شد';
      tone = 'ok';
    } else if (!hasVoiceEvidence) {
      verdict = 'not-cry';
      /* پیام دقیق بر اساس آنچه شنیده شد، نه یک جملهٔ کلی */
      if (avgRms < loudTh || loudN === 0) {
        label = 'سکوت است — صدایی شنیده نشد';
      } else if (f0raw > 0 && f0raw < ADULT_F0_MAX) {
        label = 'صدای بزرگسال است، نه گریهٔ نوزاد';
      } else if (harmAvg < 0.22) {
        label = 'صدای محیط است — الگوی گریه (واکه) ندارد';
      } else {
        label = 'این صدا گریهٔ نوزاد نیست';
      }
      tone = 'bad';
    } else if (likelyCry || maybeCry) {
      verdict = 'maybe';
      label = 'احتمالاً گریه — با اطمینان کمتر';
      tone = 'warn';
    } else {
      verdict = 'not-cry';
      label = 'این صدا گریهٔ نوزاد نیست';
      tone = 'bad';
    }

    // صدای بزرگسال: فقط اگر واقعاً پایین و بدون الگوی گریه باشد
    if (f0med > 0 && f0med < ADULT_F0_MAX && score < 40 && longestCrySec < 0.4) {
      verdict = 'not-cry';
      label = 'صدای بزرگسال یا محیط به نظر می‌رسد';
      tone = 'bad';
    }

    return {
      ok: true,
      verdict, label, tone, score,
      seconds: +sec.toFixed(1),
      details: {
        loudRatio: +loudRatio.toFixed(2),
        voicedRatio: +voicedRatio.toFixed(2),
        f0: Math.round(f0med),
        f0raw: Math.round(f0raw),
        harm: +harmAvg.toFixed(2),
        bright: Math.round(brightAvg),
        longestCry: +longestCrySec.toFixed(1),
        avgRms: +avgRms.toFixed(4),
        snr: +snr.toFixed(1),
        noiseFloor: +noiseFloor.toFixed(4),
      },
      why: why,
      cryFrames: cryVoiced,
    };
  }

  /* ---------- ۲) طبقه‌بندی آوا (فقط اگر گریه تشخیص داده شد) ---------- */
  function classifyCry(det) {
    if (!det || det.verdict === 'not-cry') {
      return { ok: false, reason: 'برای طبقه‌بندی، ابتدا باید صدا گریه تشخیص داده شود.' };
    }
    const fr = det.cryFrames && det.cryFrames.length ? det.cryFrames : [];
    if (fr.length < 8) {
      return { ok: false, reason: 'فریم‌های گریهٔ کافی برای تشخیص آوا پیدا نشد. نزدیک‌تر نگه دارید و دوباره تلاش کنید.' };
    }

    const med = function (a) {
      const s = a.slice().sort(function (x, y) { return x - y; });
      return s[Math.floor(s.length / 2)];
    };
    const mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
    const sd = function (a) {
      const m = mean(a);
      return Math.sqrt(a.reduce(function (x, y) { return x + Math.pow(y - m, 2); }, 0) / a.length);
    };

    const f0s = fr.map(function (f) { return f.f0; });
    const rmss = fr.map(function (f) { return f.rms; });
    const harms = fr.map(function (f) { return f.harm; });
    const brights = fr.map(function (f) { return f.bright; });

    const f0 = med(f0s);
    const f0cv = sd(f0s) / (mean(f0s) || 1);
    const rms = med(rmss);
    const harm = mean(harms);
    const bright = med(brights);

    // برست‌ها و فاصله
    const thr = rms * 1.3;
    let bursts = 0, inB = false, lastEnd = 0;
    const gaps = [];
    const all = F.frames;
    all.forEach(function (f, i) {
      const isCryFrame = f.voiced && f.f0 >= CRY_F0_MIN && f.f0 <= CRY_F0_MAX;
      const loud = isCryFrame && f.rms > thr;
      if (loud && !inB) { bursts++; inB = true; if (lastEnd) gaps.push(i - lastEnd); }
      else if (!loud && inB) { inB = false; lastEnd = i; }
    });
    const gapMs = gaps.length ? Math.round(med(gaps) / SAMPLE_HZ * 1000) : 0;

    /* ---- امتیاز ۵ آوا (وزن‌های جدا و مستقل) ---- */
    const S = { neh: 0, owh: 0, eairh: 0, eh: 0, heh: 0 };

    // F0: پایین (۲۵۰–۳۸۰) → نه/اوه | متوسط (۳۸۰–۵۲۰) → اِه | بالا (>۵۲۰) → هِه
    if (f0 < 380) { S.neh += 26; S.owh += 22; }
    else if (f0 < 520) { S.eh += 26; S.eairh += 8; S.neh += 10; }
    else { S.heh += 28; S.eairh += 12; }

    // پایداری: خیلی پایدار → اوه (خواب) | ناپایدار → اِره (درد/نفخ)
    if (f0cv < 0.08) { S.owh += 24; S.neh += 14; }
    else if (f0cv < 0.18) { S.neh += 12; S.eh += 12; }
    else if (f0cv < 0.30) { S.eairh += 16; S.heh += 10; }
    else { S.eairh += 26; S.heh += 16; }

    // شدت: آرام → اوه/اِه | بلند → اِره/هِه
    if (rms < 0.03) { S.owh += 20; S.eh += 16; }
    else if (rms < 0.07) { S.neh += 20; S.eh += 12; }
    else { S.eairh += 24; S.heh += 14; }

    // روشنی
    if (bright < 900) { S.owh += 14; S.neh += 8; }
    else if (bright > 2200) { S.heh += 18; S.eairh += 10; }

    // الگوی برست
    if (bursts >= 3 && gapMs > 0 && gapMs < 400) { S.neh += 26; S.eh += 8; }
    else if (bursts <= 2 && gapMs >= 400) { S.owh += 16; S.eh += 10; }
    else if (bursts > 6) { S.eairh += 18; S.heh += 12; }

    // هارمونیسیتی پایین‌تر با صدای خشن = درد
    if (harm < 0.45) { S.eairh += 12; S.heh += 8; }

    const total = Object.keys(S).reduce(function (a, k) { return a + S[k]; }, 0) || 1;
    const ranked = Object.keys(S)
      .map(function (k) { return { key: k, score: S[k], conf: S[k] / total }; })
      .sort(function (a, b) { return b.score - a.score; });

    return {
      ok: true,
      top: ranked[0],
      ranked,
      // اگر اختلاف دو تای اول کم بود، صادقانه بگو
      uncertain: (ranked[0].score - ranked[1].score) < 6,
      features: {
        f0: Math.round(f0),
        stability: +(1 - Math.min(1, f0cv * 3)).toFixed(2),
        loudness: +Math.min(1, rms / 0.12).toFixed(2),
        brightness: Math.round(bright),
        bursts: bursts,
        gapMs: gapMs,
        seconds: +(all.length / SAMPLE_HZ).toFixed(1),
        harm: +harm.toFixed(2),
      },
    };
  }

  /* ---------- ضبط صدا ---------- */
  async function startRecording() {
    if (!global.MediaRecorder) return false;
    if (!stream) return false;
    chunks = [];
    try {
      recorder = new MediaRecorder(stream);
    } catch (e) { return false; }
    recorder.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
    recorder.start();
    return true;
  }
  function stopRecording() {
    return new Promise(function (resolve) {
      if (!recorder) return resolve(null);
      recorder.onstop = function () {
        const blob = new Blob(chunks, { type: (recorder && recorder.mimeType) || 'audio/webm' });
        recorder = null;
        resolve(URL.createObjectURL(blob));
      };
      try { recorder.stop(); } catch (e) { resolve(null); }
    });
  }

  /* فقط برای تست/دیباگ: تزریق فریم‌های شبیه‌سازی‌شده */
  function __injectFrames(frames) {
    F.frames = frames.map(function (f, i) {
      return {
        t: i * 40,
        rms: f.rms || 0,
        f0: f.f0 || 0,
        harm: f.harm == null ? 0 : f.harm,
        bright: f.bright || 0,
        inBand: 1,
        voiced: !!f.f0,
      };
    });
    return F.frames.length;
  }

  /* ---------- تاریخچهٔ گریه ---------- */
  const CRY_LOG = 'niniyar_crylog_v1';

  function saveEvent(det) {
    if (!det || !det.ok) return;
    try {
      const raw = localStorage.getItem(CRY_LOG);
      const list = raw ? JSON.parse(raw) : [];
      const now = new Date();
      list.push({
        ts: now.getTime(),
        iso: now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate(),
        hhmm: now.getHours() * 60 + now.getMinutes(),
        verdict: det.verdict,
        score: det.score,
        f0: det.details ? det.details.f0 : 0,
        seconds: det.seconds,
      });
      // سقف ۳۰۰ رکورد
      localStorage.setItem(CRY_LOG, JSON.stringify(list.slice(-300)));
    } catch (e) {}
  }

  function history() {
    try {
      const raw = localStorage.getItem(CRY_LOG);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  function clearHistory() {
    try { localStorage.removeItem(CRY_LOG); } catch (e) {}
  }

  global.CryAudio = {
    supported, supportedMic, start, stop, isRunning, __injectFrames,
    saveEvent, history, clearHistory,
    level, waves, liveReading,
    detectCry, classifyCry,
    analyze: function () {
      const d = detectCry();
      if (!d.ok) return d;
      if (d.verdict === 'not-cry') return d;
      const c = classifyCry(d);
      return Object.assign({}, d, { classify: c, top: c.top, ranked: c.ranked });
    },
    startRecording, stopRecording,
    CRY_F0_MIN, CRY_F0_MAX,
  };
})(window);
