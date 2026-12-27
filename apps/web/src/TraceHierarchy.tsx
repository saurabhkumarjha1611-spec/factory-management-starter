import {useState} from 'react';
import type {Row} from './BatchTraceability';
import {displayDetail,formatQty} from './BatchTraceability';
type Node={label:string;children:Map<string,Node>;rows:Row[]};
type Open=(page:string,id:string)=>void;
export function TraceDetails({row}:{row:Row}){
 if(row.type==='Production QC'||row.type==='GRN origin')return <div>{row.detail.split(' | ').map((v,i)=><p key={i} style={{margin:'4px 0',overflowWrap:'anywhere'}}>{displayDetail(v)}</p>)}</div>;
 if(row.type==='Batch stock'&&row.detail){const entries=row.detail.split('; ').map(v=>v.match(/^(.*):\s*(-?\d+(?:\.\d+)?)$/));if(entries.every(Boolean))return <dl className="bt-facts">{entries.map((m,i)=><div key={i}><dt>Warehouse {m![1]}</dt><dd>{formatQty(m![2])} {row.unit}</dd></div>)}</dl>;}
 if(row.type==='Production receipt'){const entries=row.detail.split(' | ').map(v=>v.match(/^(.*): ([^;]+); manufactured (.*); expiry (.*)$/));if(entries.every(Boolean))return <div>{entries.map((m,i)=><dl className="bt-facts" key={i}><div><dt>Batch / serial</dt><dd>{m![1]}</dd></div><div><dt>Allocated quantity</dt><dd>{formatQty(m![2])} {row.unit}</dd></div><div><dt>Manufactured</dt><dd>{displayDetail(m![3])}</dd></div><div><dt>Expiry</dt><dd>{displayDetail(m![4])}</dd></div></dl>)}</div>;}
 return <div>{displayDetail(row.detail)}</div>;
}
function Branch({node,openDocument}:{node:Node;openDocument:Open}){
 const [page,setPage]=useState(0);const entries=[...node.rows.map(row=>({row})),...Array.from(node.children.values()).map(child=>({child}))];
 return <details className="bt-tree-branch" open={undefined}><summary>{node.label} <small>({entries.length} records / branches)</small></summary><div className="bt-tree-children">{entries.slice(page*10,page*10+10).map((entry,i)=>'child' in entry?<Branch key={page*10+i} node={entry.child} openDocument={openDocument}/>:<article key={page*10+i} className="bt-tree-leaf"><strong>{entry.row.type} · {entry.row.itemCode}</strong><div>{entry.row.batch||'—'} · {formatQty(entry.row.quantity)} {entry.row.unit}</div>{entry.row.evidence&&<div>{entry.row.evidence==='ORDER_CANDIDATE'?'Order candidate':entry.row.evidence==='RECEIPT_BACKFLUSH'?'Receipt-specific backflush':entry.row.evidence}</div>}<TraceDetails row={entry.row}/><div className="bt-docs">{entry.row.receiptId||entry.row.issueId?<button className="secondary-btn" onClick={()=>openDocument(entry.row.receiptId?'Receipts from Production':'Issues for Production',(entry.row.receiptId||entry.row.issueId)!)}>{entry.row.document}</button>:entry.row.document}{entry.row.orderId&&<button className="secondary-btn" onClick={()=>openDocument('Production Orders',entry.row.orderId!)}>{entry.row.order}</button>}</div></article>)}{entries.length>10&&<div className="bt-docs"><button disabled={!page} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page+1} of {Math.ceil(entries.length/10)}</span><button disabled={(page+1)*10>=entries.length} onClick={()=>setPage(page+1)}>Next</button></div>}</div></details>;
}
export default function TraceHierarchy({rows,selected,openDocument}:{rows:Row[];selected:string;openDocument:Open}){
 const root:Node={label:selected,children:new Map(),rows:[]};for(const row of rows){let node=root;for(const label of row.path.split(' → ').filter(Boolean)){let child=node.children.get(label);if(!child){child={label,children:new Map(),rows:[]};node.children.set(label,child);}node=child;}node.rows.push(row);}
 return <section><h3>Expandable genealogy hierarchy</h3><p className="muted">Grouped by recorded document paths, not exact physical consumption. Expand each branch to inspect its evidence.</p><Branch node={root} openDocument={openDocument}/></section>;
}
