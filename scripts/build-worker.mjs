import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const output=resolve(process.argv[2]??'build');
const files=['index.html','style.css','app.mjs','model.mjs','structure.mjs','export.mjs','blueprint.mjs','blueprint-model.mjs'];
const assets=Object.fromEntries(await Promise.all(files.map(async file=>{
 const route=file==='index.html'?'/':'/'+file;
 return [route,await readFile(resolve(root,'dist',file),'utf8')];
})));
const api=(await readFile(resolve(root,'worker/api.mjs'),'utf8')).replace(/^import .*\n/,'');
const source=assets['/blueprint.mjs']+'\n'+api+`
const assets = ${JSON.stringify(assets)};
export default {
 fetch(request,env){
  const {pathname}=new URL(request.url);
  if(pathname==='/api/structure')return structureApi(request,env);
  const body=assets[pathname];
  if(!Object.hasOwn(assets,pathname))return new Response('Not found',{status:404});
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
  const type=pathname==='/'?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript';
  return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'}});
 }
};
`;
await mkdir(resolve(output,'server'),{recursive:true});
await writeFile(resolve(output,'server/index.js'),source);
