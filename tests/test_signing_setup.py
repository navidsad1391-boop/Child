"""Safety properties of the owner-run key setup helper."""
import unittest
from pathlib import Path

SCRIPT = (Path(__file__).resolve().parents[1] / 'scripts/setup-release-signing.sh').read_text()

class SigningSetupTests(unittest.TestCase):
    def test_permission_and_existing_key_checks_before_generation(self):
        create = SCRIPT.index('keytool -genkeypair')
        for check in ('actions/secrets/public-key', 'gh secret list', '[ -e "$KEY_DIR" ]'):
            self.assertLess(SCRIPT.index(check), create)
        self.assertIn('umask 077', SCRIPT)
        self.assertIn('"$HOME/.niniyar-release-key"', SCRIPT)

    def test_private_inputs_never_passed_as_gh_command_arguments(self):
        self.assertIn('-storepass:env NINIYAR_SIGNING_PASSWORD', SCRIPT)
        self.assertNotIn('--body "$NINIYAR_SIGNING_PASSWORD"', SCRIPT)
        for name in ('MYKET_KEYSTORE_B64', 'MYKET_KEYSTORE_PASSWORD', 'MYKET_KEY_ALIAS',
                     'MYKET_KEY_PASSWORD', 'MYKET_SIGNING_CERT_SHA256'):
            self.assertIn('gh secret set ' + name, SCRIPT)

if __name__ == '__main__':
    unittest.main()
