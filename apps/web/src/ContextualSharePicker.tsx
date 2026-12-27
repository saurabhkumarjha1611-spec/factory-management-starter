import {useEffect,useRef,useState} from 'react';
import {FileText,Search,UserRound,Users,X} from 'lucide-react';
import {apiJson} from './api';
import type {ContextRequest,DocumentKind} from './DiscussDocumentButton';

export type VerifiedDocument={kind:DocumentKind;id:string;title:string;detail?:string;status?:string;quantity?:string;result?:string|null};
export type ShareTarget={id:string;name:string;role:string};
export type TargetTab='people'|'groups';
const labels:Record<DocumentKind,string>={ORDER:'Production order',RECEIPT:'Production receipt',ISSUE:'Production material issue',GRN:'Goods receipt (GRN)',BOM:'BOM revision',QC:'Production quality inspection'};
const errorText=(e:unknown)=>e instanceof Error?e.message:'Request failed';
type TargetPage={rows:ShareTarget[];hasMore:boolean};

export default function ContextualSharePicker({request,busy,onCancel,onChoose}:{request:ContextRequest;busy:boolean;onCancel:()=>void;onChoose:(tab:TargetTab,target:ShareTarget,doc:VerifiedDocument,signal:AbortSignal)=>Promise<void>}){
 const [verified,setVerified]=useState<VerifiedDocument|null>(null),[previewError,setPreviewError]=useState(''),[previewRetry,setPreviewRetry]=useState(0);
 const [tab,setTab]=useState<TargetTab>('people'),[q,setQ]=useState(''),[page,setPage]=useState(0),[retry,setRetry]=useState(0);
 const [result,setResult]=useState<{key:string;data?:TargetPage;error?:string}|null>(null);
 const [selecting,setSelecting]=useState(false),[selectionError,setSelectionError]=useState('');
 const selection=useRef<AbortController|null>(null),heading=useRef<HTMLHeadingElement>(null);
 const searchKey=JSON.stringify([tab,q,page,retry]);
 useEffect(()=>{heading.current?.focus();return()=>selection.current?.abort();},[]);
 useEffect(()=>{
  const c=new AbortController();
  setVerified(null);setPreviewError('');setResult(null);
  apiJson<VerifiedDocument>('/api/chat/document-preview',{method:'POST',body:JSON.stringify({kind:request.kind,id:request.id}),signal:c.signal})
   .then(row=>{if(c.signal.aborted)return;if(row.kind!==request.kind||row.id!==request.id||!row.title)throw new Error('Document identity could not be verified');setVerified(row);})
   .catch(e=>{if(!c.signal.aborted)setPreviewError(errorText(e));});
  return()=>c.abort();
 },[request.kind,request.id,previewRetry]);
 useEffect(()=>{
  if(!verified)return;
  const c=new AbortController();
  const timer=setTimeout(()=>{
   apiJson<TargetPage>(`/api/chat/share-targets?tab=${tab}&q=${encodeURIComponent(q.trim())}&page=${page}`,{signal:c.signal})
    .then(data=>{if(!c.signal.aborted)setResult({key:searchKey,data});})
    .catch(e=>{if(!c.signal.aborted)setResult({key:searchKey,error:errorText(e)});});
  },200);
  return()=>{clearTimeout(timer);c.abort();};
 },[verified,tab,q,page,retry,searchKey]);
 function switchTab(next:TargetTab){if(next===tab)return;setTab(next);setQ('');setPage(0);setSelectionError('');setResult(null);}
 async function selectTarget(target:ShareTarget){
  if(!verified||busy||selection.current)return;
  const c=new AbortController();selection.current=c;setSelecting(true);setSelectionError('');
  try{await onChoose(tab,target,verified,c.signal);}catch(e){if(!c.signal.aborted)setSelectionError(errorText(e));}
  finally{if(!c.signal.aborted){selection.current=null;setSelecting(false);}}
 }
 const current=result?.key===searchKey?result:null;
 return <section className="ts-context-share" role="region" aria-label="Discuss ERP document">
  <div className="ts-context-heading"><h3 ref={heading} tabIndex={-1}>Discuss document</h3><button type="button" className="ts-context-close" aria-label="Cancel document sharing" onClick={onCancel}><X size={20}/></button></div>
  <div className="ts-context-doc"><FileText size={23} aria-hidden="true"/><div><small>{labels[request.kind]}</small>{verified?<><strong>{verified.title}</strong>{verified.detail&&<p>{verified.detail}</p>}<small>{[verified.status,verified.quantity,verified.result].filter(Boolean).join(' · ')}</small></>:<p>{previewError?'Document unavailable':'Verifying document…'}</p>}</div></div>
  {previewError?<div role="alert" className="ts-context-error">{previewError} <button type="button" onClick={()=>setPreviewRetry(n=>n+1)}>Retry</button></div>:verified&&<>
   <p className="ts-context-instruction">Choose who to discuss this document with. You can review and add a message before sending.</p>
   <div className="ts-context-tabs" aria-label="Recipient type"><button type="button" aria-pressed={tab==='people'} disabled={selecting} onClick={()=>switchTab('people')}><UserRound size={16}/> Employee</button><button type="button" aria-pressed={tab==='groups'} disabled={selecting} onClick={()=>switchTab('groups')}><Users size={16}/> Existing group</button></div>
   <label className="ts-context-search"><Search size={17} aria-hidden="true"/><input aria-label={tab==='people'?'Search employees':'Search groups'} placeholder={tab==='people'?'Search employee name':'Search group name'} maxLength={100} value={q} disabled={selecting} onChange={e=>{setQ(e.target.value);setPage(0);setSelectionError('');setResult(null);}}/></label>
   {selectionError&&<p role="alert" className="ts-context-error">{selectionError}</p>}
   {current?.error?<p role="alert" className="ts-context-error">{current.error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:!current?.data?<p role="status" className="ts-context-instruction">Loading recipients…</p>:<>
    <div className="ts-context-recipients">{current.data.rows.length?current.data.rows.map(target=><button key={target.id} type="button" disabled={busy||selecting} onClick={()=>void selectTarget(target)}><span className="ts-context-avatar">{tab==='groups'?<Users size={18}/>:<UserRound size={18}/>}</span><span><strong>{target.name}</strong><small>{tab==='groups'?'Group conversation':target.role}</small></span><span className="ts-context-select">Select</span></button>):<p className="ts-context-instruction">{tab==='groups'?'No eligible groups found. Restore archived groups first.':'No matching employees found.'}</p>}</div>
    <div className="ts-context-pages"><button type="button" disabled={page===0||selecting} onClick={()=>setPage(p=>p-1)}>Previous</button><small>Page {page+1}</small><button type="button" disabled={!current.data.hasMore||selecting} onClick={()=>setPage(p=>p+1)}>Next</button></div>
   </>}
   <small>Only employees and groups you can chat with are listed. ERP access is checked separately when each recipient opens the document.</small>
  </>}
  <button type="button" className="ts-context-cancel" onClick={onCancel}>Cancel</button>
 </section>;
}
