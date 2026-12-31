import json
import subprocess
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path

import numpy as np
from PIL import Image,ImageDraw

from sprite_sheet import SheetSpec,SheetError,guide_grid,process,align_frames,validate_gutters

CONFIG={"sprite_sheet":{"columns":4,"rows":2,"gutter":16,"alignment":"baseline","guide":"none"},
        "render_size":{"width":1536,"height":1280},"output_size":{"width":256,"height":384}}
COLORS=[(30+i*25,80,150) for i in range(8)]

def create(spec,alpha=255):
    sheet=Image.new("RGBA",(spec.width,spec.height))
    frames=[]
    for i,color in enumerate(COLORS):
        frame=Image.new("RGBA",spec.cell_size)
        d=ImageDraw.Draw(frame)
        bottom=520+(i%4)*15
        # Same body width and pivot, intentionally varying natural bob and arm reach.
        d.rectangle((147,bottom-225,237,bottom),fill=(*color,alpha))
        d.ellipse((154,bottom-305,230,bottom-215),fill=(*color,alpha))
        d.rectangle((127-i,bottom-185,257+(i%3)*5,bottom-150),fill=(*color,alpha))
        sheet.paste(frame,spec.box(i)[:2])
        frames.append(frame)
    return sheet,frames

def bb(im):
    return im.getchannel("A").point(lambda a:255 if a>=32 else 0).getbbox()

class SheetTests(unittest.TestCase):
    def setUp(self): self.spec=SheetSpec.load(CONFIG)
    def test_exact_native_and_ordered_cli(self):
        sheet,frames=create(self.spec)
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); raw=root/"raw.png"; cfg=root/"config.json"; out=root/"out"
            sheet.save(raw);cfg.write_text(json.dumps(CONFIG))
            subprocess.run([sys.executable,str(Path(__file__).with_name("sprite_sheet.py")),"split","--source",str(raw),"--config",str(cfg),"--out",str(out),"--already-alpha","--opaque"],check=True,capture_output=True)
            names=sorted(out.glob("frame-*.png"))
            self.assertEqual(len(names),8)
            bottoms=[]
            body_widths=[]
            for i,path in enumerate(names):
                with Image.open(path) as im:
                    self.assertEqual(im.size,self.spec.out_size)
                    bounds=bb(im); bottoms.append(bounds[3])
                    self.assertEqual(im.getpixel((im.width//2,bounds[3]-10))[:3],COLORS[i])
                    pix=np.asarray(im)
                    row=pix[bounds[3]-10,:,3]
                    body_widths.append(np.count_nonzero(row>230))
            self.assertLessEqual(max(bottoms)-min(bottoms),1)
            self.assertLessEqual(max(body_widths)-min(body_widths),1)
            # Refuse stale output rather than mixing a later failed run with old frames.
            with self.assertRaisesRegex(SheetError,"output_exists"): process(sheet,self.spec,out,True,True)
    def test_one_shared_cutout_session_on_worker_path(self):
        sheet,_=create(self.spec)
        sessions=[]; removals=[]
        def new_session(model):
            token=object();sessions.append(token);return token
        def remove(image,session):
            removals.append(session);return image
        mock=SimpleNamespace(new_session=new_session,remove=remove)
        with tempfile.TemporaryDirectory() as d,patch.dict(sys.modules,{"rembg":mock}):
            self.assertEqual(process(sheet,self.spec,Path(d),False,True),8)
            self.assertEqual(len(sessions),1)
            self.assertEqual(removals,sessions*8)
    def test_preserve_natural_bob(self):
        config={**CONFIG,"sprite_sheet":{**CONFIG["sprite_sheet"],"alignment":"cell"}}
        spec=SheetSpec.load(config)
        _,frames=create(spec)
        out=align_frames(frames,spec)
        self.assertGreater(max(bb(im)[3] for im in out)-min(bb(im)[3] for im in out),10)
    def test_cross_cell_and_empty_and_second_subject(self):
        sheet,frames=create(self.spec)
        broken=sheet.copy()
        ImageDraw.Draw(broken).rectangle((370,100,402,200),fill="red")
        with self.assertRaisesRegex(SheetError,"gutter_overlap"): validate_gutters(broken,self.spec)
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)
            blank=sheet.copy()
            blank.paste(Image.new("RGBA",self.spec.cell_size),self.spec.box(2)[:2])
            with self.assertRaisesRegex(SheetError,"empty_cell cell=3"): process(blank,self.spec,out,True)
            self.assertTrue((out/"candidate.png").is_file())
            self.assertEqual(list(out.glob("frame-*.png")),[])
        # Two complete bodies within a single cell, separated by a white gap.
        dup=frames[0].copy()
        ImageDraw.Draw(dup).rectangle((20,120,100,430),fill="blue")
        with self.assertRaisesRegex(SheetError,"multiple_subjects cell=1"): align_frames([dup,*frames[1:]],self.spec)
    def test_cutout_edge(self):
        _,frames=create(self.spec)
        ImageDraw.Draw(frames[0]).line((140,180,5,170),fill="red",width=10)
        with self.assertRaisesRegex(SheetError,"cutout_edge"): align_frames(frames,self.spec)
    def test_translucency_is_opt_in(self):
        _,frames=create(self.spec,160)
        self.assertEqual(len(align_frames(frames,self.spec,False)),8)
        with self.assertRaisesRegex(SheetError,"alpha_opaque"): align_frames(frames,self.spec,True)
    def test_guide_cells_and_sheet(self):
        config={**CONFIG,"sprite_sheet":{**CONFIG["sprite_sheet"],"guide":"cells"}}
        spec=SheetSpec.load(config)
        _,frames=create(spec)
        with tempfile.TemporaryDirectory() as d:
            paths=[]
            for i,frame in enumerate(frames):
                path=Path(d)/f"{i}.png";frame.save(path);paths.append(path)
            guide=guide_grid(spec,paths)
            self.assertEqual(guide.size,(1536,1280))
            validate_gutters(guide,spec)
            sheet_spec=SheetSpec.load({**CONFIG,"sprite_sheet":{**CONFIG["sprite_sheet"],"guide":"sheet"}})
            guide_path=Path(d)/"guide.png";guide.save(guide_path)
            self.assertEqual(guide_grid(sheet_spec,[guide_path]).size,guide.size)
            Image.new("RGB",(200,100),"white").save(paths[1])
            with self.assertRaisesRegex(SheetError,"guide_canvas_mismatch"): guide_grid(spec,paths)
    def test_invalid_budget_and_grid(self):
        for native in ({"width":1537,"height":1280},{"width":1536,"height":1536},{"width":512,"height":512}):
            bad={**CONFIG,"render_size":native,"sprite_sheet":{**CONFIG["sprite_sheet"],"gutter":64}}
            with self.assertRaises(SheetError): SheetSpec.load(bad)

if __name__=="__main__":
    unittest.main()
