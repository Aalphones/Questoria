import unittest
from PIL import Image,ImageDraw
from cutout import opaque_interior_problem

class OpaqueInteriorTests(unittest.TestCase):
    def asset(self, interior_alpha):
        im=Image.new("RGBA",(128,192))
        draw=ImageDraw.Draw(im)
        draw.rectangle((19,15,109,170),fill=(160,130,80,40))
        draw.rectangle((20,16,108,169),fill=(160,130,80,interior_alpha))
        return im

    def test_solid_edges_and_real_holes(self):
        im=self.asset(253)
        ImageDraw.Draw(im).rectangle((35,75,60,105),fill=(0,0,0,0))
        self.assertIsNone(opaque_interior_problem(im))

    def test_ghost_wheat(self):
        self.assertIn("no solid pixels",opaque_interior_problem(self.asset(191)))

    def test_ghost_with_accidental_solid_pixel(self):
        im=self.asset(191)
        im.putpixel((40,40),(160,130,80,255))
        self.assertIn("too few solid pixels",opaque_interior_problem(im))

    def test_translucent_wall_even_with_solid_roof(self):
        for alpha in (207,233):
            im=self.asset(alpha)
            ImageDraw.Draw(im).rectangle((20,16,108,35),fill=(160,130,80,255))
            self.assertIn("opaque interior",opaque_interior_problem(im))

    def test_small_patch_not_rejected(self):
        im=self.asset(253)
        ImageDraw.Draw(im).rectangle((45,70,49,74),fill=(180,150,90,170))
        self.assertIsNone(opaque_interior_problem(im))

    def test_thin_solid_motif(self):
        im=Image.new("RGBA",(128,128))
        ImageDraw.Draw(im).line((32,32,90,90),fill=(180,150,90,255),width=2)
        self.assertIsNone(opaque_interior_problem(im))

    def test_not_alpha(self):
        self.assertEqual(opaque_interior_problem(Image.new("RGB",(32,32))),"missing alpha channel")

if __name__=="__main__":
    unittest.main()
