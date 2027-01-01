"""Exact ASR number formatting regression, no model inference or network required."""
import unittest
from check_speech import differences


class TestSpeechNumbers(unittest.TestCase):
    def test_exact_german_number_tokens(self):
        numbers = "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig".split()
        for number, word in enumerate(numbers):
            with self.subTest(word=word):
                self.assertEqual(differences(f"Tippe auf die Zahl {word}.", f"Tippe auf die Zahl {number}."), [])
                self.assertEqual(differences(f"Die Zielzahl ist {number}.", f"Die Zielzahl ist {word}."), [])
                self.assertTrue(differences(f"Tippe auf die Zahl {word}.", f"Tippe auf die Zahl {(number + 1) % 21}."))

    def test_real_mismatches_remain_errors(self):
        self.assertTrue(differences("Tippe auf die Zahl zehn.", "Tippe auf die Zahl ziehen."))
        self.assertTrue(differences("Tippe auf die Zahl zwölf.", "Tippe auf die Teil zwölf."))
        self.assertTrue(differences("Die Zielzahl ist dreizehn.", "Die Zielzahl ist eins drei."))
        self.assertTrue(differences("Die Zielzahl ist zwanzig.", "Die Zielzahl ist zwei null."))
        self.assertTrue(differences("Tippe auf die Zahl fünfzehn.", "Tippe auf die Zahl fünfzehn gehen."))
        self.assertTrue(differences("Tippe auf die Zahl fünfzehn.", "Tippe auf die Zahl."))
        self.assertTrue(differences("Kamm", "komm"))

    def test_existing_word_equivalences_unchanged(self):
        self.assertEqual(differences("Schatztruhe", "Schatz truhe"), [])
        self.assertEqual(differences("Ra pun zel", "Rapunzel"), [])
        self.assertEqual(differences("Das ist richtig", "Dass ist richtig"), [])
        self.assertTrue(differences("Hallo", "Hallo Haus"))


if __name__ == "__main__":
    unittest.main()
