// Udhari integration tests. Run against the same disposable, seeded API/database as tests/e2e.js.
const BASE=process.env.BASE||'http://localhost:5055/api';let pass=0,fail=0;
const ok=(n,c,x)=>{if(c)pass++;else{fail++;console.error('FAIL',n,x??'');}};
const uid=()=>`credit-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
async function call(method,path,token,body){const h={};if(token)h.Authorization='Bearer '+token;if(body){h['Content-Type']='application/json';}const r=await fetch(BASE+path,{method,headers:h,body:body?JSON.stringify(body):undefined});let json=null;try{json=await r.json();}catch{}return{status:r.status,json};}
(async()=>{
 const login=async email=>(await call('POST','/auth/login',null,{email,password:'Admin@123'})).json?.token;
 const A=await login('admin@kirana.in'),M=await login('manager@kirana.in'),C=await login('cashier@kirana.in');ok('credit test role login',!!A&&!!M&&!!C);if(!A||!M||!C)throw new Error('Seeded test users are unavailable');
 const products=(await call('GET','/products',C)).json.data,p=products.find(x=>x.is_active&&Number(x.quantity)>=5);ok('test product with stock',!!p);if(!p)throw new Error('No product with stock for credit test');
 const mobile='9'+String(Math.floor(100000000+Math.random()*899999999));const customer={name:'Udhari E2E '+Date.now(),mobile,address:'Test address'};
 let r=await call('POST','/credit/applications',C,customer);const id=r.json?.customer_id;ok('new customer application pending',r.status===201&&r.json.status==='pending',r.json);const duplicate=await call('POST','/credit/applications',C,customer);ok('duplicate mobile does not create another profile',duplicate.status===200&&duplicate.json.customer_id===id&&duplicate.json.existing===true,duplicate.json);
 ok('pending profile created', (await call('GET',`/credit/customers/${id}`,A)).json?.data?.status==='pending');
 const price=Number(p.selling_price),sale=(credit,paid=0)=>call('POST','/sales',C,{idempotency_key:uid(),customer_id:id,items:[{product_id:p.id,quantity:1}],payments:paid?[{method:'cash',amount:paid}]:[],credit_amount:credit});
 r=await sale(price);ok('pending credit sale blocked',r.status===403,r.json);
 r=await call('POST','/sales',C,{idempotency_key:uid(),customer_id:id,items:[{product_id:p.id,quantity:1}],payments:[{method:'cash',amount:price}]});ok('pending customer can still pay cash',r.status===201,r.json);
 ok('manager cannot approve', (await call('POST',`/credit/customers/${id}/decision`,M,{action:'approve',credit_limit:price*2,repayment_due_days:30})).status===403);
 ok('cashier cannot approve', (await call('POST',`/credit/customers/${id}/decision`,C,{action:'approve',credit_limit:price*2,repayment_due_days:30})).status===403);
 r=await call('POST',`/credit/customers/${id}/decision`,A,{action:'approve',credit_limit:price*2,repayment_due_days:30,reason:'E2E approved'});ok('admin approves application',r.status===200&&r.json.status==='approved',r.json);
 r=await sale(price);ok('credit sale within limit',r.status===201&&r.json.credit_amount===price,r.json);
 const mixed=await sale(Number((price/2).toFixed(2)),Number((price/2).toFixed(2)));ok('mixed cash and Udhari sale',mixed.status===201,mixed.json);
 const over=await sale(price);ok('credit sale above limit blocked',over.status===409,over.json);
 let profile=(await call('GET',`/credit/customers/${id}`,A)).json.data;ok('outstanding equals credit portions',Math.abs(Number(profile.outstanding_amount)-Number((price*1.5).toFixed(2)))<0.02,profile);
 const amount=Number((price/2).toFixed(2)),key=uid(),collection={customer_id:id,amount,method:'cash',idempotency_key:key};
 const c1=await call('POST','/credit/collections',C,collection),c2=await call('POST','/credit/collections',C,collection);ok('partial collection succeeds',c1.status===201,c1.json);ok('duplicate collection returns same receipt',c2.json?.duplicate===true&&c2.json.receipt_id===c1.json.receipt_id,c2.json);
 profile=(await call('GET',`/credit/customers/${id}`,A)).json.data;ok('partial collection reduces outstanding',Math.abs(Number(profile.outstanding_amount)-Number(price))<0.02,profile);
 const full=await call('POST','/credit/collections',C,{customer_id:id,amount:Number(profile.outstanding_amount),method:'cash',idempotency_key:uid()});ok('full collection succeeds',full.status===201,full.json);
 profile=(await call('GET',`/credit/customers/${id}`,A)).json.data;ok('full collection clears outstanding',Number(profile.outstanding_amount)===0,profile);
 await call('POST',`/credit/customers/${id}/decision`,A,{action:'suspend',reason:'E2E suspend'});ok('suspended credit sale blocked',(await sale(price)).status===403);
 ok('customer has ledger history',(await call('GET',`/credit/customers/${id}/ledger`,A)).json?.data?.length>=4);
 const mobile2='9'+String(Math.floor(100000000+Math.random()*899999999)),customer2={name:'Udhari Race '+Date.now(),mobile:mobile2};const app2=await call('POST','/credit/applications',C,customer2),id2=app2.json.customer_id;await call('POST',`/credit/customers/${id2}/decision`,A,{action:'approve',credit_limit:price,repayment_due_days:30,reason:'Concurrency test'});const race=await Promise.all([1,2].map(()=>call('POST','/sales',C,{idempotency_key:uid(),customer_id:id2,items:[{product_id:p.id,quantity:1}],payments:[],credit_amount:price})));ok('concurrent credit sales cannot exceed limit',race.filter(x=>x.status===201).length===1&&race.filter(x=>x.status===409).length===1,race.map(x=>x.status));
 console.log(`credit-e2e PASS ${pass} FAIL ${fail}`);if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1);});
