import "dotenv/config";
import { prisma } from "../db";
import { hashPassword } from "../security/auth";

async function main(){
  const email=process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password=process.env.ADMIN_PASSWORD;
  const name=process.env.ADMIN_NAME?.trim()||"System Administrator";
  if(!email||!password||password.length<12)throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) temporarily in the shell.");
  const admins=await prisma.user.count({where:{role:"ADMIN",active:true}});
  if(admins>0)throw new Error("An active administrator already exists. Use the Users screen; bootstrap is disabled.");
  if(await prisma.user.findUnique({where:{email}}))throw new Error("Email already belongs to a user; choose a new email.");
  const user=await prisma.user.create({data:{email,name,role:"ADMIN",passwordHash:await hashPassword(password)}});
  console.log(`Administrator created: ${user.email}`);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>prisma.$disconnect());
