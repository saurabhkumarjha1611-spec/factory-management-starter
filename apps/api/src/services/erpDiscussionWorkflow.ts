import type {Prisma,ErpDiscussionWorkflowStatus,ErpDiscussionWorkflowAction,ErpDiscussionNotificationKind} from '@prisma/client';
import {discussionRecipients,deliverDiscussionActivity} from './erpDiscussionDelivery';
import {discussionAccess,type ResolveDiscussionDocument} from './erpDiscussion';

export const workflowStatuses=['OPEN','IN_PROGRESS','RESOLVED'] as const;
export type WorkflowCommand={expectedVersion:number}&(
 {action:'assign';assigneeId:string}|{action:'unassign'|'start'}|{action:'resolve'|'reopen';note:string}
);
const eventSelect={id:true,action:true,previousStatus:true,nextStatus:true,previousAssigneeName:true,nextAssigneeName:true,targetName:true,note:true,createdAt:true,actor:{select:{id:true,name:true}}} as const;
const EVENT_PAGE=20;

// Called within the same serializable transaction as fresh membership and ERP access.
// Version checks prevent stale UI commands from silently overwriting newer changes.
export async function changeDiscussionWorkflow(tx:Prisma.TransactionClient,userId:string,threadId:string,input:WorkflowCommand,resolve:ResolveDiscussionDocument){
 const access=await discussionAccess(tx,userId,threadId,resolve);
 if(!access)return null;
 const {thread,isOwner}=access;
 const assignment=input.action==='assign'||input.action==='unassign';
 if(assignment?!isOwner:!isOwner&&thread.assigneeId!==userId)return {forbidden:true as const};
 if(thread.workflowVersion!==input.expectedVersion)return {stale:true as const};
 if(input.action==='reopen'?thread.workflowStatus!=='RESOLVED':thread.workflowStatus==='RESOLVED')return {invalid:input.action==='reopen'?'Only resolved discussions can be reopened.':'Reopen this discussion before making that change.'};
 let status:ErpDiscussionWorkflowStatus=thread.workflowStatus;
 let assigneeId=thread.assigneeId,assigneeName=thread.assignee?.name??null;
 let action:ErpDiscussionWorkflowAction;
 let note:string|null=null;
 const data:Prisma.ErpDocumentDiscussionUncheckedUpdateManyInput={workflowVersion:{increment:1},updatedAt:new Date()};
 switch(input.action){
  case 'assign':{
   const member=await tx.erpDiscussionMember.findUnique({where:{discussionId_userId:{discussionId:threadId,userId:input.assigneeId}},select:{user:{select:{id:true,name:true}}}});
   if(!member||!await resolve(tx,input.assigneeId,{kind:thread.kind,id:thread.documentId}))return {invalid:'Assign only a current participant with document access.'};
   if(assigneeId===input.assigneeId)return {ok:true as const,version:thread.workflowVersion,recipients:[]};
   action='ASSIGN';assigneeId=member.user.id;assigneeName=member.user.name;data.assigneeId=assigneeId;break;
  }
  case 'unassign':
   if(!assigneeId)return {ok:true as const,version:thread.workflowVersion,recipients:[]};
   action='UNASSIGN';assigneeId=null;assigneeName=null;data.assigneeId=null;break;
  case 'start':
   if(thread.workflowStatus!=='OPEN')return {invalid:'Only open discussions can be started.'};
   action='START';status='IN_PROGRESS';break;
  case 'resolve':
   note=input.note.trim();if(!note||note.length>2000)return {invalid:'Resolution remarks are required (1–2000 characters).'};
   action='RESOLVE';status='RESOLVED';data.resolvedAt=new Date();data.resolvedById=userId;data.resolutionNote=note;break;
  case 'reopen':
   note=input.note.trim();if(!note||note.length>2000)return {invalid:'Reopening reason is required (1–2000 characters).'};
   action='REOPEN';status='OPEN';data.resolvedAt=null;data.resolvedById=null;data.resolutionNote=null;break;
 }
 data.workflowStatus=status;
 const result=await tx.erpDocumentDiscussion.updateMany({where:{id:threadId,workflowVersion:input.expectedVersion},data});
 if(result.count!==1)return {stale:true as const};
 const event=await tx.erpDiscussionWorkflowEvent.create({data:{discussionId:threadId,actorId:userId,action,previousStatus:thread.workflowStatus,nextStatus:status,previousAssigneeId:thread.assigneeId,nextAssigneeId:assigneeId,previousAssigneeName:thread.assignee?.name??null,nextAssigneeName:assigneeName,note},select:{id:true}});
 const people=await discussionRecipients(tx,threadId,thread.kind,userId);
 const recipients=people.flatMap<{id:string;kind:ErpDiscussionNotificationKind}>(p=>{
  if(assignment){
   if(p.id===assigneeId)return [{id:p.id,kind:'ASSIGNED' as const}];
   if(p.id===thread.assigneeId)return [{id:p.id,kind:'UNASSIGNED' as const}];
   return [];
  }
  return [{id:p.id,kind:action==='START'?'STARTED' as const:action==='RESOLVE'?'RESOLVED' as const:'REOPENED' as const}];
 });
 await deliverDiscussionActivity(tx,{threadId,actorId:userId,source:{workflowEventId:event.id},recipients});
 return {ok:true as const,version:thread.workflowVersion+1,recipients:people.map(p=>p.id)};
}

export async function discussionWorkflowHistory(tx:Prisma.TransactionClient,userId:string,threadId:string,before:string|undefined,resolve:ResolveDiscussionDocument){
 if(!await discussionAccess(tx,userId,threadId,resolve))return null;
 const anchor=before?await tx.erpDiscussionWorkflowEvent.findFirst({where:{id:before,discussionId:threadId},select:{id:true,createdAt:true}}):null;
 if(before&&!anchor)return {invalid:true as const};
 const rows=await tx.erpDiscussionWorkflowEvent.findMany({where:{discussionId:threadId,...(anchor?{OR:[{createdAt:{lt:anchor.createdAt}},{createdAt:anchor.createdAt,id:{lt:anchor.id}}]}:{})},orderBy:[{createdAt:'desc'},{id:'desc'}],take:EVENT_PAGE+1,select:eventSelect});
 return {rows:rows.slice(0,EVENT_PAGE),nextBefore:rows.length>EVENT_PAGE?rows[EVENT_PAGE-1].id:null};
}
