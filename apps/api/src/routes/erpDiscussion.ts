import {Router,type NextFunction,type Response} from 'express';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {prisma} from '../db';
import {changeDiscussionWorkflow,discussionWorkflowHistory,workflowStatuses} from '../services/erpDiscussionWorkflow';
import {notificationPreferences} from '../services/erpDiscussionDelivery';
import {discussionUnreadCount,discussionNotifications,openDiscussionNotification,markDiscussionRead,changeDiscussionPreference,notificationFilters} from '../services/erpDiscussionNotifications';
import {discussionRegister} from '../services/erpDiscussionRegister';
import {discussionKinds,openDiscussion,discussionPage,sendDiscussionMessage,eligibleDiscussionMembers,changeDiscussionMember,type ResolveDiscussionDocument} from '../services/erpDiscussion';

const txOptions={isolationLevel:Prisma.TransactionIsolationLevel.Serializable} as const;
const identity=z.string().min(1).max(100);
const version=z.number().int().min(0).max(2147483646);
const note=z.string().trim().min(1).max(2000);
const workflowInput=z.discriminatedUnion('action',[
 z.object({action:z.literal('assign'),expectedVersion:version,assigneeId:identity}).strict(),
 z.object({action:z.literal('unassign'),expectedVersion:version}).strict(),
 z.object({action:z.literal('start'),expectedVersion:version}).strict(),
 z.object({action:z.literal('resolve'),expectedVersion:version,note}).strict(),
 z.object({action:z.literal('reopen'),expectedVersion:version,note}).strict()
]);
const documentInput=z.object({kind:z.enum(discussionKinds),id:identity}).strict();
function fail(e:unknown,res:Response,next:NextFunction){
 if(e instanceof Prisma.PrismaClientKnownRequestError){
  if(['P2002','P2034'].includes(e.code))return res.status(409).json({error:'Concurrent discussion change. Refresh and retry.'});
  if(['P2021','P2022'].includes(e.code))return res.status(503).json({error:'Document discussion database migration is not applied. Contact your administrator.'});
 }
 return next(e);
}

// Mounted under authenticated internal chat middleware, before generic chat paths.
export function createErpDiscussionRouter(resolve:ResolveDiscussionDocument,notify:(ids:string[])=>void=()=>{}){
 const router=Router();
 // Run only after commit; SSE carries generic invalidation, never document data.
 const changed=(actor:string,recipients:string[]=[])=>{try{notify([...new Set([actor,...recipients])]);}catch{/* Committed writes remain successful; polling recovers notification delivery. */}};
 router.get('/notifications/unread-count',async(req,res,next)=>{try{
  const result=await prisma.$transaction(tx=>discussionUnreadCount(tx,req.authUser!.id),txOptions);
  if(!result)return res.status(403).json({error:'Internal employee access required'});
  res.json(result);
 }catch(e){fail(e,res,next);}});
 router.get('/notifications',async(req,res,next)=>{try{
  const p=z.object({unread:z.enum(['true','false']).default('false').transform(v=>v==='true'),kind:z.enum(notificationFilters).default('all'),before:identity.optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:'Invalid notification filters'});
  const result=await prisma.$transaction(tx=>discussionNotifications(tx,req.authUser!.id,p.data,resolve),txOptions);
  if(!result)return res.status(403).json({error:'Internal employee access required'});
  if('invalid' in result)return res.status(400).json({error:'Notification page no longer available. Refresh.'});
  res.json(result);
 }catch(e){fail(e,res,next);}});
 for(const [path,open] of [['/notifications/:id/open',true],['/notifications/:id/read',false]] as const){
  router.post(path,async(req,res,next)=>{try{
   const id=identity.safeParse(req.params.id),body=z.object({}).strict().safeParse(req.body??{});
   if(!id.success||!body.success)return res.status(400).json({error:'Invalid notification request'});
   const target=await prisma.$transaction(tx=>openDiscussionNotification(tx,req.authUser!.id,id.data,resolve),txOptions);
   if(!target)return res.status(404).json({error:'Notification unavailable'});
   changed(req.authUser!.id);res.json(open?target:{ok:true});
  }catch(e){fail(e,res,next);}});
 }
 router.get('/register',async(req,res,next)=>{try{
  const p=z.object({kind:z.enum(['ALL',...discussionKinds] as const).default('ALL'),q:z.string().trim().max(120).default(''),participation:z.enum(['all','owned','invited','assigned','unread']).default('all'),workflowStatus:z.enum(['ALL',...workflowStatuses] as const).default('ALL'),before:z.string().min(1).max(320).optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:'Invalid discussion register filters'});
  const result=await prisma.$transaction(tx=>discussionRegister(tx,req.authUser!.id,p.data,resolve),txOptions);
  if(!result)return res.status(403).json({error:'Internal employee access required'});
  if('invalid' in result)return res.status(400).json({error:'Discussion page no longer available. Refresh the register.'});
  res.json(result);
 }catch(e){fail(e,res,next);}});
 for(const [path,create] of [['/open',false],['/create',true]] as const){
  router.post(path,async(req,res,next)=>{try{
   const p=documentInput.safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid document reference'});
   const result=await prisma.$transaction(tx=>openDiscussion(tx,req.authUser!.id,p.data,resolve,create),txOptions);
   if(!result)return res.status(404).json({error:'Document unavailable'});
   res.json(result);
  }catch(e){fail(e,res,next);}});
 }
 router.get('/:id/messages',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=z.object({before:identity.optional()}).strict().safeParse(req.query);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid discussion or cursor'});
  const result=await prisma.$transaction(tx=>discussionPage(tx,req.authUser!.id,id.data,p.data.before,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  if('invalid' in result)return res.status(400).json({error:'Invalid discussion cursor'});
  res.json(result);
 }catch(e){fail(e,res,next);}});
 router.post('/:id/messages',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=z.object({body:z.string().trim().min(1).max(10000),requestId:z.string().uuid(),mentionIds:z.array(identity).max(10).optional()}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid discussion message'});
  const result=await prisma.$transaction(tx=>sendDiscussionMessage(tx,req.authUser!.id,id.data,p.data,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  if('conflict' in result)return res.status(409).json({error:'Message retry token was already used for different text or mentions'});
  if('closed' in result)return res.status(409).json({error:'Discussion is resolved. Reopen it before sending new messages.'});
  if('invalid' in result)return res.status(400).json({error:result.invalid});
  if(!result.reused)changed(req.authUser!.id,result.recipients);
  res.status(result.reused?200:201).json(result.message);
 }catch(e){fail(e,res,next);}});
 router.post('/:id/workflow',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=workflowInput.safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid workflow action or remarks'});
  const result=await prisma.$transaction(tx=>changeDiscussionWorkflow(tx,req.authUser!.id,id.data,p.data,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  if('forbidden' in result)return res.status(403).json({error:'You are not permitted to change this discussion workflow.'});
  if('stale' in result)return res.status(409).json({error:'Discussion workflow changed. Refresh and retry.'});
  if('invalid' in result)return res.status(400).json({error:result.invalid});
  changed(req.authUser!.id,result.recipients);res.json({ok:true,version:result.version});
 }catch(e){fail(e,res,next);}});
 router.get('/:id/workflow',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=z.object({before:identity.optional()}).strict().safeParse(req.query);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid discussion or cursor'});
  const result=await prisma.$transaction(tx=>discussionWorkflowHistory(tx,req.authUser!.id,id.data,p.data.before,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  if('invalid' in result)return res.status(400).json({error:'Invalid workflow history cursor'});
  res.json(result);
 }catch(e){fail(e,res,next);}});
 router.post('/:id/read',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=z.union([z.object({all:z.literal(true)}).strict(),z.object({messageIds:z.array(identity).min(1).max(30)}).strict()]).safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid discussion read request'});
  const result=await prisma.$transaction(tx=>markDiscussionRead(tx,req.authUser!.id,id.data,p.data,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  if(result.count)changed(req.authUser!.id);res.json(result);
 }catch(e){fail(e,res,next);}});
 router.patch('/:id/preferences',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=z.object({notificationPreference:z.enum(notificationPreferences)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid notification preference'});
  const result=await prisma.$transaction(tx=>changeDiscussionPreference(tx,req.authUser!.id,id.data,p.data.notificationPreference,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  changed(req.authUser!.id);res.json(result);
 }catch(e){fail(e,res,next);}});
 router.get('/:id/eligible',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=z.object({q:z.string().trim().max(100).default(''),page:z.coerce.number().int().min(0).max(10000).default(0)}).strict().safeParse(req.query);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid invite search'});
  const result=await prisma.$transaction(tx=>eligibleDiscussionMembers(tx,req.authUser!.id,id.data,p.data.q,p.data.page,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  res.json(result);
 }catch(e){fail(e,res,next);}});
 router.post('/:id/members',async(req,res,next)=>{try{
  const id=identity.safeParse(req.params.id),p=z.object({userId:identity,action:z.enum(['add','remove'])}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:'Invalid participant change'});
  const result=await prisma.$transaction(tx=>changeDiscussionMember(tx,req.authUser!.id,id.data,p.data.userId,p.data.action,resolve),txOptions);
  if(!result)return res.status(404).json({error:'Discussion unavailable'});
  if('invalid' in result)return res.status(400).json({error:result.invalid});
  changed(req.authUser!.id,result.recipients);res.json({ok:true});
 }catch(e){fail(e,res,next);}});
 return router;
}
