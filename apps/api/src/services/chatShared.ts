import {Prisma, type UserRole} from "@prisma/client";
import {can, type Permission} from "../security/permissions";

export const FILE_TYPES=["ALL","PDF","IMAGE","OTHER"] as const;
export const DOCUMENT_TYPES=["ALL","ORDER","RECEIPT","ISSUE","GRN","BOM","QC","LEGACY","UNAVAILABLE"] as const;
export type SharedFilter={
 tab:"files"|"documents";
 type:string;
 q:string;
 sharedBy:"all"|"me"|"others";
 before?:string;
};
type SharedBase={messageId:string;createdAt:Date;senderName:string;senderId:string};
type FileEntry=SharedBase & {name:string;size:number;fileType:"PDF"|"IMAGE"|"OTHER"};
type DocumentEntry=SharedBase & {kind:string|null;title:string|null;detail:string|null;status:string|null;state:"AVAILABLE"|"LEGACY"|"UNAVAILABLE"};
const PAGE_SIZE=20;

export function documentPermission(kind:string):Permission {
 return kind==="GRN"?"inventory.view":kind==="QC"?"quality.view":"production.view";
}

// Keep the cursor on a message visible to this membership, never a global record ID.
// Stable descending (createdAt,id) ordering works when timestamps tie.
export async function sharedRegister(tx:Prisma.TransactionClient,conversationId:string,userId:string,f:SharedFilter){
 const employee=await tx.user.findFirst({where:{id:userId,active:true,role:{not:"CLIENT"}},select:{role:true}});
 if(!employee)return null;
 const member=await tx.chatMember.findUnique({where:{conversationId_userId:{conversationId,userId}},select:{joinedAt:true}});
 if(!member)return null;
 const scope={conversationId,createdAt:{gte:member.joinedAt}};
 const anchor=f.before?await tx.chatMessage.findFirst({where:{...scope,id:f.before},select:{id:true,createdAt:true}}):null;
 if(f.before&&!anchor)return {invalid:true as const};

 const range=Prisma.sql`
   m."conversationId"=${conversationId} AND m."createdAt">=${member.joinedAt}
   ${anchor?Prisma.sql`AND (m."createdAt",m."id")<(${anchor.createdAt},${anchor.id})`:Prisma.empty}
   ${f.sharedBy==="me"?Prisma.sql`AND m."senderId"=${userId}`:f.sharedBy==="others"?Prisma.sql`AND m."senderId"<>${userId}`:Prisma.empty}
 `;
 // All user input is bound through Prisma.sql; strpos treats %, _, and quotes
 // literally. Only fixed SQL fragments are combined. No attachment bytes selected.
 const needle=f.q;
 const result=f.tab==="files"
   ?await listFiles(tx,range,needle,f.type)
   :await listDocuments(tx,range,needle,f.type,employee.role);
 return {rows:result.slice(0,PAGE_SIZE),nextBefore:result.length>PAGE_SIZE?result[PAGE_SIZE-1].messageId:null};
}

async function listFiles(tx:Prisma.TransactionClient,range:Prisma.Sql,needle:string,type:string){
 return tx.$queryRaw<FileEntry[]>(Prisma.sql`
 WITH entries AS (
   SELECT m."id" AS "messageId",m."createdAt",m."senderId",u."name" AS "senderName",
          a."name",a."size",
          CASE WHEN lower(a."name") LIKE '%.pdf' THEN 'PDF'
               WHEN lower(a."name") LIKE '%.png' OR lower(a."name") LIKE '%.jpg' OR lower(a."name") LIKE '%.jpeg' THEN 'IMAGE'
               ELSE 'OTHER' END AS "fileType"
   FROM "ChatMessage" m
   JOIN "ChatAttachment" a ON a."messageId"=m."id"
   JOIN "User" u ON u."id"=m."senderId"
   WHERE ${range}
 )
 SELECT * FROM entries
 WHERE (${type}='ALL' OR "fileType"=${type})
   AND (${needle}='' OR strpos(lower(concat_ws(' ',"name","senderName")),lower(${needle}))>0)
 ORDER BY "createdAt" DESC,"messageId" DESC LIMIT ${PAGE_SIZE+1}
 `);
}

async function listDocuments(tx:Prisma.TransactionClient,range:Prisma.Sql,needle:string,type:string,role:UserRole){
 const production=can(role,documentPermission("ORDER"));
 const inventory=can(role,documentPermission("GRN"));
 const quality=can(role,documentPermission("QC"));
 // Guard each join with the current module permission AND the exact stored
 // {kind,id} JSON object. Never look up number-only references by number.
 // All six projections match the stable-reference resolver's display fields.
 // A failed/restricted join exposes only a generic message entry, no document
 // kind, title, ID, status, detail or searchable protected text.
 return tx.$queryRaw<DocumentEntry[]>(Prisma.sql`
 WITH entries AS (
   SELECT m."id" AS "messageId",m."createdAt",m."senderId",u."name" AS "senderName",
     CASE WHEN o."id" IS NOT NULL THEN 'ORDER'
          WHEN r."id" IS NOT NULL THEN 'RECEIPT'
          WHEN i."id" IS NOT NULL THEN 'ISSUE'
          WHEN g."id" IS NOT NULL THEN 'GRN'
          WHEN b."id" IS NOT NULL THEN 'BOM'
          WHEN qc."id" IS NOT NULL THEN 'QC' END AS "kind",
     COALESCE(o."orderNumber",r."receiptNumber",i."issueNumber",g."grnNumber",
              CASE WHEN b."id" IS NOT NULL THEN bi."code" || ' #' || b."revision"::text END,
              qr."receiptNumber") AS "title",
     CASE WHEN o."id" IS NOT NULL THEN oi."code" || ' · ' || oi."name"
          WHEN r."id" IS NOT NULL THEN r."itemCode" || ' · ' || r."itemName"
          WHEN i."id" IS NOT NULL THEN io."orderNumber"
          WHEN b."id" IS NOT NULL THEN bi."name"
          WHEN qc."id" IS NOT NULL THEN qr."itemCode" || ' · ' || qr."itemName" END AS "detail",
     COALESCE(o."status"::text,g."status"::text,b."status"::text,qc."status") AS "status",
     CASE WHEN o."id" IS NOT NULL OR r."id" IS NOT NULL OR i."id" IS NOT NULL OR g."id" IS NOT NULL OR b."id" IS NOT NULL OR qc."id" IS NOT NULL THEN 'AVAILABLE'
          WHEN jsonb_typeof(m."erpDocument"->'number')='string'
            AND m."erpDocument"->>'kind' IN ('ORDER','RECEIPT','ISSUE','GRN','BOM','QC')
            AND m."erpDocument"=jsonb_build_object('kind',m."erpDocument"->>'kind','number',m."erpDocument"->>'number')
            AND length(btrim(m."erpDocument"->>'number')) BETWEEN 1 AND 120 THEN 'LEGACY'
          ELSE 'UNAVAILABLE' END AS "state"
   FROM "ChatMessage" m
   JOIN "User" u ON u."id"=m."senderId"
   LEFT JOIN "ProductionOrder" o ON ${production} AND o."id"=m."erpDocument"->>'id'
     AND m."erpDocument"=jsonb_build_object('kind','ORDER','id',o."id")
   LEFT JOIN "ItemMaster" oi ON oi."id"=o."finishedItemId"
   LEFT JOIN "ProductionReceipt" r ON ${production} AND r."id"=m."erpDocument"->>'id'
     AND m."erpDocument"=jsonb_build_object('kind','RECEIPT','id',r."id")
   LEFT JOIN "ProductionMaterialIssue" i ON ${production} AND i."id"=m."erpDocument"->>'id'
     AND m."erpDocument"=jsonb_build_object('kind','ISSUE','id',i."id")
   LEFT JOIN "ProductionOrder" io ON io."id"=i."orderId"
   LEFT JOIN "GoodsReceipt" g ON ${inventory} AND g."id"=m."erpDocument"->>'id'
     AND m."erpDocument"=jsonb_build_object('kind','GRN','id',g."id")
   LEFT JOIN "BomHeader" b ON ${production} AND b."id"=m."erpDocument"->>'id' AND b."deletedAt" IS NULL
     AND m."erpDocument"=jsonb_build_object('kind','BOM','id',b."id")
   LEFT JOIN "ItemMaster" bi ON bi."id"=b."finishedItemId"
   LEFT JOIN "ProductionQcInspection" qc ON ${quality} AND qc."id"=m."erpDocument"->>'id'
     AND m."erpDocument"=jsonb_build_object('kind','QC','id',qc."id")
   LEFT JOIN "ProductionReceipt" qr ON qr."id"=qc."receiptId"
   WHERE ${range} AND m."erpDocument" IS NOT NULL AND m."erpDocument"<>'null'::jsonb
 )
 SELECT * FROM entries
 WHERE (${type}='ALL' OR "kind"=${type} OR "state"=${type})
   AND (${needle}='' OR strpos(lower(concat_ws(' ',"title","detail","status","senderName")),lower(${needle}))>0
     OR strpos(lower(replace(COALESCE("title",''),' ','')),lower(replace(${needle},' ','')))>0)
 ORDER BY "createdAt" DESC,"messageId" DESC LIMIT ${PAGE_SIZE+1}
 `);
}
