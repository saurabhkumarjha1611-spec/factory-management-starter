import { Router } from "express";
import { Prisma, ItemKind } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db";
import { requirePermission } from "../security/auth";

export const itemsRouter = Router();
const kinds = ["RAW_MATERIAL","PACKAGING","CONSUMABLE","SEMI_FINISHED","FINISHED_GOOD","SERVICE"] as const;
const schema = z.object({
  code:z.string().trim().min(1).max(40),
  name:z.string().trim().min(2).max(200),
  description:z.string().max(1000).nullable().optional(),
  kind:z.enum(kinds),
  groupName:z.string().max(100).nullable().optional(),
  inventoryItem:z.boolean().default(true),
  purchaseItem:z.boolean().default(true),
  salesItem:z.boolean().default(false),
  inventoryUom:z.string().trim().min(1).max(30),
  trackingMethod:z.enum(["NONE","BATCH","SERIAL"]).default("NONE"),
  purchaseUom:z.string().trim().max(30).nullable().optional(),
  salesUom:z.string().trim().max(30).nullable().optional(),
  preferredSupplierId:z.string().nullable().optional(),
  defaultWarehouseId:z.string().nullable().optional(),
  minStock:z.coerce.number().min(0).default(0),
  reorderPoint:z.coerce.number().min(0).default(0),
  leadTimeDays:z.coerce.number().int().min(0).default(0),
  hsnSac:z.string().max(20).nullable().optional(),
  barcode:z.string().max(100).nullable().optional(),
  active:z.boolean().default(true),
  uoms:z.array(z.object({unitName:z.string().trim().min(1).max(30),factorToBase:z.coerce.number().positive()})).default([])
});
const fail=(res:any,message:string,status=400)=>res.status(status).json({error:message});
function normalizedUoms(base:string, uoms:{unitName:string;factorToBase:number}[]) {
  const values=[...uoms,{unitName:base,factorToBase:1}];
  const keys=values.map(v=>v.unitName.toLowerCase());
  if(new Set(keys).size!==keys.length) {
    // The base unit may be supplied explicitly with a factor of one.
    const duplicate=values.filter(v=>v.unitName.toLowerCase()===base.toLowerCase());
    if(duplicate.length!==2 || duplicate.some(v=>v.factorToBase!==1) || new Set(keys.filter(k=>k!==base.toLowerCase())).size!==keys.filter(k=>k!==base.toLowerCase()).length) throw new Error("Duplicate units or invalid base unit factor.");
  }
  return [...new Map(values.map(v=>[v.unitName.toLowerCase(),v])).values()].map(v=>({unitName:v.unitName,factorToBase:new Prisma.Decimal(v.factorToBase)}));
}

async function hasTransactions(db: typeof prisma, materialId: string|null, productId: string|null) {
  const counts: Promise<number>[]=[];
  if(materialId) counts.push(db.goodsReceiptLine.count({where:{materialId}}),db.materialIssueLine.count({where:{materialId}}),db.inventoryMovement.count({where:{materialId}}));
  if(productId) counts.push(db.productionPlanItem.count({where:{productId}}),db.productionEntry.count({where:{productId}}),db.qualityInspection.count({where:{productId}}),db.stockMovement.count({where:{productId}}),db.stockReservation.count({where:{productId}}),db.dispatchItem.count({where:{productId}}),db.wipTransaction.count({where:{productId}}),db.clientProduct.count({where:{productId}}));
  return (await Promise.all(counts)).some(n=>n>0);
}

itemsRouter.get("/",requirePermission("inventory.view"),async(req,res,next)=>{
 try{
  const q=String(req.query.q??"").trim();
  const kind=req.query.kind && kinds.includes(String(req.query.kind) as ItemKind) ? String(req.query.kind) as ItemKind:undefined;
  const items=await prisma.itemMaster.findMany({where:{...(req.query.all==="true"?{}:{active:true}),...(kind?{kind}:{}),...(q?{OR:[{code:{contains:q,mode:"insensitive"}},{name:{contains:q,mode:"insensitive"}}]}:{})},include:{uoms:true},orderBy:{code:"asc"},take:500});
  res.json(items);
 }catch(e){next(e);}
});
itemsRouter.get("/:id",requirePermission("inventory.view"),async(req,res,next)=>{
 try{const item=await prisma.itemMaster.findUnique({where:{id:String(req.params.id)},include:{uoms:true}});if(!item)return fail(res,"Item not found",404);res.json(item);}catch(e){next(e);}
});
itemsRouter.post("/",requirePermission("inventory.master.manage"),async(req,res,next)=>{
 try{
  const parsed=schema.safeParse(req.body);if(!parsed.success)return fail(res,parsed.error.issues[0]?.message??"Invalid item");
  const {uoms,minStock,reorderPoint,...data}=parsed.data;
  if(!data.inventoryItem && !data.purchaseItem && !data.salesItem)return fail(res,"Select at least one item purpose.");
  const created=await prisma.$transaction(async tx=>{
    let legacyRawMaterialId: string|undefined;
    let legacyProductId: string|undefined;
    if(data.kind==="FINISHED_GOOD" && data.inventoryItem){
      const product=await tx.product.create({data:{code:data.code,name:data.name,description:data.description,unit:data.inventoryUom,active:data.active}});
      legacyProductId=product.id;
    }else if(data.inventoryItem && data.purchaseItem && data.kind!=="SERVICE"){
      const units=normalizedUoms(data.inventoryUom,uoms);
      const category=data.groupName?await tx.materialCategory.upsert({where:{name:data.groupName},update:{},create:{name:data.groupName}}):null;
      const material=await tx.rawMaterial.create({data:{code:data.code,name:data.name,description:data.description,baseUnit:data.inventoryUom,minimumStock:new Prisma.Decimal(minStock),active:data.active,categoryId:category?.id,supplierId:data.preferredSupplierId,unitConversions:{create:units}}});
      legacyRawMaterialId=material.id;
    }
    return tx.itemMaster.create({data:{...data,legacyRawMaterialId,legacyProductId,minStock:new Prisma.Decimal(minStock),reorderPoint:new Prisma.Decimal(reorderPoint),uoms:{create:normalizedUoms(data.inventoryUom,uoms)}},include:{uoms:true}});
  });
  res.status(201).json(created);
 }catch(e){if(e instanceof Error && e.message.startsWith("Duplicate units"))return fail(res,e.message);if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002")return fail(res,"Item code already exists.",409);next(e);}
});
itemsRouter.patch("/:id",requirePermission("inventory.master.manage"),async(req,res,next)=>{
 try{
  const id=String(req.params.id),old=await prisma.itemMaster.findUnique({where:{id},include:{uoms:true}});
  if(!old)return fail(res,"Item not found",404);
  const parsed=schema.partial().safeParse(req.body);if(!parsed.success)return fail(res,parsed.error.issues[0]?.message??"Invalid item");
  const {uoms,minStock,reorderPoint,...data}=parsed.data;
  if(data.code && data.code!==old.code && (old.legacyProductId||old.legacyRawMaterialId))return fail(res,"Legacy-linked item codes cannot be changed.");
  const changingBase=data.inventoryUom!==undefined && data.inventoryUom!==old.inventoryUom;
  if(data.code!==undefined && data.code!==old.code)return fail(res,"Item code cannot be changed after creation.");
  if(changingBase){
    const used=await hasTransactions(prisma,old.legacyRawMaterialId,old.legacyProductId);
    if(used || await prisma.inventoryMovement.count({where:{itemId:id}}))return fail(res,"Inventory UoM cannot be changed after transactions exist. Deactivate this item and create a replacement.",409);
    if(uoms && uoms.some(u=>u.unitName.toLowerCase()===old.inventoryUom.toLowerCase() && u.unitName.toLowerCase()!==data.inventoryUom!.toLowerCase()))return fail(res,"Remove or update the old base unit conversion before changing the base unit.");
  }
  if(data.kind!==undefined && data.kind!==old.kind)return fail(res,"Item kind cannot be changed after creation.");
  if(data.trackingMethod!==undefined && data.trackingMethod!==old.trackingMethod){
    const allocations=await prisma.openingTrackingAllocation.count({where:{itemId:id}});
    if(allocations)return fail(res,"Clear staged opening allocations before changing tracking method.",409);
    if(await prisma.inventoryMovement.count({where:{itemId:id}}) || await prisma.trackedInventoryLedger.count({where:{itemId:id}}))return fail(res,"Tracking cannot change after stock movements exist.",409);
    if(data.trackingMethod!=="NONE" && !old.inventoryItem)return fail(res,"Tracking requires an inventory item.",409);
  }
  const item=await prisma.$transaction(async tx=>{
    const category=data.groupName?await tx.materialCategory.upsert({where:{name:data.groupName},update:{},create:{name:data.groupName}}):null;
    if(old.legacyRawMaterialId)await tx.rawMaterial.update({where:{id:old.legacyRawMaterialId},data:{name:data.name,description:data.description,active:data.active,baseUnit:changingBase?data.inventoryUom:undefined,minimumStock:minStock===undefined?undefined:new Prisma.Decimal(minStock),...(data.groupName!==undefined?{categoryId:category?.id??null}:{}),...(data.preferredSupplierId!==undefined?{supplierId:data.preferredSupplierId}:{}),...((uoms||changingBase)?{unitConversions:{deleteMany:{},create:normalizedUoms(data.inventoryUom??old.inventoryUom,uoms??[])}}:{})}});
    if(old.legacyProductId)await tx.product.update({where:{id:old.legacyProductId},data:{name:data.name,description:data.description,active:data.active,unit:changingBase?data.inventoryUom:undefined}});
    return tx.itemMaster.update({where:{id},data:{...data,...(minStock!==undefined?{minStock:new Prisma.Decimal(minStock)}:{}),...(reorderPoint!==undefined?{reorderPoint:new Prisma.Decimal(reorderPoint)}:{}),...((uoms||changingBase)?{uoms:{deleteMany:{},create:normalizedUoms(data.inventoryUom??old.inventoryUom,uoms??[])}}:{})},include:{uoms:true}});
  });
  res.json(item);
 }catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002")return fail(res,"Item code already exists.",409);next(e);}
});

itemsRouter.delete("/:id",requirePermission("inventory.master.manage"),async(req,res,next)=>{
 try{
  const id=String(req.params.id);
  const item=await prisma.itemMaster.findUnique({where:{id}});
  if(!item)return fail(res,"Item not found",404);
  if(await hasTransactions(prisma,item.legacyRawMaterialId,item.legacyProductId))return fail(res,"This item has linked records or transaction history. Deactivate it instead.",409);
  await prisma.$transaction(async tx=>{
   await tx.itemMaster.delete({where:{id}});
   if(item.legacyRawMaterialId)await tx.rawMaterial.delete({where:{id:item.legacyRawMaterialId}});
   if(item.legacyProductId)await tx.product.delete({where:{id:item.legacyProductId}});
  });
  res.json({deleted:true,id});
 }catch(e){
  if(e instanceof Prisma.PrismaClientKnownRequestError && e.code==="P2003")return fail(res,"This item is referenced elsewhere. Deactivate it instead.",409);
  next(e);
 }
});

// Read-only warehouse stock reconciliation for the opening-allocation screen.
itemsRouter.get("/:id/opening-summary",requirePermission("inventory.view"),async(req,res,next)=>{
 try{
  const item=await prisma.itemMaster.findUnique({where:{id:String(req.params.id)}});
  if(!item)return fail(res,"Item not found",404);
  if(item.trackingMethod==="NONE"||!item.legacyRawMaterialId)return fail(res,"Opening allocations require a batch/serial-managed raw material.");
  const [warehouses,movements,allocations]=await Promise.all([
   prisma.warehouse.findMany({where:{active:true},orderBy:{code:"asc"}}),
   prisma.inventoryMovement.findMany({where:{materialId:item.legacyRawMaterialId},select:{warehouseId:true,type:true,quantityBase:true}}),
   prisma.openingTrackingAllocation.findMany({where:{itemId:item.id},orderBy:{trackingKey:"asc"}})
  ]);
  const plus=new Set(["PRODUCTION_RECEIPT","GRN_ACCEPTED","QUALITY_ACCEPTED","RETURN_FROM_PRODUCTION","ADJUSTMENT_IN"]);
  res.json({trackingMethod:item.trackingMethod,trackingActive:false,warehouses:warehouses.map(w=>{
   const stockBaseQty=movements.filter(m=>m.warehouseId===w.id).reduce((sum,m)=>sum+(plus.has(m.type)?1:-1)*Number(m.quantityBase),0);
   const rows=allocations.filter(a=>a.warehouseId===w.id);
   const allocatedBaseQty=rows.reduce((sum,a)=>sum+Number(a.quantityBase),0);
   return {warehouseId:w.id,warehouseName:w.name,warehouseCode:w.code,stockBaseQty,allocatedBaseQty,reconciled:Math.abs(stockBaseQty-allocatedBaseQty)<0.0001,allocations:rows.map(a=>({trackingKey:a.trackingKey,quantityBase:String(a.quantityBase)}))};
  })});
 }catch(e){next(e);}
});
// Stage 2B foundation: save a complete opening allocation per warehouse.
// Does NOT activate live tracking or create inventory movements.
itemsRouter.get("/:id/opening-allocations",requirePermission("inventory.view"),async(req,res,next)=>{
 try {
  const item=await prisma.itemMaster.findUnique({where:{id:String(req.params.id)}});
  if(!item)return fail(res,"Item not found",404);
  const rows=await prisma.openingTrackingAllocation.findMany({where:{itemId:item.id},orderBy:[{warehouseId:"asc"},{trackingKey:"asc"}]});
  res.json({trackingMethod:item.trackingMethod,activeTracking:false,allocations:rows});
 }catch(e){next(e);}
});
itemsRouter.put("/:id/opening-allocations/:warehouseId",requirePermission("inventory.master.manage"),async(req,res,next)=>{
 try {
  const itemId=String(req.params.id),warehouseId=String(req.params.warehouseId);
  const parsed=z.object({allocations:z.array(z.object({trackingKey:z.string().trim().min(1).max(100),quantityBase:z.number().positive().finite()})).max(10000)}).safeParse(req.body);
  if(!parsed.success)return fail(res,"Provide valid tracking keys and positive quantities.");
  const allocations=parsed.data.allocations;
  const result=await prisma.$transaction(async tx=>{
    const item=await tx.itemMaster.findUnique({where:{id:itemId}});
    if(!item||item.trackingMethod==="NONE"||!item.legacyRawMaterialId)throw new Error("Choose a batch/serial-managed raw material first.");
    const warehouse=await tx.warehouse.findUnique({where:{id:warehouseId}});
    if(!warehouse||!warehouse.active)throw new Error("Warehouse is missing or inactive.");
    const keys=allocations.map(a=>a.trackingKey.toLowerCase());
    if(new Set(keys).size!==keys.length)throw new Error("Duplicate batch/serial identifiers.");
    if(item.trackingMethod==="SERIAL" && allocations.some(a=>a.quantityBase!==1))throw new Error("Each serial must have quantity exactly 1.");
    if(item.trackingMethod==="SERIAL"){
      const others=await tx.openingTrackingAllocation.findMany({where:{itemId,warehouseId:{not:warehouseId}},select:{trackingKey:true}});
      if(others.some(a=>keys.includes(a.trackingKey.toLowerCase())))throw new Error("Serial already allocated in another warehouse.");
    }
    const movements=await tx.inventoryMovement.findMany({where:{materialId:item.legacyRawMaterialId,warehouseId},select:{type:true,quantityBase:true}});
    const plus=new Set(["PRODUCTION_RECEIPT","GRN_ACCEPTED","QUALITY_ACCEPTED","RETURN_FROM_PRODUCTION","ADJUSTMENT_IN"]);
    const available=movements.reduce((n,m)=>n+(plus.has(m.type)?1:-1)*Number(m.quantityBase),0);
    const allocated=allocations.reduce((n,a)=>n+a.quantityBase,0);
    if(available < -0.0001 || Math.abs(allocated-available)>0.0001)throw new Error(`Opening allocation ${allocated} must equal warehouse stock ${available} ${item.inventoryUom}.`);
    await tx.openingTrackingAllocation.deleteMany({where:{itemId,warehouseId}});
    if(allocations.length)await tx.openingTrackingAllocation.createMany({data:allocations.map(a=>({itemId,warehouseId,trackingKey:a.trackingKey,quantityBase:a.quantityBase}))});
    return {ok:true,itemId,warehouseId,allocatedBaseQty:allocated,warehouseStockBaseQty:available,trackingActive:false};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  res.json(result);
 }catch(e:any){if(e instanceof Error)return fail(res,e.message);next(e);}
});

// Stage 3D.2A: configuration only; no stock or expiry dates are changed.
const shelfPolicy = z.object({enabled:z.boolean(),duration:z.number().int().min(1).max(100000),unit:z.enum(["HOURS","DAYS","MONTHS","YEARS"]),warningDays:z.number().int().min(0).max(36500),selection:z.enum(["FEFO","FIFO","MANUAL"]),allowOverride:z.boolean()});
itemsRouter.get("/:id/shelf-life",requirePermission("inventory.view"),async(req,res,next)=>{
 try {const id=String(req.params.id);const item=await prisma.itemMaster.findUnique({where:{id}});if(!item)return fail(res,"Item not found",404);
 const history=await prisma.itemShelfLifeAudit.findMany({where:{itemId:id},orderBy:{recordedAt:"desc"},take:100});res.json({policy:item.shelfLifePolicy,history});}catch(e){next(e);}
});
itemsRouter.put("/:id/shelf-life",requirePermission("inventory.master.manage"),async(req,res,next)=>{
 try {const p=z.object({policy:shelfPolicy,reason:z.string().trim().min(1).max(2000)}).safeParse(req.body);if(!p.success)return fail(res,"Invalid shelf-life configuration or missing reason");
 const id=String(req.params.id),actor=req.authUser!;
 const result=await prisma.$transaction(async tx=>{const item=await tx.itemMaster.findUnique({where:{id}});if(!item)return "missing";
 const policy=p.data.policy;
 if(!item.inventoryItem||item.trackingMethod!=="BATCH"||!item.active)return "ineligible";
 if(policy.selection==="FEFO"&&!policy.enabled)return "invalid";
 if(policy.selection!=="FEFO"&&policy.allowOverride)return "invalid";
 await tx.itemMaster.update({where:{id},data:{shelfLifePolicy:policy}});
 await tx.itemShelfLifeAudit.create({data:{itemId:id,previous:item.shelfLifePolicy??Prisma.JsonNull,revised:policy,reason:p.data.reason,actorId:actor.id,actorName:actor.name}});return "ok";
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(result==="missing")return fail(res,"Item not found",404);if(result==="ineligible")return fail(res,"Requires an active batch-managed inventory item");if(result==="invalid")return fail(res,"FEFO requires shelf life; override applies only to FEFO");res.json({ok:true});
 }catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return fail(res,"Concurrent update; reload and retry",409);next(e);}
});
