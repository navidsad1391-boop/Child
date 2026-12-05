"""Release policy structural checks; real signing requires a private key in CI."""
import unittest
from pathlib import Path

WORKFLOW = (Path(__file__).resolve().parents[1] / '.github/workflows/build-apk.yml').read_text()

class ReleaseSigningTests(unittest.TestCase):
    def test_no_temporary_release_key(self):
        self.assertNotIn('keytool -genkeypair', WORKFLOW)
        for key in ('MYKET_KEYSTORE_B64', 'MYKET_KEYSTORE_PASSWORD', 'MYKET_KEY_ALIAS',
                    'MYKET_KEY_PASSWORD', 'MYKET_SIGNING_CERT_SHA256'):
            self.assertIn('secrets.' + key, WORKFLOW)
        self.assertIn('[ -z "$EXPECTED_CERT" ]', WORKFLOW)

    def test_certificate_and_version_are_checked_before_publish(self):
        self.assertLess(WORKFLOW.index('"$ACTUAL_CERT" != "$EXPECTED"'), WORKFLOW.index('actions/upload-artifact@v5'))
        self.assertLess(WORKFLOW.index('dump badging'), WORKFLOW.index('gh release create'))
        self.assertNotIn('gh release delete', WORKFLOW)
        self.assertIn('if gh release view "$TAG"', WORKFLOW)

if __name__ == '__main__':
    unittest.main()
