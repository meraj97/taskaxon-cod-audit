const assert=require('assert'),fs=require('fs'),path=require('path');
const C=require('../core.js');
assert.strictEqual(C.num('৳১,২৫০'),1250);assert.strictEqual(C.num('Tk. 70'),70);assert.strictEqual(C.num(''),null);assert(Number.isNaN(C.num('abc')));
assert.deepStrictEqual(C.parseCSV('a,b\n"x,1","he said ""hi"""\r\n').rows,[['x,1','he said "hi"']]);
assert.deepStrictEqual(C.parseCSV('a\tb\n1\t2').rows,[['1','2']]);
assert.strictEqual(C.kind('Return Delivered'),'returned');assert.strictEqual(C.kind('Undelivered'),'pending');assert.strictEqual(C.kind('Partial Delivered'),'delivered');
const o=C.parseCSV('consignment_id,cod_amount,product_cost,status\nA101,1250,600,Delivered\nA102,890,400,Delivered\nA103,1500,700,Returned\nA104,990,450,Delivered\nA105,2100,1100,Delivered\nA106,750,300,Delivered\nA107,1300,650,\n');
const s=C.parseCSV('Consignment ID,Status,Collected Amount,Delivery Charge,COD Fee,Return Charge\nA101,Delivered,1250,70,12.5,0\nA102,Delivered,790,70,7.9,0\nA103,Returned,0,130,0,100\nA104,Delivered,990,120,9.9,0\nA106,Delivered,750,70,7.5,0\nZ900,Delivered,500,70,5,0\n');
const om=C.guess(o.head,C.FIELDS.o),sm=C.guess(s.head,C.FIELDS.s);
assert.deepStrictEqual(om,{id:0,cod:1,cost:2,status:3,adv:-1});
assert.deepStrictEqual(sm,{fee:4,ret:5,id:0,status:1,pay:-1,got:2,charge:3});
const r=C.audit(o.rows,om,s.rows,sm,{maxd:70,maxr:130,pct:1,ads:600,pack:15});
// short 100, return overcharge 230-130=100, delivery overcharge 50, unpaid 2100-70-21=2009
assert.strictEqual(r.loss,100+100+50+2009);assert.strictEqual(r.unknown,1300);assert.strictEqual(r.matched,5);
assert.strictEqual(r.t.revenue,1250+790+990+750);
assert.strictEqual(+r.t.charges.toFixed(2),82.5+77.9+230+129.9+77.5);
assert.strictEqual(r.t.product,600+400+450+300);
assert.strictEqual(+r.t.profit.toFixed(2),+(3780-597.8-1750-75-600).toFixed(2));
assert.strictEqual(r.returnRate,20);
assert(r.issues.some(i=>i.id==='Z900'));

// status words that contain "paid" or "complete" but are not delivered
for(const w of ['Unpaid','Incomplete','Delivery Failed','Not Paid','In Transit','delivered_approval_pending'])assert.strictEqual(C.kind(w),'pending',w);
for(const w of ['Paid','Completed','delivered'])assert.strictEqual(C.kind(w),'delivered',w);
assert(Number.isNaN(C.num('0x10')));assert(Number.isNaN(C.num('1e5')));assert.strictEqual(C.num('-5.5'),-5.5);
const S=C.FIELDS.s,O=C.FIELDS.o;
const go=(a,b)=>{const x=C.parseCSV(a),y=C.parseCSV(b);return C.audit(x.rows,C.guess(x.head,O),y.rows,C.guess(y.head,S),{maxd:70,maxr:130,pct:1,ads:null,pack:null})};
// several statements with different header names and order
const merged=C.parseCSV(C.mergeCSV(['Consignment,Collected Amount,Status\n1,100,Delivered\n','status,consignment id,COD Amount\nDelivered,2,900\n']));
assert.deepStrictEqual(merged.rows,[['1','Delivered','100'],['2','Delivered','900']]);
assert.throws(()=>C.mergeCSV(['id,status,cod,delivery charge\n1,paid,1,1\n','id,status,cod\n2,paid,1\n']));
// review findings
for(const w of ['ডেলিভারি হয়নি','ডেলিভারি পেন্ডিং','Delivery in Progress','Ready for Delivery','Delivery Rescheduled','Assigned for delivery','Delivery Scheduled','Awaiting Delivery','Not yet delivered'])assert.strictEqual(C.kind(w),'pending',w);
assert.strictEqual(C.kind('ডেলিভারি বাতিল'),'returned');
for(const w of ['partial_delivered','Delivery Successful','ডেলিভারি হয়েছে'])assert.strictEqual(C.kind(w),'delivered',w);
for(const w of ['1,250/-','Tk1250/=','1250 টাকা','+1250'])assert.strictEqual(C.num(w),1250,w);
assert.strictEqual(C.guess(['id','Collectable Amount','Collected Amount'],S).got,2);
assert.strictEqual(C.guess(['id','Collection Date','COD Amount'],S).got,2);
assert.strictEqual(C.guess(['order id','Buying Price','Selling Price'],O).cod,2);
let z=go('id,cod\nA,1250\n','id,status,collected,delivery charge\nA,delivered,,70\n');
assert.strictEqual(z.loss,0);assert.strictEqual(z.unknown,1250);
z=go('id,cod\nA,1250\n','id,status,collected,delivery charge\nA,pending,0,0\nA,delivered,1250,-70\n');
assert.strictEqual(z.loss,0);assert.strictEqual(z.t.revenue,1250);assert.strictEqual(z.t.charges,70+12); // plus estimated 1% COD fee
z=go('id,cod\nA,100\n','id,status,collected\nA,delivered,100\n');
assert(z.notes.some(n=>n.includes('চার্জের কলাম')));
// second review findings
for(const w of ['To Be Delivered','Will be delivered','Pickup Completed','Pickup Successful'])assert.strictEqual(C.kind(w),'pending',w);
for(const w of ['ডেলিভার হয়েছে','ডেলিভারী হয়েছে','ডেলিভারি হয়েছে'])assert.strictEqual(C.kind(w.normalize('NFD')),'delivered',w);
for(const h of [['Discount Amount','Product Price'],['Advance Amount','Total Price'],['Delivery Amount','Price'],['Seller Name','Total Price']])assert.strictEqual(C.guess(['id',...h],O).cod,2,h[0]);
for(const h of ['Amount To Be Collected','Collected By'])assert.strictEqual(C.guess(['id',h,'Collected Amount'],S).got,2,h);
assert.throws(()=>C.mergeCSV(['CN,status,collected\n1,paid,1\n','CN,status,collected\n2,paid,1\n']));
assert.throws(()=>C.mergeCSV(['id,status,cod,total charge\n1,paid,1,1\n','id,status,cod,total charge\n2,paid,1,1\n']));
for(const two of ['600\nA,delivered,650','0\nA,delivered,1250']){const r=go('id,cod\nA,1250\n','id,status,collected\nA,delivered,'+two+'\n');assert.strictEqual(r.loss,0);assert.strictEqual(r.unknown,1250)}

// statuses from the Steadfast merchant API
for(const w of ['in_review','pending','hold','unknown','delivered_approval_pending','partial_delivered_approval_pending','cancelled_approval_pending','unknown_approval_pending'])assert.strictEqual(C.kind(w),'pending',w);
assert.strictEqual(C.kind('partial_delivered'),'delivered');assert.strictEqual(C.kind('Partial_Delivery'),'delivered');
assert.strictEqual(C.kind('cancelled'),'returned');assert.strictEqual(C.kind('RTO'),'returned');
// advance paid up front, and a # before the id
let w=go('consignment,cod_amount,advance\n#7,2450,200\n','consignment,status,cod_collected,delivery_charge\n7,delivered,2250,70\n');
assert.strictEqual(w.matched,1);assert.strictEqual(w.loss,0);

// statement without a COD fee column: fee is estimated on (collected - charges)
const read=f=>C.parseCSV(fs.readFileSync(path.join(__dirname,'..','sample-data',f),'utf8'));
const run=(a,b,cfg)=>C.audit(a.rows,C.guess(a.head,C.FIELDS.o),b.rows,C.guess(b.head,C.FIELDS.s),cfg);
const q=run(C.parseCSV('parcel_id,cod_amount\n1,380\n2,1180\n'),C.parseCSV('Consignment,COD,Charge,Status\n1,380,100,Delivered\n2,1180,55,Delivered\n'),{maxd:null,maxr:null,pct:1,ads:null,pack:null});
assert.strictEqual(q.t.charges,169);assert.strictEqual(q.t.revenue-q.t.charges,1391);
// the shipped sample files give the same result as the demo button
const d=run(read('orders.csv'),read('statement.csv'),{maxd:70,maxr:130,pct:1,ads:600,pack:15});
assert.strictEqual(d.loss,2259);assert.strictEqual(d.unknown,1300);assert.strictEqual(d.matched,5);
console.log('all tests passed');

// Steadfast-style .xlsx export (made-up data)
require('../xlsx.js').xlsxToCSV(fs.readFileSync(path.join(__dirname,'..','sample-data','steadfast-export-sample.xlsx'))).then(csv=>{
  const x=C.parseCSV(csv),m=C.guess(x.head,C.FIELDS.s);
  const at=n=>x.head.indexOf(n);
  assert.deepStrictEqual([m.id,m.status,m.pay,m.got,m.charge,m.fee],['Order ID','Delivery Status','Payment Status','COD Amount','Shipping Charge','COD Charge'].map(at));
  assert.strictEqual(x.rows[1][at('Recipient Name')],'Demo & <Buyer> B');
  const o=C.parseCSV('order id,cod_amount\n900001,500\n900002,1000\n');
  const r=C.audit(o.rows,C.guess(o.head,C.FIELDS.o),x.rows,m,{maxd:null,maxr:null,pct:1,ads:null,pack:null});
  assert.strictEqual(r.matched,2);assert.strictEqual(r.loss,0);assert.strictEqual(r.unknown,930);
  console.log('xlsx tests passed');
}).catch(e=>{console.error(e);process.exit(1)});
