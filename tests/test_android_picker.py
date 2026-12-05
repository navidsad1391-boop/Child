"""Structural regression checks; device-level picker tests are still required."""
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANDROID = '{http://schemas.android.com/apk/res/android}'

class AndroidPickerTests(unittest.TestCase):
    def test_private_camera_provider(self):
        manifest = ET.parse(ROOT / 'android/app/src/main/AndroidManifest.xml').getroot()
        provider = manifest.find('./application/provider')
        self.assertEqual(provider.get(ANDROID + 'name'), 'androidx.core.content.FileProvider')
        self.assertEqual(provider.get(ANDROID + 'exported'), 'false')
        paths = ET.parse(ROOT / 'android/app/src/main/res/xml/file_paths.xml').getroot()
        self.assertEqual(paths.find('cache-path').get('path'), 'album-camera/')

    def test_picker_callbacks_and_content_access(self):
        java = (ROOT / 'android/app/src/main/java/ir/niniyar/app/MainActivity.java').read_text()
        for required in ('onShowFileChooser', 'setAllowContentAccess(true)', 'params.isCaptureEnabled()',
                         'MediaStore.EXTRA_OUTPUT', 'FileProvider.getUriForFile',
                         'FileChooserParams.parseResult', 'finishFileSelection(null)', 'REQ_PHOTO_CAMERA'):
            self.assertIn(required, java)

    def test_web_inputs_and_clear_action(self):
        page = (ROOT / 'index.html').read_text()
        js = (ROOT / 'js/app.js').read_text()
        self.assertIn('id="albumCam" accept="image/*" capture="environment"', page)
        self.assertIn('id="albumFile" accept="image/*"', page)
        self.assertIn('Album.clearPhoto()', page)
        self.assertIn('function clearPhoto()', js)

if __name__ == '__main__':
    unittest.main()
