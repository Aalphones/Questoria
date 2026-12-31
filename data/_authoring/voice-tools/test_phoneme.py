"""Synthetic signal fixtures only; no model download or pronunciation claim."""
import unittest
import contextlib
import io
import sys
import types
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory
import numpy as np
from generate_phoneme import RATE, checked_pcm, SignalError, runtime_reason, main, DIAG_PREFIX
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
    def test_exact_signal_reasons(self):
        x = .15*np.sin(2*np.pi*220*np.arange(RATE)/RATE).astype(np.float32)
        variants = [(x, 16000, 'qa_sample_rate'), (x[:0],RATE,'qa_empty'), (np.r_[x[:12000],np.nan],RATE,'qa_nonfinite'),
                    (np.tile(x,9),RATE,'qa_raw_duration'),(np.zeros(RATE),RATE,'qa_silent'),(x[:10000],RATE,'qa_too_short'),
                    (np.tile(x,5),RATE,'qa_too_long'),(x*.10,RATE,'qa_weak_peak'),(x*15,RATE,'qa_clipping'),
                    (np.r_[x[:9000],np.zeros(5000),x[:9000]],RATE,'qa_interrupted')]
        for samples,rate,expected in variants:
            with self.subTest(expected=expected), self.assertRaisesRegex(SignalError, '^'+expected+'$'):
                checked_pcm(samples,rate)
    def test_real_main_diagnostic_splits_runtime_from_quality(self):
        x = .15*np.sin(2*np.pi*220*np.arange(RATE)/RATE).astype(np.float32)
        with TemporaryDirectory() as tmp:
            out=Path(tmp)/'test.wav'
            args=['generate_phoneme.py','--phoneme','m','--text','Mmmmmm','--out',str(out)]
            class FakeVoice:
                def __init__(self, _): pass
                def synthesize_phoneme(self, *args):
                    # Stand-in for optional third-party stderr before actual failure.
                    print('SoX not found; private path /secret/token', file=sys.stderr)
                    return x[:10000], RATE
            dummy=types.ModuleType('local_tts');dummy.QwenVoice=FakeVoice
            with patch.dict(sys.modules,{'local_tts':dummy}),patch.object(sys,'argv',args),contextlib.redirect_stderr(io.StringIO()) as err:
                with self.assertRaises(SystemExit) as result: main()
                self.assertEqual(result.exception.code,3)
                self.assertIn(DIAG_PREFIX+'qa_too_short',err.getvalue())
                self.assertFalse(out.exists())
            def failed(self,*args): raise ValueError('private /secret/token')
            FakeVoice.synthesize_phoneme=failed
            with patch.dict(sys.modules,{'local_tts':dummy}),patch.object(sys,'argv',args),contextlib.redirect_stderr(io.StringIO()) as err:
                with self.assertRaises(SystemExit) as result: main()
                self.assertEqual(result.exception.code,4)
                self.assertEqual(err.getvalue().strip(),DIAG_PREFIX+'runtime_synthesis_failed')
                self.assertFalse(out.exists())
            def good(self,*args): return x,RATE
            FakeVoice.synthesize_phoneme=good
            with patch.dict(sys.modules,{'local_tts':dummy}),patch.object(sys,'argv',args): main()
            self.assertTrue(out.exists())
        self.assertEqual(runtime_reason(FileNotFoundError(2,'missing','/usr/bin/sox'),'synthesis'),'runtime_sox_missing')
        self.assertEqual(runtime_reason(RuntimeError('SoX not found'),'synthesis'),'runtime_synthesis_failed')
        self.assertEqual(runtime_reason(ModuleNotFoundError(name='torch'),'model'),'runtime_dependency_torch')
        self.assertEqual(runtime_reason(ModuleNotFoundError(name='secret-token'),'model'),'runtime_dependency_import')
if __name__=='__main__': unittest.main()
