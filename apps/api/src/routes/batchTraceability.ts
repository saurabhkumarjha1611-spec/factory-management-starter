import {Router} from 'express';
import {Prisma} from '@prisma/client';
import {prisma} from '../db';
import {requirePermission} from '../security/auth';
export const batchTraceabilityRouter=Router();
const read=requirePermission('production.view');
const receiptInclude={allocations:true,qualityInspection:true,order:{select:{orderNumber:true}}} as const;
batchTraceabilityRouter.get('/items',read,async(_req,res,next)=>{try{res.json(await prisma.itemMaster.findMany({select:{id:true,code:true,name:true,kind:true,inventoryUom:true,trackingMethod:true},orderBy:{code:'asc'}}));}catch(e){next(e);}});
batchTraceabilityRouter.get('/choices',read,async(req,res,next)=>{try{
 const itemId=req.query.itemId;if(typeof itemId!=='string'||!itemId)return res.status(400).json({error:'Select an item'});
 const q=typeof req.query.q==='string'?req.query.q.trim():'';
 const page=Math.max(0,Math.min(100000,Math.floor(Number(req.query.page)||0)));
 const mode=req.query.mode==='receipt'?'receipt':'batch';
 if(mode==='receipt'){const rows=await prisma.productionReceipt.findMany({where:{itemId,receiptNumber:{contains:q,mode:'insensitive'}},include:receiptInclude,orderBy:[{createdAt:'desc'},{id:'asc'}],skip:page*10,take:11});return res.json({rows:rows.slice(0,10),more:rows.length>10});}
 const rows=await prisma.trackedInventoryLedger.groupBy({by:['trackingKey'],where:{itemId,trackingKey:{contains:q,mode:'insensitive'}},orderBy:{trackingKey:'asc'},skip:page*10,take:11,_sum:{quantityBase:true}});
 res.json({rows:rows.slice(0,10).map(r=>({trackingKey:r.trackingKey,stock:String(r._sum.quantityBase||0)})),more:rows.length>10});
}catch(e){next(e);}});
// Traverse only persisted evidence. Batch identity is item + tracking key, never key alone.
batchTraceabilityRouter.get('/trace',read,async(req,res,next)=>{try{
 const itemId=req.query.itemId,key=req.query.key,receiptId=req.query.receiptId,direction=req.query.direction;
 if(typeof itemId!=='string'||(direction!=='forward'&&direction!=='backward')||(typeof key!=='string'&&typeof receiptId!=='string'))return res.status(400).json({error:'Invalid trace selection'});
 const asOf=new Date();
 const result=await prisma.$transaction(async tx=>{
 type Seed={itemId:string;key?:string;receiptId?:string;depth:number;path:string[]};
 const queue:Seed[]=[{itemId,key:typeof key==='string'?key:undefined,receiptId:typeof receiptId==='string'?receiptId:undefined,depth:0,path:[]}];
 const seen=new Set<string>();const rows:Record<string,unknown>[]=[];const warnings=new Set<string>();let truncated=false;
 const enqueue=(s:Seed)=>{if(s.depth>12||queue.length>=500){truncated=true;return;}queue.push(s);};
 while(queue.length&&seen.size<200&&rows.length<1000){const s=queue.shift()!;const identity=JSON.stringify([s.itemId,s.key,s.receiptId]);if(seen.has(identity))continue;seen.add(identity);
 const item=await tx.itemMaster.findUnique({where:{id:s.itemId},select:{code:true,name:true,inventoryUom:true,trackingMethod:true,kind:true,shelfLifePolicy:true}});if(!item){warnings.add('Missing item master: '+s.itemId);continue;}
 const base={depth:s.depth,itemCode:item.code,itemName:item.name,unit:item.inventoryUom,batch:s.key||'',path:s.path.join(' → ')};
 if(s.key!==undefined){
 const balances=await tx.trackedInventoryLedger.groupBy({by:['warehouseId'],where:{itemId:s.itemId,trackingKey:s.key},_sum:{quantityBase:true}});
 const warehouses=await tx.warehouse.findMany({where:{id:{in:balances.map(b=>b.warehouseId)}},select:{id:true,code:true}});
 rows.push({...base,type:'Batch stock',quantity:balances.reduce((a,b)=>a.add(b._sum.quantityBase||0),new Prisma.Decimal(0)).toString(),detail:balances.map(b=>`${warehouses.find(w=>w.id===b.warehouseId)?.code||b.warehouseId}: ${b._sum.quantityBase}`).join('; ')});
 const origins=await tx.postedGrnTracking.findMany({where:{itemId:s.itemId,trackingKey:s.key},take:101});if(origins.length>100)truncated=true;
 const grns=await tx.goodsReceiptLine.findMany({where:{id:{in:origins.slice(0,100).map(o=>o.lineId)}},include:{receipt:{include:{supplier:true}}}});
 const dates=await tx.grnTrackingEntry.findMany({where:{lineId:{in:origins.slice(0,100).map(o=>o.lineId)},trackingKey:s.key}});
 for(const o of origins.slice(0,100)){const d=dates.find(x=>x.lineId===o.lineId);const g=grns.find(g=>g.id===o.lineId);rows.push({...base,type:'GRN origin',document:g?.receipt.grnNumber||o.lineId,quantity:String(o.quantityBase),detail:[g?.receipt.supplier.name||'Supplier unavailable',`Manufactured: ${d?.manufacturedAt?.toISOString()||'Not recorded'}`,`Expiry: ${d?.expiresAt?.toISOString()||'Not recorded'}`].join(' | ')});}
 }
 const receipts=await tx.productionReceipt.findMany({where:{itemId:s.itemId,...(s.receiptId?{id:s.receiptId}:{allocations:{some:{trackingKey:s.key}}})},include:receiptInclude,take:101});if(receipts.length>100)truncated=true;
 for(const r of receipts.slice(0,100)){const alloc=s.key===undefined?r.allocations:r.allocations.filter(a=>a.trackingKey===s.key);rows.push({...base,type:'Production receipt',document:r.receiptNumber,receiptId:r.id,order:r.order.orderNumber,orderId:r.orderId,quantity:String(s.key===undefined?r.quantityBase:alloc[0]?.quantityBase||0),detail:alloc.map(a=>`${a.trackingKey}: ${a.quantityBase}; manufactured ${a.manufacturedAt.toISOString()}; expiry ${a.expiresAt?.toISOString()||'—'}`).join(' | ')||'Receipt-level output (no batch allocation)'});
 const policy=item.shelfLifePolicy as {enabled?:boolean}|null;
 for(const a of alloc){const expiry=a.expiresAt;const required=item.kind!=="FINISHED_GOOD"&&policy?.enabled===true;const status=expiry?(expiry.getTime()<=asOf.getTime()?"Expired now":"Within recorded expiry now"):required?"Missing mandatory expiry":"Expiry optional / not recorded";rows.push({...base,batch:a.trackingKey,type:'Receipt expiry evidence',document:r.receiptNumber,receiptId:r.id,quantity:'',detail:`${status}; manufactured ${a.manufacturedAt.toISOString()}; expiry ${expiry?.toISOString()||'Not recorded'}; evaluated ${asOf.toISOString()}. Receipt evidence only, not current batch eligibility.`});}
 const qc=r.qualityInspection;
 const disposition=qc?.disposition as {rows?:{key:string;accepted:string;rejected:string}[]}|null;
 const decision=qc?.decision as {actorName?:string;reason?:string;effectiveAt?:string;recordedAt?:string}|null;
 const spec=qc?.specificationSnapshot as {code?:string;revision?:number}|null;
 const finalized=qc?.status==='DISPOSITIONED';
 const parts=alloc.length?alloc.map(a=>({key:a.trackingKey,qty:a.quantityBase})):[{key:'',qty:r.quantityBase}];
 const detail=qc?[`Status: ${qc.status}; Result: ${qc.overallResult||'Not tested'}; Specification: ${spec?.code||'—'} / Rev ${spec?.revision??'—'}`, ...parts.map(a=>{const d=finalized?disposition?.rows?.find(x=>x.key===a.key):undefined;const released=new Prisma.Decimal(d?.accepted||0),rejected=new Prisma.Decimal(d?.rejected||0);return `${a.key||'Receipt'}: received ${a.qty}, released ${released}, rejected ${rejected}, held ${a.qty.sub(released).sub(rejected)} ${r.unit}`;}),`Inspector: ${qc.inspectorName||'—'}; inspected: ${qc.inspectedAt?.toISOString()||'—'}; recorded: ${qc.recordedAt?.toISOString()||'—'}`,`Checker / release actor: ${decision?.actorName||'—'}; effective: ${decision?.effectiveAt||'—'}; recorded: ${decision?.recordedAt||'—'}; reason: ${decision?.reason||'—'}`].join(' | '):'No production QC record — historical or QC not required; not evidence of a pass.';
 rows.push({...base,type:'Production QC',document:r.receiptNumber,receiptId:r.id,order:r.order.orderNumber,orderId:r.orderId,quantity:'',detail});
 if(direction==='forward'&&s.receiptId&&!alloc.length)warnings.add(`${r.receiptNumber}: untracked output cannot be followed to a specific downstream batch.`);
 if(direction==='forward'&&s.receiptId)for(const a of alloc)enqueue({itemId:r.itemId,key:a.trackingKey,depth:s.depth+1,path:[...s.path,r.receiptNumber]});
 if(direction==='backward'){
 const links=await tx.productionGenealogyLink.findMany({where:{receiptId:r.id},include:{issueLine:{include:{allocations:true,issue:true}}},take:101});if(links.length>100)truncated=true;if(!links.length)warnings.add(`${r.receiptNumber}: no recorded upstream genealogy; historical or missing evidence.`);
 for(const l of links.slice(0,100)){const i=l.issueLine;const source=await tx.itemMaster.findUnique({where:{id:i.itemId},select:{code:true,name:true,inventoryUom:true}});rows.push({...base,type:'Source issue',itemCode:source?.code||i.itemId,itemName:source?.name||'',unit:source?.inventoryUom||'',batch:i.allocations.map(a=>a.trackingKey).join(', '),document:i.issue.issueNumber,issueId:i.issueId,quantity:String(i.quantityBase),evidence:l.evidence,detail:i.allocations.map(a=>`${a.trackingKey}: ${a.quantityBase}`).join('; ')||'No recorded allocation',path:[...s.path,r.receiptNumber].join(' → ')});
 for(const a of i.allocations)enqueue({itemId:i.itemId,key:a.trackingKey,depth:s.depth+1,path:[...s.path,r.receiptNumber,i.issue.issueNumber]});}
 }}
 if(direction==='forward'&&s.key!==undefined){const issues=await tx.productionMaterialIssueLine.findMany({where:{itemId:s.itemId,allocations:{some:{trackingKey:s.key}}},include:{issue:true,allocations:true,genealogy:{take:101,include:{receipt:{include:receiptInclude}}}},take:101});if(issues.length>100)truncated=true;
 for(const i of issues.slice(0,100)){const a=i.allocations.find(a=>a.trackingKey===s.key);rows.push({...base,type:'Downstream issue',document:i.issue.issueNumber,issueId:i.issueId,quantity:String(a?.quantityBase||0),detail:'Actual issued allocation'});if(!i.genealogy.length)warnings.add(`${i.issue.issueNumber}: no recorded downstream receipt link.`);
 if(i.genealogy.length>100)truncated=true;for(const l of i.genealogy.slice(0,100)){const r=l.receipt;rows.push({...base,type:'Downstream relationship',document:r.receiptNumber,receiptId:r.id,order:r.order.orderNumber,orderId:r.orderId,evidence:l.evidence,quantity:'',detail:'Relationship only; no per-output consumption quantity inferred'});if(r.allocations.length)for(const a of r.allocations)enqueue({itemId:r.itemId,key:a.trackingKey,depth:s.depth+1,path:[...s.path,i.issue.issueNumber,r.receiptNumber]});else enqueue({itemId:r.itemId,receiptId:r.id,depth:s.depth+1,path:[...s.path,i.issue.issueNumber]});}}
 }
 if(direction==='backward'&&s.key!==undefined&&!receipts.length)warnings.add(`${item.code} / ${s.key}: no production origin recorded; may be purchased, opening or historical stock.`);
 }
 return {rows:rows.slice(0,1000),warnings:[...warnings],truncated:truncated||queue.length>0||rows.length>1000};
 },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:60000});res.json(result);
}catch(e){next(e);}});
