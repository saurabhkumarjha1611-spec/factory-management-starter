import {Prisma,type ErpDiscussionKind,type ErpDiscussionWorkflowStatus,type UserRole} from '@prisma/client';
import {can} from '../security/permissions';
import {documentPermission} from './chatShared';
import {discussionAccess,type ResolveDiscussionDocument} from './erpDiscussion';

export type DiscussionRegisterFilter={kind:'ALL'|ErpDiscussionKind;q:string;participation:'all'|'owned'|'invited'|'assigned'|'unread';workflowStatus?:'ALL'|ErpDiscussionWorkflowStatus;before?:string};
type RegisterRow={
 threadId:string;kind:ErpDiscussionKind;documentId:string;title:string;
 detail:string|null;status:string|null;ownerName:string;isOwner:boolean;
 workflowStatus:ErpDiscussionWorkflowStatus;assigneeName:string|null;isAssignedToMe:boolean;unreadCount:number;createdAt:Date;updatedAt:Date;memberCount:number;lastMessageAt:Date|null;lastSenderName:string|null
};
type Cursor={id:string;at:Date};
const PAGE_SIZE=20;

// Keep the exact timestamp from the previous result, rather than using the
// anchor's possibly changed updatedAt. Cursor is an ordering boundary only;
// membership/access are still checked server-side.
export function encodeRegisterCursor(row:{threadId:string;updatedAt:Date}){
 return Buffer.from(JSON.stringify({id:row.threadId,at:row.updatedAt.toISOString()}),'utf8').toString('base64url');
}
export function decodeRegisterCursor(value:string):Cursor|null{
 try{
  if(value.length>320||!/^[A-Za-z0-9_-]+$/.test(value))return null;
  const b=Buffer.from(value,'base64url');
  if(b.toString('base64url')!==value)return null;
  const p=JSON.parse(b.toString('utf8'));
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==2||typeof p.id!=='string'||p.id.length<1||p.id.length>100||typeof p.at!=='string')return null;
  const at=new Date(p.at);
  if(!Number.isFinite(at.getTime())||at.toISOString()!==p.at)return null;
  return {id:p.id,at};
 }catch{return null;}
}

// Shared exact document visibility for register, notification feed and badge.
// The same current role/module checks and immutable joins prevent metadata leaks.
export function visibleDiscussionRows(userId:string,role:UserRole,restrictions:Prisma.Sql=Prisma.empty){
 const production=can(role,documentPermission('ORDER'));
 const inventory=can(role,documentPermission('GRN'));
 const quality=can(role,documentPermission('QC'));
 return Prisma.sql`
   SELECT d."id" AS "threadId",d."kind"::text AS "kind",d."documentId",
          d."createdAt",d."updatedAt",m."notificationPreference"::text AS "notificationPreference",owner."name" AS "ownerName",
          (d."createdById"=${userId}) AS "isOwner",
          d."workflowStatus"::text AS "workflowStatus",assignee."name" AS "assigneeName",
          COALESCE(d."assigneeId"=${userId},false) AS "isAssignedToMe",
          COALESCE(o."orderNumber",r."receiptNumber",i."issueNumber",g."grnNumber",
              CASE WHEN b."id" IS NOT NULL THEN bi."code" || ' #' || b."revision"::text END,
              qr."receiptNumber") AS "title",
          CASE WHEN o."id" IS NOT NULL THEN oi."code" || ' · ' || oi."name"
               WHEN r."id" IS NOT NULL THEN r."itemCode" || ' · ' || r."itemName"
               WHEN i."id" IS NOT NULL THEN io."orderNumber"
               WHEN b."id" IS NOT NULL THEN bi."name"
               WHEN qc."id" IS NOT NULL THEN qr."itemCode" || ' · ' || qr."itemName" END AS "detail",
          COALESCE(o."status"::text,g."status"::text,b."status"::text,qc."status"::text) AS "status"
   FROM "ErpDiscussionMember" m
   JOIN "ErpDocumentDiscussion" d ON d."id"=m."discussionId"
   JOIN "User" owner ON owner."id"=d."createdById"
   LEFT JOIN "User" assignee ON assignee."id"=d."assigneeId"
   LEFT JOIN "ProductionOrder" o ON ${production} AND d."kind"='ORDER' AND o."id"=d."documentId"
   LEFT JOIN "ItemMaster" oi ON oi."id"=o."finishedItemId"
   LEFT JOIN "ProductionReceipt" r ON ${production} AND d."kind"='RECEIPT' AND r."id"=d."documentId"
   LEFT JOIN "ProductionMaterialIssue" i ON ${production} AND d."kind"='ISSUE' AND i."id"=d."documentId"
   LEFT JOIN "ProductionOrder" io ON io."id"=i."orderId"
   LEFT JOIN "GoodsReceipt" g ON ${inventory} AND d."kind"='GRN' AND g."id"=d."documentId"
   LEFT JOIN "BomHeader" b ON ${production} AND d."kind"='BOM' AND b."id"=d."documentId" AND b."deletedAt" IS NULL
   LEFT JOIN "ItemMaster" bi ON bi."id"=b."finishedItemId"
   LEFT JOIN "ProductionQcInspection" qc ON ${quality} AND d."kind"='QC' AND qc."id"=d."documentId"
   LEFT JOIN "ProductionReceipt" qr ON qr."id"=qc."receiptId"
   WHERE m."userId"=${userId}
     AND (o."id" IS NOT NULL OR r."id" IS NOT NULL OR i."id" IS NOT NULL OR g."id" IS NOT NULL OR b."id" IS NOT NULL OR qc."id" IS NOT NULL)
     ${restrictions}
 `;
}

// Read-only, membership-scoped register. Guard every ERP join using the same
// module permissions and immutable ID as resolveDocument; exclude unavailable
// records, rather than disclosing their existence or title. Search and scope
// take place in PostgreSQL before the bounded page and latest-message metadata.
export async function discussionRegister(tx:Prisma.TransactionClient,userId:string,filter:DiscussionRegisterFilter,resolve:ResolveDiscussionDocument){
 const employee=await tx.user.findFirst({where:{id:userId,active:true,role:{not:'CLIENT'}},select:{role:true}});
 if(!employee)return null;
 const anchor=filter.before?decodeRegisterCursor(filter.before):null;
 if(filter.before&&(!anchor||!await discussionAccess(tx,userId,anchor.id,resolve)))return {invalid:true as const};
 const production=can(employee.role,documentPermission('ORDER'));
 const inventory=can(employee.role,documentPermission('GRN'));
 const quality=can(employee.role,documentPermission('QC'));
 if(!production&&!inventory&&!quality)return {rows:[],nextBefore:null};
 const needle=filter.q,kind=filter.kind,workflowStatus=filter.workflowStatus??'ALL';
 const rows=await tx.$queryRaw<RegisterRow[]>(Prisma.sql`
 WITH visible AS (${visibleDiscussionRows(userId,employee.role,Prisma.sql`
     ${filter.participation==='owned'?Prisma.sql`AND d."createdById"=${userId}`:filter.participation==='invited'?Prisma.sql`AND d."createdById"<>${userId}`:filter.participation==='assigned'?Prisma.sql`AND d."assigneeId"=${userId}`:filter.participation==='unread'?Prisma.sql`AND EXISTS (SELECT 1 FROM "ErpDiscussionNotification" n WHERE n."discussionId"=d."id" AND n."recipientId"=${userId} AND n."readAt" IS NULL)`:Prisma.empty}
     ${anchor?Prisma.sql`AND (d."updatedAt",d."id")<(${anchor.at},${anchor.id})`:Prisma.empty}
 `)})
 , page AS (
   SELECT * FROM visible
   WHERE "title" IS NOT NULL AND (${kind}='ALL' OR "kind"=${kind})
     AND (${workflowStatus}='ALL' OR "workflowStatus"=${workflowStatus})
     AND (${needle}='' OR strpos(lower(concat_ws(' ',"title","detail","status","ownerName","assigneeName")),lower(${needle}))>0
          OR strpos(lower(replace("title",' ','')),lower(replace(${needle},' ','')))>0)
   ORDER BY "updatedAt" DESC,"threadId" DESC LIMIT ${PAGE_SIZE+1}
 )
 SELECT page.*, (SELECT count(*)::int FROM "ErpDiscussionNotification" n WHERE n."discussionId"=page."threadId" AND n."recipientId"=${userId} AND n."readAt" IS NULL) AS "unreadCount", (SELECT count(*)::int FROM "ErpDiscussionMember" m WHERE m."discussionId"=page."threadId") AS "memberCount",
        latest."createdAt" AS "lastMessageAt",sender."name" AS "lastSenderName"
 FROM page
 LEFT JOIN "ErpDiscussionMessage" latest ON latest."id"=(
   SELECT msg."id" FROM "ErpDiscussionMessage" msg
   WHERE msg."discussionId"=page."threadId"
   ORDER BY msg."createdAt" DESC,msg."id" DESC LIMIT 1
 )
 LEFT JOIN "User" sender ON sender."id"=latest."senderId"
 ORDER BY page."updatedAt" DESC,page."threadId" DESC
 `);
 return {rows:rows.slice(0,PAGE_SIZE),nextBefore:rows.length>PAGE_SIZE?encodeRegisterCursor(rows[PAGE_SIZE-1]):null};
}
