import {grid,palette} from './model.mjs';

const ids=new Map(palette.map(([name],i)=>[name.split('[')[0],i]));
const primary=255;

function template(label,material,w,h,d,build){
 const model=grid(w,h,d);
 function fill(name,x0,y0,z0,x1=x0+1,y1=y0+1,z1=z0+1){
  const id=name==='primary'?primary:ids.get(name);
  for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++)for(let z=z0;z<z1;z++)model.set(x,y,z,id);
 }
 build(fill);
 return {label,operation:'solid',material,w,h,d,model};
}

function tree(label,log,leaves,w,h,layers,stem){
 const center=Math.floor(w/2);
 return template(label,log,w,h,w,fill=>{
  for(const [y,r,chamfer] of layers)for(let z=-r;z<=r;z++)for(let x=-r;x<=r;x++){
   if(Math.abs(x)+Math.abs(z)<=2*r-chamfer)fill(leaves,center+x,y,center+z);
  }
  fill('primary',center,0,center,center+1,stem,center+1);
 });
}

export const partTemplates={
 oak:tree('オークの木','oak_log','oak_leaves',7,8,[[4,2,1],[5,3,2],[6,2,1],[7,1,1]],6),
 birch:tree('シラカバの木','birch_log','birch_leaves',5,10,[[5,1,1],[6,2,1],[7,2,1],[8,1,0],[9,1,1]],8),
 spruce:tree('トウヒの木','spruce_log','spruce_leaves',7,12,[[3,3,2],[4,3,2],[5,2,1],[6,2,1],[7,2,2],[8,1,0],[9,1,1],[10,1,1],[11,0,0]],11),
 fountain:template('石造りの噴水','stone_bricks',9,6,9,fill=>{
  for(let z=0;z<9;z++)for(let x=0;x<9;x++){
   const radius=Math.max(Math.abs(x-4),Math.abs(z-4));
   const diagonal=Math.abs(x-4)+Math.abs(z-4);
   if(diagonal>6)continue;
   fill('primary',x,0,z);
   fill(radius===4||diagonal===6?'primary':'water',x,1,z);
  }
  fill('primary',3,1,3,6,3,6);
  fill('primary',4,3,4,5,5,5);
  fill('light_blue_stained_glass',3,4,4,6,5,5);
  fill('light_blue_stained_glass',4,4,3,5,5,6);
  fill('light_blue_stained_glass',4,5,4);
 }),
 barn:template('家畜小屋','spruce_planks',13,9,11,fill=>{
  fill('primary',0,0,0,13,1,11);
  fill('primary',0,1,0,13,5,1);
  fill('primary',0,1,1,1,5,11);
  fill('primary',12,1,1,13,5,11);
  fill('primary',0,1,10,5,5,11);
  fill('primary',8,1,10,13,5,11);
  for(const x of [1,11])for(const z of [1,9])fill('dark_oak_planks',x,1,z,x+1,5,z+1);
  for(const x of [4,8])for(let z=2;z<=7;z+=2)fill('dark_oak_planks',x,1,z,x+1,3,z+1);
  for(const x of [4,8])fill('dark_oak_planks',x,2,2,x+1,3,8);
  fill('water',1,1,2,2,2,5);
  fill('primary',2,1,2,3,2,5);
  fill('primary',1,1,1);
  fill('primary',1,1,5);
  for(let x=0;x<13;x++){
   const rise=Math.min(3,Math.floor(Math.min(x,12-x)*.6));
   for(let z=0;z<11;z++){
    const start=z===0||z===10?5:Math.max(5,4+rise);
    fill('deepslate_tiles',x,start,z,x+1,6+rise,z+1);
   }
  }
 })
};

export function templateVoxel(model,turn,x,y,z,w,h,d,material){
 let u=(x+.5)/w,v=(z+.5)/d;
 if(turn===1)[u,v]=[v,1-u];
 if(turn===2)[u,v]=[1-u,1-v];
 if(turn===3)[u,v]=[1-v,u];
 const id=model.get(Math.floor(u*model.w),Math.floor((y+.5)/h*model.h),Math.floor(v*model.d));
 return id===primary?material:id;
}
