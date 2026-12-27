import {UserRole,type Prisma,type ErpDiscussionKind,type ErpDiscussionNotificationKind} from '@prisma/client';
import {can} from '../security/permissions';
import {documentPermission} from './chatShared';

export const notificationPreferences=['ALL','IMPORTANT','NONE'] as const;
export const allowedDiscussionRoles=(kind:ErpDiscussionKind)=>Object.values(UserRole).filter(role=>role!=='CLIENT'&&can(role,documentPermission(kind)));

// Caller has checked the record and the acting user's access in this same
// serializable transaction. All recipient roles must independently allow this
// document kind; the resolver's document existence check is shared.
export async function discussionRecipients(tx:Prisma.TransactionClient,threadId:string,kind:ErpDiscussionKind,actorId:string){
 const rows=await tx.erpDiscussionMember.findMany({
  where:{discussionId:threadId,userId:{not:actorId},user:{active:true,role:{in:allowedDiscussionRoles(kind)}}},
  select:{user:{select:{id:true,name:true}}},take:50
 });
 return rows.map(r=>r.user);
}

type Recipient={id:string;kind:ErpDiscussionNotificationKind};
export async function deliverDiscussionActivity(tx:Prisma.TransactionClient,input:{threadId:string;actorId:string;source:{messageId:string}|{workflowEventId:string};recipients:Recipient[]}){
 const recipients=Array.from(new Map(input.recipients.filter(r=>r.id!==input.actorId).map(r=>[r.id,r])).values());
 if(!recipients.length)return [];
 const sourceKey='messageId' in input.source?'message:'+input.source.messageId:'event:'+input.source.workflowEventId;
 await tx.erpDiscussionNotification.createMany({data:recipients.map(r=>({discussionId:input.threadId,recipientId:r.id,actorId:input.actorId,kind:r.kind,sourceKey,...input.source})),skipDuplicates:true});
 return recipients.map(r=>r.id);
}
export function mentionIdsFromStored(value:unknown):string[]{
 if(!Array.isArray(value))return [];
 return value.filter(x=>x&&typeof x==='object'&&typeof x.id==='string').map(x=>x.id as string).sort();
}
