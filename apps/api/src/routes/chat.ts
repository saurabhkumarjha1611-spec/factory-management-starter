import {Router, type Response} from "express";
import {Prisma} from "@prisma/client";
import {z} from "zod";
import {prisma} from "../db";
import {can} from "../security/permissions";
import {createErpDiscussionRouter} from "./erpDiscussion";
import {shareTargets} from "../services/chatShareTargets";
import {sharedRegister,FILE_TYPES,DOCUMENT_TYPES,documentPermission} from "../services/chatShared";
export const chatRouter=Router();
const person={id:true,name:true,role:true} as const;
chatRouter.use(async(req,res,next)=>{try{
 res.set("Cache-Control","no-store");
 if(!req.authUser||!await prisma.user.findFirst({where:{id:req.authUser.id,active:true,role:{not:"CLIENT"}},select:{id:true}}))return res.status(403).json({error:"Internal employee access required"});next();
}catch(e){next(e);}});
chatRouter.use("/discussion",createErpDiscussionRouter(resolveDocument,notify));
// Ephemeral presence and typing leases; never expose non-members' activity.
// Authenticated, user-scoped invalidation stream. No message bodies are broadcast.
const streams=new Map<string,Set<Response>>();
function notify(ids:string[]){for(const id of ids)for(const res of streams.get(id)||[])if(!res.writableEnded)res.write('event: change\ndata: {}\n\n');}
chatRouter.get("/events",(req,res)=>{
 const id=req.authUser!.id;const set=streams.get(id)||new Set<Response>();
 if(set.size>=5)return res.status(429).json({error:"Too many chat connections"});
 res.set({"Content-Type":"text/event-stream","Cache-Control":"no-cache, no-transform","X-Accel-Buffering":"no"});res.flushHeaders();
 set.add(res);streams.set(id,set);res.write('event: ready\ndata: {}\n\n');
 const timer=setInterval(()=>res.write(': heartbeat\n\n'),15000);
 // Short leases force regular reauthentication, including account revocation.
 const lease=setTimeout(()=>res.end(),60000);
 res.on('close',()=>{clearInterval(timer);clearTimeout(lease);set.delete(res);if(!set.size)streams.delete(id);});
});
const presence=new Map<string,number>();
const typing=new Map<string,Map<string,number>>();
chatRouter.post("/heartbeat",(req,res)=>{
 const now=Date.now();for(const [id,t] of presence)if(t<=now)presence.delete(id);
 for(const [cid,users] of typing){for(const [id,t] of users)if(t<=now)users.delete(id);if(!users.size)typing.delete(cid);}
 presence.set(req.authUser!.id,now+45000);res.json({ok:true});
});
chatRouter.get("/unread-count",async(req,res,next)=>{try{
 const userId=req.authUser!.id;
 const result=await prisma.$transaction(async tx=>{
 const memberships=await tx.chatMember.findMany({where:{userId}});
 const counts=await Promise.all(memberships.map(async m=>({muted:m.muted,count:await tx.chatMessage.count({where:{conversationId:m.conversationId,createdAt:{gte:m.joinedAt},senderId:{not:userId},reads:{none:{userId}}}})})));
 return {count:counts.reduce((n,m)=>n+m.count,0),notificationCount:counts.reduce((n,m)=>n+(m.muted?0:m.count),0)};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});res.json(result);
}catch(e){next(e);}});
chatRouter.post("/:id/read",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const p=z.object({ids:z.array(z.string().min(1).max(100)).max(50)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"Invalid read request"});
 const result=await prisma.$transaction(async tx=>{
 const membership=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}}});if(!membership)return null;
 const rows=await tx.chatMessage.findMany({where:{conversationId,createdAt:{gte:membership.joinedAt},id:{in:p.data.ids},senderId:{not:userId}},select:{id:true}});
 if(!rows.length)return [];
 const inserted=await tx.chatRead.createMany({data:rows.map(m=>({messageId:m.id,userId})),skipDuplicates:true});
 return inserted.count?await tx.chatMember.findMany({where:{conversationId},select:{userId:true}}):[];
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(404).json({error:"Conversation not found"});notify(result.map(m=>m.userId));res.json({ok:true});
}catch(e){next(e);}});
chatRouter.post("/:id/typing",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 if(!await prisma.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}}}))return res.status(404).json({error:"Conversation not found"});
 const users=typing.get(conversationId)||new Map<string,number>();users.set(userId,Date.now()+5000);typing.set(conversationId,users);const members=await prisma.chatMember.findMany({where:{conversationId},select:{userId:true}});notify(members.filter(m=>m.userId!==userId).map(m=>m.userId));res.json({ok:true});
}catch(e){next(e);}});
chatRouter.get("/:id/activity",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const members=await prisma.chatMember.findMany({where:{conversationId},include:{user:{select:{active:true,role:true}}}});
 if(!members.some(m=>m.userId===userId))return res.status(404).json({error:"Conversation not found"});
 const others=members.filter(m=>m.userId!==userId&&m.user.active&&m.user.role!=="CLIENT");
 res.json({online:others.some(m=>(presence.get(m.userId)||0)>Date.now()),typing:others.some(m=>(typing.get(conversationId)?.get(m.userId)||0)>Date.now())});
}catch(e){next(e);}});
chatRouter.post("/groups",async(req,res,next)=>{try{
 const p=z.object({name:z.string().trim().min(1).max(100),userIds:z.array(z.string().min(1).max(100)).min(2).max(49)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"Invalid group"});
 const ids=Array.from(new Set([req.authUser!.id,...p.data.userIds]));
 if(ids.length<3)return res.status(400).json({error:"Select at least two other employees"});
 const row=await prisma.$transaction(async tx=>{
 if(await tx.user.count({where:{id:{in:ids},active:true,role:{not:"CLIENT"}}})!==ids.length)return null;
 return tx.chatConversation.create({data:{groupName:p.data.name,groupOwnerId:req.authUser!.id,members:{create:ids.map(userId=>({userId}))}},select:{id:true}});
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!row)return res.status(400).json({error:"Employee unavailable"});notify(ids);res.status(201).json(row);
}catch(e){next(e);}});
// Contextual sharing: a bounded, searchable recipient picker. Return names and
// IDs only; no message contents. The existing send transaction remains authoritative.
chatRouter.get("/share-targets",async(req,res,next)=>{try{
 const p=z.object({tab:z.enum(["people","groups"]),q:z.string().trim().max(100).default(""),page:z.coerce.number().int().min(0).max(10000).default(0)}).strict().safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"Invalid recipient search"});
 const result=await prisma.$transaction(tx=>shareTargets(tx,req.authUser!.id,p.data),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(403).json({error:"Internal employee access required"});
 res.json(result);
}catch(e){next(e);}});
chatRouter.post("/direct",async(req,res,next)=>{try{
 const p=z.object({userId:z.string().min(1).max(100)}).strict().safeParse(req.body);const me=req.authUser!.id;
 if(!p.success||p.data.userId===me)return res.status(400).json({error:"Select another employee"});
 const ids=[me,p.data.userId].sort();const directKey=JSON.stringify(ids);
 const row=await prisma.$transaction(async tx=>{
  if(await tx.user.count({where:{id:{in:ids},active:true,role:{not:"CLIENT"}}})!==2)return null;
  return tx.chatConversation.upsert({where:{directKey},update:{},create:{directKey,members:{create:ids.map(userId=>({userId}))}},select:{id:true}});
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!row)return res.status(400).json({error:"Employee unavailable"});res.json(row);
}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&["P2002","P2034"].includes(e.code))return res.status(409).json({error:"Concurrent change; retry"});next(e);}});
chatRouter.patch("/:id/preferences",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const p=z.object({pinned:z.boolean().optional(),archived:z.boolean().optional(),muted:z.boolean().optional()}).strict().safeParse(req.body);
 if(!p.success||Object.keys(p.data).length===0)return res.status(400).json({error:"Invalid preferences"});
 const result=await prisma.chatMember.updateMany({where:{conversationId,userId},data:p.data});
 if(!result.count)return res.status(404).json({error:"Conversation not found"});
 notify([userId]);res.json({ok:true});
}catch(e){next(e);}});
// Only the creator or an existing group member with ADMIN role may rename.
chatRouter.patch("/:id/group-name",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const p=z.object({name:z.string().trim().min(1).max(100)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"Invalid group name"});
 const result=await prisma.$transaction(async tx=>{
  const member=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}},include:{conversation:true,user:{select:{active:true,role:true}}}});
  if(!member||!member.conversation.groupName||!member.user.active||member.user.role==="CLIENT")return null;
  if(member.conversation.groupOwnerId!==userId&&member.user.role!=="ADMIN")return null;
  await tx.chatConversation.update({where:{id:conversationId},data:{groupName:p.data.name}});
  return tx.chatMember.findMany({where:{conversationId},select:{userId:true}});
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(403).json({error:"Group administrator access required"});
 notify(result.map(m=>m.userId));res.json({ok:true});
}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return res.status(409).json({error:"Concurrent change; retry"});next(e);}});
chatRouter.get("/",async(req,res,next)=>{try{
 const p=z.coerce.number().int().min(0).max(10000).default(0).safeParse(req.query.page);if(!p.success)return res.status(400).json({error:"Invalid page"});
 const userId=req.authUser!.id;
 const filter=z.enum(["all","pinned","groups","archived","unread"]).default("all").safeParse(req.query.filter);
 if(!filter.success)return res.status(400).json({error:"Invalid filter"});
 const result=await prisma.$transaction(async tx=>{
 const memberships=await tx.chatMember.findMany({where:{userId,archived:filter.data==="archived",...(filter.data==="pinned"?{pinned:true}:{})},include:{conversation:{include:{members:{include:{user:{select:person}}}}}}});
 const enriched=await Promise.all(memberships.filter(m=>filter.data!=="groups"||m.conversation.groupName).map(async m=>{const scope={conversationId:m.conversationId,createdAt:{gte:m.joinedAt}};const [messages,unread]=await Promise.all([tx.chatMessage.findMany({where:scope,orderBy:[{createdAt:"desc"},{id:"desc"}],take:1,select:{id:true,body:true,createdAt:true,senderId:true,erpDocument:true,attachment:{select:{name:true}}}}),tx.chatMessage.count({where:{...scope,senderId:{not:userId},reads:{none:{userId}}}})]);return {...m.conversation,messages:messages.map(({erpDocument,...message})=>({...message,hasDocument:!!erpDocument})),unread,members:m.conversation.members.map(x=>({user:x.user,online:(presence.get(x.userId)||0)>Date.now(),...(x.userId===userId?{pinned:x.pinned,archived:x.archived,muted:x.muted}:{})}))};}));
 const rows=enriched.filter(r=>filter.data!=="unread"||r.unread>0).sort((a,b)=>Number(!!b.members.find(m=>m.user.id===userId)?.pinned)-Number(!!a.members.find(m=>m.user.id===userId)?.pinned)||b.updatedAt.getTime()-a.updatedAt.getTime());return {rows:rows.slice(p.data*30,p.data*30+30),total:rows.length,page:p.data};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});res.json(result);
}catch(e){next(e);}});
// Search only messages visible to the current membership; no read side effects.
chatRouter.get("/:id/audit",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const page=z.coerce.number().int().min(0).max(10000).default(0).safeParse(req.query.page);if(!page.success)return res.status(400).json({error:"Invalid page"});
 const result=await prisma.$transaction(async tx=>{
 const m=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}},include:{conversation:true,user:{select:{role:true}}}});
 if(!m?.conversation.groupName||(m.conversation.groupOwnerId!==userId&&m.user.role!=="ADMIN"))return null;
 const rows=await tx.chatMembershipAudit.findMany({where:{conversationId,createdAt:{gte:m.joinedAt}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:page.data*10,take:11});
 const people=await tx.user.findMany({where:{id:{in:rows.flatMap(r=>[r.actorId,r.targetId])}},select:person});
 return {rows:rows.slice(0,10).map(r=>({...r,actor:people.find(p=>p.id===r.actorId)?.name||"Unavailable employee",target:people.find(p=>p.id===r.targetId)?.name||"Unavailable employee"})),hasMore:rows.length>10};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(403).json({error:"Group administrator access required"});res.json(result);
}catch(e){next(e);}});
chatRouter.get("/:id/search",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const p=z.object({q:z.string().trim().min(2).max(200),page:z.coerce.number().int().min(0).max(1000).default(0)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"Enter 2–200 search characters"});
 const result=await prisma.$transaction(async tx=>{
 const member=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}}});if(!member)return null;
 const rows=await tx.chatMessage.findMany({where:{conversationId,createdAt:{gte:member.joinedAt},body:{contains:p.data.q,mode:"insensitive"}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:p.data.page*20,take:21,select:{id:true,body:true,createdAt:true,senderId:true,sender:{select:person},erpDocument:true,attachment:{select:{name:true}}}});
 return {rows:rows.slice(0,20).map(({erpDocument,...m})=>({...m,hasDocument:!!erpDocument})),hasMore:rows.length>20};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(404).json({error:"Conversation not found"});res.json(result);
}catch(e){next(e);}});
chatRouter.get("/:id/messages",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const p=z.string().min(1).max(100).optional().safeParse(req.query.before);if(!p.success)return res.status(400).json({error:"Invalid cursor"});
 const result=await prisma.$transaction(async tx=>{
 const membership=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}}});if(!membership)return null;
 if(p.data&&!await tx.chatMessage.findFirst({where:{id:p.data,conversationId,createdAt:{gte:membership.joinedAt}},select:{id:true}}))return {invalid:true as const};
 const rows=await tx.chatMessage.findMany({where:{conversationId,createdAt:{gte:membership.joinedAt}},orderBy:[{createdAt:"desc"},{id:"desc"}],...(p.data?{cursor:{id:p.data},skip:1}:{}),take:51,include:{sender:{select:person},reads:{select:{userId:true,readAt:true}},attachment:{select:{name:true,size:true}}}});
 const ids=rows.flatMap(m=>m.replyToId?[m.replyToId]:[]);
 const quotes=await tx.chatMessage.findMany({where:{id:{in:ids},conversationId,createdAt:{gte:membership.joinedAt}},select:{id:true,body:true,sender:{select:person},erpDocument:true,attachment:{select:{name:true}}}});
 return {rows:rows.slice(0,50).reverse().map(m=>(({erpDocument,...safe})=>({...safe,hasDocument:!!erpDocument,replyToId:quotes.some(q=>q.id===m.replyToId)?m.replyToId:null,quote:quotes.filter(q=>q.id===m.replyToId).map(({erpDocument,...q})=>({...q,hasDocument:!!erpDocument}))[0]||null}))(m)),nextBefore:rows.length>50?rows[49].id:null};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(404).json({error:"Conversation not found"});if("invalid" in result)return res.status(400).json({error:"Invalid cursor"});res.json(result);
}catch(e){next(e);}});
chatRouter.get("/:id/attachments/:messageId",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const file=await prisma.$transaction(async tx=>{
 const member=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}}});if(!member)return null;
 return tx.chatAttachment.findFirst({where:{messageId:String(req.params.messageId),message:{conversationId,createdAt:{gte:member.joinedAt}}}});
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!file)return res.status(404).json({error:"Attachment unavailable"});
 res.set({"Content-Type":"application/octet-stream","X-Content-Type-Options":"nosniff","Content-Disposition":`attachment; filename="${file.name}"`});res.send(Buffer.from(file.content));
}catch(e){next(e);}});

// Shared content register. Read-only and independent of chat-history pagination.
chatRouter.get("/:id/shared",async(req,res,next)=>{try{
 const filter=z.object({
  tab:z.enum(["files","documents"]),
  type:z.string().max(20).default("ALL"),
  q:z.string().trim().max(120).default(""),
  sharedBy:z.enum(["all","me","others"]).default("all"),
  before:z.string().min(1).max(100).optional()
 }).strict().safeParse(req.query);
 if(!filter.success)return res.status(400).json({error:"Invalid shared register filter"});
 const data=filter.data;
 const types:readonly string[]=data.tab==="files"?FILE_TYPES:DOCUMENT_TYPES;
 if(!types.includes(data.type))return res.status(400).json({error:"Invalid content type"});
 const result=await prisma.$transaction(tx=>sharedRegister(tx,String(req.params.id),req.authUser!.id,data),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(404).json({error:"Conversation not found"});
 if("invalid" in result)return res.status(400).json({error:"Invalid cursor"});
 res.json(result);
}catch(e){next(e);}});

// Resolve only allowlisted ERP records; never accept client-provided labels or URLs.
const documentKind=z.enum(["ORDER","RECEIPT","ISSUE","GRN","BOM","QC"]);
const documentNumber=z.object({kind:documentKind,number:z.string().trim().min(1).max(120)}).strict();
const documentInput=z.object({kind:documentKind,id:z.string().min(1).max(100)}).strict();
const documentLookup=z.union([documentInput,documentNumber]);
type DocumentLookup=z.infer<typeof documentLookup>;
async function resolveDocument(tx:Prisma.TransactionClient,userId:string,input:DocumentLookup){
 const user=await tx.user.findFirst({where:{id:userId,active:true,role:{not:"CLIENT"}},select:{role:true}});
 if(!user||!can(user.role,documentPermission(input.kind)))return null;
 const byId="id" in input;
 const n=byId?input.id:input.number;
 const identity={kind:input.kind};
 switch(input.kind){
 case "ORDER": {const r=await tx.productionOrder.findUnique({where:byId?{id:n}:{orderNumber:n},select:{id:true,orderNumber:true,status:true,plannedQuantity:true,finishedItem:{select:{code:true,name:true,inventoryUom:true}}}});return r?{...identity,id:r.id,title:r.orderNumber,detail:`${r.finishedItem.code} · ${r.finishedItem.name}`,status:r.status,quantity:`${r.plannedQuantity} ${r.finishedItem.inventoryUom}`}:null;}
 case "RECEIPT": {const r=await tx.productionReceipt.findUnique({where:byId?{id:n}:{receiptNumber:n},select:{id:true,receiptNumber:true,itemCode:true,itemName:true,quantityBase:true,unit:true}});return r?{...identity,id:r.id,title:r.receiptNumber,detail:`${r.itemCode} · ${r.itemName}`,quantity:`${r.quantityBase} ${r.unit}`}:null;}
 case "ISSUE": {const r=await tx.productionMaterialIssue.findUnique({where:byId?{id:n}:{issueNumber:n},select:{id:true,issueNumber:true,order:{select:{orderNumber:true}}}});return r?{...identity,id:r.id,title:r.issueNumber,detail:r.order.orderNumber}:null;}
 case "GRN": {const r=await tx.goodsReceipt.findUnique({where:byId?{id:n}:{grnNumber:n},select:{id:true,grnNumber:true,status:true}});return r?{...identity,id:r.id,title:r.grnNumber,status:r.status}:null;}
 case "BOM": {
  const match=byId?null:/^(.+)#([1-9][0-9]{0,8})$/.exec(n);
  if(!byId&&!match)return null;
  const r=await tx.bomHeader.findFirst({where:{deletedAt:null,...(byId?{id:n}:{finishedItem:{code:match![1]},revision:Number(match![2])})},select:{id:true,revision:true,status:true,finishedItem:{select:{code:true,name:true}}}});
  return r?{...identity,id:r.id,title:`${r.finishedItem.code} #${r.revision}`,detail:r.finishedItem.name,status:r.status}:null;}
 case "QC": {const r=await tx.productionQcInspection.findFirst({where:byId?{id:n}:{receipt:{receiptNumber:n}},select:{id:true,status:true,overallResult:true,receipt:{select:{receiptNumber:true,itemCode:true,itemName:true}}}});return r?{...identity,id:r.id,title:r.receipt.receiptNumber,detail:`${r.receipt.itemCode} · ${r.receipt.itemName}`,status:r.status,result:r.overallResult}:null;}
 }
}
// Search only document types the current employee may view; never return unrestricted records.
chatRouter.get("/document-search",async(req,res,next)=>{try{
 const p=z.object({kind:documentKind,q:z.string().trim().min(2).max(120)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"Enter at least two characters"});
 const {kind,q}=p.data;
 const rows=await prisma.$transaction(async tx=>{
  const user=await tx.user.findFirst({where:{id:req.authUser!.id,active:true,role:{not:"CLIENT"}},select:{role:true}});
  if(!user||!can(user.role,documentPermission(kind)))return null;
  const match={contains:q,mode:"insensitive" as const};
  switch(kind){
   case "ORDER": return (await tx.productionOrder.findMany({where:{orderNumber:match},orderBy:{orderNumber:"asc"},take:10,select:{id:true,orderNumber:true}})).map(r=>({id:r.id,number:r.orderNumber}));
   case "RECEIPT": return (await tx.productionReceipt.findMany({where:{receiptNumber:match},orderBy:{receiptNumber:"asc"},take:10,select:{id:true,receiptNumber:true}})).map(r=>({id:r.id,number:r.receiptNumber}));
   case "ISSUE": return (await tx.productionMaterialIssue.findMany({where:{issueNumber:match},orderBy:{issueNumber:"asc"},take:10,select:{id:true,issueNumber:true}})).map(r=>({id:r.id,number:r.issueNumber}));
   case "GRN": return (await tx.goodsReceipt.findMany({where:{grnNumber:match},orderBy:{grnNumber:"asc"},take:10,select:{id:true,grnNumber:true}})).map(r=>({id:r.id,number:r.grnNumber}));
   case "BOM": return (await tx.bomHeader.findMany({where:{deletedAt:null,finishedItem:{code:match}},orderBy:[{finishedItem:{code:"asc"}},{revision:"desc"}],take:10,select:{id:true,revision:true,finishedItem:{select:{code:true}}}})).map(r=>({id:r.id,number:`${r.finishedItem.code}#${r.revision}`}));
   case "QC": return (await tx.productionQcInspection.findMany({where:{receipt:{receiptNumber:match}},orderBy:{receipt:{receiptNumber:"asc"}},take:10,select:{id:true,receipt:{select:{receiptNumber:true}}}})).map(r=>({id:r.id,number:r.receipt.receiptNumber}));
  }
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!rows)return res.status(403).json({error:"Document access unavailable"});res.json(rows);
}catch(e){next(e);}});
chatRouter.post("/document-preview",async(req,res,next)=>{try{
 const p=documentLookup.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Invalid document reference"});
 const row=await prisma.$transaction(tx=>resolveDocument(tx,req.authUser!.id,p.data),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!row)return res.status(404).json({error:"Document unavailable"});res.json(row);
}catch(e){next(e);}});
chatRouter.get("/:id/documents/:messageId",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),userId=req.authUser!.id;
 const row=await prisma.$transaction(async tx=>{
 const member=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}}});if(!member)return null;
 const message=await tx.chatMessage.findFirst({where:{id:String(req.params.messageId),conversationId,createdAt:{gte:member.joinedAt}},select:{erpDocument:true}});
 const p=documentInput.safeParse(message?.erpDocument);
 // Number-only references from earlier releases cannot be proven to identify the
 // original row. Never silently bind them to a possibly reused document number.
 if(p.success)return resolveDocument(tx,userId,p.data);
 if(documentNumber.safeParse(message?.erpDocument).success)return {legacy:true as const};
 return null;
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!row)return res.status(404).json({error:"Document unavailable"});res.json(row);
}catch(e){next(e);}});

chatRouter.post("/:id/messages",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),senderId=req.authUser!.id;
 const p=z.object({body:z.string().trim().max(10000),document:documentInput.optional(),attachment:z.object({name:z.string().min(1).max(120).regex(/^[a-zA-Z0-9 _().-]+$/),data:z.string().max(700000).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().optional(),replyToId:z.string().min(1).max(100).optional()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"Invalid message"});
 if(!p.data.body&&!p.data.attachment&&!p.data.document)return res.status(400).json({error:"Enter a message, attach a file or share a document"});
 const file=p.data.attachment;const bytes=file?Buffer.from(file.data,"base64"):null;
 if(file&&(!bytes||!bytes.length||bytes.length>512000||bytes.toString("base64")!==file.data||!(/\.(pdf|png|jpg|jpeg)$/i.test(file.name))||!(/\.pdf$/i.test(file.name)?bytes.subarray(0,5).toString()==="%PDF-":/\.png$/i.test(file.name)?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes[0]===255&&bytes[1]===216&&bytes[2]===255)))return res.status(400).json({error:"Invalid file. PDF, PNG or JPEG, maximum 500 KiB"});
 const row=await prisma.$transaction(async tx=>{
  const members=await tx.chatMember.findMany({where:{conversationId},include:{user:{select:{active:true,role:true}}}});
  if(!members.some(m=>m.userId===senderId))return null;
  if(members.length<2||members.some(m=>!m.user.active||m.user.role==="CLIENT"))return null;
  const membership=members.find(m=>m.userId===senderId)!;
  if(p.data.replyToId&&!await tx.chatMessage.findFirst({where:{id:p.data.replyToId,conversationId,createdAt:{gte:membership.joinedAt}},select:{id:true}}))return null;
  const resolved=p.data.document?await resolveDocument(tx,senderId,p.data.document):null;
  if(p.data.document&&!resolved)return null;
  const message=await tx.chatMessage.create({data:{conversationId,senderId,body:p.data.body,...(resolved?{erpDocument:{kind:resolved.kind,id:resolved.id}}:{}),replyToId:p.data.replyToId,...(file&&bytes?{attachment:{create:{name:file.name,size:bytes.length,content:bytes}}}:{})},include:{sender:{select:person},attachment:{select:{name:true,size:true}}}});
  await tx.chatConversation.update({where:{id:conversationId},data:{updatedAt:new Date()}});return {message, recipients:members.map(m=>m.userId)};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!row)return res.status(404).json({error:"Conversation unavailable"});notify(row.recipients);const {erpDocument,...safe}=row.message;res.status(201).json({...safe,hasDocument:!!erpDocument});
}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return res.status(409).json({error:"Concurrent change; retry"});next(e);}});

chatRouter.post("/:id/membership",async(req,res,next)=>{try{
 const conversationId=String(req.params.id),actorId=req.authUser!.id;
 const p=z.object({action:z.enum(["add","remove","leave","transfer"]),targetId:z.string().min(1).max(100).optional()}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"Invalid membership action"});
 const targetId=p.data.action==="leave"?actorId:p.data.targetId;
 if(!targetId)return res.status(400).json({error:"Select an employee"});
 const result=await prisma.$transaction(async tx=>{
 const group=await tx.chatConversation.findUnique({where:{id:conversationId},include:{members:{include:{user:{select:{active:true,role:true}}}}}});
 const actor=group?.members.find(m=>m.userId===actorId);
 if(!group?.groupName||!actor||!actor.user.active||actor.user.role==="CLIENT")return null;
 if(p.data.action!=="leave"&&group.groupOwnerId!==actorId&&actor.user.role!=="ADMIN")return null;
 const target=group.members.find(m=>m.userId===targetId);
 if(p.data.action==="add"){
 if(target||group.members.length>=50||!await tx.user.findFirst({where:{id:targetId,active:true,role:{not:"CLIENT"}}}))return null;
 await tx.chatMember.create({data:{conversationId,userId:targetId,joinedAt:new Date()}});
 }else if(p.data.action==="transfer"){
 if(!target||!target.user.active||target.user.role==="CLIENT"||targetId===actorId)return null;
 await tx.chatConversation.update({where:{id:conversationId},data:{groupOwnerId:targetId}});
 }else{
 if(!target||group.groupOwnerId===targetId||group.members.length<=2)return null;
 await tx.chatMember.delete({where:{conversationId_userId:{conversationId,userId:targetId}}});
 }
 await tx.chatMembershipAudit.create({data:{conversationId,actorId,targetId,action:p.data.action}});
 return [...group.members.map(m=>m.userId),targetId];
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(409).json({error:"Membership action unavailable; transfer ownership before leaving and retain at least two members"});
 typing.get(conversationId)?.delete(targetId);notify(result);res.json({ok:true});
}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return res.status(409).json({error:"Concurrent change; retry"});next(e);}});
