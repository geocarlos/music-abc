import unittest

import music_abc


class SmokeTest(unittest.TestCase):
    def test_version_exists(self) -> None:
        self.assertTrue(hasattr(music_abc, "__version__"))
        self.assertIsInstance(music_abc.__version__, str)


if __name__ == "__main__":
    unittest.main()
