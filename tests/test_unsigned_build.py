"""Checks for the separate owner-signing workflow."""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = (ROOT / '.github/workflows/build-unsigned-apk.yml').read_text()

class UnsignedBuildTests(unittest.TestCase):
    def test_unsigned_only_and_release_unique(self):
        for part in ('app-release-unsigned.apk', 'apksigner" verify', 'zipalign" -c',
                     'versionCode=', 'versionName=', 'unsigned-v${VERSION_NAME}', '--prerelease'):
            self.assertIn(part, WORKFLOW)
        self.assertNotIn('apksigner" sign', WORKFLOW)
        self.assertNotIn('gh release delete', WORKFLOW)
        self.assertIn('این فایل عمداً بدون امضاست و مستقیماً نصب نمی‌شود', WORKFLOW)

    def test_versions_match(self):
        gradle = (ROOT / 'android/app/build.gradle').read_text()
        self.assertIn('versionName "1.0.6"', gradle)
        self.assertIn('versionCode 7', gradle)
        self.assertIn("default: '1.0.6'", WORKFLOW)
        self.assertIn("default: '7'", WORKFLOW)

if __name__ == '__main__':
    unittest.main()
