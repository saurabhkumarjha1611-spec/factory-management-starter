import { useEffect, useState } from "react";
import { apiJson } from "./api";

type Line={id:string;rowType:string;itemId:string|null;code:string|null;description:string|null;requiredQuantity:string;factorToBase:string;warehouseId:string|null;issueMethod:string;unitName:string};
type Order={id:string;orderNumber:string;warehouseId:string;status:string;lines:Line[]};
type History={issues:{id:string;issueNumber:string;issuedAt:string;actorName:string|null;lines:{id:string;orderLineId:string;quantityBase:string;allocations:{trackingKey:string;quantityBase:string}[]}[]}[];issuedByLine:Record<string,number>};
export default function ProductionMaterialIssuePanel({order}:{order:Order}){
 const [history,setHistory]=useState<History|null>(null),[error,setError]=useState("");
 useEffect(()=>{setHistory(null);setError("");let live=true;apiJson<History>(`/api/production-material-issues/orders/${order.id}`).then(h=>{if(live)setHistory(h);}).catch(e=>{if(live)setError(String(e));});return()=>{live=false;};},[order.id]);
 return <section className="panel" style={{padding:18,marginTop:20}}><h3>Issue for Production — Posted History</h3><p className="muted">Use Production → Create Issue for Production to post a document.</p>{error&&<p role="alert">{error}</p>}{!history?<p>History unavailable or loading.</p>:<><table><thead><tr><th>Component</th><th>Issued (base units)</th></tr></thead><tbody>{order.lines.filter(l=>l.rowType==="ITEM").map(l=><tr key={l.id}><td>{l.code} {l.description}</td><td>{history.issuedByLine[l.id]||0}</td></tr>)}</tbody></table>{history.issues.map(i=><div key={i.id}><strong>{i.issueNumber}</strong> · {new Date(i.issuedAt).toLocaleString()} · {i.actorName||"—"}{i.lines.map(l=><p key={l.id}>{order.lines.find(x=>x.id===l.orderLineId)?.code}: {l.quantityBase} · {l.allocations.map(a=>`${a.trackingKey}: ${a.quantityBase}`).join(", ")}</p>)}</div>)}</>}</section>;
}
