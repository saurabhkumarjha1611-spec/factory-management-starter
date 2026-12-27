import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db";
import { requirePermission } from "../security/auth";

export const bomRouter = Router();
const rowSchema=z.object({rowType:z.enum(["ITEM","RESOURCE","TEXT","ROUTE_STAGE"]).default("ITEM"),itemId:z.string().nullable().optional(),code:z.string().trim().max(80).nullable().optional(),description:z.string().trim().max(2000).nullable().optional(),warehouseId:z.string().nullable().optional(),quantity:z.coerce.number().finite().nonnegative(),unitName:z.string().trim().max(30).default(""),unitPrice:z.coerce.number().finite().nonnegative().default(0),issueMethod:z.enum(["MANUAL","BACKFLUSH"]).default("MANUAL"),resourceQuantityMode:z.enum(["FIXED","PROPORTIONAL"]).default("FIXED")});
const inputSchema=z.object({finishedItemId:z.string().min(1),baseQuantity:z.coerce.number().positive().finite(),notes:z.string().max(1000).optional().nullable(),components:z.array(rowSchema).min(1).max(200)});
const include={finishedItem:true,components:{include:{item:true},orderBy:{sequence:"asc" as const}}};
const fail=(res:any,message:string,status=400)=>res.status(status).json({error:message});
async function checked(data:z.infer<typeof inputSchema>){
 if(!data.components.some(c=>c.rowType==="ITEM"))throw new Error("A production BOM requires at least one item row.");
 const itemRows=data.components.filter(c=>c.rowType==="ITEM");
 if(itemRows.some(c=>!c.itemId))throw new Error("Item rows must select an item.");
 if(new Set(itemRows.map(c=>c.itemId)).size!==itemRows.length)throw new Error("Duplicate BOM component items are not allowed.");
 if(itemRows.some(c=>c.itemId===data.finishedItemId))throw new Error("A BOM cannot consume its own output.");
 const ids=[data.finishedItemId,...itemRows.map(c=>c.itemId!)];
 const items=await prisma.itemMaster.findMany({where:{id:{in:ids},active:true},include:{uoms:true}});
 if(items.length!==new Set(ids).size)throw new Error("One or more BOM items are missing or inactive.");
 const byId=new Map(items.map(i=>[i.id,i]));const finished=byId.get(data.finishedItemId)!;
 if(!finished.inventoryItem||!["FINISHED_GOOD","SEMI_FINISHED"].includes(finished.kind))throw new Error("BOM output must be a finished or semi-finished inventory item.");
 const warehouseIds=[...new Set(data.components.map(c=>c.warehouseId).filter((x):x is string=>!!x))];
 if(warehouseIds.length){const warehouses=await prisma.warehouse.findMany({where:{id:{in:warehouseIds},active:true}});if(warehouses.length!==warehouseIds.length)throw new Error("Invalid or inactive component warehouse.");}
 return data.components.map((c,index)=>{
  if(c.rowType==="ITEM"){
   const item=byId.get(c.itemId!)!;
   if(!item.inventoryItem||item.kind==="SERVICE")throw new Error(`${item.code} is not a valid inventory component.`);
   if(c.quantity<=0)throw new Error("Item quantity must be positive.");
   const unit=c.unitName.toLowerCase()===item.inventoryUom.toLowerCase()?{factorToBase:new Prisma.Decimal(1)}:item.uoms.find(u=>u.unitName.toLowerCase()===c.unitName.toLowerCase());
   if(!unit)throw new Error(`Unit ${c.unitName} is not configured for ${item.code}.`);
   if(c.issueMethod==="BACKFLUSH"&&item.trackingMethod==="SERIAL")throw new Error(`Serial-managed item ${item.code} must use MANUAL issue.`);
   return {rowType:c.rowType,itemId:item.id,code:item.code,description:c.description||item.name,warehouseId:c.warehouseId||null,quantity:new Prisma.Decimal(c.quantity),unitName:c.unitName,factorToBase:unit.factorToBase,unitPrice:new Prisma.Decimal(c.unitPrice),issueMethod:c.issueMethod,resourceQuantityMode:"FIXED" as const,sequence:index+1};
  }
  if(c.rowType==="TEXT"&&!c.description)throw new Error("Text rows require a description.");
  if(c.rowType!=="TEXT"&&!c.code)throw new Error(`${c.rowType} rows require a code/name.`);
  return {rowType:c.rowType,itemId:null,code:c.code||null,description:c.description||null,warehouseId:null,quantity:new Prisma.Decimal(c.rowType==="TEXT"?0:c.quantity),unitName:c.rowType==="TEXT"?"":c.unitName,factorToBase:new Prisma.Decimal(1),unitPrice:new Prisma.Decimal(c.rowType==="TEXT"?0:c.unitPrice),issueMethod:"MANUAL" as const,resourceQuantityMode:c.rowType==="RESOURCE"?c.resourceQuantityMode:"FIXED" as const,sequence:index+1};
 });
}
bomRouter.get("/",requirePermission("production.view"),async(req,res,next)=>{try{const finishedItemId=typeof req.query.finishedItemId==="string"?req.query.finishedItemId:undefined;res.json(await prisma.bomHeader.findMany({where:{...(finishedItemId?{finishedItemId}:{}),deletedAt:null},include,orderBy:[{finishedItem:{code:"asc"}},{revision:"desc"}],take:300}));}catch(e){next(e);}});
bomRouter.get("/deleted",requirePermission("production.view"),async(_req,res,next)=>{try{res.json(await prisma.bomHeader.findMany({where:{deletedAt:{not:null}},include,orderBy:{deletedAt:"desc"},take:300}));}catch(e){next(e);}});
bomRouter.get("/warehouses",requirePermission("production.view"),async(_req,res,next)=>{try{res.json(await prisma.warehouse.findMany({where:{active:true},select:{id:true,code:true,name:true},orderBy:{code:"asc"}}));}catch(e){next(e);}});
bomRouter.get("/record/:id",requirePermission("production.view"),async(req,res,next)=>{try{
 const row=await prisma.bomHeader.findFirst({where:{id:String(req.params.id),deletedAt:null},include});
 if(!row)return res.status(404).json({error:"Document unavailable"});
 res.json(row);
}catch(e){next(e);}});
bomRouter.post("/",requirePermission("production.manage"),async(req,res,next)=>{try{const parsed=inputSchema.safeParse(req.body);if(!parsed.success)return fail(res,parsed.error.issues[0]?.message||"Invalid BOM");const data=parsed.data;const components=await checked(data);const created=await prisma.$transaction(async tx=>{await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${data.finishedItemId}))`;const latest=await tx.bomHeader.findFirst({where:{finishedItemId:data.finishedItemId},orderBy:{revision:"desc"}});return tx.bomHeader.create({data:{finishedItemId:data.finishedItemId,revision:(latest?.revision||0)+1,baseQuantity:new Prisma.Decimal(data.baseQuantity),notes:data.notes,components:{create:components}},include});});res.status(201).json(created);}catch(e){if(e instanceof Error&&!(e instanceof Prisma.PrismaClientKnownRequestError))return fail(res,e.message);next(e);}});
bomRouter.put("/:id",requirePermission("production.manage"),async(req,res,next)=>{try{const parsed=inputSchema.safeParse(req.body);if(!parsed.success)return fail(res,parsed.error.issues[0]?.message||"Invalid BOM");const data=parsed.data;const components=await checked(data);const result=await prisma.$transaction(async tx=>{const target=await tx.bomHeader.findUnique({where:{id:String(req.params.id)}});if(!target)throw new Error("BOM not found.");await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${target.finishedItemId}))`;if(target.deletedAt)throw new Error("Deleted BOMs cannot be edited.");if(target.status!=="DRAFT")throw new Error("Only draft BOMs may be edited. Create a new revision for active BOMs.");if(target.finishedItemId!==data.finishedItemId)throw new Error("Cannot change the finished item of an existing revision.");await tx.bomComponent.deleteMany({where:{bomId:target.id}});return tx.bomHeader.update({where:{id:target.id},data:{baseQuantity:new Prisma.Decimal(data.baseQuantity),notes:data.notes,components:{create:components}},include});});res.json(result);}catch(e){if(e instanceof Error&&!(e instanceof Prisma.PrismaClientKnownRequestError))return fail(res,e.message,409);next(e);}});
bomRouter.post("/:id/activate",requirePermission("production.manage"),async(req,res,next)=>{try{const result=await prisma.$transaction(async tx=>{const target=await tx.bomHeader.findUnique({where:{id:String(req.params.id)}});if(!target)throw new Error("BOM revision not found.");await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${target.finishedItemId}))`;if(target.deletedAt)throw new Error("Deleted BOMs cannot be activated.");if(target.status!=="DRAFT")throw new Error("Only DRAFT revisions can be activated.");await tx.bomHeader.updateMany({where:{finishedItemId:target.finishedItemId,status:"ACTIVE",deletedAt:null},data:{status:"ARCHIVED"}});return tx.bomHeader.update({where:{id:target.id},data:{status:"ACTIVE",activatedAt:new Date()},include});});res.json(result);}catch(e){if(e instanceof Error&&!(e instanceof Prisma.PrismaClientKnownRequestError))return fail(res,e.message,409);next(e);}});

const deleteSchema=z.object({reason:z.string().trim().min(5,"Please enter a deletion reason (at least 5 characters).").max(2000)});
bomRouter.post("/:id/delete",requirePermission("production.manage"),async(req,res,next)=>{try{const parsed=deleteSchema.safeParse(req.body);if(!parsed.success)return fail(res,parsed.error.issues[0]?.message||"Deletion reason required.");const id=String(req.params.id);const result=await prisma.$transaction(async tx=>{const initial=await tx.bomHeader.findUnique({where:{id}});if(!initial)throw new Error("BOM revision not found.");await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${initial.finishedItemId}))`;const target=await tx.bomHeader.findUnique({where:{id}});if(!target||target.deletedAt)throw new Error("BOM is already deleted or missing.");if(target.status==="ACTIVE")throw new Error("Active BOMs cannot be deleted. Activate a replacement revision first.");return tx.bomHeader.update({where:{id},data:{deletedAt:new Date(),deletedById:req.authUser?.id||null,deletedByName:req.authUser?.name||null,deletionReason:parsed.data.reason},include});});res.json(result);}catch(e){if(e instanceof Error&&!(e instanceof Prisma.PrismaClientKnownRequestError))return fail(res,e.message,409);next(e);}});
