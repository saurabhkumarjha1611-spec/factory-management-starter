import {chatRouter} from "./routes/chat";
import {messagesRouter} from "./routes/messages";
import { productionQcRouter } from "./routes/productionQc";
import { reconciliationRouter } from "./routes/genealogyReconciliation";
import {batchTraceabilityRouter} from "./routes/batchTraceability";
import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "./db";
import { productsRouter } from "./routes/products";
import { clientsRouter } from "./routes/clients";
import { wipRouter } from "./routes/wip";
import {batchExpiryRouter} from "./routes/batchExpiry";
import { inventoryRouter } from "./routes/inventory";
import { authRouter } from "./routes/auth";
import { itemsRouter } from "./routes/items";
import { bomRouter } from "./routes/bom";
import { productionMaterialIssuesRouter } from "./routes/productionMaterialIssues";
import { productionReceiptsRouter } from "./routes/productionReceipts";
import { productionOrdersRouter } from "./routes/productionOrders";
import { usersRouter } from "./routes/users";
import { authenticate, enforceOrigin, requireModule } from "./security/auth";

const app = express();
const port = Number(process.env.PORT || 4000);

app.set("trust proxy", 1);

app.use(cors({ origin: process.env.WEB_ORIGIN || "http://localhost:5173", credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected", service: "factory-api" });
  } catch {
    res.status(503).json({ status: "error", database: "disconnected" });
  }
});

app.use("/api", enforceOrigin);
app.use("/api/auth", authRouter);
app.use("/api/users", authenticate, usersRouter);
app.use("/api/messages", authenticate, messagesRouter);
app.use("/api/chat", authenticate, chatRouter);
app.use("/api/products", authenticate, requireModule("products"), productsRouter);
app.use("/api/clients", authenticate, requireModule("clients"), clientsRouter);
app.use("/api/wip", authenticate, requireModule("wip"), wipRouter);
app.use("/api/production-qc", authenticate, productionQcRouter);
app.use("/api/items", authenticate, itemsRouter);
app.use("/api/bom", authenticate, bomRouter);
app.use("/api/production-material-issues", authenticate, productionMaterialIssuesRouter);
app.use("/api/genealogy-reconciliation", authenticate, reconciliationRouter);
app.use("/api/batch-traceability", authenticate, batchTraceabilityRouter);
app.use("/api/production-receipts", authenticate, productionReceiptsRouter);
app.use("/api/production-orders", authenticate, productionOrdersRouter);
app.use("/api/batch-expiry", authenticate, batchExpiryRouter);
app.use("/api/inventory", authenticate, requireModule("inventory"), inventoryRouter);

// In production the built web UI is served from the same origin as the API.
const webDistDir = path.resolve(__dirname, "../../web/dist");
if (fs.existsSync(path.join(webDistDir, "index.html"))) {
  app.use(express.static(webDistDir));
  app.get(/^\/(?!api(\/|$)).*/, (_req, res) => {
    res.sendFile(path.join(webDistDir, "index.html"));
  });
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const server = app.listen(port, () => {
  console.log(`Factory API running at http://localhost:${port}`);
});

process.on("beforeExit", async () => { await prisma.$disconnect(); });

async function shutdown(signal: string) {
  console.log(`Received ${signal}; shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
process.on("SIGINT", () => { void shutdown("SIGINT"); });
