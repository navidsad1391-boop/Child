/* ==========================================================================
   WHO Child Growth Standards — LMS evaluation
   Data: assets/who-data.js (monthly LMS tables 0–60 months, official WHO values)
   Method: z = ((X/M)^L − 1) / (L·S);  L = 0 → ln(X/M)/S
   ========================================================================== */
(function (global) {
  'use strict';

  const DATA = global.WHO_DATA;
  if (!DATA) throw new Error('WHO data missing');

  function erf(x) {
    // Abramowitz & Stegun 7.1.26, |ε| < 1.5e-7
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741,
      a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    const t = 1 / (1 + p * x);
    const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    return sign * y;
  }

  function normalCdf(z) {
    return 0.5 * (1 + erf(z / Math.SQRT2));
  }

  function zToPercentile(z) {
    return Math.max(0.01, Math.min(99.99, normalCdf(z) * 100));
  }

  /* Inverse normal CDF (Acklam) — needed to draw percentile curves from z */
  function percentileToZ(p) {
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687,
      138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866,
      66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838,
      -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996,
      3.754408661907416];
    const plow = 0.02425, phigh = 1 - plow;
    let q, r;
    p = p / 100;
    if (p < plow) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    if (p > phigh) {
      q = Math.sqrt(-2 * Math.log(1 - p));
      return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }

  function zToValue(z, L, M, S) {
    if (Math.abs(L) < 1e-9) return M * Math.exp(S * z);
    return M * Math.pow(1 + L * S * z, 1 / L);
  }

  const INDICATORS = {
    wfa: { label: 'وزن برای سن', unit: 'کیلوگرم', digits: 2 },
    lhfa: { label: 'قد برای سن', unit: 'سانتی‌متر', digits: 1 },
    hcfa: { label: 'دور سر برای سن', unit: 'سانتی‌متر', digits: 1 },
  };

  /* Interpolate LMS at fractional age in months (linear between monthly rows). */
  function lmsAt(indicator, sex, ageMonths) {
    const rows = DATA[indicator][sex];
    const maxM = rows.length - 1;
    const m = Math.max(0, Math.min(maxM, ageMonths));
    const lo = Math.floor(m);
    const hi = Math.min(maxM, lo + 1);
    const f = m - lo;
    const a = rows[lo], b = rows[hi];
    return [
      a[0] + (b[0] - a[0]) * f,
      a[1] + (b[1] - a[1]) * f,
      a[2] + (b[2] - a[2]) * f,
    ];
  }

  function zScore(indicator, sex, value, ageMonths) {
    const [L, M, S] = lmsAt(indicator, sex, ageMonths);
    let z;
    if (Math.abs(L) < 1e-9) z = Math.log(value / M) / S;
    else z = (Math.pow(value / M, L) - 1) / (L * S);
    return { z: z, l: L, m: M, s: S };
  }

  function medianAt(indicator, sex, ageMonths) {
    return lmsAt(indicator, sex, ageMonths)[1];
  }

  function classify(z) {
    if (z < -3) return { key: 'severely-low', label: 'کمبود شدید', tone: 'danger' };
    if (z < -2) return { key: 'low', label: 'کمتر از طبیعی', tone: 'warn' };
    if (z <= 2) return { key: 'normal', label: 'طبیعی', tone: 'ok' };
    if (z <= 3) return { key: 'high', label: 'بیش از طبیعی', tone: 'warn' };
    return { key: 'severely-high', label: 'بسیار بالا', tone: 'danger' };
  }

  function formatAge(months) {
    if (months < 1) {
      const days = Math.round(months * 30.4375);
      return days <= 0 ? 'بدو تولد' : 'چند روزه';
    }
    if (months < 24) {
      const m = Math.floor(months);
      const d = Math.round((months - m) * 30.4375);
      return d >= 15 ? 'چند ماه' : 'ماه';
    }
  }

  global.WHO = {
    INDICATORS,
    lmsAt, zScore, medianAt, classify,
    zToPercentile, percentileToZ, zToValue, normalCdf,
  };
})(window);
