import {Prisma} from "@prisma/client";
import {recommend} from "./fefo";
export async function expiryRows(tx:Prisma.TransactionClient,now:Date,itemId?:string,warehouseId?:string){
 const preview=!!itemId&&!!warehouseId;

 const [balances,items,warehouses,grn,production]=await Promise.all([
 tx.trackedInventoryLedger.groupBy({where:{itemId,warehouseId},by:["itemId","warehouseId","trackingKey"],_sum:{quantityBase:true}}),
 tx.itemMaster.findMany(),tx.warehouse.findMany(),
 tx.grnTrackingEntry.findMany({where:{acceptedBaseQty:{gt:0},line:{receipt:{status:"APPROVED"}}},include:{line:{select:{id:true,materialId:true,receipt:{select:{grnNumber:true}}}}}}),
 tx.productionReceiptAllocation.findMany({include:{receipt:{select:{id:true,itemId:true,receiptNumber:true}}}})
 ]);
 const origins=await tx.trackedInventoryLedger.findMany({where:{itemId,quantityBase:{gt:0},sourceType:{in:["POSTED_GRN","PRODUCTION_RECEIPT"]}},select:{itemId:true,trackingKey:true,sourceId:true,sourceType:true}});
 const posted=new Set(origins.map(o=>JSON.stringify([o.sourceType,o.sourceId,o.itemId,o.trackingKey])));
 const key=(id:string,k:string)=>JSON.stringify([id,k]);
 type Evidence={manufacturedAt:Date|null;expiresAt:Date|null;reference:string};
 const evidence=new Map<string,Evidence[]>();
 const add=(id:string,k:string,e:Evidence)=>{const x=key(id,k);evidence.set(x,[...(evidence.get(x)||[]),e]);};
 const legacy=new Map(items.filter(i=>i.legacyRawMaterialId).map(i=>[i.legacyRawMaterialId!,i.id]));
 for(const g of grn){const id=legacy.get(g.line.materialId);if(id&&posted.has(JSON.stringify(["POSTED_GRN",g.line.id,id,g.trackingKey])))add(id,g.trackingKey,{manufacturedAt:g.manufacturedAt,expiresAt:g.expiresAt,reference:g.line.receipt.grnNumber});}
 for(const p of production){if(posted.has(JSON.stringify(["PRODUCTION_RECEIPT",p.receipt.id,p.receipt.itemId,p.trackingKey])))add(p.receipt.itemId,p.trackingKey,{manufacturedAt:p.manufacturedAt,expiresAt:p.expiresAt,reference:p.receipt.receiptNumber});}
 const im=new Map(items.map(i=>[i.id,i])),wm=new Map(warehouses.map(w=>[w.id,w]));
 const inbound=preview?await tx.trackedInventoryLedger.groupBy({by:["trackingKey"],where:{itemId:String(itemId),warehouseId:String(warehouseId),quantityBase:{gt:0}},_min:{createdAt:true}}):[];
 const first=new Map(inbound.map(r=>[r.trackingKey,r._min.createdAt?.toISOString()||null]));
 const rows=balances.filter(b=>b._sum.quantityBase?.gt(0)).map(b=>{
 const i=im.get(b.itemId),w=wm.get(b.warehouseId),ev=evidence.get(key(b.itemId,b.trackingKey))||[];
 const dates=[...new Set(ev.map(e=>e.expiresAt?.toISOString()||null))];
 const mfg=[...new Set(ev.map(e=>e.manufacturedAt?.toISOString()||null))];
 const policy=i?.shelfLifePolicy as {enabled?:boolean;warningDays?:number}|null;
 const required=!!i&&i.kind!=="FINISHED_GOOD"&&policy?.enabled===true;
 const expiry=dates.length===1?dates[0]:null;
 const remaining=expiry?(Date.parse(expiry)-now.getTime())/86400000:null;
 const status=!i?"UNKNOWN_ITEM":dates.length>1?"CONFLICTING_EXPIRY":remaining!==null?remaining<=0?"EXPIRED":remaining<=(policy?.warningDays??7)?"EXPIRING_SOON":"VALID":required?"MISSING_MANDATORY_EXPIRY":"NO_EXPIRY_REQUIRED";
 return {itemId:b.itemId,warehouseId:b.warehouseId,code:i?.code||b.itemId,name:i?.name||"Unknown item",kind:i?.kind||"UNKNOWN",tracking:i?.trackingMethod||"UNKNOWN",warehouse:w?.code||b.warehouseId,trackingKey:b.trackingKey,quantity:b._sum.quantityBase!.toString(),unit:i?.inventoryUom||"",manufacturedAt:mfg.length===1?mfg[0]:null,expiry,remaining,status,evidence:ev,active:!!i?.active&&!!i.inventoryItem&&!!w?.active,firstInbound:preview?first.get(b.trackingKey)||null:null};
 });
 return {rows,items,warehouses};
}
export async function resolveIssueAllocations(tx:Prisma.TransactionClient,itemId:string,warehouseId:string,quantity:string,provided:{trackingKey:string;quantityBase:number}[],effectiveAt:Date=new Date(),override?:{actorId:string;actorName:string;role:string;reason?:string;document:string;lineReference:string;dryRun?:boolean}){
 const now=new Date(Math.max(Date.now(),effectiveAt.getTime()));
 const {rows,items}=await expiryRows(tx,now,itemId,warehouseId);
 const item=items.find(i=>i.id===itemId);
 if(!item)throw new Error("Unknown inventory item");
 const policy=item.shelfLifePolicy as {selection?:string;allowOverride?:boolean}|null;
 const selection=policy?.selection||"MANUAL";
 if(!["FEFO","FIFO","MANUAL"].includes(selection))throw new Error("Invalid batch selection policy");
 const result=recommend(rows,quantity,selection,item.trackingMethod);
 if(new Prisma.Decimal(result.shortage).gt(0))throw new Error("Insufficient eligible tracked stock for "+item.code);
 if(!provided.length&&selection!=="MANUAL")return result.allocations.map(a=>({trackingKey:a.trackingKey,quantityBase:Number(a.quantity)}));
 for(const a of provided){const row=result.eligible.find(r=>r.trackingKey===a.trackingKey);if(!row||new Prisma.Decimal(row.quantity).lt(a.quantityBase))throw new Error("Ineligible or insufficient batch/serial: "+a.trackingKey);}
 if(selection!=="MANUAL"&&provided.length){
  const expected=new Map(result.allocations.map(a=>[a.trackingKey,new Prisma.Decimal(a.quantity)]));
  if(provided.length!==expected.size||provided.some(a=>!expected.get(a.trackingKey)?.eq(a.quantityBase))){
   const reason=override?.reason?.trim();
   if(selection!=="FEFO"||!policy?.allowOverride||override?.role!=="ADMIN"||!reason||reason.length>1000)throw new Error("FEFO deviation requires an administrator, enabled item override and a reason (max 1000 characters). FIFO deviations are blocked.");
   if(!override.dryRun) await tx.fefoOverrideAudit.create({data:{document:override.document,lineReference:override.lineReference,itemId,warehouseId,actorId:override.actorId,actorName:override.actorName,reason,recommended:result.allocations,selected:provided,effectiveAt}});
  }
 }
 return provided;
}
