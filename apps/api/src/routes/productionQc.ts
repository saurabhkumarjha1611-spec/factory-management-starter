import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { assertLegacyProductClear, itemMovementWhere } from "../services/unifiedInventory";
import { prisma } from "../db";
import { requirePermission } from "../security/auth";
export const productionQcRouter=Router();
const kind=z.enum(["SEMI_FINISHED","FINISHED_GOOD"]);
const parameter=z.object({name:z.string().trim().min(1).max(100),type:z.enum(["NUMBER","PASS_FAIL","TEXT"]),unit:z.string().trim().max(30),min:z.number().finite().nullable(),max:z.number().finite().nullable(),method:z.string().trim().max(200),required:z.boolean()}).refine(p=>p.type==="NUMBER"?(p.min!==null||p.max!==null)&&(p.min===null||p.max===null||p.min<=p.max):p.min===null&&p.max===null,"Invalid parameter limits");
const spec=z.object({code:z.string().trim().min(1).max(40).transform(s=>s.toUpperCase()),revision:z.number().int().positive(),name:z.string().trim().min(1).max(150),kind,parameters:z.array(parameter).min(1).max(100)}).refine(s=>new Set(s.parameters.map(p=>p.name.toLowerCase())).size===s.parameters.length,"Duplicate parameter names");
productionQcRouter.get("/specifications",requirePermission("quality.view"),async(req,res,next)=>{try{const q=String(req.query.q??"").slice(0,120);const page=Math.max(0,Math.min(100000,Number(req.query.page)||0));const rows=await prisma.productionQcSpecification.findMany({where:{OR:[{code:{contains:q,mode:"insensitive"}},{name:{contains:q,mode:"insensitive"}}]},orderBy:[{code:"asc"},{revision:"desc"}],skip:Math.floor(page)*10,take:11});res.json({rows:rows.slice(0,10),more:rows.length>10});}catch(e){next(e);}});
productionQcRouter.post("/specifications",requirePermission("quality.manage"),async(req,res,next)=>{try{const p=spec.safeParse(req.body);if(!p.success){res.status(400).json({error:p.error.issues[0].message});return;}const row=await prisma.productionQcSpecification.create({data:{...p.data,createdBy:req.authUser!.id}});res.status(201).json(row);}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002"){res.status(409).json({error:"Specification revision already exists"});return;}next(e);}});
productionQcRouter.get("/items",requirePermission("quality.view"),async(req,res,next)=>{try{const q=String(req.query.q??"").slice(0,120);const page=Math.floor(Math.max(0,Math.min(100000,Number(req.query.page)||0)));const rows=await prisma.itemMaster.findMany({where:{kind:{in:["SEMI_FINISHED","FINISHED_GOOD"]},active:true,inventoryItem:true,OR:[{code:{contains:q,mode:"insensitive"}},{name:{contains:q,mode:"insensitive"}}]},select:{id:true,code:true,name:true,kind:true,productionQcConfig:{include:{specification:true}}},orderBy:{code:"asc"},skip:page*10,take:11});res.json({rows:rows.slice(0,10),more:rows.length>10});}catch(e){next(e);}});
productionQcRouter.put("/items/:id",requirePermission("quality.manage"),async(req,res,next)=>{try{const p=z.object({specificationId:z.string().min(1).nullable(),method:z.enum(["SAMPLE","FULL"]),approvalRequired:z.boolean()}).safeParse(req.body);if(!p.success){res.status(400).json({error:"Invalid configuration"});return;}const itemId=String(req.params.id);const item=await prisma.itemMaster.findUnique({where:{id:itemId}});if(!item||!item.active||!item.inventoryItem||!kind.safeParse(item.kind).success){res.status(400).json({error:"Only active SFG/FG inventory items are eligible"});return;}const {specificationId,method,approvalRequired}=p.data;if(!specificationId){await prisma.productionQcConfig.deleteMany({where:{itemId}});res.json({ok:true});return;}const s=await prisma.productionQcSpecification.findUnique({where:{id:specificationId}});if(!s||s.kind!==item.kind){res.status(400).json({error:"Select a specification matching the item category"});return;}const data={specificationId,method,approvalRequired,updatedBy:req.authUser!.id};await prisma.productionQcConfig.upsert({where:{itemId},create:{itemId,...data},update:data});res.json({ok:true});}catch(e){next(e);}});

const inspectionInclude={receipt:{include:{allocations:true,order:{select:{orderNumber:true}}}}} as const;
productionQcRouter.get("/pending",requirePermission("quality.view"),async(req,res,next)=>{try{
 const page=Math.floor(Math.max(0,Math.min(100000,Number(req.query.page)||0)));
 const q=String(req.query.q??"").trim().slice(0,120);
 const status=String(req.query.status??"ALL");
 const from=String(req.query.from??""),to=String(req.query.to??"");
 const day=(v:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v))throw new Error("Invalid date");const d=new Date(v+"T00:00:00+05:30");if(!Number.isFinite(d.getTime()))throw new Error("Invalid date");return d;};
 let start:Date|undefined,end:Date|undefined;try{start=from?day(from):undefined;end=to?new Date(day(to).getTime()+86400000):undefined;if(start&&end&&start>=end)throw new Error();}catch{res.status(400).json({error:"Invalid posting date range"});return;}
 const contains={contains:q,mode:"insensitive" as const};
 const where:Prisma.ProductionQcInspectionWhereInput={status:["PENDING","INSPECTED","AWAITING_APPROVAL","DISPOSITIONED"].includes(status)?status:undefined,receipt:{postingDate:{gte:start,lt:end},OR:[{receiptNumber:contains},{itemCode:contains},{itemName:contains},{order:{orderNumber:contains}},{allocations:{some:{trackingKey:contains}}}]}};
 const [rows,total]=await prisma.$transaction([prisma.productionQcInspection.findMany({where,include:inspectionInclude,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:page*10,take:10}),prisma.productionQcInspection.count({where})]);res.json({rows,total,more:(page+1)*10<total});
}catch(e){next(e);}});
productionQcRouter.get("/inspections/:id",requirePermission("quality.view"),async(req,res,next)=>{try{
 const row=await prisma.productionQcInspection.findFirst({where:{id:String(req.params.id)},include:inspectionInclude});
 if(!row)return res.status(404).json({error:"Document unavailable"});
 res.json(row);
}catch(e){next(e);}});
productionQcRouter.post("/inspections/:id/results",requirePermission("quality.manage"),async(req,res,next)=>{try{
 const body=z.object({values:z.array(z.union([z.string().max(2000),z.null()])).max(100),inspectedAt:z.string().datetime({offset:true}),remarks:z.string().trim().max(2000)}).safeParse(req.body);
 if(!body.success){res.status(400).json({error:"Invalid inspection results or timestamp"});return;}
 const id=String(req.params.id),row=await prisma.productionQcInspection.findUnique({where:{id},include:{receipt:true}});
 if(!row||row.status!=="PENDING"){res.status(409).json({error:"Inspection unavailable or already submitted"});return;}
 const snapshot=z.object({parameters:z.array(parameter).min(1).max(100)}).safeParse(row.specificationSnapshot);
 const {values,remarks}=body.data,inspectedAt=new Date(body.data.inspectedAt);
 if(!snapshot.success||values.length!==snapshot.data.parameters.length||inspectedAt<row.receipt.postingDate||inspectedAt.getTime()>Date.now()){res.status(400).json({error:"Invalid specification, result count or inspection date (must be between receipt posting and now)"});return;}
 const results=[];for(const [i,p] of snapshot.data.parameters.entries()){
 const value=values[i]?.trim()||null;let result="NOT_TESTED";
 if(value===null){if(p.required){res.status(400).json({error:p.name+" is required"});return;}}
 else if(p.type==="NUMBER"){const n=Number(value);if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)||!Number.isFinite(n)){res.status(400).json({error:p.name+": enter a valid number"});return;}result=(p.min===null||n>=p.min)&&(p.max===null||n<=p.max)?"PASS":"FAIL";}
 else if(p.type==="PASS_FAIL"){if(value!=="PASS"&&value!=="FAIL"){res.status(400).json({error:p.name+": select Pass or Fail"});return;}result=value;}else result="RECORDED";
 results.push({index:i,name:p.name,value,result});}
 const overallResult=results.some(r=>r.result==="FAIL")?"FAIL":results.some(r=>r.result==="PASS")?"PASS":"RECORDED";
 const updated=await prisma.productionQcInspection.updateMany({where:{id,status:"PENDING"},data:{status:"INSPECTED",results,overallResult,inspectedAt,recordedAt:new Date(),inspectorId:req.authUser!.id,inspectorName:req.authUser!.name,remarks}});
 if(updated.count!==1){res.status(409).json({error:"Inspection already submitted"});return;}res.json({ok:true});
}catch(e){next(e);}});

class DispositionError extends Error {}
function ensure(ok:unknown,message:string):asserts ok {if(!ok)throw new DispositionError(message);}
const amount=z.string().regex(/^\d{1,12}(\.\d{1,4})?$/);
const dispositionSchema=z.object({rows:z.array(z.object({key:z.string(),accepted:amount,rejected:amount})).min(1).max(1000),reason:z.string().trim().min(1).max(2000),effectiveAt:z.string().datetime({offset:true})});
async function release(tx:Prisma.TransactionClient,id:string,actor:{id:string;name:string},reason:string,effectiveAt:Date){
 const row=await tx.productionQcInspection.findUnique({where:{id},include:inspectionInclude});
 ensure(row?.status==="AWAITING_APPROVAL","No pending disposition");
 const proposal=dispositionSchema.extend({makerId:z.string()}).parse(row.disposition);
 ensure(!row.approvalRequired||(proposal.makerId!==actor.id&&row.inspectorId!==actor.id),"Independent checker required");
 ensure(effectiveAt>=new Date(proposal.effectiveAt)&&effectiveAt.getTime()<=Date.now(),"Invalid approval effective time");
 const r=row.receipt,item=await tx.itemMaster.findUnique({where:{id:r.itemId}}),wh=await tx.warehouse.findUnique({where:{id:r.warehouseId}});
 ensure(item?.active&&item.inventoryItem&&wh?.active&&item.inventoryUom===r.unit,"Item or warehouse configuration changed");
 await assertLegacyProductClear(item,tx);
 ensure(!(await tx.inventoryMovement.findFirst({where:{referenceType:"PRODUCTION_RECEIPT",referenceId:r.id}})),"Receipt already posted to inventory");
 ensure((item.trackingMethod!=="NONE")===Boolean(r.allocations.length),"Tracking configuration changed");
 const total=proposal.rows.reduce((s,a)=>s.add(a.accepted),new Prisma.Decimal(0));
 if(r.allocations.length){
 const movements=await tx.inventoryMovement.findMany({where:itemMovementWhere(item,wh.id)});
 const plus=new Set(["PRODUCTION_RECEIPT","GRN_ACCEPTED","QUALITY_ACCEPTED","RETURN_FROM_PRODUCTION","ADJUSTMENT_IN"]);
 const stock=movements.reduce((s,m)=>s.add(plus.has(m.type)?m.quantityBase:m.quantityBase.neg()),new Prisma.Decimal(0));
 const ledger=await tx.trackedInventoryLedger.aggregate({where:{itemId:item.id,warehouseId:wh.id},_sum:{quantityBase:true}});
 ensure(stock.eq(ledger._sum.quantityBase||0),"Tracked stock requires reconciliation");
 for(const a of r.allocations){const d=proposal.rows.find(x=>x.key===a.trackingKey);ensure(d,"Missing allocation");ensure(item.trackingMethod!=="SERIAL"||[d.accepted,d.rejected].every(v=>new Prisma.Decimal(v).eq(0)||new Prisma.Decimal(v).eq(1)),"Serial quantities must be whole");
 ensure(!(await tx.trackedInventoryLedger.findFirst({where:{itemId:item.id,trackingKey:a.trackingKey}})),"Tracking number collision; reconcile before release");
 if(new Prisma.Decimal(d.accepted).gt(0))await tx.trackedInventoryLedger.create({data:{itemId:item.id,warehouseId:wh.id,trackingKey:a.trackingKey,quantityBase:new Prisma.Decimal(d.accepted),movementType:"RECEIPT_IN",sourceType:"PRODUCTION_RECEIPT",sourceId:r.id}});
 }}
 if(total.gt(0))await tx.inventoryMovement.create({data:{itemId:item.id,materialId:item.legacyRawMaterialId,warehouseId:wh.id,type:"PRODUCTION_RECEIPT",quantityBase:total,unit:r.unit,referenceType:"PRODUCTION_RECEIPT",referenceId:r.id,referenceNo:r.receiptNumber,notes:"Production QC release: "+reason}});
 const updated=await tx.productionQcInspection.updateMany({where:{id,status:"AWAITING_APPROVAL"},data:{status:"DISPOSITIONED",decision:{actorId:actor.id,actorName:actor.name,reason,effectiveAt:effectiveAt.toISOString(),recordedAt:new Date().toISOString(),accepted:total.toString()}}});ensure(updated.count===1,"Already processed");
}
productionQcRouter.post("/inspections/:id/disposition",requirePermission("quality.manage"),async(req,res,next)=>{try{
 const p=dispositionSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Invalid quantities, reason or date"});const id=String(req.params.id),actor=req.authUser!;
 await prisma.$transaction(async tx=>{const row=await tx.productionQcInspection.findUnique({where:{id},include:inspectionInclude});ensure(row?.status==="INSPECTED","Inspection must be submitted first");const d=p.data,when=new Date(d.effectiveAt);ensure(row.inspectedAt&&when>=row.inspectedAt&&when.getTime()<=Date.now(),"Invalid disposition time");
 const expected=row.receipt.allocations.length?row.receipt.allocations.map(a=>({key:a.trackingKey,qty:a.quantityBase})):[{key:"",qty:row.receipt.quantityBase}];
 ensure(d.rows.length===expected.length&&new Set(d.rows.map(a=>a.key)).size===expected.length,"Allocation mismatch");
 const item=await tx.itemMaster.findUnique({where:{id:row.receipt.itemId}});ensure(item,"Item missing");
 for(const a of expected){const v=d.rows.find(x=>x.key===a.key);ensure(v,"Missing allocation");const accepted=new Prisma.Decimal(v.accepted),rejected=new Prisma.Decimal(v.rejected);ensure(accepted.add(rejected).lte(a.qty),"Disposition exceeds received quantity");ensure(row.overallResult!=="FAIL"||accepted.eq(0),"Failed inspection cannot release stock");ensure(item.trackingMethod!=="SERIAL"||(accepted.isInteger()&&rejected.isInteger()),"Serial quantities must be whole");}
 const updated=await tx.productionQcInspection.updateMany({where:{id,status:"INSPECTED"},data:{status:"AWAITING_APPROVAL",disposition:{...d,makerId:actor.id,makerName:actor.name,recordedAt:new Date().toISOString()}}});ensure(updated.count===1,"Already submitted");if(!row.approvalRequired)await release(tx,id,actor,d.reason,when);
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});res.json({ok:true});
}catch(e){if(e instanceof DispositionError||e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return res.status(409).json({error:e.message});next(e);}});
productionQcRouter.post("/inspections/:id/approve",requirePermission("quality.approve"),async(req,res,next)=>{try{const p=z.object({reason:z.string().trim().min(1).max(2000),effectiveAt:z.string().datetime({offset:true})}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"Reason and effective date required"});await prisma.$transaction(tx=>release(tx,String(req.params.id),req.authUser!,p.data.reason,new Date(p.data.effectiveAt)),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});res.json({ok:true});}catch(e){if(e instanceof DispositionError||e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return res.status(409).json({error:e.message});next(e);}});
