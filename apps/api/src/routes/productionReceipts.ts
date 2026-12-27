import {resolveIssueAllocations} from "../services/issueExpiry";
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db";
import { requirePermission } from "../security/auth";
import { assertLegacyProductClear, itemMovementWhere } from "../services/unifiedInventory";
import { calculateShelfExpiry } from "../services/shelfExpiry";
export const productionReceiptsRouter=Router();
const qty=z.number().positive().finite().max(999999999999).refine(v=>Math.abs(v*10000-Math.round(v*10000))<0.000001,"Use at most four decimal places");
const date=z.string().datetime({offset:true});
const schema=z.object({orderId:z.string().min(1),fefoOverrideReason:z.string().trim().max(1000).optional(),warehouseId:z.string().min(1),quantityBase:qty,postingDate:date,notes:z.string().max(2000).optional(),backflush:z.array(z.object({orderLineId:z.string(),warehouseId:z.string(),allocations:z.array(z.object({trackingKey:z.string().trim().min(1),quantityBase:qty})).max(1000)})).default([]),allocations:z.array(z.object({trackingKey:z.string().trim().min(1).max(120),quantityBase:qty,manufacturedAt:date,expiresAt:date.nullable().optional()})).max(1000)});
const include={qualityInspection:{select:{status:true}},allocations:true,order:{select:{orderNumber:true}}};
const eligible=["RELEASED","IN_PROGRESS"];
class ReceiptError extends Error {}
function check(ok:unknown,message:string):asserts ok {if(!ok)throw new ReceiptError(message);}
productionReceiptsRouter.get("/",requirePermission("production.view"),async(_req,res,next)=>{try{res.json(await prisma.productionReceipt.findMany({include,orderBy:{createdAt:"desc"},take:500}));}catch(e){next(e);}});
productionReceiptsRouter.get("/orders",requirePermission("production.view"),async(_req,res,next)=>{try{res.json(await prisma.productionOrder.findMany({where:{status:{in:["RELEASED","IN_PROGRESS"]}},include:{finishedItem:{select:{id:true,code:true,name:true,inventoryUom:true,trackingMethod:true,kind:true,shelfLifePolicy:true}},receipts:{select:{quantityBase:true}},lines:true},orderBy:{createdAt:"desc"},take:500}));}catch(e){next(e);}});
const inbound=new Set(["PRODUCTION_RECEIPT","GRN_ACCEPTED","QUALITY_ACCEPTED","RETURN_FROM_PRODUCTION","ADJUSTMENT_IN"]);
async function requirements(tx:Prisma.TransactionClient,orderId:string,quantity:number){
 const order=await tx.productionOrder.findUnique({where:{id:orderId},include:{lines:true}});
 check(order&&eligible.includes(order.status),"Order is not eligible.");
 const prior=await tx.productionReceipt.aggregate({where:{orderId},_sum:{quantityBase:true}});
 const cumulative=new Prisma.Decimal(prior._sum.quantityBase||0).add(quantity);
 check(cumulative.lte(order.plannedQuantity),"Receipt exceeds outstanding quantity.");
 const rows=[];
 for(const line of order.lines.filter(l=>l.rowType==="ITEM"&&l.issueMethod==="BACKFLUSH")){
  check(line.itemId&&line.factorToBase.gt(0)&&line.requiredQuantity.gte(0),"Invalid frozen backflush component.");
  const item=await tx.itemMaster.findUnique({where:{id:line.itemId}});
  check(item?.active&&item.inventoryItem&&item.kind!=="SERVICE","Invalid backflush inventory item.");
  try{await assertLegacyProductClear(item,tx);}catch(e){throw new ReceiptError((e as Error).message);}
  const issued=await tx.productionMaterialIssueLine.aggregate({where:{orderLineId:line.id},_sum:{quantityBase:true}});
  const target=line.requiredQuantity.mul(line.factorToBase).mul(cumulative).div(order.plannedQuantity).toDecimalPlaces(4,Prisma.Decimal.ROUND_DOWN);
  const required=target.sub(issued._sum.quantityBase||0);
  check(required.gte(0),"Backflush history exceeds cumulative requirement; reconcile first.");
  if(required.gt(0))rows.push({orderLineId:line.id,itemId:item.id,code:item.code,name:item.name,unit:item.inventoryUom,trackingMethod:item.trackingMethod,warehouseId:line.warehouseId||order.warehouseId,quantityBase:required.toNumber()});
 }
 return rows;
}
productionReceiptsRouter.get("/backflush-preview",requirePermission("production.view"),async(req,res,next)=>{
 const q=qty.safeParse(Number(req.query.quantity));if(!q.success)return res.status(400).json({error:"Invalid receipt quantity"});
 try{res.json(await requirements(prisma,String(req.query.orderId||""),q.data));}catch(e){if(e instanceof ReceiptError)return res.status(409).json({error:e.message});next(e);}
});
productionReceiptsRouter.post("/",requirePermission("production.manage"),async(req,res,next)=>{
 const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.issues[0]?.message||"Invalid receipt"});
 try{const d=parsed.data;const result=await prisma.$transaction(async tx=>{
  const order=await tx.productionOrder.findUnique({where:{id:d.orderId},include:{finishedItem:true,lines:true}});
  check(order&&eligible.includes(order.status),"Only released or in-progress orders accept receipts.");

  const item=order.finishedItem;check(item.active&&item.inventoryItem&&item.kind!=="SERVICE","Output must be an active inventory item.");
  try{await assertLegacyProductClear(item,tx);}catch(e){throw new ReceiptError((e as Error).message);}
  const wh=await tx.warehouse.findUnique({where:{id:d.warehouseId}});check(wh?.active,"Select an active receiving warehouse.");
  const q=new Prisma.Decimal(d.quantityBase);const prior=await tx.productionReceipt.aggregate({where:{orderId:order.id},_sum:{quantityBase:true}});
  check(q.add(prior._sum.quantityBase||0).lte(order.plannedQuantity),"Receipt exceeds outstanding planned quantity.");
  const posting=new Date(d.postingDate);check(posting.getTime()<=Date.now()+60000,"Posting date cannot be in the future.");
  const tracked=item.trackingMethod!=="NONE";
  check(tracked?d.allocations.length>0:d.allocations.length===0,"Tracking allocations must match the item tracking method.");
  if(tracked){
   const movements=await tx.inventoryMovement.findMany({where:itemMovementWhere(item,wh.id)});
   const plus=new Set(["PRODUCTION_RECEIPT","GRN_ACCEPTED","QUALITY_ACCEPTED","RETURN_FROM_PRODUCTION","ADJUSTMENT_IN"]);
   const stock=movements.reduce((s,m)=>s.add(plus.has(m.type)?m.quantityBase:m.quantityBase.neg()),new Prisma.Decimal(0));
   const ledger=await tx.trackedInventoryLedger.aggregate({where:{itemId:item.id,warehouseId:wh.id},_sum:{quantityBase:true}});
   check(stock.eq(ledger._sum.quantityBase||0),"Existing tracked stock requires reconciliation.");
   check(d.allocations.reduce((s,a)=>s.add(a.quantityBase),new Prisma.Decimal(0)).eq(q),"Allocations must equal receipt quantity.");
  }
  const seen=new Set<string>();for(const a of d.allocations){
   check(!seen.has(a.trackingKey),"Duplicate tracking number.");seen.add(a.trackingKey);
   check(item.trackingMethod!=="SERIAL"||a.quantityBase===1,"Each serial must have quantity one.");
   check(new Date(a.manufacturedAt)<=posting,"Manufacturing date cannot follow posting date.");
   let calculated: Date | null;
   try { calculated=calculateShelfExpiry(new Date(a.manufacturedAt),item.kind==="FINISHED_GOOD"?null:item.shelfLifePolicy); }
   catch(e){throw new ReceiptError((e as Error).message);}
   if(calculated){
    check(!a.expiresAt || new Date(a.expiresAt).getTime()===calculated.getTime(),"Expiry must match the configured shelf life; refresh item setup.");
    a.expiresAt=calculated.toISOString();
   }
   check(!a.expiresAt||new Date(a.expiresAt)>posting,"Expiry must follow posting date.");
   check(!(await tx.productionReceiptAllocation.findFirst({where:{trackingKey:a.trackingKey,receipt:{itemId:item.id}},select:{id:true}})),"Tracking number already reserved by a production receipt.");
   check(!(await tx.trackedInventoryLedger.findFirst({where:{itemId:item.id,trackingKey:a.trackingKey},select:{id:true}})),"Tracking number already exists; use a new batch or serial.");
  }
  const qc=await tx.productionQcConfig.findUnique({where:{itemId:item.id},include:{specification:true}});
  check(!qc||qc.specification.kind===item.kind,"QC specification category mismatch; correct item setup.");
  const counter=await tx.productionOrderCounter.upsert({where:{key:"PRODUCTION_RECEIPT"},create:{key:"PRODUCTION_RECEIPT",lastNumber:1},update:{lastNumber:{increment:1}}});
  const required=await requirements(tx,order.id,d.quantityBase);
  const receipt=await tx.productionReceipt.create({data:{receiptNumber:`PRD-${String(counter.lastNumber).padStart(6,"0")}`,orderId:order.id,itemId:item.id,itemCode:item.code,itemName:item.name,warehouseId:wh.id,warehouseCode:wh.code,unit:item.inventoryUom,quantityBase:q,postingDate:posting,notes:d.notes,actorId:req.authUser?.id,actorName:req.authUser?.name,allocations:{create:d.allocations.map(a=>({trackingKey:a.trackingKey,quantityBase:a.quantityBase,manufacturedAt:new Date(a.manufacturedAt),expiresAt:a.expiresAt?new Date(a.expiresAt):null}))}},include});
  check(d.backflush.length===required.length&&new Set(d.backflush.map(r=>r.orderLineId)).size===required.length,"Refresh backflush preview and allocations.");
  const backflushLineIds=new Set<string>();
  if(required.length){
   const counter=await tx.productionOrderCounter.upsert({where:{key:"PRODUCTION_ISSUE"},create:{key:"PRODUCTION_ISSUE",lastNumber:1},update:{lastNumber:{increment:1}}});
   const issue=await tx.productionMaterialIssue.create({data:{issueNumber:`PMI-${String(counter.lastNumber).padStart(6,"0")}`,orderId:order.id,issuedAt:posting,notes:`Automatic backflush for ${receipt.receiptNumber} (${receipt.id})`,actorId:req.authUser?.id,actorName:req.authUser?.name}});
   for(const r of required){
    const row=d.backflush.find(x=>x.orderLineId===r.orderLineId);check(row,"Missing backflush allocation.");
    const component=await tx.itemMaster.findUniqueOrThrow({where:{id:r.itemId}});
    const warehouse=await tx.warehouse.findUnique({where:{id:row.warehouseId}});check(warehouse?.active,"Select active component warehouse.");
    const amount=new Prisma.Decimal(r.quantityBase);
    const movements=await tx.inventoryMovement.findMany({where:itemMovementWhere(component,warehouse.id)});
    const stock=movements.reduce((s,m)=>s.add(inbound.has(m.type)?m.quantityBase:m.quantityBase.neg()),new Prisma.Decimal(0));
    check(stock.gte(amount),`${r.code}: insufficient warehouse stock.`);
    const ledger=await tx.trackedInventoryLedger.findMany({where:{itemId:r.itemId,warehouseId:warehouse.id}});
    const balances=new Map<string,Prisma.Decimal>();for(const a of ledger)balances.set(a.trackingKey,(balances.get(a.trackingKey)||new Prisma.Decimal(0)).add(a.quantityBase));
    if(r.trackingMethod!=="NONE"){
     check([...balances.values()].reduce((s,v)=>s.add(v),new Prisma.Decimal(0)).eq(stock),`${r.code}: reconcile tracked stock first.`);
     row.allocations=await resolveIssueAllocations(tx,component.id,warehouse.id,amount.toString(),row.allocations,posting,req.authUser?{actorId:req.authUser.id,actorName:req.authUser.name,role:req.authUser.role,reason:d.fefoOverrideReason,document:issue.issueNumber,lineReference:r.orderLineId}:undefined);
     check(row.allocations.reduce((s,a)=>s.add(a.quantityBase),new Prisma.Decimal(0)).eq(amount),`${r.code}: allocations must equal required quantity.`);
    }else check(!row.allocations.length,"Untracked component cannot have allocations.");
    const il=await tx.productionMaterialIssueLine.create({data:{issueId:issue.id,orderLineId:r.orderLineId,itemId:r.itemId,materialId:component.legacyRawMaterialId,warehouseId:warehouse.id,quantityBase:amount}});
    backflushLineIds.add(il.id);
    const seen=new Set<string>();for(const a of row.allocations){
     check(!seen.has(a.trackingKey)&& (r.trackingMethod!=="SERIAL"||a.quantityBase===1),"Invalid or duplicate tracking allocation.");seen.add(a.trackingKey);
     check(balances.get(a.trackingKey)?.gte(a.quantityBase),`${r.code}: insufficient batch/serial stock.`);
     await tx.productionMaterialIssueAllocation.create({data:{issueLineId:il.id,trackingKey:a.trackingKey,quantityBase:a.quantityBase}});
     await tx.trackedInventoryLedger.create({data:{itemId:r.itemId,warehouseId:warehouse.id,trackingKey:a.trackingKey,quantityBase:-a.quantityBase,movementType:"ISSUE_OUT",sourceType:"PRODUCTION_MATERIAL_ISSUE",sourceId:il.id}});
    }
    await tx.inventoryMovement.create({data:{itemId:r.itemId,materialId:component.legacyRawMaterialId,warehouseId:warehouse.id,type:"ISSUE_TO_PRODUCTION",quantityBase:amount,unit:r.unit,referenceType:"PRODUCTION_MATERIAL_ISSUE",referenceId:il.id,referenceNo:issue.issueNumber,notes:`Backflush for ${receipt.receiptNumber}`}});
   }
  }
  if(qc){
   await tx.productionQcInspection.create({data:{receiptId:receipt.id,method:qc.method,approvalRequired:qc.approvalRequired,specificationSnapshot:{id:qc.specification.id,code:qc.specification.code,revision:qc.specification.revision,name:qc.specification.name,parameters:qc.specification.parameters}}});
  }else{
  await tx.inventoryMovement.create({data:{itemId:item.id,materialId:item.legacyRawMaterialId,warehouseId:wh.id,type:"PRODUCTION_RECEIPT",quantityBase:q,unit:item.inventoryUom,referenceType:"PRODUCTION_RECEIPT",referenceId:receipt.id,referenceNo:receipt.receiptNumber,notes:`Production order ${order.orderNumber}`}});
  for(const a of d.allocations)await tx.trackedInventoryLedger.create({data:{itemId:item.id,warehouseId:wh.id,trackingKey:a.trackingKey,quantityBase:a.quantityBase,movementType:"RECEIPT_IN",sourceType:"PRODUCTION_RECEIPT",sourceId:receipt.id}});
  }
  // Preserve actual posted issue evidence without inventing per-output quantities.
  const sourceLines=await tx.productionMaterialIssueLine.findMany({where:{issue:{orderId:order.id}},select:{id:true}});
  if(sourceLines.length)await tx.productionGenealogyLink.createMany({data:sourceLines.map(line=>({receiptId:receipt.id,issueLineId:line.id,evidence:backflushLineIds.has(line.id)?"RECEIPT_BACKFLUSH":"ORDER_CANDIDATE"}))});
  await tx.productionOrder.update({where:{id:order.id},data:{lastActionByName:req.authUser?.name}});
  await tx.productionOrderEvent.create({data:{orderId:order.id,action:"RECEIPT",fromStatus:order.status,toStatus:order.status,comment:`${receipt.receiptNumber}: ${q} ${item.inventoryUom}`,actorId:req.authUser?.id,actorName:req.authUser?.name}});
  return {...receipt,qualityInspection:qc?{status:"PENDING"}:null};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:20000});res.status(201).json(result);
 }catch(e){if(e instanceof ReceiptError)return res.status(409).json({error:e.message});if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return res.status(409).json({error:"Concurrent stock change. Refresh and retry."});console.error("[Production Receipt]",e);next(e);}
});

// Read-only evidence for the next traceability UI stage. No historical inference.
productionReceiptsRouter.get("/record/:id",requirePermission("production.view"),async(req,res,next)=>{try{
 const row=await prisma.productionReceipt.findFirst({where:{id:String(req.params.id)},include});
 if(!row)return res.status(404).json({error:"Document unavailable"});
 res.json(row);
}catch(e){next(e);}});
productionReceiptsRouter.get("/:id/genealogy",requirePermission("production.view"),async(req,res,next)=>{
 try{
  const id=req.params.id;
  if(typeof id!=="string"||!id.trim())return res.status(400).json({error:"Invalid receipt ID"});
  const receipt=await prisma.productionReceipt.findUnique({where:{id},include:{allocations:true,qualityInspection:true,genealogy:{include:{issueLine:{include:{allocations:true,issue:true}}}}}});
  if(!receipt)return res.status(404).json({error:"Receipt not found"});
  const [items,warehouses]=await Promise.all([
   prisma.itemMaster.findMany({where:{id:{in:receipt.genealogy.map(g=>g.issueLine.itemId)}},select:{id:true,code:true,name:true,inventoryUom:true}}),
   prisma.warehouse.findMany({where:{id:{in:receipt.genealogy.map(g=>g.issueLine.warehouseId)}},select:{id:true,code:true,name:true}})
  ]);
  res.json({receipt,items,warehouses,scope:"RECEIPT_LEVEL",warning:"Order candidates are not confirmed output allocations. Empty evidence may indicate historical or unissued material."});
 }catch(e){next(e);}
});
