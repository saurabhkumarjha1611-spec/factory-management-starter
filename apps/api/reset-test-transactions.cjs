/* Run from apps/api. Intentionally refuses production and requires confirmation. */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const readline = require('node:readline/promises');
const { stdin: input, stdout: output } = require('node:process');
const prisma = new PrismaClient();
const targets = [
  ['GoodsReceiptLine','goodsReceiptLine'],
  ['GoodsReceipt','goodsReceipt'],
  ['MaterialIssueLine','materialIssueLine'],
  ['MaterialIssue','materialIssue'],
  ['InventoryMovement','inventoryMovement'],
  ['QualityInspection','qualityInspection'],
  ['ProductionEntry','productionEntry'],
  ['ProductionPlanItem','productionPlanItem'],
  ['ProductionPlan','productionPlan'],
  ['DispatchItem','dispatchItem'],
  ['Dispatch','dispatch'],
  ['StockReservation','stockReservation'],
  ['StockMovement','stockMovement'],
  ['WipTransaction','wipTransaction'],
];
async function main(){
 const url = process.env.DATABASE_URL || '';
 const parsed = new URL(url);
 const db = decodeURIComponent(parsed.pathname.replace(/^\//,''));
 const host = parsed.hostname;
 if (!db || !host) throw new Error('DATABASE_URL must identify a PostgreSQL database.');
 if (process.env.NODE_ENV === 'production') throw new Error('Refusing NODE_ENV=production.');
 if (process.env.TEAMSYON_TEST_RESET !== 'YES') throw new Error('Set TEAMSYON_TEST_RESET=YES to enable this development-only script.');
 console.log(`\nDatabase: ${db} on ${host}:${parsed.port || '5432'}`);
 console.log('Transaction records to DELETE (masters/users/audit logs retained):');
 const counts=[];
 for(const [name,delegate] of targets){const count=await prisma[delegate].count();counts.push([name,count]);console.log(`${name.padEnd(25)} ${count}`);}
 const total=counts.reduce((sum,[,n])=>sum+n,0);
 console.log(`TOTAL: ${total}`);
 if(!process.argv.includes('--execute')){console.log('\nPREVIEW ONLY. Run with --execute after a verified database backup.');return;}
 if(process.env.TEAMSYON_BACKUP_VERIFIED !== 'YES')throw new Error('A verified backup is required. Set TEAMSYON_BACKUP_VERIFIED=YES only after verifying your backup.');
 const rl=readline.createInterface({input,output});
 let answer;
 try {answer=await rl.question(`Type DELETE ${db} ${total} to permanently clear these test transactions: `);}finally{rl.close();}
 if(answer!==`DELETE ${db} ${total}`)throw new Error('Confirmation mismatch. Nothing deleted.');
 await prisma.$transaction(async tx=>{
   for(const [name,delegate] of targets){
     const result=await tx[delegate].deleteMany({});
     console.log(`${name}: deleted ${result.count}`);
   }
 },{timeout:120000,maxWait:15000});
 console.log('COMPLETED: transactional test data cleared. Master records retained.');
 console.log('Note: AuditLog entries are retained and may reference deleted test transactions.');
}
main().catch(e=>{console.error('RESET ABORTED:',e.message);process.exitCode=1;}).finally(()=>prisma.$disconnect());
