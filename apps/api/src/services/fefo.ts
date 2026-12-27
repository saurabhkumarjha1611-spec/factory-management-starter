import {Prisma} from "@prisma/client";
export type Candidate={trackingKey:string;quantity:string;expiry:string|null;status:string;active:boolean;firstInbound:string|null};
export function recommend<T extends Candidate>(rows:T[],requested:string,selection:string,tracking:string){
 const demand=new Prisma.Decimal(requested);
 if(!demand.isFinite()||!demand.gt(0)||demand.decimalPlaces()>4||demand.gte("1000000000000"))throw new Error("Invalid base quantity");
 if(tracking==="SERIAL"&&!demand.isInteger())throw new Error("Serial quantity must be a whole number");
 const eligible=rows.filter(r=>r.active&&["VALID","EXPIRING_SOON","NO_EXPIRY_REQUIRED"].includes(r.status)&&new Prisma.Decimal(r.quantity).gt(0)&&(tracking!=="SERIAL"||new Prisma.Decimal(r.quantity).eq(1)));
 const excluded=rows.filter(r=>!eligible.includes(r));
 const cmp=(a:string|null,b:string|null)=>a===b?0:a===null?1:b===null?-1:a.localeCompare(b);
 eligible.sort((a,b)=>(selection==="FEFO"?cmp(a.expiry,b.expiry):0)||cmp(a.firstInbound,b.firstInbound)||a.trackingKey.localeCompare(b.trackingKey));
 let remaining=demand;
 const allocations=selection==="MANUAL"?[]:eligible.flatMap(r=>{const qty=Prisma.Decimal.min(remaining,new Prisma.Decimal(r.quantity));remaining=remaining.minus(qty);return qty.gt(0)?[{trackingKey:r.trackingKey,quantity:qty.toFixed(4),expiry:r.expiry}]:[];});
 const available=eligible.reduce((s,r)=>s.plus(r.quantity),new Prisma.Decimal(0));
 return {selection,requested:demand.toFixed(4),available:available.toFixed(4),shortage:Prisma.Decimal.max(demand.minus(available),0).toFixed(4),unallocated:remaining.toFixed(4),allocations,eligible,excluded};
}
