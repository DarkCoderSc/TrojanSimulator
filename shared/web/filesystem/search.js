import {normalizePath} from './model.js';
import {wildcard} from '../command-prompt/model.js';

export const SEARCH_LIMIT=1024;
export function* fileSearchSteps(fs,{mask='*.*',folder='C:\\',allDrives=false,recursive=false}={}){
 const patterns=String(mask).slice(0,1024).split(';').map(p=>p.trim()).filter(Boolean);
 if(!patterns.length||patterns.length>32||patterns.some(p=>/[\\/:\x00-\x1f]/.test(p)))throw Error('Enter file names or patterns such as *.txt;*.jpg. Choose the folder below.');
 const roots=allDrives?fs.drives().filter(d=>d.inserted!==false).map(d=>d.path):[normalizePath(folder)];
 if(roots.some(root=>fs.stat(root)?.kind!=='directory'))throw Error('The specified folder does not exist in this session.');
 const matches=patterns.map(wildcard),results=[],folders=[...roots];
 for(let index=0;index<folders.length&&index<10000;index++){
  for(const entry of fs.list(folders[index])){
   if(entry.kind==='directory'){if(recursive)folders.push(entry.path);}
   else if(matches.some(match=>match.test(entry.name))){results.push(entry.path);if(results.length>=SEARCH_LIMIT)return results;}
   yield;
  }
  yield;
 }
 return results;
}
export function findFiles(fs,options){
 const steps=fileSearchSteps(fs,options);
 let step;
 do{step=steps.next();}while(!step.done);
 return step.value;
}
export function validFilePaths(fs,paths){
 const found=new Set();
 for(const path of (Array.isArray(paths)?paths:[]).slice(0,SEARCH_LIMIT)){
  if(typeof path!=='string'||path.length>1024)continue;
  try{const file=fs.stat(path);if(file?.kind==='file')found.add(file.path);}catch{}
 }
 return [...found];
}
