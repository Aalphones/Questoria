/** A thin page is approximated by a continuous chain of 12 vertical strips.
 * Each strip shares its hinged edge with the preceding strip, preserving the paper surface.
 * This geometry is only presentation; narration and page indices are independent. */
export interface PaperStrip {
  readonly index:number;
  readonly offset:number;
  readonly transform:string;
  readonly width:number;
  readonly left:number;
  readonly shade:number;
}
export function paperCurl(width:number,direction:number,fraction:number,count=12): readonly PaperStrip[] {
  const size=width/count;
  const p=Math.max(0,Math.min(1,fraction));
  const eased=p*p*(3-2*p);
  const reverse=direction<0;
  let x=0,z=0;
  return Array.from({length:count},(_,i)=>{
    const bend=Math.sin(Math.PI*eased)*.7*(i/(count-1)-.5);
    const radians=(Math.PI*eased+bend)*(reverse?1:-1);
    const strip:PaperStrip={
      index:reverse?count-1-i:i,
      offset:(reverse?count-1-i:i)*size,
      transform:`translate3d(${x}px,0,${z}px) rotateY(${radians*180/Math.PI}deg)`,
      width:size+.35,
      left:reverse?width-size:0,
      shade:Math.min(.5,Math.abs(Math.sin(radians))*.27+i/count*.08),
    };
    x+=size*Math.cos(radians)*(reverse?-1:1);
    z+=size*Math.sin(radians)*(reverse?1:-1);
    return strip;
  });
}
