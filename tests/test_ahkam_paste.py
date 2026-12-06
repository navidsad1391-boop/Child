"""Structural checks; Windows smoke test exercises the actual clipboard button."""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'ahkam-windows'

class AhkamPasteTests(unittest.TestCase):
    def test_paste_is_triggered_by_click_and_restricted_to_local_ui(self):
        html = (ROOT / 'index.html').read_text()
        ui = (ROOT / 'ui.js').read_text()
        main = (ROOT / 'main.js').read_text()
        self.assertIn('id="pasteCode"', html)
        self.assertIn("$('pasteCode').addEventListener('click'", ui)
        self.assertIn("onlyUi(event) ? (await clipboard.readText()).slice(0, 128)", main)
        self.assertIn('addEditMenu(web)', main)
        self.assertIn("role: 'paste'", main)
        self.assertIn("document.querySelector('#pasteCode').click()", main)

if __name__ == '__main__':
    unittest.main()
