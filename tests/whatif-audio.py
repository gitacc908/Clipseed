"""Run with the Studio interpreter. No voice model or GPU needed."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.whatif_voice import after_count_in, chunks


class PickupTest(unittest.TestCase):
    def test_keep_the_whole_reply(self):
        def tone(ms, volume):
            return np.full(ms * 24, volume, dtype="<i2").tobytes()
        one = tone(290, 1500)
        reply = tone(240, -2350) + tone(112, 150)
        pcm = one + tone(240, 0) + reply
        self.assertEqual(after_count_in(pcm, 24000), tone(100, 0) + reply)
        for bad in (one + tone(90, 0) + reply, one + tone(590, 0),
                    tone(550, 0) + reply, one + reply):
            self.assertIsNone(after_count_in(bad, 24000))

    def test_chunking_does_not_drop_the_final_word(self):
        for lang, text, maximum in [
            ("zh", "他站在这儿。" * 50, 68),
            ("en", "I could have asked. " * 50 + "Sorry.", 208),
            ("fr", "J’aurais dû demander. " * 50 + "Désolée.", 208),
        ]:
            parts = list(chunks(text, lang))
            self.assertLessEqual(max(map(len, parts)), maximum)
            self.assertEqual("".join(parts).replace(" ", ""), text.replace(" ", ""))


if __name__ == "__main__":
    unittest.main()
