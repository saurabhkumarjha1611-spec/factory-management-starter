import {expiryRows} from "../services/issueExpiry";
import {recommend} from "../services/fefo";
import {Router} from "express";
import {Prisma} from "@prisma/client";
import {prisma} from "../db";
import {requirePermission} from "../security/auth";
export const batchExpiryRouter=Router();
// Only posted receipt evidence contributes dates; QC-held output is not ledger stock.
batchExpiryRouter.get("/",requirePermission("inventory.view"),async(req,res,next)=>{try{
 const requested=req.query.quantity; const itemId=req.query.itemId; const warehouseId=req.query.warehouseId;
 const preview=requested!==undefined;
 if(preview&&(typeof requested!=="string"||!/^\d{1,12}(\.\d{1,4})?$/.test(requested)||Number(requested)<=0||typeof itemId!=="string"||typeof warehouseId!=="string"||!itemId||!warehouseId))return res.status(400).json({error:"Select an item, warehouse and positive base quantity (max four decimals)."});
 const report=await prisma.$transaction(async tx=>{
 const now=new Date();
 const {rows,items,warehouses}=await expiryRows(tx,now,preview?String(itemId):undefined,preview?String(warehouseId):undefined);
 const im=new Map(items.map(i=>[i.id,i])),wm=new Map(warehouses.map(w=>[w.id,w]));
 rows.sort((a,b)=>a.code.localeCompare(b.code)||a.warehouse.localeCompare(b.warehouse)||a.trackingKey.localeCompare(b.trackingKey));
 if(preview){
 const item=im.get(String(itemId)),warehouse=wm.get(String(warehouseId));
 if(!item?.active||!item.inventoryItem||!warehouse?.active||!["BATCH","SERIAL"].includes(item.trackingMethod))return {error:"Select an active tracked inventory item and warehouse."};
 const policy=item.shelfLifePolicy as {selection?:string}|null;
 const selection=policy?.selection||"MANUAL";
 if(!["FEFO","FIFO","MANUAL"].includes(selection))return {error:"Invalid selection policy."};
 if(item.trackingMethod==="SERIAL"&&!Number.isInteger(Number(requested)))return {error:"Serial quantity must be a whole number."};
 return {asOf:now,unit:item.inventoryUom,...recommend(rows.filter(r=>r.itemId===itemId&&r.warehouseId===warehouseId),String(requested),selection,item.trackingMethod)};
 }
 return {asOf:now,rows};
 },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});if("error" in report)return res.status(400).json(report);res.json(report);
 }catch(e){next(e);}});

batchExpiryRouter.get("/overrides",requirePermission("inventory.view"),async(req,res,next)=>{try{
 const page=Math.max(0,Math.min(100000,Math.floor(Number(req.query.page)||0)));
 const [rows,total]=await prisma.$transaction([prisma.fefoOverrideAudit.findMany({orderBy:[{recordedAt:"desc"},{id:"desc"}],skip:page*10,take:10}),prisma.fefoOverrideAudit.count()]);const [items,warehouses]=await Promise.all([prisma.itemMaster.findMany({where:{id:{in:rows.map(r=>r.itemId)}},select:{id:true,code:true,name:true}}),prisma.warehouse.findMany({where:{id:{in:rows.map(r=>r.warehouseId)}},select:{id:true,code:true}})]);res.json({rows:rows.map(r=>({...r,itemLabel:items.find(i=>i.id===r.itemId)?.code||r.itemId,warehouseLabel:warehouses.find(w=>w.id===r.warehouseId)?.code||r.warehouseId})),total});
}catch(e){next(e);}});
