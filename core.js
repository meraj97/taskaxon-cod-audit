'use strict';
// Pure audit logic, shared by the page and the tests.
const BN='০১২৩৪৫৬৭৮৯';
const en=s=>String(s??'').replace(/[০-৯]/g,d=>BN.indexOf(d));
function num(s){
  const t=en(s).replace(/৳|টাকা|tk\.?|bdt|taka|,|\s/gi,'').replace(/\/[-=]$/,'').replace(/^\+/,'');
  if(t===''||t==='-')return null;
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(t)?Number(t):NaN}
function parseCSV(text){
  text=String(text).replace(/^\uFEFF/,'');
  const first=text.split(/\r?\n/)[0]||'';
  const d=first.includes('\t')?'\t':(first.split(';').length>first.split(',').length?';':',');
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"'&&cell==='')q=true;
    else if(c===d){row.push(cell);cell=''}
    else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}
    else if(c!=='\r')cell+=c}
  row.push(cell);rows.push(row);
  const all=rows.filter(r=>r.some(x=>x.trim()!==''));
  return {head:(all[0]||[]).map(x=>x.trim()),rows:all.slice(1)};
}
const FIELDS={
 o:[['id','কনসাইনমেন্ট / ট্র্যাকিং আইডি',true,[/consign/,/parcel/,/order.?id/,/invoice/,/track.*(id|code|no)/,/track/,/^id$/]],
    ['cod','COD টাকা',true,[/^cod$/,/cod.*(amount|amt)/,/collectable/,/to be collected/,/sell.*(price|amount|amt)/,/^(?!.*(buy|cost|purchase|discount|advance|delivery)).*price/,/^(?!.*(buy|cost|purchase|discount|advance|delivery)).*amount/]],
    ['cost','পণ্যের কেনা দাম',false,[/product.*cost/,/buy/,/^cost$/,/purchase/]],
    ['status','স্ট্যাটাস (থাকলে)',false,[/status/]],
    ['adv','অগ্রিম নেওয়া টাকা (থাকলে)',false,[/advance/]]],
 s:[['id','কনসাইনমেন্ট / ট্র্যাকিং আইডি',true,[/consign/,/parcel/,/order.?id/,/invoice/,/track.*(id|code|no)/,/track/,/^id$/]],
    ['status','ডেলিভারি স্ট্যাটাস',true,[/delivery.*status/,/^(?!.*payment).*status/]],
    ['pay','পেমেন্ট স্ট্যাটাস (থাকলে)',false,[/payment.*status/]],
    ['got','কালেক্ট করা টাকা',true,[/^(?!.*(date|to be)).*collected.*(amount|amt)/,/^(?!.*(date|to be|collected by)).*collected/,/^(?!.*(collectable|date|to be)).*collect.*(amount|amt)/,/^cod$/,/^cod.*(amount|amt)/,/^amount$/]],
    ['charge','ডেলিভারি চার্জ',false,[/delivery.*(charge|fee)/,/^charge$/,/shipping/]],
    ['fee','COD ফি',false,[/cod.*(fee|charge)/]],
    ['ret','রিটার্ন চার্জ',false,[/return.*(charge|fee)/]]]};
function guess(head,fields){
  const used=new Set(),m={};
  const order=[...fields].sort((a,b)=>(b[0]==='fee'||b[0]==='ret')-(a[0]==='fee'||a[0]==='ret'));
  for(const [k,,,res] of order.sort((a,b)=>(b[0]==='adv')-(a[0]==='adv'))){m[k]=-1;
    for(const re of res){const i=head.findIndex((h,i)=>!used.has(i)&&re.test(h.toLowerCase().replace(/[_-]+/g,' ')));
      if(i>=0){m[k]=i;used.add(i);break}}}
  return m;
}
// only clear "it was delivered" words count; anything doubtful stays pending
function kind(s){s=String(s||'').normalize('NFC').toLowerCase().replace(/[_-]+/g,' ');
  if(/approval|request/.test(s))return'pending';
  if(/\brto\b|return|cancel|refus|ফেরত|রিটার্ন|বাতিল/.test(s))return'returned';
  if(/pending|to be|\bwill\b|pick|transit|hold|progress|ready|schedul|assign|await|unpaid|incomplete|fail|\bnot\b|\byet\b|\bout\b|পেন্ডিং|হয়নি|হয় নি/.test(s))return'pending';
  if(/\b(delivered|paid|success(ful(ly)?)?|completed?)\b|partial delivery|ডেলিভার্ড|ডেলিভারড|ডেলিভার[িী]? হয়েছে|ডেলিভারি সম্পন্ন/.test(s))return'delivered';
  return'pending'}
const key=s=>en(s).trim().replace(/^#\s*/,'').toUpperCase();
// join several statements by field, so different header names still line up
function mergeCSV(texts){
  const names={id:'Consignment ID',status:'Status',got:'Collected Amount',charge:'Delivery Charge',fee:'COD Fee',ret:'Return Charge'};
  const files=texts.map(parseCSV).filter(f=>f.head.length).map(f=>({head:f.head,rows:f.rows,m:guess(f.head,FIELDS.s)}));
  // never silently drop a needed column or a money column
  for(const f of files){
    const used=Object.values(f.m);
    if(['id','status','got'].some(k=>f.m[k]<0)||f.head.some((h,i)=>!used.includes(i)&&/charge|fee/i.test(h)))throw new Error('columns not recognised');
  }
  const keys=Object.keys(names).filter(k=>files.some(f=>f.m[k]>=0));
  if(files.some(f=>keys.some(k=>f.m[k]<0)))throw new Error('columns differ');
  const rows=files.flatMap(f=>f.rows.map(r=>keys.map(k=>r[f.m[k]]??'')));
  return [keys.map(k=>names[k]),...rows].map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n');
}
function audit(orders,om,stmt,sm,cfg){
  const issues=[],notes=[];let noCod=0,bad=0,noCost=0,matched=0,blankId=0;
  const val=(r,i)=>i>=0?(r[i]??'').trim():'';
  const n=(r,i)=>{const v=num(val(r,i));if(Number.isNaN(v)){bad++;return null}return v};
  const add=(id,type,amount,detail,level)=>issues.push({id,type,amount:Math.round(amount*100)/100,detail,level});
  const S=new Map();
  for(const r of stmt){const id=key(val(r,sm.id));if(!id){blankId++;continue}S.has(id)?S.get(id).push(r):S.set(id,[r])}
  const t={orders:0,delivered:0,returned:0,pending:0,revenue:0,charges:0,product:0,pack:0};
  const seen=new Set(),pct=cfg.pct;
  for(const o of orders){
    const id=key(val(o,om.id));if(!id){blankId++;continue}
    if(seen.has(id)){add(id,'অর্ডার শিটে দুইবার',0,'একবার ধরা হয়েছে','check');continue}
    seen.add(id);t.orders++;
    const price=n(o,om.cod),adv=n(o,om.adv??-1),cost=n(o,om.cost),rows=S.get(id);
    const cod=price===null?null:Math.max(price-(adv||0),0);
    if(price===null)noCod++;
    if(!rows){
      const k=om.status>=0&&val(o,om.status)?kind(val(o,om.status)):null;
      if(k==='delivered'){const due=(cod||0)-(cfg.maxd||0)-(pct?(cod||0)*pct/100:0);add(id,'ডেলিভার হয়েছে, স্টেটমেন্টে নেই',Math.max(due,0),'পরের স্টেটমেন্টে আসতে পারে; না এলে কুরিয়ারকে জিজ্ঞেস করুন','loss')}
      else if(k==='returned')add(id,'রিটার্ন, স্টেটমেন্টে নেই',0,'চার্জ পরে কাটতে পারে','check');
      else add(id,'স্টেটমেন্টে নেই',cod||0,'অবস্থা জানা নেই (COD টাকা দেখানো হলো)','unknown');
      continue}
    matched++;
    if(rows.length>1)add(id,'স্টেটমেন্টে একাধিক লাইন',0,rows.length+'টি লাইন, একটি ধরা হয়েছে; নিজে মিলিয়ে দেখুন','check');
    const r=rows.find(x=>kind(val(x,sm.status))!=='pending'&&/^paid$/i.test(val(x,sm.pay??-1)))||rows.find(x=>kind(val(x,sm.status))!=='pending')||rows[0],k=kind(val(r,sm.status));
    const collected=n(r,sm.got),got=collected||0,ch=Math.abs(n(r,sm.charge)||0),fee=Math.abs(n(r,sm.fee)||0),rc=Math.abs(n(r,sm.ret)||0);
    const finals=rows.filter(x=>kind(val(x,sm.status))!=='pending');
    if(new Set(finals.map(x=>kind(val(x,sm.status))+'|'+num(val(x,sm.got)))).size>1){t.pending++;add(id,'লাইনগুলোর হিসাব মিলছে না',cod||0,'স্টেটমেন্টের লাইনগুলো নিজে মিলিয়ে দেখুন','unknown');continue}
    if(k==='pending'){t.pending++;add(id,'এখনো নিশ্চিত না',cod||0,'স্ট্যাটাস: '+val(r,sm.status),'unknown');continue}
    if(k==='delivered'&&collected===null){t.pending++;add(id,'কালেক্ট টাকা পড়া যায়নি',cod||0,'স্টেটমেন্টের ঘরটি খালি বা অস্পষ্ট','unknown');continue}
    t[k]++;t.revenue+=got;t.charges+=ch+fee+rc;t.pack+=cfg.pack||0;
    if(k==='delivered'){
      if(cost===null)noCost++;else t.product+=cost;
      if(cod!==null&&cod-got>1)add(id,'টাকা কম',cod-got,'পাওনা ৳'+cod+', দেখাচ্ছে ৳'+got+' (ছাড় বা আংশিক ডেলিভারি কিনা দেখুন)','loss');
      if(cfg.maxd!==null&&ch+rc-cfg.maxd>1)add(id,'বেশি চার্জ',ch+rc-cfg.maxd,'কেটেছে ৳'+(ch+rc)+', রেট ৳'+cfg.maxd,'loss');
    }else if(cfg.maxr!==null&&ch+rc-cfg.maxr>1)add(id,'বেশি রিটার্ন চার্জ',ch+rc-cfg.maxr,'কেটেছে ৳'+(ch+rc)+', রেট ৳'+cfg.maxr,'loss');
    if(k==='delivered'&&/unpaid|pending|due/i.test(val(r,sm.pay??-1)))add(id,'পেমেন্ট এখনো বাকি',Math.max(got-ch-fee,0),'ডেলিভার হয়েছে, কুরিয়ার এখনো দেয়নি','unknown');
    if(pct!==null&&fee-got*pct/100>1)add(id,'বেশি COD ফি',fee-got*pct/100,'কেটেছে ৳'+fee,'loss');
  }
  for(const id of S.keys())if(!seen.has(id))add(id,'অর্ডার শিটে নেই',0,'এই পার্সেল আপনার শিটে পাওয়া যায়নি','check');
  if(sm.fee<0&&pct!==null){
    const f=Math.max(0,Math.round((t.revenue-t.charges)*pct/100));t.charges+=f;
    notes.push('স্টেটমেন্টে COD ফি-র কলাম নেই, তাই (কালেক্ট − চার্জ) এর '+pct+'% হিসেবে ৳'+f+' ধরা হয়েছে।');
  }
  if([...S.keys(),...seen].some(i=>/^\d(\.\d+)?E\+\d+$/.test(i)))notes.push('কিছু আইডি 2.3E+08 এর মতো হয়ে গেছে। Excel-এ আইডি কলাম Number করে আবার সেভ করুন।');
  if(sm.charge<0)notes.push('ডেলিভারি চার্জের কলাম বাছা হয়নি, তাই লাভ বেশি দেখাতে পারে। উপরে কলামটি বেছে দিন।');
  if(noCod)notes.push(noCod+'টি অর্ডারে COD টাকা পড়া যায়নি, সেগুলোতে কম টাকার যাচাই হয়নি।');
  if(sm.fee>=0&&stmt.some(r=>!Number.isInteger(num(r[sm.fee])??0)))notes.push('COD ফি ফাইলের কলাম থেকে নেওয়া হয়েছে। পেমেন্ট স্টেটমেন্টে আসল কাটা টাকা সামান্য আলাদা হতে পারে।');
  if(bad)notes.push(bad+'টি ঘরের সংখ্যা পড়া যায়নি, সেগুলো ০ বা খালি ধরা হয়েছে।');
  if(noCost)notes.push(noCost+'টি ডেলিভার হওয়া পার্সেলের কেনা দাম নেই, তাই লাভ বেশি দেখাতে পারে।');
  if(blankId)notes.push(blankId+'টি লাইনে আইডি নেই, বাদ গেছে।');
  const sum=l=>issues.filter(i=>i.level===l).reduce((a,i)=>a+i.amount,0);
  t.ads=cfg.ads||0;
  t.profit=t.revenue-t.charges-t.product-t.pack-t.ads;
  const done=t.delivered+t.returned;
  return {issues,notes,matched,t,loss:sum('loss'),unknown:sum('unknown'),returnRate:done?t.returned*100/done:0};
}
if(typeof module!=='undefined')module.exports={num,parseCSV,mergeCSV,guess,kind,audit,FIELDS};
