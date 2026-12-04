/* ==========================================================================
   صدا — تولید صدای سفید با Web Audio، ضبط لالایی، تایمر خواب
   ========================================================================== */
(function (global) {
  'use strict';

  let ctx = null;
  let master = null;
  let current = null; // { id, nodes, stop }
  let playingId = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.45;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds, color) {
    const len = seconds * ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (color === 'brown') {
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.5;
      } else if (color === 'pink') {
        // simple 1/f approximation via leaky integrator mix
        last = 0.98 * last + 0.02 * white;
        d[i] = (white * 0.35 + last * 2.2);
      } else {
        d[i] = white;
      }
    }
    return buf;
  }

  function loopNoise(color, filterType, freq, q) {
    const buf = noiseBuffer(3, color);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    let node = src;
    if (filterType) {
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      if (q) f.Q.value = q;
      src.connect(f);
      node = f;
    }
    const g = ctx.createGain();
    g.gain.value = 0;
    node.connect(g).connect(master);
    // fade in
    g.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
    src.start();
    return { src, gain: g };
  }

  function rain() {
    const a = loopNoise('pink', 'highpass', 400, 0.4);
    const b = loopNoise('white', 'lowpass', 3200, 0.6);
    b.gain.gain.value = 0.35;
    return {
      stop() { a.src.stop(); b.src.stop(); },
    };
  }

  function ocean() {
    const src = loopNoise('brown', 'lowpass', 700, 0.5);
    // slow swell modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 0.35;
    lfo.connect(lfoGain);
    lfoGain.connect(src.gain.gain);
    lfo.start();
    return {
      stop() { src.src.stop(); lfo.stop(); },
    };
  }

  function heart() {
    // دو ضربه ملایم قلب با نویز فیلترشده زیر
    const base = loopNoise('brown', 'lowpass', 180, 0.7);
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 58;
    og.gain.value = 0;
    osc.connect(og).connect(master);
    osc.start();
    let t = 0;
    const beat = () => {
      if (!ctx) return;
      const now = ctx.currentTime;
      og.gain.cancelScheduledValues(now);
      og.gain.setValueAtTime(0, now);
      og.gain.linearRampToValueAtTime(0.5, now + 0.05);
      og.gain.linearRampToValueAtTime(0, now + 0.18);
      og.gain.linearRampToValueAtTime(0.32, now + 0.32);
      og.gain.linearRampToValueAtTime(0, now + 0.45);
      t = setTimeout(beat, 900); // ~66 bpm
    };
    beat();
    return {
      stop() { clearTimeout(t); base.src.stop(); osc.stop(); },
    };
  }

  function womb() {
    // نویز پایین زیر + ضربان آرام — شبیه محیط رحم
    const h = heart();
    const n = loopNoise('brown', 'lowpass', 320, 0.5);
    n.gain.gain.value = 0.5;
    return {
      stop() { h.stop(); n.src.stop(); },
    };
  }

  const SOUNDS = {
    rain: { title: 'باران', desc: 'صدای آرام باران', emoji: '🌧️', build: rain },
    ocean: { title: 'دریا', desc: 'موج‌های آرام', emoji: '🌊', build: ocean },
    heart: { title: 'ضربان قلب', desc: '۶۶ ضربه در دقیقه', emoji: '❤️', build: heart },
    womb: { title: 'صدای رحم', desc: 'نویز + ضربان', emoji: '🫧', build: womb },
  };

  function stop() {
    if (current) {
      try { current.stop(); } catch (e) {}
      current = null;
    }
    playingId = null;
  }

  function play(id) {
    if (!ensureCtx()) return false;
    if (playingId === id) { stop(); return false; }
    stop();
    const s = SOUNDS[id];
    if (!s) return false;
    current = s.build();
    playingId = id;
    return true;
  }

  function setVolume(v) {
    if (master) master.gain.setTargetAtTime(v / 100, ctx.currentTime, 0.1);
  }

  function isPlaying(id) { return playingId === id; }
  function activeId() { return playingId; }

  /* ---------- ضبط لالایی با میکروفون ---------- */
  let rec = null;
  let chunks = [];
  let recStream = null;

  function canRecord() {
    return !!(global.navigator && navigator.mediaDevices && global.MediaRecorder);
  }

  async function startRecording() {
    recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    rec = new MediaRecorder(recStream);
    chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.start();
  }

  function stopRecording() {
    return new Promise((resolve) => {
      if (!rec) return resolve(null);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        if (recStream) recStream.getTracks().forEach(t => t.stop());
        rec = null; recStream = null;
        resolve({ url, size: blob.size });
      };
      rec.stop();
    });
  }

  global.Sound = { SOUNDS, play, stop, setVolume, isPlaying, activeId, canRecord, startRecording, stopRecording, ensureCtx };
})(window);
