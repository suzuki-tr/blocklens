import {buildStructure} from './structure.mjs';

export const palette = [
 ['air','#000000'],['grass_block','#6d9a50'],['dirt','#74523a'],['stone','#777e7a'],
 ['stone_bricks','#9ba29b'],['mossy_stone_bricks','#7d8c6d'],['dark_oak_planks','#493122'],
 ['spruce_planks','#8b6949'],['sand','#dbca94'],['water','#48797c'],['oak_leaves[persistent=true]','#47773e'],
 ['white_concrete','#dedfd8'],['light_gray_concrete','#9a9c94'],['gray_concrete','#464d4e'],
 ['black_concrete','#202429'],['brown_concrete','#684431'],['red_concrete','#a83b39'],
 ['orange_concrete','#e17e35'],['yellow_concrete','#e8bd42'],['lime_concrete','#8aac38'],
 ['green_concrete','#596b36'],['cyan_concrete','#338386'],['light_blue_concrete','#6db2d1'],
 ['blue_concrete','#415097'],['purple_concrete','#793fa0'],['magenta_concrete','#a850a0'],
 ['pink_concrete','#de90aa'],['terracotta','#ad765b'],['calcite','#eee9d9'],['deepslate_tiles','#35383e'],
 ['copper_block','#bc6c53'],['prismarine','#5b9992'],['light_blue_stained_glass','#80b9d0'],
 ['oak_log','#735532'],['birch_log','#c8bd9f'],['spruce_log','#52412d'],
 ['birch_leaves','#80994c'],['spruce_leaves','#385f50']
];
const photoPaletteEnd=palette.findIndex(([name])=>name==='light_blue_stained_glass');
const rgb = palette.map(([,hex])=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
function nearest(r,g,b){
 let best=Infinity, index=3;
 for(let i=11;i<photoPaletteEnd;i++){
  const [pr,pg,pb]=rgb[i], distance=2*(r-pr)**2+3*(g-pg)**2+(b-pb)**2;
  if(distance<best){best=distance;index=i;}
 }
 return index;
}
export function grid(w,h,d){
 const data=new Uint8Array(w*h*d);
 const at=(x,y,z)=>(y*d+z)*w+x;
 const inside=(x,y,z)=>x>=0&&x<w&&y>=0&&y<h&&z>=0&&z<d;
 return {w,h,d,data,get:(x,y,z)=>inside(x,y,z)?data[at(x,y,z)]:0,set(x,y,z,v){if(inside(x,y,z))data[at(x,y,z)]=v;}};
}
export function sample(){
 const m=grid(37,26,35);
 const hash=(x,y,z)=>((Math.imul(x+73,73856093)^Math.imul(y+57,19349663)^Math.imul(z+29,83492791))>>>0)%100;
 for(let z=0;z<m.d;z++)for(let x=0;x<m.w;x++){
  const edge=((x-18)/18)**2+((z-17)/17)**2;
  if(edge>1+(hash(x,0,z)-50)/240)continue;
  const ground= Math.max(2, Math.min(6, 6-Math.floor(edge*4)));
  const bottom=Math.max(0,3-Math.floor((1-edge)*4));
  for(let y=bottom;y<=ground;y++)m.set(x,y,z,y===ground?(hash(x,y,z)<13?5:1):y<ground-1?3:2);
  if(x>=16&&x<=20&&z>24)m.set(x,ground,z,hash(x,0,z)<55?8:12);
 }
 const stone=(x,y,z)=>hash(x,y,z)<13?5:hash(x,y,z)>86?12:4;
 const wall=(x0,x1,z0,z1,top,gate=false)=>{
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
   if(x>x0+1&&x<x1-1&&z>z0+1&&z<z1-1)continue;
   for(let y=6;y<=top;y++){
    if(gate&&z>=z1-1&&x>=16&&x<=20&&(y<10||(y===10&&x>16&&x<20)))continue;
    if(y===top&&(x+z)%3===1)continue;
    m.set(x,y,z,stone(x,y,z));
   }
  }
 };
 wall(9,27,11,25,14,true);
 wall(13,23,12,21,19);
 for(const [x,z,top] of [[8,10,19],[24,10,20],[8,22,21],[24,22,19],[15,14,25]]){
  wall(x,x+5,z,z+5,top);
  for(let xx=x;xx<=x+5;xx++)for(let zz=z;zz<=z+5;zz++)m.set(xx,top-2,zz,6);
  for(let y=top-7;y<=top-5;y++){m.set(x+2,y,z+5,29);m.set(x+5,y,z+2,29);}
 }
 for(const [x,z,base] of [[5,17,5],[29,15,5],[29,25,5],[13,28,5],[23,28,5],[5,23,4],[19,6,5],[30,20,4]]){
  for(let y=base;y<base+4;y++)m.set(x,y,z,6);
  for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(let dy=0;dy<4;dy++){
   if(Math.abs(dx)+Math.abs(dz)+dy<5&&hash(x+dx,dy,z+dz)>10)m.set(x+dx,base+3+dy,z+dz,10);
  }
 }
 return m;
}
export function photoModel(bitmap, mode, size){
 const scale=size/Math.max(bitmap.width,bitmap.height);
 const w=Math.max(1,Math.round(bitmap.width*scale)), rows=Math.max(1,Math.round(bitmap.height*scale));
 const canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=rows;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(bitmap,0,0,w,rows);
 const pixels=ctx.getImageData(0,0,w,rows).data;
 if(mode==='structure')return buildStructure(pixels,w,rows,grid,nearest);
 const height=Math.max(5,Math.round(size*.34));
 const m=mode==='world'?grid(w,height,rows):grid(w,rows,2);
 for(let row=0;row<rows;row++)for(let x=0;x<w;x++){
  const [r,g,b,a]=pixels.subarray((row*w+x)*4,(row*w+x)*4+4);
  if(a<48)continue;
  const id=nearest(r,g,b);
  if(mode==='world'){
   const top=2+Math.round((r*.2126+g*.7152+b*.0722)/255*(height-3));
   for(let y=0;y<=top;y++)m.set(x,y,row,y===top?id:y>=top-2?2:3);
  }else{
   for(let z=0;z<m.d;z++)m.set(x,rows-1-row,z,id);
  }
 }
 return m;
}
export function surface(m){
 const result=[];
 for(let y=0;y<m.h;y++)for(let z=0;z<m.d;z++)for(let x=0;x<m.w;x++){
  const block=m.get(x,y,z);
  if(!block)continue;
  const faces=[!m.get(x+1,y,z),!m.get(x-1,y,z),!m.get(x,y,z+1),!m.get(x,y,z-1),!m.get(x,y+1,z),!m.get(x,y-1,z)];
  if(faces.some(Boolean))result.push({x,y,z,block,faces});
 }
 return result;
}
export function color(id,light,variation){
 return 'rgb('+rgb[id].map(v=>Math.max(0,Math.min(255,Math.round(v*light+variation)))).join(',')+')';
}
