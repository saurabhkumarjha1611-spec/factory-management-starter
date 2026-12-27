import {Prisma,type ErpDiscussionKind,type ErpDiscussionNotificationKind,type ErpDiscussionNotificationPreference} from '@prisma/client';
import {discussionAccess,type ResolveDiscussionDocument} from './erpDiscussion';
import {visibleDiscussionRows} from './erpDiscussionRegister';

const PAGE=20;
export const notificationFilters=['all','messages','mentions','assignments','workflow','invites'] as const;
type Filter={unread:boolean;kind:typeof notificationFilters[number];before?:string};
type Row={id:string;threadId:string;documentId:string;kind:ErpDiscussionKind;title:string;eventKind:ErpDiscussionNotificationKind;actorName:string;createdAt:Date;readAt:Date|null};
const employeeRole=async(tx:Prisma.TransactionClient,userId:string)=>tx.user.findFirst({where:{id:userId,active:true,role:{not:'CLIENT'}},select:{role:true}});
const alertCondition=Prisma.sql`(v."notificationPreference"='ALL' OR (v."notificationPreference"='IMPORTANT' AND n."kind" NOT IN ('MESSAGE','STARTED')))`;

export async function discussionUnreadCount(tx:Prisma.TransactionClient,userId:string){
 const user=await employeeRole(tx,userId);if(!user)return null;
 const [result]=await tx.$queryRaw<{count:number;notificationCount:number}[]>(Prisma.sql`
 WITH visible AS (${visibleDiscussionRows(userId,user.role)})
 SELECT count(*)::int AS "count",
        CAST(COALESCE(SUM(CASE WHEN ${alertCondition} THEN 1 ELSE 0 END),0) AS integer) AS "notificationCount"
 FROM "ErpDiscussionNotification" n
 JOIN visible v ON v."threadId"=n."discussionId" AND v."title" IS NOT NULL
 WHERE n."recipientId"=${userId} AND n."readAt" IS NULL
 `);
 return result??{count:0,notificationCount:0};
}

export async function discussionNotifications(tx:Prisma.TransactionClient,userId:string,filter:Filter,resolve:ResolveDiscussionDocument){
 const user=await employeeRole(tx,userId);if(!user)return null;
 const anchor=filter.before?await tx.erpDiscussionNotification.findFirst({where:{id:filter.before,recipientId:userId},select:{id:true,discussionId:true,createdAt:true}}):null;
 if(filter.before&&(!anchor||!await discussionAccess(tx,userId,anchor.discussionId,resolve)))return {invalid:true as const};
 const kindFilter=filter.kind==='messages'?Prisma.sql`AND n."kind"='MESSAGE'`:filter.kind==='mentions'?Prisma.sql`AND n."kind"='MENTION'`:filter.kind==='assignments'?Prisma.sql`AND n."kind" IN ('ASSIGNED','UNASSIGNED')`:filter.kind==='workflow'?Prisma.sql`AND n."kind" IN ('STARTED','RESOLVED','REOPENED')`:filter.kind==='invites'?Prisma.sql`AND n."kind"='INVITED'`:Prisma.empty;
 const rows=await tx.$queryRaw<Row[]>(Prisma.sql`
 WITH visible AS (${visibleDiscussionRows(userId,user.role)})
 SELECT n."id",v."threadId",v."documentId",v."kind",v."title",n."kind"::text AS "eventKind",actor."name" AS "actorName",n."createdAt",n."readAt"
 FROM "ErpDiscussionNotification" n
 JOIN visible v ON v."threadId"=n."discussionId" AND v."title" IS NOT NULL
 JOIN "User" actor ON actor."id"=n."actorId"
 WHERE n."recipientId"=${userId}
 ${filter.unread?Prisma.sql`AND n."readAt" IS NULL`:Prisma.empty}
 ${kindFilter}
 ${anchor?Prisma.sql`AND (n."createdAt",n."id")<(${anchor.createdAt},${anchor.id})`:Prisma.empty}
 ORDER BY n."createdAt" DESC,n."id" DESC LIMIT ${PAGE+1}
 `);
 return {rows:rows.slice(0,PAGE),nextBefore:rows.length>PAGE?rows[PAGE-1].id:null};
}

// Single notification deep link: recipient, membership, current role, and exact
// document revalidated in one transaction before setting its read state.
export async function openDiscussionNotification(tx:Prisma.TransactionClient,userId:string,id:string,resolve:ResolveDiscussionDocument){
 const n=await tx.erpDiscussionNotification.findFirst({where:{id,recipientId:userId},select:{discussionId:true}});
 if(!n)return null;
 const access=await discussionAccess(tx,userId,n.discussionId,resolve);
 if(!access)return null;
 await tx.erpDiscussionNotification.updateMany({where:{id,recipientId:userId,discussionId:n.discussionId,readAt:null},data:{readAt:new Date()}});
 return {kind:access.thread.kind,id:access.thread.documentId,threadId:access.thread.id};
}

export async function markDiscussionRead(tx:Prisma.TransactionClient,userId:string,threadId:string,input:{all:true}|{messageIds:string[]},resolve:ResolveDiscussionDocument){
 if(!await discussionAccess(tx,userId,threadId,resolve))return null;
 const result=await tx.erpDiscussionNotification.updateMany({where:{discussionId:threadId,recipientId:userId,readAt:null,...('messageIds' in input?{messageId:{in:input.messageIds}}:{})},data:{readAt:new Date()}});
 return {ok:true as const,count:result.count};
}
export async function changeDiscussionPreference(tx:Prisma.TransactionClient,userId:string,threadId:string,preference:ErpDiscussionNotificationPreference,resolve:ResolveDiscussionDocument){
 if(!await discussionAccess(tx,userId,threadId,resolve))return null;
 const updated=await tx.erpDiscussionMember.updateMany({where:{discussionId:threadId,userId},data:{notificationPreference:preference}});
 return updated.count?{ok:true as const,notificationPreference:preference}:null;
}
