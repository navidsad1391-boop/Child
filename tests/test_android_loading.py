"""Structural checks for native load states; real device tests are also necessary."""
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NS = '{http://schemas.android.com/apk/res/android}'

class LoadingTests(unittest.TestCase):
    def test_loading_screen_has_progress_and_retry(self):
        root = ET.parse(ROOT / 'android/app/src/main/res/layout/activity_main.xml').getroot()
        views = {node.get(NS + 'id'): node for node in root.iter()}
        self.assertEqual(views['@+id/web'].get(NS + 'visibility'), 'invisible')
        for name in ('loadingOverlay', 'bar', 'loadingPercent', 'retryButton'):
            self.assertIn('@+id/' + name, views)
        self.assertEqual(views['@+id/retryButton'].get(NS + 'visibility'), 'gone')

    def test_failure_is_hidden_and_retry_loads_home(self):
        code = (ROOT / 'android/app/src/main/java/ir/niniyar/app/MainActivity.java').read_text()
        for part in ('onPageStarted', 'onPageFinished', 'onReceivedError', 'onReceivedHttpError',
                     'request.isForMainFrame()', 'chrome-error:', 'if (!loadFailed)',
                     'web.setVisibility(View.INVISIBLE)', 'retryButton.setOnClickListener',
                     'handler.cancel()', 'updateProgress(p)'):
            self.assertIn(part, code)
        strings = ET.parse(ROOT / 'android/app/src/main/res/values/strings.xml').getroot()
        message = strings.find("string[@name='load_error']").text
        self.assertNotIn('http', message.lower())

if __name__ == '__main__':
    unittest.main()
