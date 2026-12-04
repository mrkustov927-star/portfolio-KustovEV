import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const projects=JSON.parse(fs.readFileSync('data/projects.json','utf8'));
const categories=JSON.parse(fs.readFileSync('data/categories.json','utf8'));
const problems=[];
const ids=new Set();
const exists=p=>fs.existsSync(path.join('public',p));
const checkPath=p=>{if(p&&!p.startsWith('https://')&&!p.startsWith('#')&&!exists(p))problems.push('Missing file: '+p);};
for(const p of projects){if(ids.has(p.id))problems.push('Duplicate project: '+p.id);ids.add(p.id);if(!categories.some(c=>c.id===p.category))problems.push('Unknown category: '+p.category);if(p.ready&&!p.resources.length&&!p.galleryGroup)problems.push('Ready without material: '+p.id);checkPath(p.preview);checkPath(p.previewFrame);for(const r of p.resources){checkPath(r.url);if(/sig=|completion_token|download_url/.test(r.url))problems.push('Temporary URL: '+p.id);}}
const context={window:{}};vm.createContext(context);
if(exists('materials.js'))vm.runInContext(fs.readFileSync('public/materials.js','utf8'),context);else problems.push('Material index not imported');
if(exists('character-materials.js'))vm.runInContext(fs.readFileSync('public/character-materials.js','utf8'),context);else problems.push('Character card index missing');
const galleries=context.window.PORTFOLIO_MATERIALS?.galleries||{};
for(const [i,n] of [8,6,8].entries()){const key='character-pervyh-series-'+String(i+1).padStart(2,'0');if(galleries[key]?.length!==n)problems.push('Wrong Character cards count: '+key);}
for(const name of ['overview','registration','reporting'])if(exists('materials/character-pervyh-2026/'+name+'.html'))problems.push('Temporary text page remains: '+name);
for(const [key,items]of Object.entries(galleries))for(const item of items)checkPath(item.src);
for(const p of projects)if(p.galleryGroup&&!galleries[p.galleryGroup]?.length)problems.push('Empty gallery: '+p.galleryGroup);
const html=fs.readFileSync('public/index.html','utf8');
const groupCount=categories.filter(c=>c.id!=="all"&&projects.some(p=>p.category===c.id)).length;
if((html.match(/class="catalog-group"/g)||[]).length!==groupCount)problems.push('Missing collapsible category groups');
if((html.match(/class="catalog-section"/g)||[]).length!==groupCount)problems.push('Unexpected catalog section count');
if(!html.includes('class="cover-stage"'))problems.push('Adaptive cover stage missing');
if(!html.includes('class="catalog-groups" id="project-grid"'))problems.push('New catalog container missing');

if((html.match(/<article class="project-card">/g)||[]).length!==projects.length)problems.push('Static card count differs');
if(/kustov-pervye-portfolio\.mrkustov\.chatgpt\.site/.test(html))problems.push('Outdated portfolio origin');
if(problems.length){console.error(problems.join('\n'));process.exit(1)}
console.log(JSON.stringify({projects:projects.length,galleries:Object.keys(galleries).length,pages:Object.values(galleries).reduce((n,a)=>n+a.length,0),status:'ok'}));

const originals=JSON.parse(fs.readFileSync('data/originals-manifest.json','utf8'));
const downloadMap=new Map(originals.files.map(f=>[f.url,f]));
const base='https://github.com/mrkustov927-star/portfolio-KustovEV/releases/download/'+originals.releaseTag+'/';
for(const f of originals.files){
 if(!(originals.releases||[originals.releaseTag]).some(tag=>f.url.startsWith('https://github.com/mrkustov927-star/portfolio-KustovEV/releases/download/'+tag+'/'))||!f.url.endsWith(f.asset)||!f.bytes||!/^[a-f0-9]{64}$/.test(f.sha256))throw new Error('Invalid original metadata: '+f.asset);
}
for(const items of Object.values(galleries))for(const g of items){
 if(g.localOriginal){
  if(!g.original.startsWith('materials/character-pervyh-2026/')||g.original!==g.src)throw new Error('Invalid local original: '+g.title);
  const raw=fs.readFileSync(path.join('public',g.original));
  if(raw.length!==g.originalBytes||createHash('sha256').update(raw).digest('hex')!==g.originalSha256)throw new Error('Local original checksum mismatch: '+g.title);
  continue;
 }
 const f=downloadMap.get(g.original);
 if(!f||g.originalSha256!==f.sha256||g.originalBytes!==f.bytes)throw new Error('Missing or inconsistent original: '+g.title);
 if(g.originalWidth&&(!Number.isInteger(g.originalWidth)||!Number.isInteger(g.originalHeight)))throw new Error('Invalid original dimensions');
}
for(const p of projects)for(const r of p.resources){
 if(/chatgpt.com\/library/.test(r.url))throw new Error('Authenticated Library link remains: '+p.id);
 if(r.url.startsWith('https://github.com/mrkustov927-star/portfolio-KustovEV/releases/download/')&&!downloadMap.has(r.url))throw new Error('Unknown release asset: '+p.id);
}
console.log(JSON.stringify({originalFiles:originals.files.length,originalSources:Object.keys(originals.sources).length,downloads:'public'}));
