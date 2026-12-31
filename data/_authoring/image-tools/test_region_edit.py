import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw
from region_edit import load_inputs, plan, prepare, compose

class RegionEditTests(unittest.TestCase):
    def setUp(self):
        self.source = Image.new("RGBA", (120, 80), (72, 13, 144, 0))
        ImageDraw.Draw(self.source).rectangle((15,5,72,65), fill=(42,29,100,131))
        self.mask = Image.new("L", self.source.size)
        ImageDraw.Draw(self.mask).rectangle((0,35,41,79), fill=255)

    def test_exact_outside_and_crop(self):
        p = plan(self.source, self.mask)
        self.assertLess(p["crop"][0], 0)
        crop, guide = prepare(self.source, self.mask, p)
        self.assertEqual(crop.size, guide.size)
        self.assertEqual(guide.getextrema(), (0,255))
        edited = Image.new("RGBA", crop.size, (255,240,7,128))
        result = compose(self.source, self.mask, p, edited)
        self.assertEqual(result.size, self.source.size)
        for i, (src, dst, mask) in enumerate(zip(self.source.getdata(), result.getdata(), self.mask.getdata())):
            if not mask: self.assertEqual(src, dst, f"Protected pixel {i}")
        self.assertNotEqual(result.getpixel((20,65)), self.source.getpixel((20,65)))
        with tempfile.TemporaryDirectory() as d:
            out = Path(d)/"out.png"
            result.save(out)
            with Image.open(out) as decoded:
                self.assertEqual(decoded.tobytes(), result.tobytes())

    def test_reject_wrong_alpha_dimensions_plan(self):
        p = plan(self.source, self.mask)
        with self.assertRaises(ValueError): compose(self.source,self.mask,p,Image.new("RGB",(512,512)))
        with self.assertRaises(ValueError): compose(self.source,self.mask,p,Image.new("RGBA",(513,513)))
        with self.assertRaises(ValueError): compose(self.source,self.mask,{**p,"crop":[0,0,2,2]},Image.new("RGBA",(512,512)))
        changed = self.source.copy()
        changed.putpixel((110,5),(0,0,0,0))
        with self.assertRaises(ValueError): compose(changed,self.mask,p,Image.new("RGBA",(512,512)))

    def test_budget(self):
        src = Image.new("RGBA",(1400,1400),"white")
        mask = Image.new("L",src.size)
        ImageDraw.Draw(mask).rectangle((100,100,1300,1300),fill=255)
        p = plan(src,mask)
        self.assertEqual(p["native_size"] % 16,0)
        self.assertLessEqual(p["native_size"]**2,2_000_000)
        with self.assertRaises(ValueError): plan(src,mask,2_000_001)

    def test_input_validation(self):
        with tempfile.TemporaryDirectory() as d:
            s,m = Path(d)/"source.png",Path(d)/"mask.png"
            self.source.save(s); self.mask.save(m)
            self.assertEqual(load_inputs(s,m)[1].tobytes(),self.mask.tobytes())
            for invalid in [Image.new("L",self.mask.size,0), Image.new("L",self.mask.size,255),
                            Image.new("RGBA",self.mask.size,(0,0,0,200)),
                            Image.new("L",(3,3),255)]:
                invalid.save(m)
                with self.assertRaises(ValueError): load_inputs(s,m)
            soft=self.mask.copy(); soft.putpixel((0,0),128); soft.save(m)
            with self.assertRaises(ValueError): load_inputs(s,m)

if __name__ == "__main__":
    unittest.main()
