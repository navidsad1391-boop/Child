"""خطاهای ساخت APK را به‌صورت annotation در GitHub نشان می‌دهد.
لاگ کامل در دسترس نیست، پس مهم‌ترین خطوط خودشان error می‌شوند."""
import re
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'build.log'
try:
    txt = open(path, encoding='utf-8', errors='replace').read()
except OSError as e:
    print('::error::build.log خوانده نشد: %s' % e)
    sys.exit(0)

lines = [l.rstrip() for l in txt.splitlines() if l.strip()]
if not lines:
    print('::error::گِرِدل هیچ خروجی‌ای نداد (build.log خالی است)')
    sys.exit(0)

key = [l for l in lines if re.search(
    r'(error:|FAILURE|What went wrong|Caused by|Execution failed|Unsupported class|Could not|A problem occurred)',
    l, re.I)]
picked = (key or lines)[-20:]
for l in picked:
    safe = l.replace('%', '%25').replace('\r', '').lstrip()[:380]
    print('::error::' + safe)

if not key:
    print('::error::علت دقیق در لاگ نبود — ۱۵ خط آخر:')
    for l in lines[-15:]:
        print('::error::' + l.replace('%', '%25').lstrip()[:380])
