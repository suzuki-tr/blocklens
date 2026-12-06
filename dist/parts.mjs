import {renderParts} from './blueprint-model.mjs';
import {partTemplates} from './part-templates.mjs';

const presets={
 room:{label:'部屋',operation:'shell',material:'stone_bricks',w:16,h:8,d:12},
 wall:{label:'壁',operation:'solid',material:'stone_bricks',w:12,h:6,d:1},
 floor:{label:'床',operation:'solid',material:'spruce_planks',w:12,h:1,d:10},
 column:{label:'柱',operation:'solid',material:'dark_oak_planks',w:2,h:8,d:2},
 roof:{label:'切妻屋根',operation:'gable-x',material:'deepslate_tiles',w:18,h:6,d:14},
 hip:{label:'寄棟屋根',operation:'hip',material:'deepslate_tiles',w:18,h:6,d:14},
 window:{label:'窓',operation:'solid',material:'light_blue_stained_glass',w:3,h:3,d:1},
 door:{label:'入口（開口）',operation:'cut',material:'stone_bricks',w:2,h:4,d:1},
 ...partTemplates
};
const materials={
 stone:'石',stone_bricks:'石レンガ',mossy_stone_bricks:'苔むした石レンガ',spruce_planks:'トウヒの板材',
 dark_oak_planks:'ダークオークの板材',white_concrete:'白いコンクリート',red_concrete:'赤いコンクリート',
 terracotta:'テラコッタ',calcite:'方解石',deepslate_tiles:'深層岩タイル',copper_block:'銅ブロック',
 oak_log:'オークの原木',birch_log:'シラカバの原木',spruce_log:'トウヒの原木',
 light_blue_stained_glass:'空色の色付きガラス'
};
const coordinates=['x','y','z'];
const dimensions=['w','h','d'];
const limit=96, minCoordinate=-96;
const maxParts=48;
const part=(type,x=0,y=0,z=0)=>({...presets[type],type,x,y,z,turn:0});

export function exampleParts(){
 return [part('room',1,0,1),part('roof',0,8,0),part('door',8,1,12),
  part('window',3,3,12),part('window',12,3,12)];
}

export function partsModel(parts){
 return renderParts(parts.map(({operation,material,model,turn,x,y,z,w,h,d})=>({
  operation,material,model,turn,x0:x,y0:y,z0:z,x1:x+w,y1:y+h,z1:z+d
 })));
}

export function initPartsEditor(onChange){
 const $=id=>document.getElementById(id);
 const parts=exampleParts();
 const preset=$('part-preset'), list=$('part-list'), material=$('part-material');
 const inputs=[...coordinates,...dimensions].map(key=>[key,$('part-'+key)]);
 const option=(value,label)=>new Option(label,value);
 function coordinateBounds(current){
  for(let i=0;i<coordinates.length;i++){
   const axis=coordinates[i], key='part-'+axis;
   const max=limit-current[dimensions[i]];
   $(key).max=max;
   $(key+'-up').setAttribute('aria-disabled',String(current[axis]>=max));
   $(key+'-down').setAttribute('aria-disabled',String(current[axis]<=minCoordinate));
  }
 }
 preset.replaceChildren(...Object.entries(presets).map(([key,value])=>option(key,value.label)));
 material.replaceChildren(...Object.entries(materials).map(([key,label])=>option(key,label)));
 function fields(){
  const current=parts[list.selectedIndex];
  $('part-editor').hidden=!current;
  $('part-add').disabled=parts.length>=maxParts;
  $('part-copy').disabled=parts.length>=maxParts;
  if(!current)return;
  for(const [key,input] of inputs)input.value=current[key];
  coordinateBounds(current);
  $('part-material-label').hidden=current.operation==='cut';
  material.value=current.material;
 }
 function refresh(index){
  list.replaceChildren(...parts.map((item,i)=>option(String(i),`${i+1}. ${item.label}`)));
  list.disabled=!parts.length;
  list.selectedIndex=index;
  fields();
 }
 function publish(){onChange(partsModel(parts));}
 function add(next){
  if(parts.length>=maxParts)return;
  parts.push(next);
  refresh(parts.length-1);publish();
 }
 $('part-add').onclick=()=>{
  const type=preset.value;
  const next=part(type);
  const room=parts.find(item=>item.type==='room');
  if(room&&(type==='roof'||type==='hip')){
   Object.assign(next,{x:room.x-1,y:room.y+room.h,z:room.z-1,w:room.w+2,d:room.d+2});
  }else if(room&&(type==='door'||type==='window')){
   Object.assign(next,{x:room.x+Math.floor((room.w-next.w)/2),y:room.y+(type==='door'?1:3),z:room.z+room.d-1});
  }else{
   next.x=Math.max(0,...parts.filter(item=>item.operation!=='cut').map(item=>item.x+item.w));
  }
  for(let i=0;i<coordinates.length;i++){
   const axis=coordinates[i],dimension=dimensions[i];
   next[dimension]=Math.min(limit,next[dimension]);
   next[axis]=Math.max(minCoordinate,Math.min(limit-next[dimension],next[axis]));
  }
  add(next);
 };
 $('part-copy').onclick=()=>{
  const copy={...parts[list.selectedIndex]};
  const nextX=copy.x+copy.w;
  if(nextX+copy.w<=limit)copy.x=nextX;
  else copy.x=Math.max(minCoordinate,copy.x-copy.w);
  add(copy);
 };
 $('part-remove').onclick=()=>{
  const index=list.selectedIndex;
  parts.splice(index,1);refresh(Math.min(index,parts.length-1));publish();
 };
 $('part-rotate').onclick=()=>{
  const current=parts[list.selectedIndex];
  [current.w,current.d]=[current.d,current.w];
  current.x=Math.min(current.x,limit-current.w);
  current.z=Math.min(current.z,limit-current.d);
  if(current.model)current.turn=(current.turn+1)%4;
  if(current.operation==='gable-x')current.operation='gable-z';
  else if(current.operation==='gable-z')current.operation='gable-x';
  fields();publish();
 };
 list.onchange=fields;
 material.onchange=()=>{parts[list.selectedIndex].material=material.value;publish();};
 function setValue(key,requested,normalize){
  const current=parts[list.selectedIndex];
  if(!current)return;
  const dimension=dimensions.indexOf(key);
  const isSize=dimension>=0;
  const complement=isSize?coordinates[dimension]:dimensions[coordinates.indexOf(key)];
  const previous=current[key];
  const maximum=Math.min(limit,limit-current[complement]);
  if(Number.isFinite(requested))current[key]=Math.max(isSize?1:minCoordinate,Math.min(maximum,Math.round(requested)));
  if(normalize)fields();
  else coordinateBounds(current);
  if(current[key]!==previous)publish();
 }
 for(const [key,input] of inputs){
  input.oninput=()=>setValue(key,input.valueAsNumber,false);
  input.onchange=()=>setValue(key,input.valueAsNumber,true);
 }
 for(const axis of coordinates)for(const [suffix,step] of [['up',1],['down',-1]]){
  $('part-'+axis+'-'+suffix).onclick=()=>{
   const current=parts[list.selectedIndex];
   if(current)setValue(axis,current[axis]+step,true);
  };
 }
 refresh(0);
 return publish;
}
