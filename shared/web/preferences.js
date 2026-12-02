// Keep existing browser preferences when moving to the independent product
// namespace. Legacy values remain untouched; only the new key is written.
export function readPreference(key,legacySuffix,fallback=null){
 try{
  const current=localStorage.getItem(key);if(current!==null)return current;
  const matches=Object.keys(localStorage).filter(name=>name.endsWith(legacySuffix));
  if(matches.length===1){const value=localStorage.getItem(matches[0]);localStorage.setItem(key,value);return value;}
 }catch{}
 return fallback;
}
