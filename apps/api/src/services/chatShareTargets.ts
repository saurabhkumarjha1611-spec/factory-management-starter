import type {Prisma} from '@prisma/client';

export type ShareTargetFilter={tab:'people'|'groups';q:string;page:number};
const PAGE_SIZE=20;

// Called within a serializable transaction. Filter in the database before
// pagination, select the minimum recipient data and repeat the employee check.
export async function shareTargets(tx:Prisma.TransactionClient,me:string,{tab,q,page}:ShareTargetFilter){
 if(!await tx.user.findFirst({where:{id:me,active:true,role:{not:'CLIENT'}},select:{id:true}}))return null;
 const match={contains:q,mode:'insensitive' as const};
 const paging={skip:page*PAGE_SIZE,take:PAGE_SIZE+1};
 const rows=tab==='people'
  ? await tx.user.findMany({where:{id:{not:me},active:true,role:{not:'CLIENT'},name:match},orderBy:[{name:'asc'},{id:'asc'}],select:{id:true,name:true,role:true},...paging})
  : (await tx.chatConversation.findMany({where:{
    groupName:{not:null,...match},
    members:{some:{userId:me,archived:false},every:{user:{active:true,role:{not:'CLIENT'}}}},
    AND:[{members:{some:{userId:{not:me}}}}]
   },orderBy:[{groupName:'asc'},{id:'asc'}],select:{id:true,groupName:true},...paging})).map(g=>({id:g.id,name:g.groupName!,role:'GROUP'}));
 return {rows:rows.slice(0,PAGE_SIZE),hasMore:rows.length>PAGE_SIZE};
}
