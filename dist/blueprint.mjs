const operations=['shell','solid','gable-x','gable-z','hip','cut'];
const materials=['stone','stone_bricks','mossy_stone_bricks','dark_oak_planks','spruce_planks','white_concrete','light_gray_concrete','gray_concrete','brown_concrete','red_concrete','terracotta','calcite','deepslate_tiles','copper_block','prismarine','light_blue_stained_glass'];
const bounds=['x0','y0','z0','x1','y1','z1'];
export const blueprintSchema={
 type:'object',additionalProperties:false,required:['parts'],
 properties:{parts:{type:'array',items:{
  type:'object',additionalProperties:false,required:['operation','material',...bounds],
  properties:{operation:{type:'string',enum:operations},material:{type:'string',enum:materials},
   ...Object.fromEntries(bounds.map(key=>[key,{type:'integer'}]))}
 }}}
};

export function validateBlueprint(plan){
 if(!Array.isArray(plan?.parts)||plan.parts.length>64)return false;
 if(!plan.parts.every(part=>part&&operations.includes(part.operation)&&materials.includes(part.material)
  &&bounds.every(key=>Number.isInteger(part[key])&&part[key]>=0&&part[key]<=100)
  &&part.x0<part.x1&&part.y0<part.y1&&part.z0<part.z1))return false;
 return plan.parts.length===0||plan.parts.some(part=>part.operation==='shell');
}
