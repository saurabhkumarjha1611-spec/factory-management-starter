import {type Prisma,type ErpDiscussionKind} from '@prisma/client';
import {allowedDiscussionRoles,discussionRecipients,deliverDiscussionActivity,mentionIdsFromStored} from './erpDiscussionDelivery';

export const discussionKinds=['ORDER','RECEIPT','ISSUE','GRN','BOM','QC'] as const;
export type DiscussionTarget={kind:ErpDiscussionKind;id:string};
type DocumentSummary=DiscussionTarget & {title:string;detail?:string;status?:string;quantity?:string;result?:string|null};
export type ResolveDiscussionDocument=(tx:Prisma.TransactionClient,userId:string,target:DiscussionTarget)=>Promise<DocumentSummary|null>;
const threadSelect={id:true,kind:true,documentId:true,createdById:true,createdAt:true,workflowStatus:true,workflowVersion:true,assigneeId:true,assignee:{select:{id:true,name:true}},resolvedAt:true,resolvedById:true,resolvedBy:{select:{id:true,name:true}},resolutionNote:true} as const;
const memberUser={id:true,name:true,role:true,active:true} as const;
const messageSelect={id:true,body:true,mentions:true,createdAt:true,sender:{select:{id:true,name:true}}} as const;
const PAGE=30, MEMBER_LIMIT=50, INVITE_PAGE=20;
const allowedRoles=allowedDiscussionRoles;

// All functions run inside the caller's serializable transaction. Access requires
// BOTH current membership and fresh ERP module authorization/record resolution.
export async function discussionAccess(tx:Prisma.TransactionClient,userId:string,threadId:string,resolve:ResolveDiscussionDocument){
 const thread=await tx.erpDocumentDiscussion.findFirst({where:{id:threadId,members:{some:{userId}}},select:threadSelect});
 if(!thread)return null;
 const document=await resolve(tx,userId,{kind:thread.kind,id:thread.documentId});
 if(!document)return null;
 return {thread,document,isOwner:thread.createdById===userId};
}

// Opening an ERP record does not create a thread. Creation must be explicit.
// Nonparticipants with ERP access receive only the generic restricted state.
export async function openDiscussion(tx:Prisma.TransactionClient,userId:string,target:DiscussionTarget,resolve:ResolveDiscussionDocument,create=false){
 const document=await resolve(tx,userId,target);
 if(!document)return null;
 const existing=await tx.erpDocumentDiscussion.findUnique({where:{kind_documentId:{kind:target.kind,documentId:target.id}},select:{...threadSelect,members:{where:{userId},select:{userId:true}}}});
 if(existing){
  if(!existing.members.length)return {state:'restricted' as const,document};
  const {members,...thread}=existing;
  return {state:'ready' as const,document,thread,isOwner:thread.createdById===userId};
 }
 if(!create)return {state:'empty' as const,document};
 const thread=await tx.erpDocumentDiscussion.create({data:{kind:target.kind,documentId:target.id,createdById:userId,members:{create:{userId}}},select:threadSelect});
 await tx.erpDiscussionWorkflowEvent.create({data:{discussionId:thread.id,actorId:userId,action:'CREATE',previousStatus:'OPEN',nextStatus:'OPEN'}});
 return {state:'ready' as const,document,thread,isOwner:true};
}

export async function discussionPage(tx:Prisma.TransactionClient,userId:string,threadId:string,before:string|undefined,resolve:ResolveDiscussionDocument){
 const access=await discussionAccess(tx,userId,threadId,resolve);
 if(!access)return null;
 const anchor=before?await tx.erpDiscussionMessage.findFirst({where:{id:before,discussionId:threadId},select:{id:true,createdAt:true}}):null;
 if(before&&!anchor)return {invalid:true as const};
 const rows=await tx.erpDiscussionMessage.findMany({where:{discussionId:threadId,...(anchor?{OR:[{createdAt:{lt:anchor.createdAt}},{createdAt:anchor.createdAt,id:{lt:anchor.id}}]}:{})},orderBy:[{createdAt:'desc'},{id:'desc'}],take:PAGE+1,select:messageSelect});
 const members=await tx.erpDiscussionMember.findMany({where:{discussionId:threadId},select:{joinedAt:true,notificationPreference:true,user:{select:memberUser}},orderBy:[{joinedAt:'asc'},{userId:'asc'}],take:MEMBER_LIMIT});
 const unreadCount=await tx.erpDiscussionNotification.count({where:{discussionId:threadId,recipientId:userId,readAt:null}});
 return {...access,unreadCount,notificationPreference:members.find(m=>m.user.id===userId)?.notificationPreference??'ALL',rows:rows.slice(0,PAGE).reverse(),nextBefore:rows.length>PAGE?rows[PAGE-1].id:null,
  members:members.map(m=>({id:m.user.id,name:m.user.name,role:m.user.role,joinedAt:m.joinedAt,available:m.user.active&&allowedRoles(access.thread.kind).includes(m.user.role),owner:m.user.id===access.thread.createdById}))};
}

export async function sendDiscussionMessage(tx:Prisma.TransactionClient,userId:string,threadId:string,input:{body:string;requestId:string;mentionIds?:string[]},resolve:ResolveDiscussionDocument){
 const access=await discussionAccess(tx,userId,threadId,resolve);
 if(!access)return null;
 const key={discussionId:threadId,senderId:userId,requestId:input.requestId};
 const mentionIds=Array.from(new Set(input.mentionIds??[])).sort();
 if(mentionIds.length>10||mentionIds.includes(userId))return {invalid:'Select up to ten other eligible participants to mention.'};
 // Explicit client retry token avoids duplicated text when a successful response is lost.
 const existing=await tx.erpDiscussionMessage.findUnique({where:{discussionId_senderId_requestId:key},select:messageSelect});
 if(existing)return existing.body===input.body&&JSON.stringify(mentionIdsFromStored(existing.mentions))===JSON.stringify(mentionIds)?{message:existing,reused:true,recipients:[]}:{conflict:true as const};
 if(access.thread.workflowStatus==='RESOLVED')return {closed:true as const};
 const people=await discussionRecipients(tx,threadId,access.thread.kind,userId);
 const mentions=mentionIds.map(id=>people.find(p=>p.id===id));
 if(mentions.some(m=>!m))return {invalid:'One or more mentioned employees no longer have discussion access. Remove the mention and retry.'};
 const message=await tx.erpDiscussionMessage.create({data:{...key,body:input.body,...(mentionIds.length?{mentions:mentions.map(m=>({id:m!.id,name:m!.name}))}:{})},select:messageSelect});
 const recipients=await deliverDiscussionActivity(tx,{threadId,actorId:userId,source:{messageId:message.id},recipients:people.map(p=>({id:p.id,kind:mentionIds.includes(p.id)?'MENTION':'MESSAGE'}))});
 await tx.erpDocumentDiscussion.update({where:{id:threadId},data:{updatedAt:new Date()}});
 return {message,reused:false,recipients};
}

export async function eligibleDiscussionMembers(tx:Prisma.TransactionClient,userId:string,threadId:string,q:string,page:number,resolve:ResolveDiscussionDocument){
 const access=await discussionAccess(tx,userId,threadId,resolve);
 if(!access||!access.isOwner)return null;
 const rows=await tx.user.findMany({where:{id:{not:userId},active:true,role:{in:allowedRoles(access.thread.kind)},erpDiscussionMemberships:{none:{discussionId:threadId}},name:{contains:q,mode:'insensitive'}},select:{id:true,name:true,role:true},orderBy:[{name:'asc'},{id:'asc'}],skip:page*INVITE_PAGE,take:INVITE_PAGE+1});
 return {rows:rows.slice(0,INVITE_PAGE),hasMore:rows.length>INVITE_PAGE};
}

export async function changeDiscussionMember(tx:Prisma.TransactionClient,userId:string,threadId:string,targetId:string,action:'add'|'remove',resolve:ResolveDiscussionDocument){
 const access=await discussionAccess(tx,userId,threadId,resolve);
 if(!access||!access.isOwner)return null;
 if(targetId===access.thread.createdById)return {invalid:'The discussion owner cannot be removed or added again.'};
 if(action==='remove'){
  const target=await tx.erpDiscussionMember.findUnique({where:{discussionId_userId:{discussionId:threadId,userId:targetId}},select:{user:{select:{id:true,name:true}}}});
  if(!target)return {ok:true as const,recipients:[]};
  await tx.erpDiscussionMember.deleteMany({where:{discussionId:threadId,userId:targetId}});
  // Delivery/read state is private, not audit. Never resurrect old unread items
  // on re-invitation; membership events and authored messages are retained.
  await tx.erpDiscussionNotification.deleteMany({where:{discussionId:threadId,recipientId:targetId}});
  if(access.thread.assigneeId===targetId){
   await tx.erpDocumentDiscussion.update({where:{id:threadId},data:{assigneeId:null,workflowVersion:{increment:1}}});
   await tx.erpDiscussionWorkflowEvent.create({data:{discussionId:threadId,actorId:userId,action:'ASSIGNEE_REMOVED',previousStatus:access.thread.workflowStatus,nextStatus:access.thread.workflowStatus,previousAssigneeId:targetId,previousAssigneeName:access.thread.assignee?.name??null}});
  }
  await tx.erpDiscussionWorkflowEvent.create({data:{discussionId:threadId,actorId:userId,action:'MEMBER_REMOVED',previousStatus:access.thread.workflowStatus,nextStatus:access.thread.workflowStatus,targetId,targetName:target.user.name}});
 }else{
  if(!await resolve(tx,targetId,{kind:access.thread.kind,id:access.thread.documentId}))return {invalid:'Employee or document access unavailable.'};
  const existing=await tx.erpDiscussionMember.findUnique({where:{discussionId_userId:{discussionId:threadId,userId:targetId}},select:{userId:true}});
  if(existing)return {ok:true as const,recipients:[]};
  if(await tx.erpDiscussionMember.count({where:{discussionId:threadId}})>=MEMBER_LIMIT)return {invalid:'Discussion participant limit reached (50).'};
  const member=await tx.erpDiscussionMember.create({data:{discussionId:threadId,userId:targetId},select:{user:{select:{id:true,name:true}}}});
  const event=await tx.erpDiscussionWorkflowEvent.create({data:{discussionId:threadId,actorId:userId,action:'MEMBER_ADDED',previousStatus:access.thread.workflowStatus,nextStatus:access.thread.workflowStatus,targetId,targetName:member.user.name},select:{id:true}});
  await deliverDiscussionActivity(tx,{threadId,actorId:userId,source:{workflowEventId:event.id},recipients:[{id:targetId,kind:'INVITED'}]});
 }
 await tx.erpDocumentDiscussion.update({where:{id:threadId},data:{updatedAt:new Date()}});
 const people=await discussionRecipients(tx,threadId,access.thread.kind,userId);
 return {ok:true as const,recipients:[...people.map(p=>p.id),targetId]};

}
