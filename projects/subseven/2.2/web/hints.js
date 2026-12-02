export function setHint(node,text){
 if(!text)return node;
 node.dataset.hint=String(text).replace(/\r\n?/g,'\n');
 node.removeAttribute('title');return node;
}
