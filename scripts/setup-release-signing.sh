#!/usr/bin/env bash
# Run only in the repository owner's private Codespace or computer, never in CI.
# This creates a long-lived signing identity; its backup must remain private.
set -euo pipefail
umask 077

REPO='navidsad1391-boop/Child'
KEY_DIR="$HOME/.niniyar-release-key"
KEYSTORE="$KEY_DIR/release.jks"
PASSWORD_FILE="$KEY_DIR/password.txt"
ALIAS='niniyar'

for cmd in gh keytool openssl awk tr; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ابزار لازم پیدا نشد: $cmd" >&2
    exit 1
  fi
done

# Verify the actual account can manage repo secrets before creating any key.
if ! gh api "repos/$REPO/actions/secrets/public-key" --silent; then
  echo 'این حساب اجازهٔ مدیریت رمزهای مخزن را ندارد؛ هیچ کلیدی ساخته نشد.' >&2
  exit 1
fi
if ! EXISTING=$(gh secret list --repo "$REPO"); then
  echo 'فهرست تنظیمات امن مخزن خوانده نشد؛ هیچ تغییری انجام نشد.' >&2
  exit 1
fi
for name in MYKET_KEYSTORE_B64 MYKET_KEYSTORE_PASSWORD MYKET_KEY_ALIAS MYKET_KEY_PASSWORD MYKET_SIGNING_CERT_SHA256; do
  if printf '%s\n' "$EXISTING" | awk '{print $1}' | grep -Fxq "$name"; then
    echo 'حداقل یکی از تنظیمات امضا وجود دارد؛ برای جلوگیری از عوض شدن کلید، هیچ تغییری انجام نشد.' >&2
    exit 1
  fi
done
if [ -e "$KEY_DIR" ]; then
  echo 'پوشهٔ کلید از قبل وجود دارد؛ برای جلوگیری از جایگزینی، عملیات متوقف شد.' >&2
  exit 1
fi

mkdir -m 700 "$KEY_DIR"
export NINIYAR_SIGNING_PASSWORD
NINIYAR_SIGNING_PASSWORD=$(openssl rand -hex 32)
printf '%s' "$NINIYAR_SIGNING_PASSWORD" > "$PASSWORD_FILE"
# :env keeps the password out of the command line arguments.
if ! keytool -genkeypair -keystore "$KEYSTORE" -alias "$ALIAS" \
  -keyalg RSA -keysize 3072 -validity 10950 -storetype PKCS12 \
  -storepass:env NINIYAR_SIGNING_PASSWORD -keypass:env NINIYAR_SIGNING_PASSWORD \
  -dname 'CN=Niniyar, O=Niniyar, C=IR' >/dev/null; then
  echo 'ساخت کلید کامل نشد. پوشهٔ خصوصی را نگه دارید و پیش از تلاش دوباره بررسی کنید.' >&2
  exit 1
fi
CERT=$(keytool -exportcert -keystore "$KEYSTORE" -alias "$ALIAS" \
  -storepass:env NINIYAR_SIGNING_PASSWORD | openssl dgst -sha256 | awk '{print $NF}')
if ! [[ "$CERT" =~ ^[0-9a-fA-F]{64}$ ]]; then
  echo 'اثر انگشت گواهی معتبر نیست؛ انتشار متوقف شد.' >&2
  exit 1
fi
printf '%s\n' "$CERT" > "$KEY_DIR/certificate-sha256.txt"

# Never print or commit the keystore or its password. If a secret write fails,
# keep the private local copy; silently creating a second key would break updates.
trap 'echo "ثبت کامل نشد. کلید خصوصی را نگه دارید؛ دوباره کلید نسازید و وضعیت تنظیمات امن را بررسی کنید." >&2' ERR
openssl base64 -A -in "$KEYSTORE" | gh secret set MYKET_KEYSTORE_B64 --repo "$REPO"
printf '%s' "$NINIYAR_SIGNING_PASSWORD" | gh secret set MYKET_KEYSTORE_PASSWORD --repo "$REPO"
printf '%s' "$ALIAS" | gh secret set MYKET_KEY_ALIAS --repo "$REPO"
printf '%s' "$NINIYAR_SIGNING_PASSWORD" | gh secret set MYKET_KEY_PASSWORD --repo "$REPO"
printf '%s' "$CERT" | gh secret set MYKET_SIGNING_CERT_SHA256 --repo "$REPO"
trap - ERR
unset NINIYAR_SIGNING_PASSWORD

echo 'کلید ثابت به‌صورت محرمانه تنظیم شد.'
echo "نسخهٔ پشتیبان خصوصی کلید و رمز در $KEY_DIR است؛ آن را در جای امن نگه دارید."
echo 'این پوشه را عمومی نکنید، در مخزن قرار ندهید و برای کسی نفرستید.'
