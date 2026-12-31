import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from PIL import Image, ImageDraw
import rc_course_upscale as up

class FakeComfy:
    def __init__(self): self.calls = []; self.images = {}
    def upload(self, image, name): self.images[name] = image; return name
    def render(self, graph, save, journal, prefix):
        self.calls.append(graph)
        image = self.images[graph['1']['inputs']['image']]
        if save == '5': return image.resize(up.scaled_size(image.size, up.BASE))
        assert image.size == (1024, 1024)
        return image.copy()

class Tests(unittest.TestCase):
    def test_graphs_and_8k_plan(self):
        size = up.scaled_size((1360,1200),8192)
        self.assertEqual(size,(8192,7228))
        positions=up.plan_tiles(size)
        self.assertEqual(len(positions),72)
        for total in size:
            origins=up.tile_origins(total)
            self.assertEqual(origins[0],0)
            self.assertEqual(origins[-1]+1024,total)
            self.assertTrue(all(b-a<=896 for a,b in zip(origins,origins[1:])))
        graph=up.seed_graph('source.png','test')
        self.assertEqual(graph['4']['inputs']['max_resolution'],4096)
        self.assertEqual(graph['4']['inputs']['batch_size'],1)
        self.assertTrue(graph['3']['inputs']['encode_tiled'])
        tile=up.tile_graph('crop.png','test',42)
        self.assertEqual(tile['10']['inputs']['strength'],.35)
        self.assertEqual(tile['13']['inputs']['steps'],2)
        self.assertEqual(tile['7']['inputs']['pixels'],['1',0])
        self.assertEqual(tile['17']['inputs']['latent_image'],['11',0])

    def test_4k_base_tile_layout(self):
        image=Image.new('RGB',(4096,3614))
        with tempfile.TemporaryDirectory() as d,patch.object(up,'save_asset',side_effect=lambda im,path:{'file':path.name,'width':im.width,'height':im.height}):
            tiles=up.export_tiles(image,Path(d),1024,'base-tile')
        self.assertEqual(len(tiles),16)
        self.assertEqual(sum(t['width']*t['height'] for t in tiles),4096*3614)
        self.assertAlmostEqual(sum(t['rect'][2]*t['rect'][3] for t in tiles),1.0)
        self.assertEqual(tiles[-1]['height'],542)
        self.assertTrue(all(max(t['width'],t['height'])<=1024 for t in tiles))

    def test_cpu_assembly_and_resume(self):
        with tempfile.TemporaryDirectory() as d, patch.multiple(up, TARGET=2048, BASE=1024):
            root=Path(d); source=root/'source.png'; dest=root/'out'
            image=Image.new('RGB',(640,512),'#465230')
            ImageDraw.Draw(image).rectangle((0,0,320,512),fill='#ad7331'); image.save(source)
            fake=FakeComfy(); result=up.process(source,'a'*32+'.png',dest,fake,False)
            self.assertEqual((result['width'],result['height']),(2048,1638))
            self.assertEqual(sum(t['width']*t['height'] for t in result['tiles']),2048*1638)
            self.assertEqual((result['overview']['width'],result['overview']['height']),(1024,819))
            self.assertEqual(sum(t['width']*t['height'] for t in result['base_tiles']),1024*819)
            self.assertTrue(all(max(t['width'],t['height'])<=1024 for t in result['base_tiles']))
            self.assertTrue(all(t['bytes'] < up.MAX_ASSET_BYTES for t in result['tiles']))
            self.assertTrue(result['requires_visual_geometry_review'])
            self.assertEqual(len(fake.calls),1+len(up.plan_tiles((2048,1638))))
            before=up.hash_file(dest/'course-8k.png'); fake2=FakeComfy()
            up.process(source,'a'*32+'.png',dest,fake2,False)
            self.assertEqual(fake2.calls,[]); self.assertEqual(up.hash_file(dest/'course-8k.png'),before)
            with Image.open(dest/'course-8k.png') as output: self.assertEqual(output.mode,'RGB')
            Image.new('RGBA',(640,512),(5,5,5,0)).save(source)
            with self.assertRaises(ValueError): up.open_source(source)
            Image.new('RGB',(1504,1504)).save(source)
            with self.assertRaises(ValueError): up.open_source(source)

if __name__=='__main__': unittest.main()
