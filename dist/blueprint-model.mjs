import {grid,palette} from './model.mjs';
import {templateVoxel} from './part-templates.mjs';
import {validateBlueprint} from './blueprint.mjs';

export function blueprintModel(plan,size){
 if(!validateBlueprint(plan)||!plan.parts.length)throw new Error('Invalid building plan');
 return renderParts(plan.parts,size);
}

export function renderParts(parts,size){
 const positive=parts.filter(part=>part.operation!=='cut');
 if(!positive.length)return grid(1,1,1);
 const axes=['x','y','z'];
 const min=axes.map(axis=>Math.min(...positive.map(part=>part[axis+'0'])));
 const max=axes.map(axis=>Math.max(...positive.map(part=>part[axis+'1'])));
 const scale=size===undefined?1:size/Math.max(...max.map((n,i)=>n-min[i]));
 const model=grid(...max.map((n,i)=>Math.max(1,Math.ceil((n-min[i])*scale))));
 if(size===undefined)model.origin=min;
 const ordered=[...positive.filter(part=>part.material!=='light_blue_stained_glass'),
  ...parts.filter(part=>part.operation==='cut'),
  ...positive.filter(part=>part.material==='light_blue_stained_glass')];
 for(const part of ordered){
  const start=axes.map((axis,i)=>Math.max(0,Math.floor((part[axis+'0']-min[i])*scale)));
  const end=axes.map((axis,i)=>Math.min([model.w,model.h,model.d][i],Math.ceil((part[axis+'1']-min[i])*scale)));
  const [x0,y0,z0]=start,[x1,y1,z1]=end;
  const id=part.operation==='cut'?0:palette.findIndex(([name])=>name===part.material);
  const [w,h,d]=end.map((v,i)=>v-start[i]);
  const isRoof=['gable-x','gable-z','hip'].includes(part.operation);
  function roofLevel(x,z){
   const crossX=Math.min(x,w-1-x)/Math.max(1,Math.floor((w-1)/2));
   const crossZ=Math.min(z,d-1-z)/Math.max(1,Math.floor((d-1)/2));
   const rise=part.operation==='gable-x'?crossZ:part.operation==='gable-z'?crossX:Math.min(crossX,crossZ);
   return Math.round((h-1)*rise);
  }
  for(let z=0;z<d;z++)for(let x=0;x<w;x++){
   if(isRoof){
    const peak=roofLevel(x,z);
    const lowest=Math.min(...[[x-1,z],[x+1,z],[x,z-1],[x,z+1]].map(([u,v])=>u<0||u>=w||v<0||v>=d?0:roofLevel(u,v)));
    for(let y=lowest;y<=peak;y++)model.set(x0+x,y0+y,z0+z,id);
    continue;
   }
   for(let y=0;y<h;y++){
    if(part.model){
     const block=templateVoxel(part.model,part.turn,x,y,z,w,h,d,id);
     if(block)model.set(x0+x,y0+y,z0+z,block);
     continue;
    }
    if(part.operation==='shell'&&x>0&&x<w-1&&y>0&&y<h-1&&z>0&&z<d-1)continue;
    model.set(x0+x,y0+y,z0+z,id);
   }
  }
 }
 if(size!==undefined&&!model.data.some(Boolean))throw new Error('Empty building plan');
 return model;
}
