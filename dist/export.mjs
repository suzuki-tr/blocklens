import {palette} from './model.mjs';

const utf8=new TextEncoder();
const named=id=>'minecraft:'+palette[id][0];
const T={byte:1,short:2,int:3,long:4,float:5,double:6,bytes:7,string:8,list:9,compound:10,ints:11,longs:12};
const tag=(type,value)=>[T[type],value];
const byte=v=>tag('byte',v), int=v=>tag('int',v), long=v=>tag('long',v), str=v=>tag('string',v);
const list=(type,v)=>tag('list',[T[type],v]);
function nbt(value){
 const out=[];
 function number(n,b){for(let i=b-1;i>=0;i--)out.push((n>>>(i*8))&255);}
 function string(s){const b=utf8.encode(s);number(b.length,2);for(const x of b)out.push(x);}
 function valueOf(type,v){
  if(type===T.byte||type===T.short||type===T.int){number(v,2**(type-1));return;}
  if(type===T.long){const bits=BigInt.asUintN(64,BigInt(v));number(Number(bits>>32n),4);number(Number(bits&0xffffffffn),4);return;}
  if(type===T.float||type===T.double){
   const bytes=new Uint8Array(type===T.float?4:8), view=new DataView(bytes.buffer);
   if(type===T.float)view.setFloat32(0,v);else view.setFloat64(0,v);
   for(const x of bytes)out.push(x);return;
  }
  if(type===T.string){string(v);return;}
  if(type===T.compound){
   for(const [key,[id,item]] of Object.entries(v)){out.push(id);string(key);valueOf(id,item);}
   out.push(0);return;
  }
  if(type===T.list){out.push(v[0]);number(v[1].length,4);for(const item of v[1])valueOf(v[0],item);return;}
  const itemType=type===T.bytes?T.byte:type===T.ints?T.int:T.long;
  number(v.length,4);for(const item of v)valueOf(itemType,item);
 }
 out.push(T.compound);string('');valueOf(T.compound,value);
 return Uint8Array.from(out);
}
async function compress(bytes,format){
 const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream(format));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}
const nextCrc=Array.from({length:256},(_,i)=>{
 let n=i;for(let b=0;b<8;b++)n=n&1?(n>>>1)^0xedb88320:n>>>1;return n;
});
function crc32(data){
 let crc=0xffffffff;
 for(const n of data)crc=(crc>>>8)^nextCrc[(crc^n)&255];
 return (crc^0xffffffff)>>>0;
}
function zip(files){
 const entries=[],directory=[];
 let offset=0,dirSize=0;
 for(const [name,input] of Object.entries(files)){
  const data=typeof input==='string'?utf8.encode(input):input;
  const path=utf8.encode(name), crc=crc32(data);
  const local=new Uint8Array(30+path.length), central=new Uint8Array(46+path.length);
  const l=new DataView(local.buffer), c=new DataView(central.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);
  l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,path.length,true);local.set(path,30);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);
  c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,path.length,true);c.setUint32(42,offset,true);central.set(path,46);
  entries.push(local,data);directory.push(central);offset+=local.length+data.length;dirSize+=central.length;
 }
 const end=new Uint8Array(22), e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,directory.length,true);e.setUint16(10,directory.length,true);e.setUint32(12,dirSize,true);e.setUint32(16,offset,true);
 return new Blob([...entries,...directory,end],{type:'application/zip'});
}
const dataVersion=4189;
async function schematic(m){
 const ids=Array.from(new Set(m.data).add(0)), positions=new Map(ids.map((id,i)=>[id,i]));
 const bytes=m.data.map(id=>positions.get(id));
 const root={Version:int(3),DataVersion:int(dataVersion),Width:tag('short',m.w),Height:tag('short',m.h),Length:tag('short',m.d),Offset:tag('ints',[0,0,0]),Blocks:tag('compound',{
  Palette:tag('compound',Object.fromEntries(ids.map((id,i)=>[named(id),int(i)]))),
  Data:tag('bytes',bytes),BlockEntities:list('compound',[])
 })};
 return new Blob([await compress(nbt({Schematic:tag('compound',root)}),'gzip')],{type:'application/gzip'});
}
function mob(m){
 const blocks=[];
 const scale=1.6/Math.max(m.w,m.h);
 for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){
  const id=m.get(x,y,0);if(!id)continue;
  const position=[(x-m.w/2)*scale,y*scale-.42,-scale].map(v=>v.toFixed(5)+'f').join(',');
  const unit=scale.toFixed(5)+'f';
  blocks.push('{id:"minecraft:block_display",block_state:{Name:"'+named(id)+'"},transformation:{translation:['+position+'],left_rotation:[0f,0f,0f,1f],right_rotation:[0f,0f,0f,1f],scale:['+unit+','+unit+','+(scale*2).toFixed(5)+'f]}}');
 }
 return zip({
  'pack.mcmeta':JSON.stringify({pack:{pack_format:61,description:'Blocklens photo mob · Minecraft Java 1.21.4'}}),
  'data/blocklens/function/spawn.mcfunction':'summon minecraft:pig ~ ~ ~ {PersistenceRequired:1b,active_effects:[{id:"minecraft:invisibility",amplifier:0b,duration:-1,show_particles:0b}],Passengers:['+blocks.join(',')+']}\n'
 });
}
function packed(values,bits){
 const per=Math.floor(64/bits), words=Array(Math.ceil(values.length/per)).fill(0n);
 for(let i=0;i<values.length;i++)words[Math.floor(i/per)]|=BigInt(values[i])<<BigInt((i%per)*bits);
 return words;
}
function state(id){
 const [name,properties]=named(id).split('[');
 const result={Name:str(name)};
 if(properties)result.Properties=tag('compound',Object.fromEntries(properties.slice(0,-1).split(',').map(pair=>{
  const [key,value]=pair.split('=');return [key,str(value)];
 })));
 return result;
}
async function chunk(m,cx,cz){
 const base=64, minY=-64, sections=[], heights=new Uint16Array(256);
 for(let sy=-4;sy<20;sy++){
  const indices=new Uint8Array(4096), ids=[], local=new Map();
  for(let yy=0;yy<16;yy++)for(let z=0;z<16;z++)for(let x=0;x<16;x++){
   const y=sy*16+yy;
   const id=m.get(cx*16+x,y-base,cz*16+z);
   if(!local.has(id)){local.set(id,ids.length);ids.push(id);}
   indices[(yy*16+z)*16+x]=local.get(id);
   if(id)heights[z*16+x]=y-minY+1;
  }
  const blocks={palette:list('compound',ids.map(state))};
  if(ids.length>1)blocks.data=tag('longs',packed(indices,Math.max(4,Math.ceil(Math.log2(ids.length)))));
  sections.push({Y:byte(sy),block_states:tag('compound',blocks),biomes:tag('compound',{palette:list('string',['minecraft:plains'])})});
 }
 const heightmaps=packed(heights,9);
 const maps=Object.fromEntries(['WORLD_SURFACE','OCEAN_FLOOR','MOTION_BLOCKING','MOTION_BLOCKING_NO_LEAVES'].map(key=>[key,tag('longs',heightmaps)]));
 const root={DataVersion:int(dataVersion),xPos:int(cx),yPos:int(-4),zPos:int(cz),Status:str('minecraft:full'),LastUpdate:long(0),InhabitedTime:long(0),sections:list('compound',sections),Heightmaps:tag('compound',maps),block_entities:list('compound',[]),block_ticks:list('compound',[]),fluid_ticks:list('compound',[]),PostProcessing:list('list',[]),structures:tag('compound',{starts:tag('compound',{}),References:tag('compound',{})})};
 return compress(nbt(root),'deflate');
}
async function world(m){
 const tasks=[];
 for(let z=0;z<Math.ceil(m.d/16);z++)for(let x=0;x<Math.ceil(m.w/16);x++)tasks.push(chunk(m,x,z).then(bytes=>({bytes,x,z})));
 const chunks=await Promise.all(tasks);
 let sector=2;
 for(const entry of chunks){entry.sector=sector;entry.count=Math.ceil((entry.bytes.length+5)/4096);sector+=entry.count;}
 const region=new Uint8Array(sector*4096), view=new DataView(region.buffer);
 for(const {bytes,x,z,sector,count} of chunks){
  const index=(x+z*32)*4;
  view.setUint32(index,sector*256+count);view.setUint32(index+4096,Math.floor(Date.now()/1000));
  view.setUint32(sector*4096,bytes.length+1);region[sector*4096+4]=2;region.set(bytes,sector*4096+5);
 }
 let sx=Math.floor(m.w/2),sz=Math.floor(m.d/2),sy=-1,distance=Infinity;
 for(let z=0;z<m.d;z++)for(let x=0;x<m.w;x++){
  const d=(x-m.w/2)**2+(z-m.d/2)**2;if(d>=distance)continue;
  for(let y=m.h-1;y>=0;y--)if(m.get(x,y,z)){sx=x;sz=z;sy=65+y;distance=d;break;}
 }
 const dimension=(type,generator)=>tag('compound',{type:str('minecraft:'+type),generator:tag('compound',generator)});
 const noise=(settings,biome)=>({type:str('minecraft:noise'),settings:str('minecraft:'+settings),biome_source:tag('compound',biome)});
 const dimensions={
  'minecraft:overworld':dimension('overworld',{type:str('minecraft:flat'),settings:tag('compound',{biome:str('minecraft:the_void'),features:byte(0),lakes:byte(0),structure_overrides:list('string',[]),layers:list('compound',[{height:int(1),block:str('minecraft:bedrock')}])})}),
  'minecraft:the_nether':dimension('the_nether',noise('nether',{type:str('minecraft:multi_noise'),preset:str('minecraft:nether')})),
  'minecraft:the_end':dimension('the_end',noise('end',{type:str('minecraft:the_end')}))
 };
 const level={Data:tag('compound',{
  DataVersion:int(dataVersion),version:int(19133),Version:tag('compound',{Id:int(dataVersion),Name:str('1.21.4'),Series:str('main'),Snapshot:byte(0)}),
  LevelName:str('Blocklens World'),LastPlayed:long(Date.now()),GameType:int(1),allowCommands:byte(1),initialized:byte(1),hardcore:byte(0),Difficulty:byte(1),
  SpawnX:int(sx),SpawnY:int(sy),SpawnZ:int(sz),SpawnAngle:tag('float',0),GameRules:tag('compound',{spawnRadius:str('0')}),
  WorldGenSettings:tag('compound',{seed:long(0),generate_features:byte(0),bonus_chest:byte(0),dimensions:tag('compound',dimensions)})
 })};
 return zip({'Blocklens World/level.dat':await compress(nbt(level),'gzip'),'Blocklens World/region/r.0.0.mca':region});
}
export async function exportModel(model,mode){
 if(mode==='world')return {blob:await world(model),name:'blocklens-world.zip'};
 if(mode==='mob')return {blob:mob(model),name:'blocklens-mob.zip'};
 return {blob:await schematic(model),name:'blocklens.schem'};
}
