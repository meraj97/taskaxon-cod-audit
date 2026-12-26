'use strict';
// Minimal reader for the first sheet of an .xlsx file. No dependencies, runs locally.
async function xlsxToCSV(buffer){
  const u=new Uint8Array(buffer),v=new DataView(u.buffer,u.byteOffset,u.byteLength),td=new TextDecoder();
  let e=u.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error('not an xlsx file');
  const files={};let p=v.getUint32(e+16,true);
  for(let i=v.getUint16(e+10,true);i>0;i--){
    const nl=v.getUint16(p+28,true),at=v.getUint32(p+42,true);
    files[td.decode(u.subarray(p+46,p+46+nl))]={method:v.getUint16(p+10,true),size:v.getUint32(p+20,true),at};
    p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  async function text(name){
    const f=files[name];if(!f)return'';
    const start=f.at+30+v.getUint16(f.at+26,true)+v.getUint16(f.at+28,true),raw=u.subarray(start,start+f.size);
    if(f.method===0)return td.decode(raw);
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  const unxml=s=>s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi,(m,k)=>k[0]==='#'?String.fromCodePoint(parseInt(k.slice(k[1]==='x'?2:1),k[1]==='x'?16:10)):{amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[k.toLowerCase()]);
  const runs=x=>[...x.replace(/<rPh[\s\S]*?<\/rPh>/g,'').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>unxml(m[1])).join('');
  const shared=[...(await text('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>runs(m[1]));
  const sheet=await text(Object.keys(files).filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))[0]);
  if(!sheet)throw new Error('no sheet found');
  const rows=[];
  for(const r of sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)){
    const row=[];
    for(const c of (r[1]||'').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
      const ref=/\br="([A-Z]+)/.exec(c[1]),type=/\bt="(\w+)"/.exec(c[1])?.[1],body=c[2]||'';
      const col=ref?[...ref[1]].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1:row.length;
      const val=/<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      row[col]=type==='s'?shared[+val]??'':type==='inlineStr'?runs(body):val===undefined?'':type==='str'?unxml(val):val;
    }
    rows.push(Array.from(row,x=>x??''));
  }
  return rows.map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\n');
}
if(typeof module!=='undefined')module.exports={xlsxToCSV};
