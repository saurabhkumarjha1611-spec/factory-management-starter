import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { authenticate,checkPassword,clearSessionCookie,cookieToken,createSession,hashPassword,publicUser,recordAudit,setSessionCookie,tokenHash } from "../security/auth";
import { permissionsFor } from "../security/permissions";

export const authRouter=Router();
const attempts=new Map<string,{count:number;until:number}>();
const loginInput=z.object({email:z.string().trim().email().max(254).transform(s=>s.toLowerCase()),password:z.string().min(1).max(200)});
authRouter.post("/login",async(req,res,next)=>{
  try{
    const parsed=loginInput.safeParse(req.body); if(!parsed.success){res.status(400).json({error:"Valid email and password required"});return;}
    const key=`${req.ip}:${parsed.data.email}`;const now=Date.now();const current=attempts.get(key);
    if(current&&current.until>now&&current.count>=5){res.status(429).json({error:"Too many attempts. Try again in 15 minutes."});return;}
    const user=await prisma.user.findUnique({where:{email:parsed.data.email}});
    const valid=user?.active&&await checkPassword(parsed.data.password,user.passwordHash);
    if(!valid){const count=current&&current.until>now?current.count+1:1;attempts.set(key,{count,until:now+15*60_000});res.status(401).json({error:"Invalid email or password"});return;}
    attempts.delete(key);
    const token=await createSession(user.id);setSessionCookie(res,token);
    const updated=await prisma.user.update({where:{id:user.id},data:{lastLoginAt:new Date()}});
    await recordAudit(user.id,"LOGIN",user.id);
    res.json({user:publicUser(updated),permissions:permissionsFor(updated.role)});
  }catch(e){next(e);}
});
authRouter.get("/me",authenticate,(req,res)=>res.json({user:req.authUser,permissions:permissionsFor(req.authUser!.role)}));
authRouter.post("/logout",authenticate,async(req,res,next)=>{
  try{await prisma.userSession.deleteMany({where:{id:req.sessionId}});clearSessionCookie(res);res.json({ok:true});}catch(e){next(e);}
});
authRouter.post("/change-password",authenticate,async(req,res,next)=>{
  try{
    const parsed=z.object({currentPassword:z.string(),newPassword:z.string().min(12).max(128)}).safeParse(req.body);
    if(!parsed.success){res.status(400).json({error:"New password must be 12–128 characters"});return;}
    const user=await prisma.user.findUniqueOrThrow({where:{id:req.authUser!.id}});
    if(!await checkPassword(parsed.data.currentPassword,user.passwordHash)){res.status(400).json({error:"Current password incorrect"});return;}
    await prisma.$transaction([prisma.user.update({where:{id:user.id},data:{passwordHash:await hashPassword(parsed.data.newPassword)}}),prisma.userSession.deleteMany({where:{userId:user.id}})]);
    clearSessionCookie(res);await recordAudit(user.id,"PASSWORD_CHANGED",user.id);res.json({ok:true,loginRequired:true});
  }catch(e){next(e);}
});
