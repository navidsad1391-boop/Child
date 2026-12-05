"""خطاهای ساخت APK را به‌صورت annotation در GitHub نشان می‌دهد."""
import re
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'build.log'
txt = open(path, encoding='utf-8', errors='replace').read()
lines = [l.rstrip() for l in txt.splitlines()]


def emit(level, line):
    print('::%s::%s' % (level, line.replace('%', '%25').lstrip()[:380]))


# بخش «What went wrong» مهم‌ترین جاست — کامل چاپش کن
idx = [i for i, l in enumerate(lines) if 'What went wrong' in l]
if idx:
    i = idx[0]
    for l in lines[i:i + 22]:
        if l.strip():
            emit('error', l)
else:
    key = [l for l in lines if re.search(r'(error:|FAILURE|Caused by|Execution failed)', l, re.I)]
    for l in (key or [l for l in lines if l.strip()])[-20:]:
        emit('error', l)
