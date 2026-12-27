import "dotenv/config";
import { prisma } from "../db";
async function main() {
 const [materials,products]=await Promise.all([
  prisma.rawMaterial.findMany({include:{category:true,unitConversions:true}}),
  prisma.product.findMany()
 ]);
 const collisions=materials.map(m=>m.code).filter(c=>products.some(p=>p.code===c));
 if(collisions.length)throw new Error(`Raw material/product code collisions: ${collisions.join(", ")}. Resolve before backfill.`);
 for(const m of materials) {
  const existing=await prisma.itemMaster.findUnique({where:{legacyRawMaterialId:m.id}});
  if(existing)continue;
  await prisma.itemMaster.create({data:{
   code:m.code,name:m.name,description:m.description,kind:"RAW_MATERIAL",
   groupName:m.category?.name,inventoryItem:true,purchaseItem:true,salesItem:false,
   inventoryUom:m.baseUnit,purchaseUom:m.baseUnit,minStock:m.minimumStock,
   preferredSupplierId:m.supplierId,active:m.active,legacyRawMaterialId:m.id,
   uoms:{create:[...m.unitConversions.filter(u=>u.unitName.toLowerCase()!==m.baseUnit.toLowerCase()).map(u=>({unitName:u.unitName,factorToBase:u.factorToBase})),{unitName:m.baseUnit,factorToBase:1}]}
  }});
 }
 for(const p of products){
  if(await prisma.itemMaster.findUnique({where:{legacyProductId:p.id}}))continue;
  await prisma.itemMaster.create({data:{code:p.code,name:p.name,description:p.description,
   kind:"FINISHED_GOOD",inventoryItem:true,purchaseItem:false,salesItem:true,
   inventoryUom:p.unit,salesUom:p.unit,active:p.active,legacyProductId:p.id,
   uoms:{create:[{unitName:p.unit,factorToBase:1}]}
  }});
 }
 console.log(`Item backfill complete: ${materials.length} raw materials, ${products.length} products inspected.`);
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
