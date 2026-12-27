import { Router } from "express";
import { Prisma, WipMovementType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db";

export const wipRouter = Router();

const partyInput = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  contact: z.string().trim().max(100).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal(""))
});

const movementInput = z.object({
  partyId: z.string().min(1),
  productId: z.string().min(1),
  type: z.nativeEnum(WipMovementType),
  quantity: z.coerce.number().positive().max(100000000),
  transactionDate: z.string().datetime().optional(),
  challanNo: z.string().trim().max(60).optional().or(z.literal("")),
  referenceNo: z.string().trim().max(60).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal(""))
});

// Balances are derived from the immutable movement register. A REJECT entry
// classifies material as rejected but does NOT mean it has physically returned.
wipRouter.get("/summary", async (_req, res, next) => {
  try {
    const [parties, products, movements] = await Promise.all([
      prisma.finishingParty.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
      prisma.product.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
      prisma.wipTransaction.findMany({ include: { party: true, product: true }, orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }] })
    ]);
    const map = new Map<string, any>();
    for (const m of movements) {
      const key = `${m.partyId}:${m.productId}`;
      if (!map.has(key)) map.set(key, { partyId: m.partyId, partyName: m.party.name, productId: m.productId, productCode: m.product.code, productName: m.product.name, unit: m.product.unit, sent: 0, received: 0, rejected: 0, rejectedReturned: 0, pendingRejected: 0, goodOutside: 0, balance: 0 });
      const row = map.get(key);
      const q = Number(m.quantity);
      if (m.type === "SEND") row.sent += q;
      if (m.type === "RECEIVE") row.received += q;
      if (m.type === "REJECT") row.rejected += q;
      if (m.type === "REJECT_RETURN") row.rejectedReturned += q;
    }
    const balances = Array.from(map.values()).map(row => ({
      ...row,
      pendingRejected: Number((row.rejected - row.rejectedReturned).toFixed(3)),
      goodOutside: Number((row.sent - row.received - row.rejected).toFixed(3)),
      // Total physically outside includes both good/unclassified and rejected material.
      balance: Number((row.sent - row.received - row.rejectedReturned).toFixed(3))
    }));
    const totalsByUnit: Record<string, { sent: number; received: number; rejected: number; rejectedReturned: number; pendingRejected: number; goodOutside: number; balance: number }> = {};
    for (const row of balances) {
      const unit = row.unit || "units";
      if (!totalsByUnit[unit]) totalsByUnit[unit] = { sent: 0, received: 0, rejected: 0, rejectedReturned: 0, pendingRejected: 0, goodOutside: 0, balance: 0 };
      for (const key of ["sent", "received", "rejected", "rejectedReturned", "pendingRejected", "goodOutside", "balance"] as const) totalsByUnit[unit][key] += row[key];
    }
    res.json({ parties, products, balances, totalsByUnit, recent: movements.slice(0, 10) });
  } catch (error) { next(error); }
});

wipRouter.get("/transactions", async (req, res, next) => {
  try {
    const partyId = typeof req.query.partyId === "string" ? req.query.partyId : undefined;
    const productId = typeof req.query.productId === "string" ? req.query.productId : undefined;
    const transactions = await prisma.wipTransaction.findMany({
      where: { ...(partyId ? { partyId } : {}), ...(productId ? { productId } : {}) },
      include: { party: true, product: true },
      orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }]
    });
    res.json(transactions);
  } catch (error) { next(error); }
});

wipRouter.post("/parties", async (req, res, next) => {
  try {
    const parsed = partyInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const party = await prisma.finishingParty.create({ data: parsed.data });
    res.status(201).json(party);
  } catch (error: any) {
    if (error?.code === "P2002") return res.status(409).json({ error: "Party code already exists." });
    next(error);
  }
});

wipRouter.post("/transactions", async (req, res, next) => {
  try {
    const parsed = movementInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const input = parsed.data;
    const transaction = await prisma.$transaction(async tx => {
      const [party, product] = await Promise.all([
        tx.finishingParty.findFirst({ where: { id: input.partyId, active: true } }),
        tx.product.findFirst({ where: { id: input.productId, active: true } })
      ]);
      if (!party || !product) throw new Error("Select a valid active finishing party and product.");
      if (input.type !== "SEND") {
        const rows = await tx.wipTransaction.findMany({ where: { partyId: input.partyId, productId: input.productId }, select: { type: true, quantity: true } });
        const totals = rows.reduce((sum, row) => {
          const q = Number(row.quantity);
          if (row.type === "SEND") sum.sent += q;
          if (row.type === "RECEIVE") sum.received += q;
          if (row.type === "REJECT") sum.rejected += q;
          if (row.type === "REJECT_RETURN") sum.rejectedReturned += q;
          return sum;
        }, { sent: 0, received: 0, rejected: 0, rejectedReturned: 0 });
        const goodOutside = totals.sent - totals.received - totals.rejected;
        const pendingRejected = totals.rejected - totals.rejectedReturned;
        if (input.type === "RECEIVE" && input.quantity > goodOutside + 0.0001) {
          throw new Error(`Accepted receipt exceeds good/unclassified material still outside (${Math.max(0, goodOutside).toFixed(3)} ${product.unit}). Record rejected material as REJECT, then use REJECT_RETURN when it physically comes back.`);
        }
        if (input.type === "REJECT" && input.quantity > goodOutside + 0.0001) {
          throw new Error(`Rejected quantity exceeds good/unclassified material still outside (${Math.max(0, goodOutside).toFixed(3)} ${product.unit}).`);
        }
        if (input.type === "REJECT_RETURN" && input.quantity > pendingRejected + 0.0001) {
          throw new Error(`Rejected return exceeds rejected material still at the party (${Math.max(0, pendingRejected).toFixed(3)} ${product.unit}).`);
        }
      }
      return tx.wipTransaction.create({ data: {
        partyId: input.partyId, productId: input.productId, type: input.type, quantity: new Prisma.Decimal(input.quantity),
        transactionDate: input.transactionDate ? new Date(input.transactionDate) : new Date(),
        challanNo: input.challanNo || null, referenceNo: input.referenceNo || null, notes: input.notes || null
      }, include: { party: true, product: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    res.status(201).json(transaction);
  } catch (error: any) {
    if (error?.code === "P2034") return res.status(409).json({ error: "Another WIP entry was saved at the same time. Refresh and try again." });
    if (error?.message?.includes("exceeds") || error?.message?.includes("valid active")) return res.status(400).json({ error: error.message });
    next(error);
  }
});
