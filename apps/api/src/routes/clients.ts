import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";

export const clientsRouter = Router();

const clientInput = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(150),
  contact: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().trim().optional()
});

clientsRouter.get("/", async (_req, res, next) => {
  try {
    const clients = await prisma.client.findMany({
      where: { active: true },
      orderBy: { name: "asc" }
    });
    res.json(clients);
  } catch (error) { next(error); }
});

clientsRouter.post("/", async (req, res, next) => {
  try {
    const parsed = clientInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const client = await prisma.client.create({ data: parsed.data });
    res.status(201).json(client);
  } catch (error: any) {
    if (error?.code === "P2002") return res.status(409).json({ error: "Client code already exists." });
    next(error);
  }
});
