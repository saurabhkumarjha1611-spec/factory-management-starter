import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { hashPassword,isRole,publicUser,recordAudit,requirePermission } from "../security/auth";
import { permissionsFor } from "../security/permissions";

export const usersRouter=Router();
usersRouter.use(requirePermission("users.view"));
const input=z.object({name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(254).transform(s=>s.toLowerCase()),role:z.string().refine(isRole),password:z.string().min(12).max(128),clientId:z.string().nullable().optional()});
usersRouter.get("/roles",(_req,res)=>res.json(["ADMIN","MANAGEMENT","PRODUCTION","QUALITY","INVENTORY","DISPATCH","CLIENT"].map(role=>({role,permissions:permissionsFor(role as any)}))));
usersRouter.get("/",async(_req,res,next)=>{try{res.json((await prisma.user.findMany({orderBy:{createdAt:"desc"}})).map(publicUser));}catch(e){next(e);}});
usersRouter.post("/",requirePermission("users.manage"),async(req,res,next)=>{
  try{
    const p=input.safeParse(req.body);if(!p.success){res.status(400).json({error:p.error.issues[0]?.message});return;}
    if(p.data.role==="CLIENT"&&!p.data.clientId){res.status(400).json({error:"Client role requires a client ID"});return;}
    if(p.data.role!=="CLIENT"&&p.data.clientId){res.status(400).json({error:"Client ID is only applicable to client role"});return;}
    const user=await prisma.user.create({data:{name:p.data.name,email:p.data.email,role:p.data.role as any,clientId:p.data.clientId||null,passwordHash:await hashPassword(p.data.password)}});
    await recordAudit(req.authUser!.id,"USER_CREATED",user.id,{role:user.role});res.status(201).json(publicUser(user));
  }catch(e:any){if(e.code==="P2002"){res.status(409).json({error:"Email already exists"});return;}next(e);}
});
usersRouter.patch("/:id",requirePermission("users.manage"),async(req,res,next)=>{
  try{
    const p=z.object({name:z.string().trim().min(2).max(100).optional(),role:z.string().refine(isRole).optional(),active:z.boolean().optional(),clientId:z.string().nullable().optional()}).strict().safeParse(req.body);
    if(!p.success||!Object.keys(p.data).length){res.status(400).json({error:"Invalid updates"});return;}
    const old=await prisma.user.findUnique({where:{id:String(req.params.id)}});if(!old){res.status(404).json({error:"User not found"});return;}
    if(old.id===req.authUser!.id&&(p.data.active===false||p.data.role&&p.data.role!==old.role)){res.status(400).json({error:"Cannot disable or change your own role"});return;}
    const nextRole=p.data.role??old.role;const clientId=p.data.clientId===undefined?old.clientId:p.data.clientId;
    if(nextRole==="CLIENT"&&!clientId){res.status(400).json({error:"Client role requires a client ID"});return;}
    if(nextRole!=="CLIENT"&&clientId){res.status(400).json({error:"Remove client ID before assigning a factory role"});return;}
    const updated=await prisma.$transaction(async tx=>{
      // Serialize admin count decisions to prevent concurrent removal of the last admin.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(887766)`;
      if(old.role==="ADMIN"&&(p.data.role&&p.data.role!=="ADMIN"||p.data.active===false)){
        const admins=await tx.user.count({where:{role:"ADMIN",active:true}});
        if(admins<=1)throw new Error("Cannot disable the last active administrator");
      }
      const u=await tx.user.update({where:{id:old.id},data:{...p.data,role:nextRole as any}});
      if(u.role!==old.role||u.active!==old.active||u.clientId!==old.clientId)await tx.userSession.deleteMany({where:{userId:u.id}});
      return u;
    });
    await recordAudit(req.authUser!.id,"USER_UPDATED",updated.id,{changed:Object.keys(p.data)});res.json(publicUser(updated));
  }catch(e:any){if(e.message?.includes("last active administrator")){res.status(400).json({error:e.message});return;}next(e);}
});
usersRouter.post("/:id/reset-password",requirePermission("users.manage"),async(req,res,next)=>{
  try{
    const p=z.object({newPassword:z.string().min(12).max(128)}).safeParse(req.body);
    if(!p.success){res.status(400).json({error:"Password must be 12–128 characters"});return;}
    const exists=await prisma.user.findUnique({where:{id:String(req.params.id)}});if(!exists){res.status(404).json({error:"User not found"});return;}
    await prisma.$transaction([prisma.user.update({where:{id:exists.id},data:{passwordHash:await hashPassword(p.data.newPassword)}}),prisma.userSession.deleteMany({where:{userId:exists.id}})]);
    await recordAudit(req.authUser!.id,"PASSWORD_RESET",exists.id);res.json({ok:true});
  }catch(e){next(e);}
});
