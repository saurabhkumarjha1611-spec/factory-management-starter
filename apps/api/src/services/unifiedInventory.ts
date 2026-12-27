import { Prisma } from "@prisma/client";
import { prisma } from "../db";
export function itemMovementWhere(item: {id:string; legacyRawMaterialId:string|null}, warehouseId?:string): Prisma.InventoryMovementWhereInput {
  return { ...(warehouseId ? {warehouseId} : {}), OR: [{itemId:item.id}, ...(item.legacyRawMaterialId ? [{materialId:item.legacyRawMaterialId}] : [])] };
}
export async function assertLegacyProductClear(item:{legacyProductId:string|null}, tx:Prisma.TransactionClient = prisma) {
  if(item.legacyProductId && await tx.stockMovement.count({where:{productId:item.legacyProductId}})) throw new Error("Legacy product stock history requires reconciliation before unified production posting.");
}
