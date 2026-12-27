import {resolveIssueAllocations} from "../services/issueExpiry";
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { itemMovementWhere, assertLegacyProductClear } from "../services/unifiedInventory";
import { prisma } from "../db";
import { requirePermission } from "../security/auth";

export const productionMaterialIssuesRouter = Router();
const requestSchema = z.object({ orderId: z.string().min(1),fefoOverrideReason:z.string().trim().max(1000).optional(), postingDate: z.string().datetime({offset:true}).optional(), notes: z.string().max(2000).optional(), lines: z.array(z.object({ orderLineId: z.string().min(1), warehouseId: z.string().min(1), quantityBase: z.number().positive().finite(), allocations: z.array(z.object({ trackingKey: z.string().trim().min(1), quantityBase: z.number().positive().finite() })).default([]) })).min(1) });
const n = (v: unknown) => Number(v);
const positive = (v: number) => Number.isFinite(v) && v > 0 && Math.abs(v * 10000 - Math.round(v * 10000)) < 0.000001;
const inbound = new Set(["PRODUCTION_RECEIPT", "GRN_ACCEPTED", "QUALITY_ACCEPTED", "RETURN_FROM_PRODUCTION", "ADJUSTMENT_IN"]);
const err = (message: string) => { throw new Error(message); };

productionMaterialIssuesRouter.get("/", requirePermission("production.view"), async (_req,res,next)=>{
    try { res.json(await prisma.productionMaterialIssue.findMany({include:{order:{select:{orderNumber:true}},lines:{include:{allocations:true}}},orderBy:{createdAt:"desc"},take:500})); } catch(e){next(e);}
});

productionMaterialIssuesRouter.get("/record/:id",requirePermission("production.view"),async(req,res,next)=>{try{
 const row=await prisma.productionMaterialIssue.findFirst({where:{id:String(req.params.id)},include:{order:{select:{orderNumber:true}},lines:{include:{allocations:true}}}});
 if(!row)return res.status(404).json({error:"Document unavailable"});
 res.json(row);
}catch(e){next(e);}});
productionMaterialIssuesRouter.get("/orders/:orderId", requirePermission("production.view"), async (req, res, next) => {
    try {
        const orderId = String(req.params.orderId);
        const [issues, order] = await Promise.all([prisma.productionMaterialIssue.findMany({ where: { orderId }, include: { lines: { include: { allocations: true } } }, orderBy: { createdAt: "desc" } }), prisma.productionOrder.findUnique({ where: { id: orderId }, include: { lines: true } })]);
        if (!order) return res.status(404).json({ error: "Order not found" });
        const totals = await prisma.productionMaterialIssueLine.groupBy({ by: ["orderLineId"], where: { issue: { orderId } }, _sum: { quantityBase: true } });
        res.json({ issues, issuedByLine: Object.fromEntries(totals.map(t => [t.orderLineId, n(t._sum.quantityBase)])) });
    } catch (e) { console.error("[Production Material Issues]", req.method, req.path, e); next(e); }
});

productionMaterialIssuesRouter.get("/availability", requirePermission("production.view"), async (req, res, next) => {
    try {
        const itemId = String(req.query.itemId || ""); const warehouseId = String(req.query.warehouseId || "");
        const item = await prisma.itemMaster.findUnique({ where: { id: itemId } });
        if (!item?.active || !item.inventoryItem || item.kind === "SERVICE") return res.status(400).json({ error: "Choose an active inventory item." });
        try { await assertLegacyProductClear(item); } catch (e) { return res.status(409).json({error: (e as Error).message}); }
        const movements = await prisma.inventoryMovement.findMany({ where: itemMovementWhere(item, warehouseId) });
        const availableBaseQty = movements.reduce((a, m) => a + (inbound.has(m.type) ? 1 : -1) * n(m.quantityBase), 0);
        const tracked = await prisma.trackedInventoryLedger.findMany({ where: { itemId, warehouseId } });
        const balances = new Map<string, number>(); for (const t of tracked) balances.set(t.trackingKey, (balances.get(t.trackingKey) || 0) + n(t.quantityBase));
        const trackedTotal = [...balances.values()].reduce((a, b) => a + b, 0);
        res.json({ trackingMethod: item.trackingMethod, availableBaseQty, balances: [...balances].filter(([, q]) => q > 0.00001).map(([trackingKey, quantityBase]) => ({ trackingKey, quantityBase })), reconciled: item.trackingMethod === "NONE" || Math.abs(trackedTotal - availableBaseQty) < 0.0001 });
    } catch (e) { console.error("[Production Material Issues]", req.method, req.path, e); next(e); }
});

productionMaterialIssuesRouter.post("/", requirePermission("production.manage"), async (req, res, next) => {
    const parsed = requestSchema.safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid issue" });
    try {
        const data = parsed.data; const result = await prisma.$transaction(async tx => {
            const order = await tx.productionOrder.findUnique({ where: { id: data.orderId }, include: { lines: true } });
            if (!order || !["RELEASED", "IN_PROGRESS"].includes(order.status)) err("Only Released or In Progress orders accept material issues.");
            const counter = await tx.productionOrderCounter.upsert({where:{key:"PRODUCTION_ISSUE"},create:{key:"PRODUCTION_ISSUE",lastNumber:1},update:{lastNumber:{increment:1}}});
            const issue = await tx.productionMaterialIssue.create({ data: { issueNumber: `PMI-${String(counter.lastNumber).padStart(6,"0")}`, orderId: data.orderId, issuedAt: data.postingDate ? new Date(data.postingDate) : new Date(), notes: data.notes, actorId: req.authUser?.id, actorName: req.authUser?.name } });
            const seen = new Set<string>();
            for (const row of data.lines) {
                if (seen.has(row.orderLineId)) err("Duplicate order component line."); seen.add(row.orderLineId);
                const line = order!.lines.find(l => l.id === row.orderLineId);
                if (!line || line.rowType !== "ITEM" || !line.itemId) err("Only ITEM component lines may be issued.");
                if (line!.issueMethod !== "MANUAL") err("Backflush components cannot be manually issued in Stage 3C.1.");
                if (!positive(row.quantityBase)) err("Issue quantity must be positive with at most four decimal places.");
                const item = await tx.itemMaster.findUnique({ where: { id: line!.itemId! } });
                if (!item?.active || !item.inventoryItem || item.kind === "SERVICE") err("Choose an active inventory item.");
                await assertLegacyProductClear(item!, tx);
                const warehouseId = row.warehouseId;
                const warehouse = await tx.warehouse.findUnique({ where: { id: warehouseId } }); if (!warehouse?.active) err("Warehouse is inactive.");
                // The BOM quantity is expressed in its selected unit. Convert to the item's inventory base unit.
                const quantityBase = new Prisma.Decimal(row.quantityBase);
                const existing = await tx.productionMaterialIssueLine.aggregate({ where: { orderLineId: line!.id }, _sum: { quantityBase: true } });
                if (!line!.factorToBase.isPositive()) err("Invalid frozen BOM unit conversion. Correct the order before issuing.");
                const max = line!.requiredQuantity.mul(line!.factorToBase);
                if (quantityBase.add(existing._sum.quantityBase || 0).greaterThan(max)) err("Issue exceeds planned requirement. Update the order through a controlled variance process first.");
                const movements = await tx.inventoryMovement.findMany({ where: itemMovementWhere(item!, warehouseId) });
                const available = movements.reduce((a, m) => a + (inbound.has(m.type) ? n(m.quantityBase) : -n(m.quantityBase)), 0);
                if (available + 0.00001 < row.quantityBase) err("Insufficient warehouse stock.");
                const ledger = await tx.trackedInventoryLedger.findMany({ where: { itemId: item!.id, warehouseId } });
                const balances = new Map<string, number>(); for (const r of ledger) balances.set(r.trackingKey, (balances.get(r.trackingKey) || 0) + n(r.quantityBase));
                if (item!.trackingMethod !== "NONE") {
                    const trackedTotal = [...balances.values()].reduce((a, b) => a + b, 0);
                    if (Math.abs(trackedTotal - available) > 0.0001) err("Batch/serial ledger differs from warehouse stock. Reconcile first.");
                    row.allocations=await resolveIssueAllocations(tx,item!.id,warehouseId,quantityBase.toString(),row.allocations,issue.issuedAt,req.authUser?{actorId:req.authUser.id,actorName:req.authUser.name,role:req.authUser.role,reason:data.fefoOverrideReason,document:issue.issueNumber,lineReference:row.orderLineId}:undefined);
                    if (!row.allocations.length) err("Batch/serial allocation is required.");
                    if (Math.abs(row.allocations.reduce((a, b) => a + b.quantityBase, 0) - row.quantityBase) > 0.0001) err("Allocations must match issue quantity.");
                } else if (row.allocations.length) err("Untracked item must not have batch allocations.");
                const issueLine = await tx.productionMaterialIssueLine.create({ data: { issueId: issue.id, orderLineId: line!.id, itemId: item!.id, materialId: item!.legacyRawMaterialId, warehouseId, quantityBase } });
                const used = new Set<string>(); for (const a of row.allocations) {
                    if (used.has(a.trackingKey) || !positive(a.quantityBase)) err("Invalid or duplicate batch/serial allocation."); used.add(a.trackingKey);
                    if (item!.trackingMethod === "SERIAL" && a.quantityBase !== 1) err("Serial quantity must equal 1.");
                    if ((balances.get(a.trackingKey) || 0) + 0.00001 < a.quantityBase) err("Insufficient batch/serial stock.");
                    balances.set(a.trackingKey, (balances.get(a.trackingKey) || 0) - a.quantityBase);
                    await tx.productionMaterialIssueAllocation.create({ data: { issueLineId: issueLine.id, trackingKey: a.trackingKey, quantityBase: a.quantityBase } });
                    await tx.trackedInventoryLedger.create({ data: { itemId: item!.id, warehouseId, trackingKey: a.trackingKey, movementType: "ISSUE_OUT", quantityBase: -a.quantityBase, sourceType: "PRODUCTION_MATERIAL_ISSUE", sourceId: issueLine.id } });
                }
                await tx.inventoryMovement.create({ data: { itemId: item!.id, materialId: item!.legacyRawMaterialId, warehouseId, type: "ISSUE_TO_PRODUCTION", quantityBase, unit: item!.inventoryUom, referenceType: "PRODUCTION_MATERIAL_ISSUE", referenceId: issueLine.id, referenceNo: issue.issueNumber, notes: `Production order ${order!.orderNumber}` } });
            }
            return tx.productionMaterialIssue.findUniqueOrThrow({ where: { id: issue.id }, include: { lines: { include: { allocations: true } } } });
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15000 }); res.status(201).json(result);
    } catch (e) { if (e instanceof Error) return res.status(409).json({ error: e.message }); next(e); }
});

// Read-only unified movement history; legacy product stock is not imported.
productionMaterialIssuesRouter.get("/inventory/:itemId", requirePermission("production.view"), async (req,res,next)=>{
 try {
  const item=await prisma.itemMaster.findUnique({where:{id:String(req.params.itemId)}});
  if(!item) return res.status(404).json({error:"Item not found"});
  const warehouseId=String(req.query.warehouseId||"");
  if(!warehouseId) return res.status(400).json({error:"Warehouse required"});
  const movements=await prisma.inventoryMovement.findMany({where:itemMovementWhere(item,warehouseId),orderBy:[{createdAt:"asc"},{id:"asc"}]});
  const availableBaseQty=movements.reduce((sum,m)=>sum+(inbound.has(m.type)?1:-1)*n(m.quantityBase),0);
  const legacyProductHistory= item.legacyProductId ? await prisma.stockMovement.count({where:{productId:item.legacyProductId}}) : 0;
  res.json({itemId:item.id,warehouseId,availableBaseQty,legacyProductHistory,movements});
 } catch(e){next(e);}
});
