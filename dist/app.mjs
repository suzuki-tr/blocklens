import {sample,photoModel,surface,color} from './model.mjs';
import {blueprintModel} from './blueprint-model.mjs';
import {exportModel} from './export.mjs';

const $=id=>document.getElementById(id);
const canvas=$('view'),ctx=canvas.getContext('2d');
const defaultAngle=.66;
let angle=defaultAngle, zoom=1, model=sample(), voxels=surface(model), bitmap, fileVersion=0;
let pending;
let mode='structure', outputMode='structure', scheduled=false, dragging;
const size=$('size'), fileInput=$('file'), drop=$('drop');

function draw(){
 scheduled=false;
 const {width:w,height:h}=canvas.getBoundingClientRect();
 if(!w||!h)return;
 const dpi=Math.min(2,devicePixelRatio||1);
 canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
 ctx.setTransform(dpi,0,0,dpi,0,0);
 const c=Math.cos(angle),s=Math.sin(angle),pitch=.49,vertical=.87;
 const scale=Math.min(w*.81/(Math.abs(c)*model.w+Math.abs(s)*model.d),h*.85/(pitch*(Math.abs(s)*model.w+Math.abs(c)*model.d)+model.h*vertical))*zoom;
 const centerX=w/2,centerY=h/2+3;
 const project=(x,y,z)=>{
  x-=model.w/2;y-=model.h/2;z-=model.d/2;
  return [centerX+(x*c-z*s)*scale,centerY+((x*s+z*c)*pitch-y*vertical)*scale];
 };
 const shadow=ctx.createRadialGradient(w/2,h*.74,0,w/2,h*.74,w*.31*zoom);
 shadow.addColorStop(0,'#070c09aa');shadow.addColorStop(1,'#070c0900');
 ctx.save();ctx.translate(0,h*.74);ctx.scale(1,.4);ctx.translate(0,-h*.74);ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h*2);ctx.restore();
 const face=(id,light,noise,points)=>{
  ctx.fillStyle=color(id,light,noise);ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.stroke();
 };
 voxels.sort((a,b)=>((a.x-b.x)*s+(a.z-b.z)*c)+(a.y-b.y)*.8);
 for(const {x,y,z,block,faces} of voxels){
  const showX=s>=0?faces[0]:faces[1],showZ=c>=0?faces[2]:faces[3];
  if(!showX&&!showZ&&!faces[4])continue;
  const p=(dx,dy,dz)=>project(x+dx,y+dy,z+dz);
  const noise=((x*71+y*31+z*17)%19)-8;
  if(showX){const i=s>=0?1:0;face(block,.66,noise,[p(i,0,0),p(i,0,1),p(i,1,1),p(i,1,0)]);}
  if(showZ){const i=c>=0?1:0;face(block,.82,noise,[p(0,0,i),p(1,0,i),p(1,1,i),p(0,1,i)]);}
  if(faces[4])face(block,1.04,noise,[p(0,1,0),p(1,1,0),p(1,1,1),p(0,1,1)]);
 }
}
function render(){if(!scheduled){scheduled=true;requestAnimationFrame(draw);}}
function status(message){$('status').lastChild.textContent=' '+message;}
function show(next,label){
 model=next;voxels=surface(model);outputMode=mode;zoom=1;angle=mode==='mob'?.24:defaultAngle;
 $('dimensions').textContent=[model.w,model.h,model.d].join(' × ');
 $('count').textContent=model.data.reduce((count,id)=>count+Number(Boolean(id)),0).toLocaleString('ja-JP');
 status(label);render();
}
async function loadFile(file){
 if(!file)return;
 pending?.abort();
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
size.addEventListener('input',()=>{pending?.abort();updateSize();if(bitmap)status('生成待ち');});
function updatePrivacy(){
 $('ai-option').hidden=mode!=='structure';
 $('privacy').textContent=mode==='structure'&&$('ai').checked?'AI生成を実行すると、縮小した画像を OpenAI に送信します':'画像はお使いのブラウザー内で処理されます';
}
$('ai').addEventListener('change',()=>{pending?.abort();updatePrivacy();if(bitmap)status('生成待ち');});
for(const button of document.querySelectorAll('[data-mode]'))button.addEventListener('click',()=>{
 pending?.abort();
 mode=button.dataset.mode;
 updatePrivacy();
 for(const sibling of document.querySelectorAll('[data-mode]'))sibling.setAttribute('aria-pressed',String(sibling===button));
 size.max=mode==='mob'?20:96;updateSize();
 if(bitmap)status('生成待ち');
});
function jpeg(image){
 const ratio=Math.min(1,1024/Math.max(image.width,image.height));
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(image.width*ratio));
 canvas.height=Math.max(1,Math.round(image.height*ratio));
 const context=canvas.getContext('2d',{alpha:false});
 context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
 context.drawImage(image,0,0,canvas.width,canvas.height);
 return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
}

const aiErrors={
 unconfigured:'AI生成は設定待ちです',
 no_building:'写真から建物を見つけられませんでした',
 busy:'AIが混み合っています。時間をおいて再試行してください',
 timeout:'AI生成がタイムアウトしました',
 sign_in:'AI生成にはSitesへのログインが必要です'
};
$('generate').addEventListener('click',async()=>{
 if(!bitmap){status('画像を選択してください');fileInput.focus();return;}
 const resolution=Number(size.value);
 if(mode!=='structure'||!$('ai').checked){
  const next=photoModel(bitmap,mode,resolution);
  if(!next.data.some(Boolean)){status('画像に表示できる画素がありません');return;}
  show(next,'生成済み');return;
 }
 const controller=new AbortController();
 pending=controller;
 const button=$('generate');button.disabled=true;
 status('AIで推定中…');
 try{
  const image=await jpeg(bitmap);
  if(controller.signal.aborted)return;
  if(!image)throw new Error('image');
  const response=await fetch('/api/structure',{method:'POST',body:image,signal:controller.signal});
  const data=await response.json();
  if(controller.signal.aborted)return;
  if(!response.ok){status(aiErrors[data.error]??'AI生成に失敗しました');return;}
  show(blueprintModel(data,resolution),'AI生成済み');
 }catch{
  if(!controller.signal.aborted)status('AI生成に失敗しました');
 }finally{
  if(pending===controller){pending=undefined;button.disabled=false;}
 }
});
$('export').addEventListener('click',async()=>{
 const button=$('export');button.disabled=true;
 try{
  const {blob,name}=await exportModel(model,outputMode);
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
 }catch(error){console.error(error);status('書き出しに失敗しました');}
 finally{button.disabled=false;}
});
function changeZoom(factor){zoom=Math.max(.45,Math.min(3,zoom*factor));render();}
$('zoom-in').onclick=()=>changeZoom(1.2);
$('zoom-out').onclick=()=>changeZoom(1/1.2);
$('reset').onclick=()=>{angle=outputMode==='mob'?.24:defaultAngle;zoom=1;render();};
$('guide').onclick=()=>$('help').showModal();
canvas.addEventListener('pointerdown',e=>{dragging=e.clientX;canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(dragging!==undefined){angle+=(e.clientX-dragging)*.012;dragging=e.clientX;render();}});
canvas.addEventListener('lostpointercapture',()=>{dragging=undefined;});
new ResizeObserver(render).observe(canvas);
show(model,'サンプル');
