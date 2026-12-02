export const SPECTRUM_MODES=['stereo','mono','hidden'];
export const PAGE_SIZE=60;
const clamp=(n,min,max,fallback)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;

export function normalizePlayerState(saved,tracks){
 const known=tracks&&new Set(tracks.map(track=>track.id)),s=saved&&typeof saved==='object'?saved:{};
 // While the catalog is loading, retain bounded bookmarks for later validation.
 const valid=id=>known?known.has(id):typeof id==='string'&&id.length>0&&id.length<=128;
 const first=tracks?.[0]?.id??null;
 const spectrum=SPECTRUM_MODES.includes(s.spectrum)?s.spectrum:'stereo';
 return {
  trackId:valid(s.trackId)?s.trackId:first,
  selectionId:valid(s.selectionId)?s.selectionId:valid(s.trackId)?s.trackId:first,
  position:clamp(s.position,0,86400,0),volume:clamp(s.volume,0,1,.75),
  repeat:s.repeat===true,shuffle:s.shuffle===true,
  // Credits are a temporary LCD view, never a restored player preference.
  showInfo:false,
  compact:s.compact===true,
  spectrum,
  // Keep the selected channel layout when the analyser is hidden.
  stereoSpectrum:spectrum==='hidden'?s.stereoSpectrum!==false:spectrum==='stereo',
  taskbarControls:s.taskbarControls!==false,
  query:typeof s.query==='string'?s.query.slice(0,120):'',page:Math.floor(clamp(s.page,0,Math.max(0,Math.ceil((tracks?.length??10000)/PAGE_SIZE)-1),0)),
  history:Array.isArray(s.history)?s.history.filter(valid).slice(-128):[],
 };
}

export function nextTrackId(tracks,currentId,{direction=1,shuffle=false,random=Math.random,automatic=false,repeat=false,history=[]}={}){
 if(!tracks.length)return null;
 if(automatic&&repeat)return currentId||tracks[0].id;
 if(direction<0&&shuffle&&history.length)return history.at(-1);
 const current=tracks.findIndex(track=>track.id===currentId);
 if(shuffle&&tracks.length>1){const candidates=tracks.filter(track=>track.id!==currentId);return candidates[Math.min(candidates.length-1,Math.max(0,Math.floor(random()*candidates.length)))].id;}
 const index=current+direction;
 if(automatic&&index>=tracks.length)return null;
 return tracks[(index+tracks.length)%tracks.length].id;
}

export function visibleTracks(tracks,query,page){
 const term=String(query||'').trim().toLocaleLowerCase();
 const filtered=term?tracks.filter(track=>(track.name+' '+(track.title||'')).toLocaleLowerCase().includes(term)):tracks;
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)),index=Math.max(0,Math.min(pages-1,Math.floor(page)||0));
 return {tracks:filtered.slice(index*PAGE_SIZE,(index+1)*PAGE_SIZE),count:filtered.length,page:index,pages,offset:index*PAGE_SIZE};
}

export const clockText=seconds=>{const value=Number(seconds),n=Number.isFinite(value)?Math.max(0,Math.floor(value)):0;return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');};

export function songInformation(track={},audio={}){
 const clean=value=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f]+/g,' ').replace(/\s+/g,' ').trim():'';
 const embedded=clean(audio.infoText);
 if(embedded)return embedded.slice(0,8192);
 return [audio.title||track.title||track.name,audio.artist&&'Artist: '+audio.artist,audio.tracker,
  [audio.format||track.format,audio.channels&&audio.channels+' channels'].filter(Boolean).join(' · '),
  audio.duration&&'Length: '+clockText(audio.duration),audio.message].map(clean).filter(Boolean).join('   |   ').slice(0,8192);
}

// A level meter follows post-volume PCM amplitude, not the loudest FFT bin.
export function outputLevel(left,right){
 let sum=0,count=0;
 for(const channel of [left,right])for(const sample of channel){if(Number.isFinite(sample)){sum+=sample*sample;count++;}}
 return Math.min(1,Math.sqrt(sum/Math.max(1,count))*2.5);
}

// The original LCD atlas contains ASCII glyphs. Preserve readable credits when
// module metadata uses accented names or typographic separators.
export function bitmapText(value){
 return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[•·]/g,'|').replace(/[—–]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"');
}

export function informationLines(value,columns=34){
 return wrapInformationRows(String(value).slice(0,8192).split(/\s*•\s*|\n|\s\/\s/),columns);
}

function wrapInformationRows(paragraphs,columns=34){
 const width=Math.max(8,Math.min(80,Math.floor(columns)||34)),lines=[];
 for(const paragraph of paragraphs){
  let remaining=bitmapText(paragraph).replace(/\s+/g,' ').trim();
  while(remaining&&lines.length<512){
   let end=Math.min(width,remaining.length);
   if(end<remaining.length){const space=remaining.lastIndexOf(' ',end);if(space>width/2)end=space;}
   lines.push(remaining.slice(0,end));remaining=remaining.slice(end).trimStart();
  }
 }
 return lines.length?lines:['ModPlug Player'];
}

export function songInformationLines(track={},audio={},columns=34){
 const clean=value=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f]+/g,' ').replace(/\s+/g,' ').trim():'';
 const title=(clean(audio.title)||clean(track.title)||clean(track.name)||'ModPlug Player').slice(0,8192);
 const source=clean(audio.infoText)?audio.infoText:songInformation(track,audio);
 const paragraphs=source.slice(0,8192).split(/\s*•\s*|\n|\s+\|\s+/).map(clean).filter(Boolean);
 // The decoder already prefixes its credits with the module title. Give that
 // title its own row, without repeating it or splitting punctuation in its name.
 while(paragraphs.length&&bitmapText(paragraphs[0])===bitmapText(title))paragraphs.shift();
 const credits=paragraphs.join('\n').slice(0,Math.max(0,8192-title.length));
 return wrapInformationRows([title,...credits.split(/\n|\s\/\s/)],columns);
}

export function centeredBitmapX(value,width=342){
 return Math.max(0,Math.floor((width-Math.min(34,bitmapText(value).length)*10)/2));
}
