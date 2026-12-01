// Estimate the connected subject against a background sampled from the image edges.
function subjectMask(pixels,w,h){
 const n=w*h, opaque=new Uint8Array(n), colors=new Float32Array(n*3);
 const edges=new Set();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x, offset=i*4;
  opaque[i]=Number(pixels[offset+3]>=48);
  const [r,g,b]=pixels.subarray(offset,offset+3);
  colors.set([(r+2*g+b)/4,(r-g)*.63,(b-g)*.63],i*3);
  if(x===0||y===0||x===w-1||y===h-1)edges.add(i);
 }
 if(w<4||h<4||[...edges].some(i=>!opaque[i]))return opaque;
 const distance=(a,b)=>Math.hypot(colors[a*3]-colors[b*3],colors[a*3+1]-colors[b*3+1],colors[a*3+2]-colors[b*3+2]);
 // A border patch votes for a background color only when it is locally consistent.
 const samples=[];
 for(const side of [
  Array.from({length:w},(_,x)=>x), Array.from({length:w},(_,x)=>(h-1)*w+x),
  Array.from({length:h},(_,y)=>y*w), Array.from({length:h},(_,y)=>y*w+w-1)
 ]){
  const stride=Math.max(2,Math.round(side.length/14));
  for(let p=0;p<side.length;p+=stride){
   const patch=side.slice(p,p+stride), center=patch[Math.floor(patch.length/2)];
   const deviations=patch.map(i=>distance(i,center)).sort((a,b)=>a-b);
   const spread=deviations[Math.floor(deviations.length*.65)];
   if(spread<=34)samples.push({center,tolerance:Math.min(35,19+spread*.85)});
  }
 }
 if(!samples.length)return opaque;
 const background=new Uint8Array(n), likely=new Uint8Array(n);
 for(let i=0;i<n;i++)likely[i]=Number(!opaque[i]||samples.some(({center,tolerance})=>distance(i,center)<tolerance));
 function adjacent(i,visit){
  const x=i%w;
  if(x>0)visit(i-1);
  if(x<w-1)visit(i+1);
  if(i>=w)visit(i-w);
  if(i<n-w)visit(i+w);
 }
 const queue=[];
 const clear=i=>{background[i]=1;queue.push(i);};
 for(const i of edges)if(likely[i])clear(i);
 for(let p=0;p<queue.length;p++){
  const i=queue[p];
  adjacent(i,j=>{if(!background[j]&&likely[j]&&(!opaque[j]||distance(i,j)<37))clear(j);});
 }
 const seen=background.slice();
 let winner=[], best=0;
 for(let i=0;i<n;i++){
  if(seen[i]||!opaque[i])continue;
  const component=[i];seen[i]=1;
  let centerWeight=0, borderCount=0;
  for(let p=0;p<component.length;p++){
   const j=component[p], x=j%w, y=Math.floor(j/w);
   const dx=x/(w-1)-.5,dy=y/(h-1)-.5;
   centerWeight+=Math.max(.12,1-2.4*(dx*dx+dy*dy));
   borderCount+=Number(edges.has(j));
   adjacent(j,k=>{if(!seen[k]&&opaque[k]){seen[k]=1;component.push(k);}});
  }
  const score=centerWeight/(1+borderCount/Math.sqrt(component.length));
  if(score>best){best=score;winner=component;}
 }
 if(winner.length<Math.max(4,n*.03))return opaque;
 const mask=new Uint8Array(n);
 for(const i of winner)mask[i]=1;
 // Recover enclosed wall pixels, such as windows that match the sky.
 const outside=new Uint8Array(n), open=[];
 const mark=i=>{if(!mask[i]&&!outside[i]){outside[i]=1;open.push(i);}};
 for(const i of edges)mark(i);
 for(let p=0;p<open.length;p++)adjacent(open[p],mark);
 for(let i=0;i<n;i++)if(!outside[i]&&opaque[i])mask[i]=1;
 return mask;
}

export function buildStructure(pixels,w,h,grid,nearest){
 const mask=subjectMask(pixels,w,h);
 const spans=Array.from({length:w},()=>({top:h,bottom:-1}));
 let left=w,right=-1,top=h,bottom=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[y*w+x]){
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  spans[x].top=Math.min(spans[x].top,y);spans[x].bottom=y;
 }
 if(right<left)return grid(1,1,1);
 const width=right-left+1,height=bottom-top+1;
 const visible=spans.slice(left,right+1);
 const profile=visible.filter(span=>span.bottom>=0).map(span=>bottom-span.top).sort((a,b)=>a-b);
 const eave=profile[Math.floor((profile.length-1)*.28)];
 const roofRise=height-1-eave;
 const pitched=roofRise>=Math.max(2,height*.12)&&eave>=height*.3;
 const depth=Math.min(64,Math.max(4,Math.round(width*.57+height*.13)));
 const result=grid(width,height,depth);
 function material(x,row){
  const i=(row*w+x)*4;
  return nearest(pixels[i],pixels[i+1],pixels[i+2]);
 }
 const colors=visible.map((span,x)=>{
  if(span.bottom<0)return null;
  const votes=new Map();
  const wallTop=pitched?Math.max(span.top,bottom-eave+1):span.top;
  for(let row=wallTop;row<=span.bottom;row++){
   if(!mask[row*w+left+x])continue;
   const id=material(left+x,row);
   votes.set(id,(votes.get(id)||0)+1);
  }
  const wall=[...votes].sort((a,b)=>b[1]-a[1])[0]?.[0]??material(left+x,span.bottom);
  const roofRow=Math.min(span.bottom,span.top+Math.min(2,Math.floor(roofRise/3)));
  return {wall,roof:mask[roofRow*w+left+x]?material(left+x,roofRow):wall};
 });
 const topAt=(x,z)=>{
  const span=visible[x];
  if(!span||span.bottom<0)return -1;
  const peak=bottom-span.top;
  if(!pitched||peak<=eave)return peak;
  // Close the inferred rear roof with a hip that slopes down to the eaves.
  const hipLength=Math.max(2,Math.min(Math.floor(depth*.42),Math.ceil(roofRise*.9)));
  return eave+Math.min(peak-eave,Math.round(roofRise*Math.min(1,z/hipLength)));
 };
 const doorX=Math.floor(width/2);
 for(let z=0;z<depth;z++)for(let x=0;x<width;x++){
  const peak=topAt(x,z);
  if(peak<0)continue;
  const {wall,roof}=colors[x];
  const adjoining=Math.min(topAt(x-1,z),topAt(x+1,z),topAt(x,z-1),topAt(x,z+1));
  for(let y=0;y<=peak;y++){
   const row=bottom-y, isRoof=y===peak||(pitched&&y>eave&&y>adjoining+1);
   const front=z===depth-1;
   const photoPixel=front&&mask[row*w+left+x];
   if(z===0&&x===doorX&&width>=5&&peak>=4&&(y===1||y===2))continue;
   if(photoPixel)result.set(x,y,z,material(left+x,row));
   else if(y===0||isRoof||y>adjoining)result.set(x,y,z,isRoof?roof:wall);
  }
 }
 return result;
}
