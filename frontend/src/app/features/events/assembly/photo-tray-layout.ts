/** Choose the layout that maximises the actual image area while keeping every
 * touch target at least 44 CSS px. Only genuinely larger puzzles scroll. */
export interface PhotoTrayLayout {
  readonly columns:number;
  readonly rows:number;
  readonly rowHeight:number;
  readonly gap:number;
  readonly fits:boolean;
  readonly horizontal:boolean;
}
const TARGET=44;
export function photoTrayLayout(width:number,height:number,count:number,ratio:number,horizontal:boolean):PhotoTrayLayout {
  const w=Math.max(TARGET,width),h=Math.max(TARGET,height),n=Math.max(1,Math.min(64,count));
  const gap=4,r=Math.max(.08,Math.min(12,ratio));
  let best:PhotoTrayLayout|undefined,area=-1;
  for(let columns=1;columns<=n;columns++){
    const rows=Math.ceil(n/columns),cellWidth=(w-(columns-1)*gap)/columns,cellHeight=(h-(rows-1)*gap)/rows;
    if(cellWidth<TARGET||cellHeight<TARGET)continue;
    const pictureWidth=Math.min(cellWidth,cellHeight*r),score=pictureWidth*pictureWidth/r;
    if(score>area){area=score;best={columns,rows,rowHeight:cellHeight,gap,fits:true,horizontal};}
  }
  if(best)return best;
  // A larger puzzle can be swiped in the long rail direction; each cell is
  // still independently focusable and the browser scrolls it into view.
  if(horizontal){
    const rows=Math.max(1,Math.min(2,Math.floor((h+gap)/(TARGET+gap))));
    return {columns:Math.ceil(n/rows),rows,rowHeight:(h-(rows-1)*gap)/rows,gap,fits:false,horizontal};
  }
  const columns=Math.max(1,Math.min(3,Math.floor((w+gap)/(TARGET+gap))));
  return {columns,rows:Math.ceil(n/columns),rowHeight:Math.max(64,Math.min(144,(w-(columns-1)*gap)/columns/r)),gap,fits:false,horizontal};
}
