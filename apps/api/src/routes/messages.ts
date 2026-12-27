import {Router} from "express";
import {Prisma} from "@prisma/client";
import {z} from "zod";
import {prisma} from "../db";
export const messagesRouter=Router();
const person={id:true,name:true,role:true} as const;
const sendSchema=z.object({subject:z.string().trim().min(1).max(200),body:z.string().trim().min(1).max(10000),priority:z.enum(["NORMAL","IMPORTANT","URGENT"]).default("NORMAL"),recipientIds:z.array(z.string().min(1).max(100)).min(1).max(100),parentId:z.string().min(1).max(100).optional()}).strict();
const paging=z.coerce.number().int().min(0).max(10000).default(0);
messagesRouter.use((req,res,next)=>{if(!req.authUser||req.authUser.role==="CLIENT"){res.status(403).json({error:"Internal employee access required"});return;}next();});
messagesRouter.get("/users",async(req,res,next)=>{try{
 const q=z.string().trim().max(100).default("").safeParse(req.query.q);if(!q.success)return res.status(400).json({error:"Invalid search"});
 res.json(await prisma.user.findMany({where:{active:true,role:{not:"CLIENT"},id:{not:req.authUser!.id},name:{contains:q.data,mode:"insensitive"}},select:person,orderBy:[{name:"asc"},{id:"asc"}],take:50}));
}catch(e){next(e);}});
messagesRouter.get("/unread-count",async(req,res,next)=>{try{res.json({count:await prisma.internalMessageRecipient.count({where:{userId:req.authUser!.id,readAt:null,archivedAt:null}})});}catch(e){next(e);}});
messagesRouter.post("/",async(req,res,next)=>{try{
 const p=sendSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Invalid message, subject or recipients"});
 const {subject,body,priority,parentId}=p.data;const senderId=req.authUser!.id;const ids=[...new Set(p.data.recipientIds)];
 if(ids.includes(senderId))return res.status(400).json({error:"Cannot send to yourself"});
 const result=await prisma.$transaction(async tx=>{
  const users=await tx.user.findMany({where:{id:{in:ids},active:true,role:{not:"CLIENT"}},select:{id:true}});
  if(users.length!==ids.length)return null;
  if(parentId){const parent=await tx.internalMessage.findFirst({where:{id:parentId,OR:[{senderId},{recipients:{some:{userId:senderId}}}]},include:{recipients:{select:{userId:true}}}});if(!parent||ids.some(id=>id!==parent.senderId&&!parent.recipients.some(r=>r.userId===id)))return null;}
  return tx.internalMessage.create({data:{senderId,subject,body,priority,parentId,recipients:{create:ids.map(userId=>({userId}))}},select:{id:true,createdAt:true}});
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 if(!result)return res.status(400).json({error:"Recipients or reply reference unavailable"});res.status(201).json(result);
}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")return res.status(409).json({error:"Concurrent change; retry sending"});next(e);}});
messagesRouter.get("/",async(req,res,next)=>{try{
 const p=z.object({page:paging,box:z.enum(["inbox","sent","archive"]).default("inbox"),q:z.string().trim().max(100).default("")}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"Invalid filters"});
 const {page,box,q}=p.data;const userId=req.authUser!.id;
 const where:Prisma.InternalMessageWhereInput={...(box==="sent"?{senderId:userId}:{recipients:{some:{userId,archivedAt:box==="archive"?{not:null}:null}}}),...(q?{OR:[{subject:{contains:q,mode:"insensitive"}},{sender:{name:{contains:q,mode:"insensitive"}}}]}:{})};
 const [rows,total]=await prisma.$transaction([prisma.internalMessage.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:page*10,take:10,select:{id:true,subject:true,priority:true,createdAt:true,sender: {select:person},recipients:{where:box==="sent"?{}:{userId},select:{user:{select:person},readAt:true,archivedAt:true}}}}),prisma.internalMessage.count({where})]);res.json({rows,total,page});
}catch(e){next(e);}});
messagesRouter.get("/:id",async(req,res,next)=>{try{
 const id=String(req.params.id),userId=req.authUser!.id;const row=await prisma.internalMessage.findFirst({where:{id,OR:[{senderId:userId},{recipients:{some:{userId}}}]},include:{sender:{select:person},recipients:{select:{user:{select:person},readAt:true,archivedAt:true}}}});
 if(!row)return res.status(404).json({error:"Message not found"});res.json({...row,recipients:row.senderId===userId?row.recipients:row.recipients.filter(r=>r.user.id===userId)});
}catch(e){next(e);}});
messagesRouter.post("/:id/read",async(req,res,next)=>{try{
 const messageId=String(req.params.id),userId=req.authUser!.id;const row=await prisma.internalMessageRecipient.findUnique({where:{messageId_userId:{messageId,userId}}});if(!row)return res.status(404).json({error:"Message not found"});
 await prisma.internalMessageRecipient.updateMany({where:{messageId,userId,readAt:null},data:{readAt:new Date()}});res.json({ok:true});
}catch(e){next(e);}});
messagesRouter.post("/:id/archive",async(req,res,next)=>{try{
 const p=z.object({archived:z.boolean()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"Invalid archive request"});
 const result=await prisma.internalMessageRecipient.updateMany({where:{messageId:String(req.params.id),userId:req.authUser!.id},data:{archivedAt:p.data.archived?new Date():null}});if(!result.count)return res.status(404).json({error:"Message not found"});res.json({ok:true});
}catch(e){next(e);}});
