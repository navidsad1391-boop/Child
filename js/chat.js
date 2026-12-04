/* ==========================================================================
   موتور گفت‌وگو (چت)
   یک دستیار واقعی که به داده‌های همین اپ دسترسی دارد: سن، رشد، واکسن، زردی، خواب، گریه.
   پارسر فارسی با تحمل غلط املایی، اعداد فارسی و کلمات محاوره‌ای.
   ========================================================================== */
(function (global) {
  'use strict';

  const fa = (s) => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

  /* ---------- normalization ---------- */
  function norm(text) {
    return String(text || '')
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/ي/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[\u200c\u200f\u200e]/g, ' ')
      .replace(/[،؛!؟?:]/g, ' ')
      .replace(/(\d)\.(?!\d)/g, '$1 ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function num(text) {
    const t = norm(text).replace(/٫/g, '.');
    const m = t.match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : NaN;
  }

  function has(t, words) {
    t = norm(t);
    return words.some(w => t.includes(norm(w)));
  }

  function pick(t, words) {
    t = norm(t);
    for (const w of words) if (t.includes(norm(w))) return w;
    return null;
  }

  /* ---------- formatters ---------- */
  function card(title, body, tone) {
    return { type: 'card', title, body, tone: tone || 'info' };
  }
  function text(body) { return { type: 'text', body }; }
  function actions(list) { return { type: 'actions', items: list }; }

  /* ---------- intent handlers ---------- */
  const HANDLERS = [
    /* ===== سلام / کمک ===== */
    {
      id: 'greet',
      test: (t) => /^(سلام|درود|هی|hi|hello|صبح بخیر|شب بخیر|خوبی)/.test(norm(t)) || norm(t).length < 3,
      run: (t, ctx) => {
        const name = ctx.child.name ? ctx.child.name : 'کوچولوی شما';
        const age = ctx.ageLabel();
        return {
          replies: [
            text('سلام! 👋 من دستیار نی‌نی‌یار هستم.'),
            text('الان ' + name + ' حدوداً ' + age + ' سن دارد' + (ctx.lastMeasure() ? ' و آخرین وزن ثبت‌شده ' + fa(ctx.lastMeasure().weight.toFixed(2)) + ' کیلوگرم است' : '') + '.'),
            text('می‌توانم دربارهٔ رشد و وزن، واکسن‌ها، زردی، گریه و خواب کمک کنم. یا کافی است وضعیت امروز را بگویید.'),
          ],
          actions: [
            { label: '📈 وضعیت رشد', q: 'وضعیت رشد چطوره؟' },
            { label: '💉 واکسن بعدی', q: 'واکسن بعدی کیه؟' },
            { label: '👁️ زردی نوزاد', q: 'زردی داره چیکار کنم' },
            { label: '😭 گریه می‌کنه', q: 'گریه کردنش طبیعیه' },
          ],
        };
      },
    },

    /* ===== وزن / قد / رشد ===== */
    {
      id: 'growth',
      test: (t) => has(t, [' وزن', 'وزن ', 'رشد', 'قد ', 'قدش', 'دور سر', 'لاغر', 'چاق', 'کمبود وزن', 'نمودار']) || /^(وزن|رشد)/.test(norm(t)),
      run: (t, ctx) => {
        const replies = [];
        const last = ctx.lastMeasure();
        const weightOnly = has(t, ['وزن', 'لاغر', 'چاق', 'کمبود']);

        if (!last) {
          return {
            replies: [
              text('هنوز اندازه‌ای برای ' + (ctx.child.name || 'کودک') + ' ثبت نشده.'),
              text('از بخش «📈 رشد» وزن و قد را وارد کنید؛ تا z-score و صدک دقیق WHO را برایتان حساب کنم.'),
            ],
            actions: [{ label: '📈 برو به رشد', go: 'growth' }],
          };
        }

        const age = ctx.ageMonths(last.date);
        const sex = ctx.child.sex || 'male';
        if (last.weight) {
          const z = ctx.who.zScore('wfa', sex, last.weight, age);
          const cls = ctx.who.classify(z.z);
          const pct = Math.round(ctx.who.zToPercentile(z.z));
          replies.push(card(
            'وزن برای سن',
            'وزن ' + fa(last.weight.toFixed(2)) + ' کیلوگرم در ' + fa(Math.floor(age)) + ' ماهگی\n' +
            'z-score: ' + fa(z.z.toFixed(1)) + ' • صدک ' + fa(pct) + '\nوضعیت: ' + cls.label,
            cls.tone
          ));
          if (z.z < -2) replies.push(text('⚠️ وزن پایین‌تر از محدوده طبیعی WHO است. این را با پزشک اطفال مطرح کنید — به‌ویژه اگر کاهش وزن یا تغذیه ضعیف هم دارد.'));
          else if (z.z > 2) replies.push(text('وزن بالاتر از محدوده معمول است؛ اگر شیردهی/تغذیه زیاد است با پزشک بررسی کنید.'));
          else replies.push(text('✅ وزن در محدوده طبیعی است.'));
        }
        if (last.height) {
          const z = ctx.who.zScore('lhfa', sex, last.height, age);
          const cls = ctx.who.classify(z.z);
          replies.push(card(
            'قد برای سن',
            'قد ' + fa(last.height.toFixed(1)) + ' سانتی‌متر\n' +
            'z-score: ' + fa(z.z.toFixed(1)) + ' • صدک ' + fa(Math.round(ctx.who.zToPercentile(z.z))) + '\nوضعیت: ' + cls.label,
            cls.tone
          ));
          if (z.z < -2) replies.push(text('⚠️ قد پایین‌تر از محدوده طبیعی است. با پزشک دربارهٔ تغذیه و رشد استخوان مشورت کنید.'));
        }
        const trend = ctx.weightTrend();
        if (trend) replies.push(text('روند: ' + trend));
        replies.push(text('این را در نظر بگیرید که ابزار آموزشی است و تشخیص قطعی نیست.'));
        return { replies, actions: [{ label: '📈 نمودار کامل', go: 'growth' }, { label: '🎤 وزن جدید ثبت کنم', q: 'چطور وزن ثبت کنم' }] };
      },
    },

    /* ===== واکسن ===== */
    {
      id: 'vaccine',
      test: (t) => has(t, ['واکسن', 'واکسین', 'تلقیح', 'پنجگانه', 'پنج گانه', 'mmr', 'فلج اطفال', 'روتاویروس', 'پنوموکوک', 'سرخک', 'بدو تولد']),
      run: (t, ctx) => {
        const up = ctx.vaccineUpcoming(3);
        if (!up.length) return { replies: [text('✅ همهٔ نوبت‌های برنامهٔ کشوری که برای ' + (ctx.child.name || 'کودک') + ' لازم است ثبت شده — کارتان درست است!')] };
        const replies = [];
        const overdue = up.filter(u => u.daysUntil < 0);
        if (overdue.length) {
          replies.push(card('نوبت‌های عقب‌افتاده', overdue.map(u => u.label + ' — ' + fa(Math.abs(u.daysUntil)) + ' روز گذشته').join('\n'), 'warn'));
          replies.push(text('تأخیر واکسن را جبرانی کنید؛ بیشتر واکسن‌ها نیاز به شروع مجدد ندارند. کارت واکسن را به مرکز بهداشت ببرید. روتاویروس سقف سنی دارد و باید سریع‌تر بررسی شود.'));
        }
        const next = up.find(u => u.daysUntil >= 0);
        if (next) {
          replies.push(card('نوبت بعدی', next.label + '\n' + next.shots.join('، ') + '\n' + fa(next.daysUntil) + ' روز مانده (' + ctx.jalali.format(next.due) + ')', 'info'));
        }
        return { replies, actions: [{ label: '💉 فهرست کامل واکسن‌ها', go: 'vaccine' }] };
      },
    },

    /* ===== زردی (دستی) ===== */
    {
      id: 'jaundice',
      test: (t) => has(t, ['زردی', 'زرد شد', 'زرده', 'یرقان', 'بیلی', 'چشم زرد', 'پوست زرد']),
      run: (t, ctx) => {
        const replies = [
          text('برای بررسی زردی، سه چیز مهم است: سن نوزاد، ساعت تولد و ناحیه‌ای که زرد است.'),
          card('نکات سریع زردی', '• زردی در ۲۴ ساعت اول تولد همیشه غیرطبیعی است\n• زردی تا کف دست و پا اورژانس است\n• تغذیهٔ مکرر با شیر مادر به دفع بیلی‌روبین کمک می‌کند\n• بی‌حالی و تغذیهٔ ضعیف همراه با زردی = مراجعه فوری', 'warn'),
          text('می‌توانم با دوربین رنگ پوست را بسنجم یا با آستانه‌های رسمی AAP 2022 ارزیابی کنم.'),
        ];
        return { replies, actions: [{ label: '📷 با دوربین بسنج', go: 'jaundice', tab: 'camera' }, { label: '🔢 محاسبه با عدد', go: 'jaundice', tab: 'calc' }] };
      },
    },

    /* ===== گریه ===== */
    {
      id: 'cry',
      test: (t) => has(t, ['گریه', 'گریه‌', 'شیون', 'بی‌قرار', 'بغض', 'گریه کردن', 'کولیک', 'نفخ', 'دل درد']),
      run: (t, ctx) => {
        const replies = [];
        if (has(t, ['کولیک', 'نفخ', 'دل درد'])) {
          replies.push(card('کولیک و نفخ', 'کولیک: گریهٔ شدید بیش از ۳ ساعت در روز و بیش از ۳ روز در هفته در نوزاد سالم.\nمعمولاً از ۲ هفته تا ۴ ماهگی و خودبه‌خود بهتر می‌شود.', 'warn'));
          replies.push(text('کارهای مؤثر: ماساژ دورانی شکم در جهت عقربه ساعت، حرکت دوچرخه‌ای پاها، آروغ گرفتن پس از شیر، صدای سفید ملایم، قنداق کردن.'));
        } else {
          replies.push(text('گریهٔ نوزاد آواهای متفاوتی دارد. می‌توانم با گوش‌دادن به صدا، نزدیک‌ترین آوا را تشخیص بدهم.'));
          replies.push(card('پنج آوای گریه (دانستان)', '«نِه» گرسنگی · «اُوه» خواب · «اِره» نفخ · «اِه» آروغ · «هِه» ناراحتی پوستی/دما', 'info'));
        }
        replies.push(text('اگر گریه با تب، بی‌حالی، استفراغ مکرر یا تنفس تند همراه است، فوراً پزشک.'));
        return { replies, actions: [{ label: '🎤 با صدا تحلیل کن', go: 'cry', tab: 'mic' }, { label: '🖐️ دستی انتخاب کن', go: 'cry', tab: 'manual' }] };
      },
    },

    /* ===== خواب ===== */
    {
      id: 'sleep',
      test: (t) => has(t, ['خواب', 'خوابیده', 'بیدار', 'چرت', 'بی‌خواب', 'شب بیدار', 'بیخواب']),
      run: (t, ctx) => {
        const st = ctx.sleepStats();
        const age = ctx.ageMonths(new Date());
        const target = age < 3 ? 16 : age < 12 ? 14 : 12;
        const replies = [];
        if (st && st.count) {
          replies.push(card('خواب امروز', fa(st.hours.toFixed(1)) + ' ساعت در ' + fa(st.count) + ' چرت\nمحدوده معمول این سن: حدود ' + fa(target) + ' ساعت در شبانه‌روز', st.hours >= target - 3 ? 'ok' : 'warn'));
        } else {
          replies.push(text('امروز هنوز چرتی ثبت نشده. می‌توانم با تایمر خواب ثبت کنم.'));
        }
        replies.push(card('خواب ایمن', '• همیشه به پشت\n• سطح صاف و سفت، بدون بالش و پتو\n• اتاق ۲۱–۲۲ درجه\n• اتاق مشترک تا ۶ ماه، بدون تخت مشترک\n• بدون دود و عطر', 'info'));
        return { replies, actions: [{ label: '💤 بخش خواب', go: 'sleep' }, { label: '🎵 صدای سفید', go: 'sleep', tab: 'white' }] };
      },
    },

    /* ===== تب ===== */
    {
      id: 'fever',
      test: (t) => has(t, ['تب', 'دما', 'حرارت', 'گرم شده', 'تب داره']),
      run: (t, ctx) => {
        const replies = [
          card('تب در نوزاد', 'زیر ۳ ماه: تب ۳۸ درجه یا بیشتر = اورژانس، همان روز پزشک.\n۳ تا ۶ ماه: ۳۹ درجه یا بیشتر = مراجعه.\nبالای ۶ ماه: تب بالا با بی‌حالی، تشنج یا تنفس تند = مراجعه فوری.', 'danger'),
          text('اندازه‌گیری مقعدی دقیق‌ترین روش در نوزاد است. پاشویه با آب ولرم (نه سرد) و لباس سبک کمک می‌کند.'),
          text('هرگز آسپرین به کودک ندهید. استامینوفن یا ایبوپروفن فقط با دوز مناسب سن و وزن و دستور پزشک.'),
        ];
        return { replies, actions: [{ label: '🚨 موارد اورژانسی', q: 'موارد اورژانسی چیه' }, { label: '💊 دوز دارو', q: 'دوز استامینوفن چقدره' }] };
      },
    },

    /* ===== تغذیه ===== */
    {
      id: 'feeding',
      test: (t) => has(t, ['شیر', 'شیردهی', 'تغذیه', 'شیشه', 'غذا', 'شیر خشک', 'مکمل']),
      run: (t, ctx) => {
        const age = ctx.ageMonths(new Date());
        const replies = [
          card('تغذیه در این سن', age < 6
            ? 'تا ۶ ماه: فقط شیر مادر (یا شیر خشک مناسب).\n۸–۱۲ بار شیردهی در شبانه‌روز.\n۶–۸ پوشک خیس در روز یعنی شیر کافی است.'
            : 'پس از ۶ ماه: شیر مادر + غذای کمکی.\nغذای کمکی را از یک قاشق شروع و به تدریج اضافه کنید.\nهر مادهٔ جدید را ۳ روز جدا امتحان کنید.', 'info'),
          text('به کارت رشد نگاه کنید؛ روند وزن مهم‌تر از یک عدد تنهاست.'),
        ];
        return { replies, actions: [{ label: '📈 روند وزن', q: 'روند وزنم چطوره' }] };
      },
    },

    /* ===== پوشک ===== */
    {
      id: 'diaper',
      test: (t) => has(t, ['پوشک', 'ادرار', 'مدفوع', 'پیپی', 'دستشویی', 'اسهال', 'یبوست']),
      run: () => ({
        replies: [
          card('پوشک و دفع', '۶–۸ پوشک خیس در روز در هفته‌های اول طبیعی است.\nمدفوع شیری، زرد خردلی و شل تا چند بار در روز در شیرخواران طبیعی است.', 'info'),
          text('⚠️ مراجعه به پزشک: مدفوع خونی یا سیاه، ادرار بسیار کم و غلیظ، استفراغ سبز، یا خشکی شدید پوست.'),
        ],
      }),
    },

    /* ===== تکامل ===== */
    {
      id: 'milestone',
      test: (t) => has(t, ['تکامل', 'مرحله', 'غلت', 'نشستن', 'خزیدن', 'راه رفتن', 'راه میره', 'راه می‌رود', 'حرف زدن', 'کلمه', 'دندان', 'کی راه', 'کی حرف', 'کی میشینه', 'کی می‌نشیند']),
      run: (t, ctx) => ({
        replies: [
          card('نقاط عطف تکامل', '۲ ماه: لبخند اجتماعی، دنبال کردن چهره\n۴ ماه: کنترل سر، خندهٔ بلند\n۶ ماه: غلت زدن، نشستن با کمک\n۹ ماه: نشستن مستقل، خزیدن\n۱۲ ماه: ایستادن با تکیه، اولین کلمه\n۱۸ ماه: چند کلمه، راه رفتن مستقل', 'info'),
          text('هر کودک سرعت خودش را دارد. اگر مهارتی را از دست داد یا در ۱۸ ماهگی کلمه‌ای نگفت، با پزشک مشورت کنید.'),
        ],
        actions: [{ label: '📈 رشد و وزن', q: 'وضعیت رشد چطوره' }],
      }),
    },

    /* ===== اورژانس ===== */
    {
      id: 'emergency',
      test: (t) => has(t, ['اورژانس', '۱۱۵', 'خطر', 'تشنج', 'بی‌حال', 'نفس نمی', 'کبود', 'آبی شده', 'خون']),
      run: () => ({
        replies: [
          card('🚨 اورژانس — فوراً ۱۱۵', '• تب بالای ۳۸ در نوزاد زیر ۳ ماه\n• تنفس سخت، ناله یا رنگ آبی لب‌ها\n• بی‌حالی شدید یا عدم پاسخ به تحریک\n• تشنج\n• استفراغ سبز یا خونی\n• زردی تا کف پا', 'danger'),
          text('اگر هر یک از این علائم هست، منتظر تحلیل اپ نمانید.'),
        ],
      }),
    },

    /* ===== دارو ===== */
    {
      id: 'meds',
      test: (t) => has(t, ['دوز', 'استامینوفن', 'ایبوپروفن', 'قطره', 'شربت', 'دارو']),
      run: (t, ctx) => {
        const last = ctx.lastMeasure();
        const w = last && last.weight ? last.weight : null;
        const replies = [text('دوز دارو باید همیشه توسط پزشک یا داروساز تعیین شود — نه با اپ.')];
        if (w) {
          replies.push(text('وزن فعلی ثبت‌شده ' + fa(w.toFixed(2)) + ' کیلوگرم است؛ همین عدد را به پزشک بگویید تا دوز دقیق را حساب کند.'));
        }
        replies.push(card('نکات ایمنی دارو', '• آسپرین به کودک زیر ۱۶ سال ندهید\n• استامینوفن هر ۴–۶ ساعت و حداکثر ۵ نوبت در ۲۴ ساعت (طبق دستور)\n• ایبوپروفن برای زیر ۶ ماه توصیه نمی‌شود\n• قطرهٔ بینی نوزاد فقط با تجویز', 'warn'));
        return { replies };
      },
    },

    /* ===== پروفایل / سن ===== */
    {
      id: 'profile',
      test: (t) => has(t, ['سن', 'چند ماه', 'چند سال', 'تولد', 'اسمش', 'اسمش چیه', 'پروفایل', 'مشخصات']),
      run: (t, ctx) => ({
        replies: [
          card('مشخصات', 'نام: ' + (ctx.child.name || '—') + '\nسن: ' + ctx.ageLabel() + '\nتاریخ تولد: ' + (ctx.child.birth ? ctx.jalali.format(ctx.child.birth) : 'ثبت نشده') + (ctx.child.gestationalWeeks ? '\nسن حاملگی: ' + fa(ctx.child.gestationalWeeks) + ' هفته' : ''), 'info'),
        ],
        actions: [{ label: '👤 پروفایل', go: 'profile' }],
      }),
    },

    /* ===== خواب/واکسن/رشد: "چیکار کنم" عمومی ===== */
    {
      id: 'help',
      test: (t) => has(t, ['چیکار', 'چه کنم', 'کمک', 'راهنما', 'چطور', 'چگونه']),
      run: () => ({
        replies: [
          text('بگویید دربارهٔ چه چیزی کمک می‌خواهید:'),
          text('• «وزن ۸ کیلو داره» → ارزیابی رشد\n• «واکسن بعدی چیه» → برنامهٔ واکسن\n• «زردی داره» → ارزیابی زردی با دوربین\n• «گریه می‌کنه» → تحلیل صدا\n• «خوابش کمه» → بررسی خواب'),
        ],
        actions: [{ label: '📈 رشد', q: 'وضعیت رشد چطوره' }, { label: '💉 واکسن', q: 'واکسن بعدی کیه' }],
      }),
    },
  ];

  /* ثبت اندازه از داخل چت: "وزن ۸.۵" یا "قد ۷۰" */
  function tryMeasure(t, ctx) {
    const tt = norm(t).replace(/٫/g, '.');
    const wm = tt.match(/(?:وزن|w)\s*(?:ش\s*)?(\d+(?:\.\d+)?)/);
    const hm = tt.match(/(?:قد|قدش|c)\s*(?:ش\s*)?(\d+(?:\.\d+)?)/);
    if (!wm && !hm) return null;
    const weight = wm ? parseFloat(wm[1]) : null;
    const height = hm ? parseFloat(hm[1]) : null;
    if (weight !== null && (weight < 0.5 || weight > 60)) return null;
    if (height !== null && (height < 25 || height > 180)) return null;
    return { weight, height };
  }

  /**
   * پاسخ به یک پیام
   * @param {string} textInput
   * @param {object} ctx  سرویس‌های اپ
   * @returns {object} { replies: [...], actions: [...] }
   */
  function respond(textInput, ctx) {
    const t = norm(textInput);
    if (!t) return { replies: [text('یک سؤال بنویسید یا از دکمه‌ها استفاده کنید.')] };

    // ۱) اگر عدد اندازه داشت → ثبت اندازه پیشنهاد بده
    const m = tryMeasure(t, ctx);
    if (m) {
      return { type: 'measure', data: m };
    }

    // ۲) انتخاب intent با بالاترین تطابق
    let best = null, bestScore = -1;
    HANDLERS.forEach(h => {
      try {
        if (h.test(t)) {
          // اولویت به intentهای خاص‌تر با طولانی‌تر بودن تابع
          const score = h.id === 'growth' || h.id === 'vaccine' || h.id === 'cry' || h.id === 'jaundice' ? 2 : 1;
          if (score > bestScore) { best = h; bestScore = score; }
        }
      } catch (e) {}
    });

    if (best) {
      try { return best.run(t, ctx) || { replies: [text('متوجه نشدم؛ دوباره بگویید.')] }; }
      catch (e) { return { replies: [text('خطایی رخ داد. دوباره تلاش کنید.')] }; }
    }

    // ۳) پاسخ پیش‌فرض
    return {
      replies: [
        text('متأسفم، این را مطمئن نمی‌دانم.'),
        text('می‌توانم دربارهٔ این موضوعات کمک کنم: رشد و وزن، واکسن، زردی، گریه، خواب، تب، تغذیه، پوشک و تکامل.'),
        text('برای موضوعات پزشکی خاص، بهترین کار مشورت با پزشک کودک است.'),
      ],
      actions: [
        { label: '📈 رشد', q: 'وضعیت رشد چطوره' },
        { label: '💉 واکسن', q: 'واکسن بعدی کیه' },
        { label: '👁️ زردی', q: 'زردی داره' },
        { label: '😭 گریه', q: 'گریه می‌کنه' },
      ],
    };
  }

  global.ChatEngine = { respond, norm, num };
})(window);
