"""Synthetic signal fixtures only; no model download or pronunciation claim."""
import unittest
import numpy as np
from generate_phoneme import RATE, checked_pcm
from local_tts import QwenVoice

class PhonemeTest(unittest.TestCase):
    def test_signal(self):
        x = .15*np.sin(2*np.pi*220*np.arange(RATE)/RATE).astype(np.float32)
        self.assertEqual(len(checked_pcm(x,RATE)),RATE)
        for bad in (x[:8000],np.zeros(RATE),x*15,np.r_[x[:9000],np.zeros(5000),x[:9000]],np.tile(x,5),np.r_[x[:12000],np.nan]):
            with self.assertRaises(ValueError): checked_pcm(bad,RATE)
    def test_installed_route_instruction_only_when_supported(self):
        calls=[]
        class Fake:
            def generate_custom_voice(self,text,language,speaker,instruct=None,**kwargs):
                calls.append((text,language,speaker,instruct));return [np.zeros(24000)],24000
        voice=object.__new__(QwenVoice);voice.model=Fake();voice.model.model=type('Model',(),{'tts_model_size':'0b6'})()
        voice.synthesize_phoneme('Mmmmmm','m');self.assertEqual(calls[-1],('Mmmmmm','German','Serena',None))
        voice.model.model.tts_model_size='1b7';voice.synthesize_phoneme('Aaaaaaa','a-long');self.assertTrue(calls[-1][3])
        with self.assertRaises(ValueError): voice.synthesize_phoneme('Ein Wort','m')
if __name__=='__main__': unittest.main()
