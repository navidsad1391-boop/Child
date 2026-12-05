"""خطاهای ساخت APK را به‌صورت annotation در GitHub نشان می‌دهد."""
import re
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'build.log'
txt = open(path, encoding='utf-8', errors='replace').read()
lines = [l.rstrip() for l in txt.splitlines()]


def emit(level, line):
    print('::%s::%s' % (level, line.replace('%', '%25').lstrip()[:380]))


# ۱) خطاهای کامپایلر جاوا
java_err = [l for l in lines if re.search(r'\.java:\d+:\s*(error|warning)', l)]
for l in java_err[:25]:
    emit('error', l)

# ۲) خطاهای منبع/منیفست
other = [l for l in lines if re.search(r'^(e:|ERROR:|error:)', l.strip())]
for l in other[:15]:
    emit('error', l)

# ۳) بخش «What went wrong»
idx = [i for i, l in enumerate(lines) if 'What went wrong' in l]
if idx:
    for l in lines[idx[0]:idx[0] + 14]:
        if l.strip():
            emit('error', l)

if not java_err and not other and not idx:
    for l in [l for l in lines if l.strip()][-15:]:
        emit('error', l)
