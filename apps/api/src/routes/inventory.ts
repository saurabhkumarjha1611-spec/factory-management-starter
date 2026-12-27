import {resolveIssueAllocations} from "../services/issueExpiry";
import { randomUUID } from "node:crypto";
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { itemMovementWhere } from "../services/unifiedInventory";
import { calculateShelfExpiry } from "../services/shelfExpiry";
import { prisma } from "../db";

export const inventoryRouter = Router();
const asNum = (v: unknown) => Number(v);
const bad = (res: any, message: string) => res.status(400).json({ error: message });

async function stockFor(materialId: string, warehouseId?: string, tx: any = prisma) {
  const rows = await tx.inventoryMovement.findMany({ where: { materialId, ...(warehouseId ? { warehouseId } : {}) }, select: { type: true, quantityBase: true } });
  return rows.reduce((sum: number, r: any) => sum + (["PRODUCTION_RECEIPT", "GRN_ACCEPTED", "QUALITY_ACCEPTED", "RETURN_FROM_PRODUCTION", "ADJUSTMENT_IN"].includes(r.type) ? asNum(r.quantityBase) : -asNum(r.quantityBase)), 0);
}

// Read-only unified reporting. Explicit item identity wins; legacy IDs are fallback only.
inventoryRouter.get("/unified-report", async (_req, res, next) => {
  try {
    const report = await prisma.$transaction(async tx => {
      const [items, warehouses, movements, tracked, receipts, legacyProducts] = await Promise.all([
        tx.itemMaster.findMany({where:{inventoryItem:true},orderBy:{code:"asc"}}),
        tx.warehouse.findMany({orderBy:{code:"asc"}}),
        tx.inventoryMovement.findMany({orderBy:[{createdAt:"desc"},{id:"desc"}]}),
        tx.trackedInventoryLedger.groupBy({by:["itemId","warehouseId","trackingKey"],_sum:{quantityBase:true}}),
        tx.productionReceipt.findMany({include:{allocations:true}}),
        tx.stockMovement.groupBy({by:["productId"]})
      ]);
      const byId = new Map(items.map(i=>[i.id,i]));
      const byLegacy = new Map(items.filter(i=>i.legacyRawMaterialId).map(i=>[i.legacyRawMaterialId!,i]));
      const legacyIds = new Set(legacyProducts.map(p=>p.productId));
      const balances = new Map<string, Prisma.Decimal>();
      const key = (itemId:string, warehouseId:string) => JSON.stringify([itemId,warehouseId]);
      let unmappedMovements = 0;
      const history = movements.flatMap(m=>{
        const item = m.itemId ? byId.get(m.itemId) : m.materialId ? byLegacy.get(m.materialId) : undefined;
        if(!item){unmappedMovements++;return [];}
        const qty = ["PRODUCTION_RECEIPT","GRN_ACCEPTED","QUALITY_ACCEPTED","RETURN_FROM_PRODUCTION","ADJUSTMENT_IN"].includes(m.type) ? m.quantityBase : m.quantityBase.negated();
        const k=key(item.id,m.warehouseId);
        balances.set(k,(balances.get(k) || new Prisma.Decimal(0)).plus(qty));
        return [{id:m.id,itemId:item.id,warehouseId:m.warehouseId,type:m.type,quantity:qty.toString(),unit:m.unit,referenceNo:m.referenceNo,referenceType:m.referenceType,referenceId:m.referenceId,createdAt:m.createdAt,notes:m.notes}];
      });
      const dates = new Map<string,{manufacturedAt:Date;expiresAt:Date|null}>();
      for(const r of receipts) for(const a of r.allocations) dates.set(JSON.stringify([r.itemId,a.trackingKey]),{manufacturedAt:a.manufacturedAt,expiresAt:a.expiresAt});
      return {items:items.map(i=>({id:i.id,code:i.code,name:i.name,kind:i.kind,unit:i.inventoryUom,tracking:i.trackingMethod,active:i.active,legacyWarning:!!i.legacyProductId&&legacyIds.has(i.legacyProductId)})),
        warehouses:warehouses.map(w=>({id:w.id,code:w.code,name:w.name,active:w.active})),
        balances:[...balances].map(([k,q])=>{const [itemId,warehouseId]=JSON.parse(k) as [string,string];return {itemId,warehouseId,quantity:q.toString()};}),
        batches:tracked.filter(b=>byId.has(b.itemId)).map(b=>({itemId:b.itemId,warehouseId:b.warehouseId,trackingKey:b.trackingKey,quantity:b._sum.quantityBase?.toString()||"0",...dates.get(JSON.stringify([b.itemId,b.trackingKey]))})),history,unmappedMovements};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    res.json(report);
  } catch(e){next(e);}
});

// Tracking keys are scoped to an item; serials must be unique across all warehouses.
function parseTrackingEntries(raw: unknown, method: "BATCH" | "SERIAL", total: number) {
  if (!Array.isArray(raw) || !raw.length) throw new Error(`Provide ${method.toLowerCase()} allocations.`);
  const seen = new Set<string>();
  const entries = raw.map((row: any) => {
    const trackingKey = String(row?.trackingKey || "").trim();
    const quantityBase = Number(row?.quantityBase);
    if (!trackingKey || trackingKey.length > 120 || !Number.isFinite(quantityBase) || quantityBase <= 0) throw new Error("Invalid tracking key or quantity.");
    if (seen.has(trackingKey)) throw new Error("Duplicate tracking key in receipt line.");
    seen.add(trackingKey);
    if (method === "SERIAL" && quantityBase !== 1) throw new Error("Each serial must represent exactly one base unit.");
    return { trackingKey, quantityBase };
  });
  if (Math.abs(entries.reduce((n, r) => n + r.quantityBase, 0) - total) > 0.00001) throw new Error("Tracking allocations must equal the received base quantity.");
  return entries;
}

// Live warehouse-specific stock for issue entry. Posted movements only.

// Stage 2C-2A: audit-safe tracked ledger and warehouse reconciliation.
// Untracked historical issues/returns are deliberately NOT attributed to batches.
inventoryRouter.get("/tracked-ledger", async (req, res, next) => {
  try {
    const itemId = String(req.query.itemId || "");
    const warehouseId = String(req.query.warehouseId || "");
    if (!itemId || !warehouseId) return bad(res, "Item and warehouse are required.");
    const [item, rows] = await Promise.all([
      prisma.itemMaster.findUnique({ where: { id: itemId } }),
      prisma.trackedInventoryLedger.findMany({ where: { itemId, warehouseId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })
    ]);
    if (!item) return bad(res, "Item not found.");
    const balances = new Map<string, number>();
    const movements = rows.map(r => {
      const qty = asNum(r.quantityBase);
      const balance = Math.round(((balances.get(r.trackingKey) || 0) + qty) * 10000) / 10000;
      balances.set(r.trackingKey, balance);
      return { id: r.id, trackingKey: r.trackingKey, movementType: r.movementType,
        quantityBase: qty, balanceAfterBaseQty: balance, sourceType: r.sourceType,
        sourceId: r.sourceId, createdAt: r.createdAt };
    });
    const trackedBaseQty = Math.round([...balances.values()].reduce((a, b) => a + b, 0) * 10000) / 10000;
    const unifiedRows = await prisma.inventoryMovement.findMany({where:itemMovementWhere(item, warehouseId)});
    const warehouseBaseQty = unifiedRows.reduce((sum,r)=>sum + (["PRODUCTION_RECEIPT", "GRN_ACCEPTED", "QUALITY_ACCEPTED", "RETURN_FROM_PRODUCTION", "ADJUSTMENT_IN"].includes(r.type) ? 1 : -1)*asNum(r.quantityBase),0);
    const differenceBaseQty = warehouseBaseQty === null ? null : Math.round((warehouseBaseQty - trackedBaseQty) * 10000) / 10000;
    res.json({ itemId, warehouseId, trackingMethod: item.trackingMethod,
      trackedBaseQty, warehouseBaseQty, differenceBaseQty,
      reconciled: differenceBaseQty !== null && Math.abs(differenceBaseQty) < 0.0001,
      warning: "Historical untracked issues, returns, and adjustments cannot be attributed to batches or serials. Do not use these balances for issuing until Stage 2C-2B is activated.",
      balances: [...balances.entries()].map(([trackingKey, quantityBase]) => ({ trackingKey, quantityBase })), movements });
  } catch (e) { next(e); }
});


// These checks run inside SERIALIZABLE transactions for both direct and approved issues.
async function trackingContext(tx: any, materialId: string, warehouseId: string) {
  const item = await tx.itemMaster.findUnique({ where: { legacyRawMaterialId: materialId } });
  if (!item || item.trackingMethod === "NONE") return null;
  const rows = await tx.trackedInventoryLedger.findMany({ where: { itemId: item.id, warehouseId } });
  const balances = new Map<string, number>();
  for (const row of rows) balances.set(row.trackingKey, (balances.get(row.trackingKey) || 0) + asNum(row.quantityBase));
  const total = [...balances.values()].reduce((a, b) => a + b, 0);
  const warehouse = await stockFor(materialId, warehouseId, tx);
  if (Math.abs(total - warehouse) > 0.0001) throw new Error(`Tracked stock is not reconciled (${total} tracked vs ${warehouse} warehouse). Resolve before posting tracked issues.`);
  return { item, balances };
}
function validateIssueAllocations(raw: any, method: string, qty: number) {
  if (!Array.isArray(raw) || !raw.length) throw new Error(`Select ${method.toLowerCase()} allocations for this issue.`);
  const seen = new Set<string>();
  const allocations = raw.map((a: any) => {
    const trackingKey = String(a?.trackingKey || "").trim();
    const quantityBase = Number(a?.quantityBase);
    if (!trackingKey || !Number.isFinite(quantityBase) || quantityBase <= 0 || Math.abs(quantityBase * 10000 - Math.round(quantityBase * 10000)) > 0.00001) throw new Error("Invalid tracking allocation.");
    if (seen.has(trackingKey)) throw new Error("Duplicate batch/serial in issue line.");
    seen.add(trackingKey);
    if (method === "SERIAL" && quantityBase !== 1) throw new Error("Each serial must be issued as one unit.");
    return { trackingKey, quantityBase };
  });
  if (Math.abs(allocations.reduce((sum: number, a: any) => sum + a.quantityBase, 0) - qty) > 0.0001) throw new Error("Selected tracking quantities must equal the issue quantity.");
  return allocations;
}
async function postTrackedIssue(tx: any, issueLine: any, issueId: string, override?: Parameters<typeof resolveIssueAllocations>[6]) {
  const context = await trackingContext(tx, issueLine.materialId, issueLine.warehouseId);
  if (!context) return;
  const allocations = await tx.materialIssueTrackingAllocation.findMany({ where: { issueLineId: issueLine.id } });
  const requested = validateIssueAllocations(allocations, context.item.trackingMethod, asNum(issueLine.quantityBase));
  await resolveIssueAllocations(tx,context.item.id,issueLine.warehouseId,String(issueLine.quantityBase),requested,new Date(),override);
  for (const a of requested) {
    if ((context.balances.get(a.trackingKey) || 0) + 0.0001 < a.quantityBase) throw new Error(`Insufficient ${a.trackingKey} stock for issue.`);
    context.balances.set(a.trackingKey, (context.balances.get(a.trackingKey) || 0) - a.quantityBase);
    await tx.trackedInventoryLedger.create({ data: { itemId: context.item.id, warehouseId: issueLine.warehouseId, trackingKey: a.trackingKey, movementType: "ISSUE_OUT", quantityBase: -a.quantityBase, sourceType: "MATERIAL_ISSUE", sourceId: issueLine.id } });
  }
}

inventoryRouter.get("/issue-tracking-availability", async (req, res, next) => {
  try {
    const materialId = String(req.query.materialId || "");
    const warehouseId = String(req.query.warehouseId || "");
    if (!materialId || !warehouseId) return bad(res, "Material and warehouse required.");
    const context = await trackingContext(prisma, materialId, warehouseId);
    res.json(context ? { trackingMethod: context.item.trackingMethod, reconciled: true, balances: [...context.balances].filter(([,q]) => q > 0.0001).map(([trackingKey, quantityBase]) => ({ trackingKey, quantityBase })) } : { trackingMethod: "NONE", reconciled: true, balances: [] });
  } catch (e: any) { return bad(res, e.message || "Tracking availability unavailable."); }
});

inventoryRouter.get("/available-stock", async (req, res, next) => {
  try {
    const materialId = String(req.query.materialId || "");
    const warehouseId = String(req.query.warehouseId || "");
    if (!materialId || !warehouseId) return bad(res, "Material and warehouse are required.");
    const [material, warehouse] = await Promise.all([
      prisma.rawMaterial.findUnique({ where: { id: materialId } }),
      prisma.warehouse.findUnique({ where: { id: warehouseId } })
    ]);
    if (!material?.active || !warehouse?.active) return bad(res, "Select an active material and warehouse.");
    const available = await stockFor(materialId, warehouseId);
    res.json({ materialId, warehouseId, availableBaseQty: available, baseUnit: material.baseUnit });
  } catch (e) { next(e); }
});

inventoryRouter.get("/summary", async (_req, res, next) => {
  try {
    const [materials, suppliers, warehouses, movements] = await Promise.all([
      prisma.rawMaterial.findMany({ where: { active: true } }), prisma.supplier.count({ where: { active: true } }),
      prisma.warehouse.count({ where: { active: true } }), prisma.inventoryMovement.findMany()
    ]);
    const totals = new Map<string, number>();
    for (const m of movements) if(m.materialId) totals.set(m.materialId, (totals.get(m.materialId) || 0) + (["PRODUCTION_RECEIPT", "GRN_ACCEPTED", "QUALITY_ACCEPTED", "RETURN_FROM_PRODUCTION", "ADJUSTMENT_IN"].includes(m.type) ? asNum(m.quantityBase) : -asNum(m.quantityBase)));
    const lowStock = materials.filter(m => (totals.get(m.id) || 0) <= asNum(m.minimumStock)).length;
    res.json({ materialCount: materials.length, supplierCount: suppliers, warehouseCount: warehouses, lowStockCount: lowStock, movementCount: movements.length });
  } catch (e) { next(e); }
});

inventoryRouter.get("/materials", async (_req, res, next) => {
  try {
    const [materials, movements] = await Promise.all([prisma.rawMaterial.findMany({ where: { active: true }, include: { category: true, unitConversions: true, supplier: true }, orderBy: { name: "asc" } }), prisma.inventoryMovement.findMany()]);
    const balances = new Map<string, number>();
    for (const m of movements) if(m.materialId) balances.set(m.materialId, (balances.get(m.materialId) || 0) + (["PRODUCTION_RECEIPT", "GRN_ACCEPTED", "QUALITY_ACCEPTED", "RETURN_FROM_PRODUCTION", "ADJUSTMENT_IN"].includes(m.type) ? asNum(m.quantityBase) : -asNum(m.quantityBase)));
    res.json(materials.map(m => ({ ...m, stock: balances.get(m.id) || 0 })));
  } catch (e) { next(e); }
});

inventoryRouter.post("/materials", async (req, res, next) => {
  try {
    const { code, name, category, baseUnit, minimumStock = 0, description, conversions = [], supplierId } = req.body;
    if (!code || !name || !baseUnit) return bad(res, "Code, material name and base unit are required.");
    if (!Array.isArray(conversions)) return bad(res, "Conversions must be a list.");
    if (conversions.some((c: any) => !c.unitName || !(asNum(c.factorToBase) > 0))) return bad(res, "Each additional unit needs a name and a positive conversion factor to the base unit.");
    const normalized = conversions.filter((c: any) => c.unitName && asNum(c.factorToBase) > 0).map((c: any) => ({ unitName: String(c.unitName).trim(), factorToBase: new Prisma.Decimal(c.factorToBase) }));
    normalized.push({ unitName: String(baseUnit).trim(), factorToBase: new Prisma.Decimal(1) });
    const unique = [...new Map(normalized.map((c: any) => [c.unitName.toLowerCase(), c])).values()];
    const material = await prisma.rawMaterial.create({ data: { code: String(code).trim(), name: String(name).trim(), description, baseUnit: String(baseUnit).trim(), minimumStock: new Prisma.Decimal(minimumStock), category: category ? { connectOrCreate: { where: { name: String(category).trim() }, create: { name: String(category).trim() } } } : undefined, supplier: supplierId ? { connect: { id: String(supplierId) } } : undefined, unitConversions: { create: unique } }, include: { category: true, unitConversions: true, supplier: true } });
    res.status(201).json(material);
  } catch (e) { next(e); }
});

inventoryRouter.get("/suppliers", async (_req, res, next) => { try { res.json(await prisma.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" } })); } catch (e) { next(e); } });
inventoryRouter.post("/suppliers", async (req, res, next) => {
  try { const { code, name, contact, phone, email, address, materialsSupplied } = req.body; if (!code || !name) return bad(res, "Vendor code and name are required."); const supplier = await prisma.supplier.create({ data: { code: String(code).trim(), name: String(name).trim(), contact, phone, email, address, materialsSupplied } }); res.status(201).json(supplier); } catch (e) { next(e); }
});
// Update an existing material without changing its historical stock movements.
inventoryRouter.put("/materials/:id", async (req, res, next) => {
  try {
    const { code, name, category, baseUnit, minimumStock = 0, description, conversions = [], supplierId } = req.body;
    if (!code || !name || !baseUnit) return bad(res, "Code, material name and base unit are required.");
    if (!Array.isArray(conversions)) return bad(res, "Conversions must be a list.");
    if (conversions.some((c: any) => !c.unitName || !(asNum(c.factorToBase) > 0))) return bad(res, "Each additional unit needs a name and a positive conversion factor.");
    const normalized = conversions.filter((c: any) => c.unitName && asNum(c.factorToBase) > 0).map((c: any) => ({ unitName: String(c.unitName).trim(), factorToBase: new Prisma.Decimal(c.factorToBase) }));
    normalized.push({ unitName: String(baseUnit).trim(), factorToBase: new Prisma.Decimal(1) });
    const unique = [...new Map(normalized.map((c: any) => [c.unitName.toLowerCase(), c])).values()];
    const updated = await prisma.$transaction(async tx => {
      await tx.materialUnitConversion.deleteMany({ where: { materialId: req.params.id } });
      return tx.rawMaterial.update({ where: { id: req.params.id }, data: {
        code: String(code).trim(), name: String(name).trim(), description,
        baseUnit: String(baseUnit).trim(), minimumStock: new Prisma.Decimal(minimumStock),
        category: category ? { connectOrCreate: { where: { name: String(category).trim() }, create: { name: String(category).trim() } } } : { disconnect: true },
        supplier: supplierId ? { connect: { id: String(supplierId) } } : { disconnect: true },
        unitConversions: { create: unique }
      }, include: { category: true, unitConversions: true, supplier: true } });
    });
    res.json(updated);
  } catch (e) { next(e); }
});

inventoryRouter.patch("/materials/:id/deactivate", async (req, res, next) => {
  try { res.json(await prisma.rawMaterial.update({ where: { id: req.params.id }, data: { active: false } })); }
  catch (e) { next(e); }
});

inventoryRouter.get("/warehouses", async (_req, res, next) => { try { res.json(await prisma.warehouse.findMany({ where: { active: true }, orderBy: { name: "asc" } })); } catch (e) { next(e); } });
inventoryRouter.put("/warehouses/:id", async (req, res, next) => {
  try { const { code, name, location } = req.body; if (!code || !name) return bad(res, "Warehouse code and name are required."); res.json(await prisma.warehouse.update({ where: { id: req.params.id }, data: { code: String(code).trim(), name: String(name).trim(), location } })); }
  catch (e) { next(e); }
});
inventoryRouter.patch("/warehouses/:id/deactivate", async (req, res, next) => {
  try { res.json(await prisma.warehouse.update({ where: { id: req.params.id }, data: { active: false } })); }
  catch (e) { next(e); }
});
inventoryRouter.put("/suppliers/:id", async (req, res, next) => {
  try {
    const { code, name, contact, phone, email, address, materialsSupplied } = req.body;
    if (!code || !name) return bad(res, "Vendor code and name are required.");
    res.json(await prisma.supplier.update({ where: { id: req.params.id }, data: { code: String(code).trim(), name: String(name).trim(), contact, phone, email, address, materialsSupplied } }));
  } catch (e) { next(e); }
});
inventoryRouter.patch("/suppliers/:id/deactivate", async (req, res, next) => {
  try { res.json(await prisma.supplier.update({ where: { id: req.params.id }, data: { active: false } })); }
  catch (e) { next(e); }
});
inventoryRouter.post("/warehouses", async (req, res, next) => { try { const { code, name, location } = req.body; if (!code || !name) return bad(res, "Warehouse code and name are required."); res.status(201).json(await prisma.warehouse.create({ data: { code: String(code).trim(), name: String(name).trim(), location } })); } catch (e) { next(e); } });

inventoryRouter.get("/stock-ledger", async (req, res, next) => {
  try { const rows = await prisma.inventoryMovement.findMany({ where: { ...(req.query.materialId ? { materialId: String(req.query.materialId) } : {}), ...(req.query.warehouseId ? { warehouseId: String(req.query.warehouseId) } : {}) }, include: { material: true, item: true, warehouse: true }, orderBy: { createdAt: "desc" }, take: 250 }); res.json(rows); } catch (e) { next(e); }
});

// Dedicated read-only register, independent of the general ledger limit.
inventoryRouter.get("/movement-register", async (req,res,next)=>{
  try {
    const kind=String(req.query.kind);
    if(kind!=="return" && kind!=="adjustment") return bad(res,"Invalid register kind.");
    const rows=await prisma.inventoryMovement.findMany({where:kind==="return"?{type:"RETURN_FROM_PRODUCTION",referenceType:"ISSUE_RETURN"}:{type:{in:["ADJUSTMENT_IN","ADJUSTMENT_OUT"]}},include:{material:true,item:true,warehouse:true},orderBy:[{createdAt:"desc"},{id:"desc"}],take:1000});
    const ids=rows.map(r=>r.id);
    const allocations=kind==="return"?await prisma.trackedInventoryLedger.findMany({where:{sourceType:"MATERIAL_RETURN",sourceId:{in:ids}}}):[];
    res.json(rows.map(r=>({...r,trackingAllocations:allocations.filter(a=>a.sourceId===r.id)})));
  }catch(e){next(e);}
});

inventoryRouter.get("/grn", async (_req, res, next) => {
  try { res.json(await prisma.goodsReceipt.findMany({include:{supplier:true,revisions:{orderBy:{number:"desc"}},lines:{include:{material:true,warehouse:true,trackingEntries:true}}},orderBy:{createdAt:"desc"}})); } catch(e){next(e);}
});

// Exact GRN navigation uses the same inventory module authorization as the register.
inventoryRouter.get("/grn/record/:id",async(req,res,next)=>{try{
 const row=await prisma.goodsReceipt.findUnique({where:{id:String(req.params.id)},include:{supplier:true,revisions:{orderBy:{number:"desc"}},lines:{include:{material:true,warehouse:true,trackingEntries:true}}}});
 if(!row)return res.status(404).json({error:"Document unavailable"});
 res.json(row);
}catch(e){next(e);}});

// Metadata-only revisions deliberately never modify posted quantities or QC.
inventoryRouter.post("/grn/:id/revisions", async (req,res,next)=>{
 try {
  if(!req.authUser) return bad(res,"Login required");
  const b=req.body || {};
  if(Object.keys(b).some(k=>!["invoiceNo","notes","reason","effectiveAt"].includes(k))) return bad(res,"Only invoice and notes can be revised in this increment.");
  if(typeof b.invoiceNo!=="string" || typeof b.notes!=="string" || typeof b.reason!=="string" || b.reason.trim().length<3) return bad(res,"Invoice, notes and modification reason are required.");
  const effectiveAt=new Date(b.effectiveAt); if(!Number.isFinite(effectiveAt.getTime())) return bad(res,"Valid effective date required.");
  const result=await prisma.$transaction(async tx=>{
   const r=await tx.goodsReceipt.findUnique({where:{id:String(req.params.id)},include:{revisions:{orderBy:{number:"desc"}}}});
   if(!r || r.status!=="APPROVED" || !r.postedAt) throw new Error("Only posted approved receipts support metadata revisions.");
   if(r.revisions.some(v=>v.status==="PENDING")) throw new Error("A revision is already awaiting approval.");
   const newInvoice=b.invoiceNo.trim()||null, newNotes=b.notes.trim()||null;
   if(newInvoice===r.invoiceNo && newNotes===r.notes) throw new Error("No changes to submit.");
   return tx.grnRevision.create({data:{receiptId:r.id,number:(r.revisions[0]?.number||1)+1,oldInvoice:r.invoiceNo,oldNotes:r.notes,newInvoice,newNotes,reason:b.reason.trim(),effectiveAt,createdById:req.authUser!.id}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable}); res.status(201).json(result);
 }catch(e:any){if(e.message)return bad(res,e.message);next(e);}
});
for(const action of ["approve","reject"] as const) inventoryRouter.post(`/grn-revisions/:id/${action}`,async(req,res,next)=>{
 try {
  if(!req.authUser)return bad(res,"Login required");
  const reason=String(req.body?.reason||"").trim();
  if(action==="reject"&&reason.length<3)return bad(res,"Rejection reason required.");
  const result=await prisma.$transaction(async tx=>{
   const v=await tx.grnRevision.findUnique({where:{id:String(req.params.id)},include:{receipt:true}});
   if(!v||v.status!=="PENDING")throw new Error("Revision is not pending.");
   if(v.createdById===req.authUser!.id)throw new Error("Maker-checker: revision creator cannot decide their own revision.");
   if(v.receipt.status!=="APPROVED"||!v.receipt.postedAt||v.receipt.invoiceNo!==v.oldInvoice||v.receipt.notes!==v.oldNotes)throw new Error("Original receipt changed; revision cannot be processed.");
   const changed=await tx.grnRevision.updateMany({where:{id:v.id,status:"PENDING"},data:{status:action==="approve"?"APPROVED":"REJECTED",decidedById:req.authUser!.id,decidedAt:new Date(),rejectionReason:action==="reject"?reason:null}});
   if(changed.count!==1)throw new Error("Revision already processed.");
   if(action==="approve")await tx.goodsReceipt.update({where:{id:v.receiptId},data:{invoiceNo:v.newInvoice,notes:v.newNotes}});
   return {ok:true};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});res.json(result);
 }catch(e:any){if(e.message)return bad(res,e.message);next(e);}
});

inventoryRouter.post("/grn", async (req, res, next) => {
  try {
    const {grnNumber,supplierId,invoiceNo,notes,receivedAt,lines,qcRequired}=req.body;
    if(!req.authUser) return bad(res,"Login required");
    if(typeof qcRequired!=="boolean")return bad(res,"Select whether QC inspection is required.");
    if(!grnNumber||!supplierId||!Array.isArray(lines)||!lines.length)return bad(res,"GRN number, supplier and lines are required.");
    const result=await prisma.$transaction(async tx=>{
      const receipt=await tx.goodsReceipt.create({data:{grnNumber:String(grnNumber).trim(),supplierId,invoiceNo,notes,receivedAt:receivedAt?new Date(receivedAt):undefined,qcRequired,status:qcRequired?"PENDING_QC":"PENDING_APPROVAL",createdById:req.authUser!.id}});
      for(const line of lines){
        const item=line.itemId?await tx.itemMaster.findUnique({where:{id:String(line.itemId)}}):null;
        if(!item||!item.active||!item.inventoryItem||!item.purchaseItem||!item.legacyRawMaterialId)throw new Error("Choose an active purchasable inventory item.");
        if(line.materialId&&line.materialId!==item.legacyRawMaterialId)throw new Error("Item and material references differ.");
        const material=await tx.rawMaterial.findUnique({where:{id:item.legacyRawMaterialId},include:{unitConversions:true}});
        if(!material||!material.active)throw new Error("Linked raw material is inactive or missing.");
        const unit=material.unitConversions.find(c=>c.unitName.toLowerCase()===String(line.purchaseUnit).toLowerCase());
        if(!unit)throw new Error("Invalid purchasing unit.");
        const qty=asNum(line.quantity),factor=asNum(unit.factorToBase);
        const unitRate=asNum(line.unitRate);
        if (!Number.isFinite(unitRate) || unitRate < 0 || line.unitRate === undefined || line.unitRate === "") throw new Error("Enter a valid non-negative rate per purchasing unit.");
        const lineValue=Math.round(qty*unitRate*10000)/10000;
        const baseUnitRate=unitRate/factor;
        if (!Number.isFinite(lineValue) || !Number.isFinite(baseUnitRate) || lineValue>99999999999999) throw new Error("GRN line value exceeds allowed range.");
        if(!Number.isFinite(qty)||qty<=0||!Number.isFinite(factor)||factor<=0)throw new Error("Received quantity must be positive.");
        const warehouse=await tx.warehouse.findUnique({where:{id:String(line.warehouseId)}});
        if(!warehouse||!warehouse.active)throw new Error("Select an active warehouse.");
        const baseQty = Math.round(qty * factor * 10000) / 10000;
        const tracking = (item.trackingMethod === "NONE" ? [] : parseTrackingEntries(line.trackingEntries, item.trackingMethod, baseQty)).map((entry,index) => {
          const raw = line.trackingEntries[index];
          const controlled = item.kind!=="FINISHED_GOOD" && (item.shelfLifePolicy as {enabled?:boolean}|null)?.enabled === true;
          const parseDate = (value: unknown) => {
            if (value == null || value === "") return null;
            if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !/(Z|[+-]\d{2}:\d{2})$/.test(value)) throw new Error("Use a timestamp with timezone for batch dates.");
            const date = new Date(value);
            if (!Number.isFinite(date.getTime())) throw new Error("Invalid batch date.");
            return date;
          };
          const manufacturedAt = parseDate(raw.manufacturedAt);
          const supplierExpiry = parseDate(raw.expiresAt);
          if (item.trackingMethod !== "BATCH" && item.kind!=="FINISHED_GOOD" && (manufacturedAt || supplierExpiry || controlled)) throw new Error("Shelf-life dates require batch tracking.");
          if (controlled && !manufacturedAt) throw new Error(`Manufacturing date required for ${entry.trackingKey}.`);
          if (manufacturedAt && manufacturedAt > receipt.receivedAt) throw new Error("Manufacturing date cannot follow receipt date.");
          const calculated = manufacturedAt ? calculateShelfExpiry(manufacturedAt,item.kind==="FINISHED_GOOD"?null:item.shelfLifePolicy) : null;
          // Supplier expiry may shorten, never extend, the configured shelf life.
          const expiresAt = calculated && supplierExpiry ? new Date(Math.min(+calculated,+supplierExpiry)) : calculated || supplierExpiry;
          if (manufacturedAt && expiresAt && expiresAt <= manufacturedAt) throw new Error("Expiry must follow manufacture.");
          if (expiresAt && expiresAt <= receipt.receivedAt) throw new Error(`Batch ${entry.trackingKey} is expired at receipt.`);
          return {...entry,manufacturedAt,expiresAt};
        });
        if (item.trackingMethod === "NONE" && Array.isArray(line.trackingEntries) && line.trackingEntries.length) throw new Error("This item is not serial/batch managed.");
        if (item.trackingMethod === "SERIAL") {
          for (const entry of tracking) {
            const prior = await tx.postedGrnTracking.findFirst({ where: { itemId: item.id, trackingKey: entry.trackingKey } });
            const opening = await tx.openingTrackingAllocation.findFirst({ where: { itemId: item.id, trackingKey: entry.trackingKey } });
            const pending = await tx.grnTrackingEntry.findFirst({ where: { trackingKey: entry.trackingKey, line: { materialId: material.id, receipt: { status: { in: ["PENDING_QC", "PENDING_APPROVAL"] } } } } });
            if (prior || opening || pending) throw new Error(`Serial ${entry.trackingKey} is already registered.`);
          }
        }
        await tx.goodsReceiptLine.create({data:{receiptId:receipt.id,materialId:material.id,warehouseId:warehouse.id,receivedQuantity:qty,purchaseUnit:unit.unitName,conversionFactor:factor,unitRate,lineValue,baseUnitRate,acceptedBaseQty:qcRequired?0:baseQty,rejectedBaseQty:0,pendingBaseQty:qcRequired?baseQty:0,trackingEntries: {create: tracking.map(e => ({trackingKey: e.trackingKey,manufacturedAt:e.manufacturedAt,expiresAt:e.expiresAt,receivedBaseQty: e.quantityBase,acceptedBaseQty: qcRequired ? 0 : e.quantityBase}))}}});
      }
      return receipt;
    });
    res.status(201).json(result);
  }catch(e:any){if(e.message)return bad(res,e.message);next(e);}
});

inventoryRouter.get("/pending-inspection",async(_req,res,next)=>{
 try{res.json(await prisma.goodsReceiptLine.findMany({where:{pendingBaseQty:{gt:0},receipt:{status:"PENDING_QC",qcRequired:true}},include:{material:true,warehouse:true,receipt:{include:{supplier:true}}},orderBy:{receipt:{receivedAt:"asc"}}}));}catch(e){next(e);}
});

inventoryRouter.post("/quality-inspection/:lineId",async(req,res,next)=>{
 try{
  if(!req.authUser)return bad(res,"Login required");
  const {acceptedBaseQty=0,rejectedBaseQty=0}=req.body;
  const result=await prisma.$transaction(async tx=>{
   const line=await tx.goodsReceiptLine.findUnique({where:{id:String(req.params.lineId)},include:{receipt:true}});
   if(!line||line.receipt.status!=="PENDING_QC"||!line.receipt.qcRequired)throw new Error("This receipt is not awaiting QC.");
   const accepted=asNum(acceptedBaseQty),rejected=asNum(rejectedBaseQty),pending=asNum(line.pendingBaseQty);
   if(!Number.isFinite(accepted)||!Number.isFinite(rejected)||accepted<0||rejected<0||accepted+rejected<=0||accepted+rejected>pending+0.0001)throw new Error("QC quantities are invalid.");
   const changed=await tx.goodsReceiptLine.updateMany({where:{id:line.id,pendingBaseQty:line.pendingBaseQty},data:{acceptedBaseQty:{increment:accepted},rejectedBaseQty:{increment:rejected},pendingBaseQty:{decrement:accepted+rejected}}});
   if(changed.count!==1)throw new Error("QC was changed concurrently; retry.");
   const remaining=await tx.goodsReceiptLine.count({where:{receiptId:line.receiptId,pendingBaseQty:{gt:0}}});
   await tx.goodsReceipt.update({where:{id:line.receiptId},data:{inspectedById:req.authUser!.id,...(remaining===0?{status:"PENDING_APPROVAL" as const}:{})}});
   return {ok:true,status:remaining===0?"PENDING_APPROVAL":"PENDING_QC"};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});res.json(result);
 }catch(e:any){if(e.message)return bad(res,e.message);next(e);}
});

// After QC, choose exactly which received serials/batches were accepted.
inventoryRouter.post("/grn/lines/:lineId/accepted-tracking", async (req, res, next) => {
  try {
    if (!req.authUser) return bad(res, "Login required");
    const result = await prisma.$transaction(async tx => {
      const line = await tx.goodsReceiptLine.findUnique({ where: { id: String(req.params.lineId) }, include: { receipt: true, trackingEntries: true } });
      if (!line || line.receipt.status !== "PENDING_APPROVAL" || line.receipt.postedAt) throw new Error("GRN must be pending approval.");
      if (line.receipt.createdById !== req.authUser!.id && line.receipt.inspectedById !== req.authUser!.id) throw new Error("Only the receipt creator or QC inspector can allocate accepted tracking details.");
      if (asNum(line.pendingBaseQty) !== 0) throw new Error("Complete QC first.");
      const item = await tx.itemMaster.findFirst({ where: { legacyRawMaterialId: line.materialId } });
      if (!item || item.trackingMethod === "NONE") throw new Error("Item is not tracked.");
      const accepted = asNum(line.acceptedBaseQty);
      const allocations = accepted === 0 && Array.isArray(req.body?.entries) && req.body.entries.length === 0 ? [] : parseTrackingEntries(req.body?.entries, item.trackingMethod, accepted);
      const original = new Map(line.trackingEntries.map(e => [e.trackingKey, asNum(e.receivedBaseQty)]));
      for (const allocation of allocations) {
        const limit = original.get(allocation.trackingKey);
        if (limit === undefined || allocation.quantityBase > limit + 0.00001) throw new Error("Accepted allocation must come from the original received batch/serial quantities.");
      }
      await tx.grnTrackingEntry.updateMany({ where: { lineId: line.id }, data: { acceptedBaseQty: 0 } });
      for (const allocation of allocations) await tx.grnTrackingEntry.update({ where: { lineId_trackingKey: { lineId: line.id, trackingKey: allocation.trackingKey } }, data: { acceptedBaseQty: allocation.quantityBase } });
      return { ok: true };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    res.json(result);
  } catch (e: any) { if (e.message) return bad(res, e.message); next(e); }
});

inventoryRouter.post("/grn/:id/approve",async(req,res,next)=>{
 try{
  if(!req.authUser)return bad(res,"Login required");
  const result=await prisma.$transaction(async tx=>{
   const receipt=await tx.goodsReceipt.findUnique({where:{id:String(req.params.id)},include:{lines:{include:{material:true,trackingEntries:true}}}});
   if(!receipt||receipt.status!=="PENDING_APPROVAL"||receipt.postedAt)throw new Error("GRN is not awaiting approval or is already posted.");
   if(!receipt.createdById||receipt.createdById===req.authUser!.id)throw new Error("Maker-checker rule: creator cannot approve this GRN.");
   if(!receipt.lines.length||receipt.lines.some(l=>asNum(l.pendingBaseQty)>0))throw new Error("Finish all QC inspections before approval.");
   for (const l of receipt.lines) {
     const item = await tx.itemMaster.findFirst({ where: { legacyRawMaterialId: l.materialId } });
     if (!item) throw new Error("GRN item no longer exists in Item Master.");
     if (item.trackingMethod !== "NONE") {
       if (!l.trackingEntries.length) throw new Error("Missing received tracking details.");
       const allocated = l.trackingEntries.reduce((sum, entry) => sum + asNum(entry.acceptedBaseQty), 0);
       if (Math.abs(allocated - asNum(l.acceptedBaseQty)) > 0.00001) throw new Error(`Accepted tracking allocations do not match QC accepted quantity for ${item.code}.`);
       for (const entry of l.trackingEntries) {
         if (asNum(entry.acceptedBaseQty)>0 && entry.expiresAt && entry.expiresAt <= new Date()) throw new Error(`Batch ${entry.trackingKey} expired before approval.`);
         if (asNum(entry.acceptedBaseQty)>0 && item.kind!=="FINISHED_GOOD" && (item.shelfLifePolicy as {enabled?:boolean}|null)?.enabled && !entry.expiresAt) throw new Error(`Missing expiry for ${entry.trackingKey}.`);
         if (asNum(entry.acceptedBaseQty) < 0 || asNum(entry.acceptedBaseQty) > asNum(entry.receivedBaseQty)) throw new Error("Invalid accepted tracking quantity.");
         if (item.trackingMethod === "SERIAL" && asNum(entry.acceptedBaseQty) !== 0 && asNum(entry.acceptedBaseQty) !== 1) throw new Error("A serial can only be accepted or rejected as one whole unit.");
       }
     }
   }
   const changed=await tx.goodsReceipt.updateMany({where:{id:receipt.id,status:"PENDING_APPROVAL",postedAt:null},data:{status:"APPROVED",approvedById:req.authUser!.id,approvedAt:new Date(),postedAt:new Date()}});
   if(changed.count!==1)throw new Error("GRN already processed.");
   for(const l of receipt.lines)if(asNum(l.acceptedBaseQty)>0)await tx.inventoryMovement.create({data:{materialId:l.materialId,warehouseId:l.warehouseId,type:"GRN_ACCEPTED",quantityBase:l.acceptedBaseQty,unit:l.material.baseUnit,referenceType:"GRN_LINE",referenceId:l.id,referenceNo:receipt.grnNumber,notes:`Approved GRN ${receipt.grnNumber}`}});
   for (const l of receipt.lines) {
     const item = await tx.itemMaster.findFirst({ where: { legacyRawMaterialId: l.materialId } });
     if (item?.trackingMethod !== "NONE" && item) {
       for (const entry of l.trackingEntries.filter(e => asNum(e.acceptedBaseQty) > 0)) {
         if (item.trackingMethod === "SERIAL") {
           const existing = await tx.postedGrnTracking.findFirst({ where: { itemId: item.id, trackingKey: entry.trackingKey } });
           if (existing) throw new Error(`Serial ${entry.trackingKey} was previously posted.`);
         }
         await tx.postedGrnTracking.create({ data: { lineId: l.id, itemId: item.id, warehouseId: l.warehouseId, trackingKey: entry.trackingKey, quantityBase: entry.acceptedBaseQty } });
        await tx.trackedInventoryLedger.create({ data: { itemId: item.id, warehouseId: l.warehouseId, trackingKey: entry.trackingKey, movementType: "GRN_IN", quantityBase: entry.acceptedBaseQty, sourceType: "POSTED_GRN", sourceId: l.id } });
       }
     }
   }
   return {ok:true,status:"APPROVED"};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});res.json(result);
 }catch(e:any){if(e.message)return bad(res,e.message);next(e);}
});

inventoryRouter.post("/grn/:id/reject",async(req,res,next)=>{
 try{
  if(!req.authUser)return bad(res,"Login required");
  const reason=String(req.body?.reason??"").trim();if(reason.length<3)return bad(res,"Rejection reason is required.");
  const receipt=await prisma.goodsReceipt.findUnique({where:{id:String(req.params.id)}});
  if(!receipt||receipt.status!=="PENDING_APPROVAL"||receipt.postedAt)return bad(res,"GRN is not awaiting approval.");
  if(receipt.createdById===req.authUser.id)return bad(res,"Creator cannot reject their own GRN.");
  const changed=await prisma.goodsReceipt.updateMany({where:{id:receipt.id,status:"PENDING_APPROVAL",postedAt:null},data:{status:"REJECTED",approvedById:req.authUser.id,approvedAt:new Date(),rejectedReason:reason}});
  if(changed.count!==1)return bad(res,"GRN already processed.");res.json({ok:true,status:"REJECTED"});
 }catch(e){next(e);}
});

inventoryRouter.get("/issues", async (_req, res, next) => {
  try {
    res.json(await prisma.materialIssue.findMany({
      include: { lines: { include: { material: true, warehouse: true, trackingAllocations: true } } },
      orderBy: { createdAt: "desc" }, take: 150
    }));
  } catch (e) { next(e); }
});

inventoryRouter.post("/issues", async (req, res, next) => {
  try {
    if (!req.authUser) return bad(res, "Login required");
    const { issueNumber, issueTo, purpose, lines, approvalRequired } = req.body;
    const reason = typeof req.body.fefoOverrideReason === "string" ? req.body.fefoOverrideReason.trim() : "";
    if(reason.length>1000) return bad(res,"Override reason exceeds 1000 characters.");
    if (typeof approvalRequired !== "boolean") return bad(res, "Choose whether approval is required.");
    if (!issueNumber || !issueTo || !Array.isArray(lines) || !lines.length) return bad(res, "Issue number, issued-to and at least one material line are required.");
    const result = await prisma.$transaction(async tx => {
      const issue = await tx.materialIssue.create({ data: {
        issueNumber: String(issueNumber).trim(), issueTo: String(issueTo).trim(), purpose,
        approvalRequired, createdById: req.authUser!.id, fefoOverrideReason: reason || null,
        status: approvalRequired ? "PENDING_APPROVAL" : "POSTED",
        postedAt: approvalRequired ? null : new Date()
      } });
      const required = new Map<string, number>();
      for (const line of lines) {
        const qty = asNum(line.quantityBase);
        if (!Number.isFinite(qty) || !(qty > 0)) throw new Error("Issue quantities must be positive and finite.");
        if (!line.materialId || !line.warehouseId) throw new Error("Material and warehouse are required.");
        const material = await tx.rawMaterial.findUnique({ where: { id: line.materialId } });
        if (!material || !material.active) throw new Error("Active material not found.");
        const warehouse = await tx.warehouse.findUnique({ where: { id: line.warehouseId } });
        if (!warehouse || !warehouse.active) throw new Error("Active warehouse not found.");
        const key = `${material.id}:${line.warehouseId}`;
        required.set(key, (required.get(key) || 0) + qty);
        const available = await stockFor(material.id, line.warehouseId, tx);
        if ((approvalRequired ? (required.get(key) || 0) : qty) > available + 0.0001) throw new Error(`Insufficient ${material.name} stock. Available: ${available} ${material.baseUnit}.`);
        const context = await trackingContext(tx, material.id, line.warehouseId);
        const allocations = context ? validateIssueAllocations(await resolveIssueAllocations(tx,context.item.id,line.warehouseId,String(qty),Array.isArray(line.trackingAllocations)&&line.trackingAllocations.length?validateIssueAllocations(line.trackingAllocations,context.item.trackingMethod,qty):[],new Date(),{actorId:req.authUser!.id,actorName:req.authUser!.name,role:req.authUser!.role,reason,document:issue.issueNumber,lineReference:"submission",dryRun:true}), context.item.trackingMethod, qty) : [];
        if (context) for (const a of allocations) if ((context.balances.get(a.trackingKey) || 0) + 0.0001 < a.quantityBase) throw new Error(`Insufficient ${a.trackingKey} tracked stock.`);
        const issueLine = await tx.materialIssueLine.create({ data: { issueId: issue.id, materialId: material.id, warehouseId: line.warehouseId, quantityBase: qty, trackingAllocations: { create: allocations } } });
        if (!approvalRequired) await postTrackedIssue(tx, issueLine, issue.id,{actorId:req.authUser!.id,actorName:req.authUser!.name,role:req.authUser!.role,reason,document:issue.issueNumber,lineReference:issueLine.id});
        if (!approvalRequired) await tx.inventoryMovement.create({ data: {
          materialId: material.id, warehouseId: line.warehouseId, type: "ISSUE_TO_PRODUCTION",
          quantityBase: qty, unit: material.baseUnit, referenceType: "ISSUE",
          referenceId: issue.id, referenceNo: issue.issueNumber,
          notes: `${issue.issueTo}${purpose ? ` · ${purpose}` : ""}`
        } });
      }
      return issue;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    res.status(201).json(result);
  } catch (e: any) { if (e.message) return bad(res, e.message); next(e); }
});

inventoryRouter.post("/issues/:id/approve", async (req, res, next) => {
  try {
    if (!req.authUser) return bad(res, "Login required");
    const result = await prisma.$transaction(async tx => {
      const issue = await tx.materialIssue.findUnique({ where: { id: String(req.params.id) }, include: { lines: { include: { material: true, trackingAllocations: true } } } });
      if (!issue || issue.status !== "PENDING_APPROVAL" || issue.postedAt) throw new Error("Issue is not pending approval.");
      if (!issue.createdById || issue.createdById === req.authUser!.id) throw new Error("Maker-checker: creator cannot approve their own issue.");
      if (!issue.lines.length) throw new Error("Issue has no lines.");
      const required = new Map<string, number>();
      for (const line of issue.lines) {
        const key = `${line.materialId}:${line.warehouseId}`;
        required.set(key, (required.get(key) || 0) + asNum(line.quantityBase));
        const available = await stockFor(line.materialId, line.warehouseId, tx);
        if ((required.get(key) || 0) > available + 0.0001) throw new Error(`Insufficient ${line.material.name} stock at approval. Available: ${available} ${line.material.baseUnit}.`);
      }
      const updated = await tx.materialIssue.updateMany({ where: { id: issue.id, status: "PENDING_APPROVAL", postedAt: null }, data: { status: "POSTED", postedAt: new Date(), approvedAt: new Date(), approvedById: req.authUser!.id } });
      if (updated.count !== 1) throw new Error("Issue already processed.");
      for (const line of issue.lines) {
        await postTrackedIssue(tx, line, issue.id,{actorId:req.authUser!.id,actorName:req.authUser!.name,role:req.authUser!.role,reason:issue.fefoOverrideReason || undefined,document:issue.issueNumber,lineReference:line.id});
        await tx.inventoryMovement.create({ data: {
        materialId: line.materialId, warehouseId: line.warehouseId, type: "ISSUE_TO_PRODUCTION",
        quantityBase: line.quantityBase, unit: line.material.baseUnit, referenceType: "ISSUE",
        referenceId: issue.id, referenceNo: issue.issueNumber, notes: `Approved issue to ${issue.issueTo}`
      } });
      }
      return { ok: true, status: "POSTED" };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    res.json(result);
  } catch (e: any) { if (e.message) return bad(res, e.message); next(e); }
});

inventoryRouter.post("/issues/:id/reject", async (req, res, next) => {
  try {
    if (!req.authUser) return bad(res, "Login required");
    const reason = String(req.body?.reason || "").trim();
    if (reason.length < 3) return bad(res, "Rejection reason is required.");
    const issue = await prisma.materialIssue.findUnique({ where: { id: String(req.params.id) } });
    if (!issue || issue.status !== "PENDING_APPROVAL" || issue.postedAt) return bad(res, "Issue is not pending approval.");
    if (!issue.createdById || issue.createdById === req.authUser.id) return bad(res, "Creator cannot reject their own issue.");
    const changed = await prisma.materialIssue.updateMany({ where: { id: issue.id, status: "PENDING_APPROVAL", postedAt: null }, data: { status: "REJECTED", approvedById: req.authUser.id, approvedAt: new Date(), rejectedReason: reason } });
    if (changed.count !== 1) return bad(res, "Issue already processed.");
    res.json({ ok: true, status: "REJECTED" });
  } catch (e) { next(e); }
});

inventoryRouter.post("/returns", async (req, res, next) => {
  try {
    if (!req.authUser) return bad(res, "Login required");
    const { issueLineId, quantityBase, notes, trackingAllocations } = req.body; const qty = asNum(quantityBase);
    if (!issueLineId || !(qty > 0)) return bad(res, "Issue line and positive return quantity are required.");
    const result = await prisma.$transaction(async tx => {
      const line = await tx.materialIssueLine.findUnique({ where: { id: issueLineId }, include: { material: true, issue: true } });
      if (!line) throw new Error("Issue line not found.");
      if (line.issue.status !== "POSTED") throw new Error("Cannot return material from an unposted issue.");
      const returnMovementId = randomUUID();
      const remaining = asNum(line.quantityBase) - asNum(line.returnedBaseQty); if (qty > remaining + 0.0001) throw new Error(`Return exceeds unreturned issue quantity (${remaining} ${line.material.baseUnit}).`);
      const item = await tx.itemMaster.findUnique({ where: { legacyRawMaterialId: line.materialId } });
      if (item && item.trackingMethod !== "NONE") {
        const original = await tx.materialIssueTrackingAllocation.findMany({ where: { issueLineId: line.id } });
        if (!original.length) throw new Error("Historical issue has no tracking allocation. Use a controlled reconciliation workflow.");
        const requested = validateIssueAllocations(trackingAllocations, item.trackingMethod, qty);
        for (const a of requested) {
          const allocation = original.find((o: any) => o.trackingKey === a.trackingKey);
          if (!allocation || asNum(allocation.quantityBase) - asNum(allocation.returnedBaseQty) + 0.0001 < a.quantityBase) throw new Error(`Return exceeds originally issued quantity for ${a.trackingKey}.`);
          await tx.materialIssueTrackingAllocation.update({ where: { id: allocation.id }, data: { returnedBaseQty: { increment: a.quantityBase } } });
          await tx.trackedInventoryLedger.create({ data: { itemId: item.id, warehouseId: line.warehouseId, trackingKey: a.trackingKey, movementType: "ISSUE_RETURN_IN", quantityBase: a.quantityBase, sourceType: "MATERIAL_RETURN", sourceId: returnMovementId } });
        }
      }
      await tx.materialIssueLine.update({ where: { id: line.id }, data: { returnedBaseQty: { increment: qty } } });
      await tx.inventoryMovement.create({ data: { id: returnMovementId, materialId: line.materialId, warehouseId: line.warehouseId, type: "RETURN_FROM_PRODUCTION", quantityBase: qty, unit: line.material.baseUnit, referenceType: "ISSUE_RETURN", referenceId: line.id, referenceNo: line.issue.issueNumber, notes } });
      return { ok: true };
    }); res.json(result);
  } catch (e: any) { if (e.message) return bad(res, e.message); next(e); }
});

inventoryRouter.post("/adjustments", async (req, res, next) => {
  try {
    const { materialId, warehouseId, direction, quantityBase, reason, referenceNo } = req.body; const qty = asNum(quantityBase);
    if (!materialId || !warehouseId || !["IN", "OUT"].includes(direction) || !(qty > 0) || !reason) return bad(res, "Material, warehouse, direction, positive quantity and reason are required.");
    const material = await prisma.rawMaterial.findUnique({ where: { id: materialId } }); if (!material) return bad(res, "Material not found.");
    const trackedItem = await prisma.itemMaster.findUnique({ where: { legacyRawMaterialId: materialId } });
    if (trackedItem && trackedItem.trackingMethod !== "NONE") return bad(res, "Tracked item adjustments require batch/serial allocation. This adjustment screen is disabled for tracked items.");
    if (direction === "OUT") { const available = await stockFor(materialId, warehouseId); if (qty > available) return bad(res, `Adjustment exceeds available stock (${available} ${material.baseUnit}).`); }
    const movement = await prisma.inventoryMovement.create({ data: { materialId, warehouseId, type: direction === "IN" ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT", quantityBase: qty, unit: material.baseUnit, referenceType: "ADJUSTMENT", referenceNo, notes: reason } }); res.status(201).json(movement);
  } catch (e) { next(e); }
});
