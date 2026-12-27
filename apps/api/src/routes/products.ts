import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";

export const productsRouter = Router();

const productInput = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().optional(),
  unit: z.string().trim().min(1).max(20).default("pcs")
});

productsRouter.get("/", async (_req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where: { active: true },
      orderBy: { name: "asc" }
    });
    res.json(products);
  } catch (error) { next(error); }
});

productsRouter.post("/", async (req, res, next) => {
  try {
    const parsed = productInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const product = await prisma.product.create({ data: parsed.data });
    res.status(201).json(product);
  } catch (error: any) {
    if (error?.code === "P2002") return res.status(409).json({ error: "Product code already exists." });
    next(error);
  }
});
