"""One fixed-grid image -> isolated, commonly aligned animation frames.

The guide and final anatomy are image inputs, not invented by this program.
Cell order is row-major. Use the same input character scale and center in
every sketch. Never trim/rescale individual frames independently.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
from pathlib import Path
from dataclasses import dataclass

import numpy as np
from PIL import Image
from scipy.ndimage import label

from cutout import DEFAULT_MODEL, cut_out, opaque_interior_problem


@dataclass(frozen=True)
class SheetSpec:
    columns: int
    rows: int
    gutter: int
    alignment: str
    guide: str
    width: int
    height: int
    out_width: int
    out_height: int

    @classmethod
    def load(cls, args):
        sheet = args["sprite_sheet"]
        native, output = args["render_size"], args["output_size"]
        p = cls(**sheet, width=native["width"], height=native["height"],
                out_width=output["width"], out_height=output["height"])
        numeric = (p.columns,p.rows,p.gutter,p.width,p.height,p.out_width,p.out_height)
        if (not all(type(n) is int for n in numeric) or not 1<=p.columns<=8 or not 1<=p.rows<=8
                or not 2<=p.count<=16 or p.alignment not in ("baseline","cell")
                or p.guide not in ("none","character","sheet","cells") or not 4<=p.gutter<=64
                or not 512<=min(p.width,p.height)<=max(p.width,p.height)<=4096
                or p.width%16 or p.height%16 or p.width*p.height>2_000_000
                or p.width%p.columns or p.height%p.rows
                or min(p.cell_size)<96 or p.gutter*4>=min(p.cell_size)
                or not 64<=min(p.out_width,p.out_height)<=max(p.out_width,p.out_height)<=4096
                or p.out_width*p.out_height*p.count>4_194_304):
            raise SheetError("invalid_config")
        return p

    @property
    def count(self): return self.columns*self.rows

    @property
    def cell_size(self): return self.width//self.columns,self.height//self.rows

    @property
    def out_size(self): return self.out_width,self.out_height

    def box(self,index):
        w,h=self.cell_size
        left,top=(index%self.columns)*w,(index//self.columns)*h
        return left,top,left+w,top+h


class SheetError(ValueError):
    def __init__(self,reason,cell=0):
        self.reason,self.cell=reason,cell
        super().__init__(f"SHEET_QA {reason} cell={cell}")


def white_matte(image):
    rgba=image.convert("RGBA")
    return Image.alpha_composite(Image.new("RGBA",rgba.size,"white"),rgba).convert("RGB")


def validate_gutters(image, spec):
    if image.size!=(spec.width,spec.height):
        raise SheetError("raw_size")
    for i in range(spec.count):
        cell=image.crop(spec.box(i)).convert("RGBA")
        pixels=np.asarray(cell)
        # Uniform white or fully transparent gutter required, not printed grid lines.
        dark=(pixels[:,:,3]>=32)&(np.min(pixels[:,:,:3],axis=2)<224)
        border=dark.copy()
        margin=spec.gutter
        border[margin:-margin,margin:-margin]=False
        strip_area=dark.size-(dark.shape[0]-2*margin)*(dark.shape[1]-2*margin)
        if np.count_nonzero(border)>max(8,int(strip_area*0.0005)):
            raise SheetError("gutter_overlap",i+1)


def guide_grid(spec, paths):
    if spec.guide=="sheet":
        if len(paths)!=1:
            raise SheetError("guide_count")
        with Image.open(paths[0]) as source:
            if source.width*spec.height!=source.height*spec.width:
                raise SheetError("guide_aspect")
            canvas=white_matte(source).resize((spec.width,spec.height),Image.Resampling.LANCZOS)
        validate_gutters(canvas,spec)
        return canvas
    if spec.guide!="cells" or len(paths)!=spec.count:
        raise SheetError("guide_count")
    canvas=Image.new("RGB",(spec.width,spec.height),"white")
    w,h=spec.cell_size
    shape=None
    for i,path in enumerate(paths):
        with Image.open(path) as source:
            if shape is None: shape=source.size
            if source.size!=shape:
                raise SheetError("guide_canvas_mismatch",i+1)
            # Equal-sized source sketches retain precisely the same scale and cell pivot.
            scale=min((w-2*spec.gutter-4)/source.width,(h-2*spec.gutter-4)/source.height)
            target=(max(1,round(source.width*scale)),max(1,round(source.height*scale)))
            pose=white_matte(source).resize(target,Image.Resampling.LANCZOS)
        l,t,_,_=spec.box(i)
        canvas.paste(pose,(l+(w-target[0])//2,t+(h-target[1])//2))
    validate_gutters(canvas,spec)
    return canvas


def bounds(image,spec,index):
    if image.size!=spec.cell_size or "A" not in image.getbands():
        raise SheetError("cutout_size",index+1)
    alpha=np.asarray(image.getchannel("A"))
    support=alpha>=32
    if np.count_nonzero(support)<max(16,round(alpha.size*0.005)):
        raise SheetError("empty_cell",index+1)
    ys,xs=np.where(support)
    x0,y0,x1,y1=int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)
    w,h=spec.cell_size
    g=spec.gutter
    if x0<g or y0<g or x1>w-g or y1>h-g:
        raise SheetError("cutout_edge",index+1)
    parts,n=label(support,structure=np.ones((3,3),dtype=int))
    if n>1:
        counts=np.sort(np.bincount(parts.ravel())[1:])
        if counts[-2]>max(64,counts[-1]*0.25):
            raise SheetError("multiple_subjects",index+1)
    return x0,y0,x1,y1


def align_frames(frames,spec,opaque=False):
    if len(frames)!=spec.count:
        raise SheetError("frame_count")
    boxes=[bounds(im,spec,i) for i,im in enumerate(frames)]
    w,h=spec.cell_size
    margin=max(2,round(min(spec.out_size)*0.02))
    # X is the original cell center, not each silhouette center, so extending
    # an arm/leg doesn't independently re-center or stretch the character.
    centers=[(x0+x1)/2 for x0,y0,x1,y1 in boxes]
    if max(centers)-min(centers)>0.20*w:
        raise SheetError("horizontal_pivot_outlier")
    xspan=max(max(abs(b[0]-w/2),abs(b[2]-w/2)) for b in boxes)*2
    if spec.alignment=="baseline":
        yspan=max(b[3]-b[1] for b in boxes)
    else:
        yspan=max(max(abs(b[1]-h/2),abs(b[3]-h/2)) for b in boxes)*2
    factor=min((spec.out_width-2*margin-2)/xspan,(spec.out_height-2*margin-2)/yspan,
               2*min(spec.out_width/w,spec.out_height/h))
    target=(max(1,round(w*factor)),max(1,round(h*factor)))
    # Bound exact rounded dimensions and use the same (x,y) scale for all.
    sx,sy=target[0]/w,target[1]/h
    outputs=[]
    for i,(frame,box) in enumerate(zip(frames,boxes)):
        scaled=frame.resize(target,Image.Resampling.LANCZOS)
        left=round(spec.out_width/2 - w*sx/2)
        top=round(spec.out_height-margin-1 - box[3]*sy) if spec.alignment=="baseline" else round(spec.out_height/2-h*sy/2)
        out=Image.new("RGBA",spec.out_size)
        out.paste(scaled,(left,top))
        bb=out.getchannel("A").point(lambda a:255 if a>=32 else 0).getbbox()
        if not bb or min(bb[0],bb[1],spec.out_width-bb[2],spec.out_height-bb[3])<1:
            raise SheetError("aligned_edge",i+1)
        if opaque and opaque_interior_problem(out):
            raise SheetError("alpha_opaque",i+1)
        outputs.append(out)
    return outputs


def process(sheet,spec,out_dir,already_alpha=False,opaque=False):
    out_dir.mkdir(parents=True,exist_ok=True)
    if any(out_dir.glob('frame-*.png')):
        raise SheetError('output_exists')
    candidate=Image.new("RGBA",sheet.size)
    crops=[]
    try:
        # Validate before cutout so smoothing can't disguise cross-cell overlap.
        validate_gutters(sheet,spec)
        session=None
        if not already_alpha:
            from rembg import new_session
            session=new_session(DEFAULT_MODEL)
        for i in range(spec.count):
            cell=sheet.crop(spec.box(i))
            if already_alpha:
                if "A" not in cell.getbands():
                    raise SheetError("missing_alpha",i+1)
                cut=cell.convert("RGBA")
            else:
                raw_path=out_dir/f"cell-{i+1:02d}-raw.png"
                cut_path=out_dir/f"cell-{i+1:02d}-cutout.png"
                cell.save(raw_path,"PNG")
                cut_out(raw_path,cut_path,DEFAULT_MODEL,False,0,False,session=session)
                with Image.open(cut_path) as opened:
                    cut=opened.convert("RGBA")
            candidate.paste(cut,spec.box(i)[:2])
            crops.append(cut)
            bounds(cut,spec,i)
        outputs=align_frames(crops,spec,opaque)
    except SheetError:
        (candidate if crops else sheet.convert("RGBA")).save(out_dir/"candidate.png","PNG")
        raise
    for i,frame in enumerate(outputs):
        frame.save(out_dir/f"frame-{i+1:02d}.png","PNG")
    return len(outputs)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--probe",action="store_true")
    sub=parser.add_subparsers(dest="action")
    g=sub.add_parser("guide")
    g.add_argument("--config",required=True,type=Path)
    g.add_argument("--out",required=True,type=Path)
    g.add_argument("sources",nargs="+",type=Path)
    p=sub.add_parser("split")
    p.add_argument("--config",required=True,type=Path)
    p.add_argument("--source",required=True,type=Path)
    p.add_argument("--out",required=True,type=Path)
    p.add_argument("--opaque",action="store_true")
    p.add_argument("--already-alpha",action="store_true",help="Local only: explicitly provided already-isolated RGBA sheet")
    a=parser.parse_args()
    if a.probe:
        return 0 if importlib.util.find_spec("rembg") is not None else 2
    if a.action is None:
        parser.error("guide or split required")
    try:
        spec=SheetSpec.load(json.loads(a.config.read_text(encoding="utf-8")))
        if a.action=="guide":
            guide_grid(spec,a.sources).save(a.out,"PNG")
        else:
            with Image.open(a.source) as image:
                count=process(image,spec,a.out,a.already_alpha,a.opaque)
            print(f"sheet complete: {count} ordered frames")
    except SheetError as exc:
        print(str(exc))
        return 3
    except (ValueError,TypeError,KeyError,OSError) as exc:
        print("SHEET_QA invalid_input cell=0")
        return 3
    return 0

if __name__=="__main__":
    raise SystemExit(main())
