import {sample,photoModel,surface,color} from './model.mjs';
import {blueprintPrompt,parseBlueprint} from './blueprint.mjs';
import {initPartsEditor} from './parts.mjs';
import {blueprintModel} from './blueprint-model.mjs';
import {exportModel} from './export.mjs';

const $=id=>document.getElementById(id);
const canvas=$('view'),ctx=canvas.getContext('2d');
const defaultAngle=.66, defaultPitch=.51;
let elevation=defaultPitch, panX=0, panY=0;
const pointers=new Map();
let angle=defaultAngle, zoom=1, model=sample(), voxels=surface(model), bitmap, fileVersion=0;
let mode='structure', outputMode='structure', scheduled=false;
const size=$('size'), fileInput=$('file'), drop=$('drop');

function draw(){
 scheduled=false;
 const {width:w,height:h}=canvas.getBoundingClientRect();
 if(!w||!h)return;
 const dpi=Math.min(2,devicePixelRatio||1);
 canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
 ctx.setTransform(dpi,0,0,dpi,0,0);
 const c=Math.cos(angle),s=Math.sin(angle),pitch=Math.sin(elevation),vertical=Math.cos(elevation);
 const origin=model.origin??[0,0,0];
 const frameMin=origin.map(n=>Math.min(0,n));
 const frameMax=[model.w,model.h,model.d].map((n,i)=>Math.max(0,n+origin[i]));
 const [frameW,frameH,frameD]=frameMax.map((n,i)=>n-frameMin[i]);
 const [offsetX,offsetY,offsetZ]=origin.map((n,i)=>n-(frameMin[i]+frameMax[i])/2);
 const scale=Math.min(w*.81/(Math.abs(c)*frameW+Math.abs(s)*frameD),h*.85/(Math.abs(pitch)*(Math.abs(s)*frameW+Math.abs(c)*frameD)+frameH*vertical))*zoom;
 const centerX=w/2+panX,centerY=h/2+3+panY;
 const project=(x,y,z)=>{
  x+=offsetX;y+=offsetY;z+=offsetZ;
  return [centerX+(x*c-z*s)*scale,centerY+((x*s+z*c)*pitch-y*vertical)*scale];
 };
 const shadow=ctx.createRadialGradient(centerX,h*.74+panY,0,centerX,h*.74+panY,w*.31*zoom);
 shadow.addColorStop(0,'#070c09aa');shadow.addColorStop(1,'#070c0900');
 ctx.save();ctx.translate(0,h*.74+panY);ctx.scale(1,.4);ctx.translate(0,-h*.74-panY);ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h*2);ctx.restore();
 if(model.origin){
  const [x,y,z]=origin.map(n=>-n);
  ctx.save();ctx.lineWidth=1;ctx.setLineDash([4,3]);
  for(const [axis,color] of ['#cf977c','#b8f36d','#91bed6'].entries()){
   const from=[x,y,z],to=[x,y,z];
   from[axis]+=frameMin[axis];to[axis]+=frameMax[axis];
   ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(...project(...from));
   ctx.lineTo(...project(...to));ctx.stroke();
  }
  ctx.restore();
 }
 const face=(id,light,noise,points)=>{
  ctx.fillStyle=color(id,light,noise);ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.stroke();
 };
 voxels.sort((a,b)=>((a.x-b.x)*s+(a.z-b.z)*c)*vertical+(a.y-b.y)*pitch);
 for(const {x,y,z,block,faces} of voxels){
  const showX=s>=0?faces[0]:faces[1],showZ=c>=0?faces[2]:faces[3];
  const showY=pitch>=0?faces[4]:faces[5];
  if(!showX&&!showZ&&!showY)continue;
  const p=(dx,dy,dz)=>project(x+dx,y+dy,z+dz);
  const noise=((x*71+y*31+z*17)%19)-8;
  if(showX){const i=s>=0?1:0;face(block,.66,noise,[p(i,0,0),p(i,0,1),p(i,1,1),p(i,1,0)]);}
  if(showZ){const i=c>=0?1:0;face(block,.82,noise,[p(0,0,i),p(1,0,i),p(1,1,i),p(0,1,i)]);}
  if(showY){const i=pitch>=0?1:0;face(block,i?1.04:.55,noise,[p(0,i,0),p(1,i,0),p(1,i,1),p(0,i,1)]);}
 }
}
function render(){if(!scheduled){scheduled=true;requestAnimationFrame(draw);}}
function status(message){$('status').lastChild.textContent=' '+message;}
function show(next,label,reset=true){
 model=next;voxels=surface(model);outputMode=mode;
 if(reset)resetView(mode);
 $('export').disabled=!voxels.length;
 $('dimensions').textContent=[model.w,model.h,model.d].join(' × ');
 $('count').textContent=model.data.reduce((count,id)=>count+Number(Boolean(id)),0).toLocaleString('ja-JP');
 status(label);render();
}
async function loadFile(file){
 if(!file)return;
 const version=++fileVersion;
 bitmap?.close();bitmap=null;
 $('file-label').textContent=file.name;
 $('upload-note').textContent='画像を読み込み中…';
 if(file.size>20*1024*1024){$('upload-note').textContent='20 MB以下の画像を選んでください';return;}
 try{
  const decoded=await createImageBitmap(file);
  if(version!==fileVersion){decoded.close();return;}
  bitmap=decoded;
  $('upload-note').textContent=bitmap.width+' × '+bitmap.height+' px · 読み込み完了';
  status('生成待ち');
 }catch{
  if(version===fileVersion)$('upload-note').textContent='画像を読み込めませんでした';
 }
}
fileInput.addEventListener('change',()=>{loadFile(fileInput.files[0]);fileInput.value='';});
for(const event of ['dragenter','dragover'])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.add('active');});
drop.addEventListener('dragleave',()=>drop.classList.remove('active'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('active');loadFile(e.dataTransfer.files[0]);});
function updateSize(){$('size-value').textContent=size.value+' ブロック';}
const usesJson=()=>mode==='structure'&&$('source').value==='json';
const usesParts=()=>mode==='structure'&&$('source').value==='parts';
const previewParts=initPartsEditor(next=>show(next,next.data.some(Boolean)?'パーツを編集中':'パーツを追加してください',false));
function updateInput(){
 const json=usesJson(),parts=usesParts();
 $('structure-source').hidden=mode!=='structure';
 $('json-input').hidden=!json;
 $('parts-input').hidden=!parts;
 $('photo-input').hidden=json||parts;
 $('generate-settings').hidden=parts;
 $('input-heading').textContent=parts?'パーツを配置':json?'設計図を入力':'画像を読み込む';
 $('privacy').textContent=parts?'パーツの配置は3Dプレビューにすぐ反映されます':json?'設計図はお使いのブラウザー内で処理されます':'画像はお使いのブラウザー内で処理されます';
}
function blueprintError(message=''){
 const error=$('blueprint-error');
 error.hidden=!message;
 error.textContent=message;
 $('blueprint').setAttribute('aria-invalid',String(Boolean(message)));
}
size.addEventListener('input',updateSize);
$('source').addEventListener('change',()=>{updateInput();if(usesParts())previewParts();else status('生成待ち');});
$('blueprint').addEventListener('input',()=>{blueprintError();status('生成待ち');});
for(const button of document.querySelectorAll('[data-mode]'))button.addEventListener('click',()=>{
 mode=button.dataset.mode;
 for(const sibling of document.querySelectorAll('[data-mode]'))sibling.setAttribute('aria-pressed',String(sibling===button));
 size.max=mode==='mob'?20:96;updateSize();updateInput();
 if(usesParts())previewParts();else status('生成待ち');
});
$('prompt-text').value=blueprintPrompt;
$('show-prompt').onclick=()=>{
 $('copy-status').textContent='';
 $('prompt-dialog').showModal();
};
$('copy-prompt').onclick=async()=>{
 try{
  await navigator.clipboard.writeText(blueprintPrompt);
  $('copy-status').textContent='コピーしました';
 }catch{
  $('prompt-text').focus();
  $('prompt-text').select();
  $('copy-status').textContent='選択した指示文をコピーしてください';
 }
};
$('generate').addEventListener('click',()=>{
 const resolution=Number(size.value);
 if(usesJson()){
  let plan;
  try{plan=parseBlueprint($('blueprint').value);}
  catch(error){blueprintError(error.message);$('blueprint').focus();return;}
  try{
   show(blueprintModel(plan,resolution),'設計図から生成済み');
   blueprintError();
  }catch{
   blueprintError('設計図からブロックを生成できませんでした。部品の配置を確認してください。');
   $('blueprint').focus();
  }
  return;
 }
 if(!bitmap){status('画像を選択してください');fileInput.focus();return;}
 const next=photoModel(bitmap,mode,resolution);
 if(!next.data.some(Boolean)){status('画像に表示できる画素がありません');return;}
 show(next,'生成済み');
});
$('export').addEventListener('click',async()=>{
 const button=$('export');button.disabled=true;
 try{
  const {blob,name}=await exportModel(model,outputMode);
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
 }catch(error){console.error(error);status('書き出しに失敗しました');}
 finally{button.disabled=!voxels.length;}
});
function changeZoom(factor){zoom=Math.max(.45,Math.min(3,zoom*factor));render();}
$('zoom-in').onclick=()=>changeZoom(1.2);
$('zoom-out').onclick=()=>changeZoom(1/1.2);
function resetView(type){
 angle=type==='mob'?.24:defaultAngle;zoom=1;elevation=defaultPitch;panX=0;panY=0;
}
$('reset').onclick=()=>{resetView(outputMode);render();};
$('guide').onclick=()=>$('help').showModal();
function rotateView(dx,dy){
 angle+=dx*.012;
 elevation=Math.max(-1.45,Math.min(1.45,elevation+dy*.012));
 render();
}
function panView(dx,dy){panX+=dx;panY+=dy;render();}
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0||pointers.size>=2)return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
 const pointer=pointers.get(e.pointerId);
 if(!pointer)return;
 const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
 pointer.x=e.clientX;pointer.y=e.clientY;
 // Half of each finger's displacement is the change in their shared midpoint.
 if(pointers.size===2)panView(dx/2,dy/2);
 else if(e.shiftKey)panView(dx,dy);
 else rotateView(dx,dy);
});
for(const event of ['pointerup','pointercancel','lostpointercapture']){
 canvas.addEventListener(event,e=>pointers.delete(e.pointerId));
}
canvas.addEventListener('wheel',e=>{
 if(e.ctrlKey)return;
 e.preventDefault();
 const scale=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
 panView(-e.deltaX*scale,-e.deltaY*scale);
},{passive:false});
canvas.addEventListener('keydown',e=>{
 const movement={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
 if(movement){e.preventDefault();(e.shiftKey?panView:rotateView)(...movement);}
});
new ResizeObserver(render).observe(canvas);
updateInput();
show(model,'サンプル');
