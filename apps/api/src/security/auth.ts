import { randomBytes, createHash, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Request, RequestHandler } from "express";
import type { User, UserRole } from "@prisma/client";
import { prisma } from "../db";
import { can, type Permission } from "./permissions";
import { Prisma } from "@prisma/client";

const scrypt = promisify(nodeScrypt);
export const COOKIE_NAME = "factory_session";
const SESSION_MS = 8 * 60 * 60 * 1000;
export type SafeUser = Pick<User,"id"|"name"|"email"|"role"|"active"|"clientId"|"createdAt"|"lastLoginAt">;
export function publicUser(u: User): SafeUser { const { id,name,email,role,active,clientId,createdAt,lastLoginAt }=u; return {id,name,email,role,active,clientId,createdAt,lastLoginAt}; }
export async function hashPassword(password:string): Promise<string> {
  const salt=randomBytes(16).toString("hex");
  const key=(await scrypt(password,salt,64)) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
}
export async function checkPassword(password:string,stored:string):Promise<boolean> {
  const parts=stored.split(":");
  if(parts.length!==3||parts[0]!=="scrypt"||!/^[a-f0-9]{32}$/.test(parts[1])||!/^[a-f0-9]{128}$/.test(parts[2])) return false;
  const key=(await scrypt(password,parts[1],64)) as Buffer;
  return timingSafeEqual(key,Buffer.from(parts[2],"hex"));
}
export function tokenHash(token:string):string {return createHash("sha256").update(token).digest("hex");}
export function setSessionCookie(res:import("express").Response,token:string) {
  res.cookie(COOKIE_NAME,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api",maxAge:SESSION_MS});
}
export function clearSessionCookie(res:import("express").Response) {
  res.clearCookie(COOKIE_NAME,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api"});
}
export async function createSession(userId:string):Promise<string> {
  const token=randomBytes(32).toString("hex");
  await prisma.userSession.create({data:{userId,tokenHash:tokenHash(token),expiresAt:new Date(Date.now()+SESSION_MS)}});
  return token;
}
export function cookieToken(req:Request):string|null {
  const found=(req.headers.cookie??"").split(";").map(s=>s.trim()).find(s=>s.startsWith(COOKIE_NAME+"="));
  const token=found?.slice(COOKIE_NAME.length+1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}
declare global { namespace Express { interface Request { authUser?: SafeUser; sessionId?: string; } } }
export const authenticate:RequestHandler=async(req,res,next)=>{
  try {
    const token=cookieToken(req); if(!token){res.status(401).json({error:"Login required"});return;}
    const session=await prisma.userSession.findUnique({where:{tokenHash:tokenHash(token)},include:{user:true}});
    if(!session||session.expiresAt<=new Date()||!session.user.active){res.status(401).json({error:"Session expired or account disabled"});return;}
    req.authUser=publicUser(session.user);req.sessionId=session.id;next();
  }catch(e){next(e);}
};
export const requirePermission=(permission:Permission):RequestHandler=>(req,res,next)=>{
  if(!req.authUser){res.status(401).json({error:"Login required"});return;}
  if(!can(req.authUser.role,permission)){res.status(403).json({error:"Permission denied"});return;}
  next();
};
// Explicit inventory operation mapping: unknown writes are denied by default.
export const requireModule=(module:"inventory"|"wip"|"products"|"clients"):RequestHandler=>(req,res,next)=>{
  if(module!=="inventory") {
    const permission=`${module}.${req.method==="GET"?"view":"manage"}` as Permission;
    return requirePermission(permission)(req,res,next);
  }
  const method=req.method.toUpperCase();
  const path=req.path;
  let permission:Permission;
  if(method==="GET") permission="inventory.view";
  else if(method==="POST" && (path==="/grn" || /^\/grn\/[^/]+\/revisions$/.test(path))) permission="inventory.receipt.create";
  else if(method==="POST" && /^\/grn\/[^/]+\/(approve|reject)$/.test(path)) permission="inventory.receipt.approve";
  else if(method==="POST" && /^\/grn-revisions\/[^/]+\/(approve|reject)$/.test(path)) permission="inventory.receipt.approve";
  else if(method==="POST" && path==="/issues") permission="inventory.issue.create";
  else if(method==="POST" && /^\/issues\/[^/]+\/(approve|reject)$/.test(path)) permission="inventory.receipt.approve";
  else if(method==="POST" && path==="/returns") permission="inventory.return.create";
  else if(method==="POST" && path==="/adjustments") permission="inventory.adjust";
  else if(method==="POST" && /^\/quality-inspection\/[^/]+$/.test(path)) permission="inventory.qc.inspect";
  else if(["POST","PUT","PATCH"].includes(method) && /^\/(materials|suppliers|warehouses)(\/[^/]+(\/deactivate)?)?$/.test(path)) permission="inventory.master.manage";
  else {res.status(403).json({error:"Operation not permitted"});return;}
  return requirePermission(permission)(req,res,next);
};
export const enforceOrigin:RequestHandler=(req,res,next)=>{
  if(["GET","HEAD","OPTIONS"].includes(req.method)) return next();
  const origin=req.headers.origin;
  if(origin && origin !== (process.env.WEB_ORIGIN||"http://localhost:5173")) {res.status(403).json({error:"Invalid request origin"});return;}
  next();
};
export async function recordAudit(userId:string|null,action:string,entityId:string,details?:Record<string,unknown>){
  await prisma.auditLog.create({data:{userId,action,entityType:"User",entityId,details: (details ?? {}) as Prisma.InputJsonValue,}});
}
export function isRole(value:string):value is UserRole {return ["ADMIN","MANAGEMENT","PRODUCTION","QUALITY","INVENTORY","DISPATCH","CLIENT"].includes(value);}
