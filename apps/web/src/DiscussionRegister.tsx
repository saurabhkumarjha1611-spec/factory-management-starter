import {useEffect,useRef,useState} from 'react';
import {FileText,MessagesSquare,RefreshCw,Search,ExternalLink} from 'lucide-react';
import {apiJson} from './api';
import type {DocumentKind,DocumentTarget} from './DiscussDocumentButton';
import './discussion-register.css';
import {WorkflowBadge,workflowLabels,type WorkflowStatus} from './DiscussionWorkflowPanel';

export type RegisterTarget=DocumentTarget & {threadId:string;origin?:'notification'};
type Participation='all'|'owned'|'invited'|'assigned'|'unread';
type Row={threadId:string;kind:DocumentKind;documentId:string;title:string;detail:string|null;status:string|null;ownerName:string;isOwner:boolean;workflowStatus:WorkflowStatus;assigneeName:string|null;isAssignedToMe:boolean;unreadCount:number;createdAt:string;updatedAt:string;memberCount:number;lastMessageAt:string|null;lastSenderName:string|null};
type Page={rows:Row[];nextBefore:string|null};
type OpenResult={state:string;thread?:{id:string};document?:DocumentTarget};
const labels:Record<DocumentKind,string>={ORDER:'Production Orders',RECEIPT:'Receipts from Production',ISSUE:'Issues for Production',GRN:'Goods Receipt Notes (GRN)',BOM:'Bills of Materials',QC:'Production Quality Inspection'};
const base='/api/chat/discussion';
const date=(value:string)=>new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const err=(e:unknown)=>e instanceof Error?e.message:'Request failed';
const target=(r:Row):RegisterTarget=>({kind:r.kind,id:r.documentId,threadId:r.threadId});

export default function DiscussionRegister({active,onOpenDiscussion,onOpenDocument}:{active:boolean;onOpenDiscussion:(target:RegisterTarget)=>boolean;onOpenDocument:(kind:string,id:string)=>void}){
 const [q,setQ]=useState(''),[kind,setKind]=useState<'ALL'|DocumentKind>('ALL'),[participation,setParticipation]=useState<Participation>('all'),[workflowStatus,setWorkflowStatus]=useState<'ALL'|WorkflowStatus>('ALL');
 const [cursors,setCursors]=useState<string[]>([]),[refresh,setRefresh]=useState(0);
 const [result,setResult]=useState<{key:string;data?:Page;error?:string}|null>(null);
 const [opening,setOpening]=useState<string|null>(null),[openError,setOpenError]=useState('');
 const operation=useRef<AbortController|null>(null),activeRef=useRef(active);
 activeRef.current=active;
 const before=cursors[cursors.length-1];
 const key=JSON.stringify([q.trim(),kind,participation,workflowStatus,before,refresh]);
 const currentKey=useRef(key);currentKey.current=key;
 useEffect(()=>{
  if(!active){setResult(null);setOpening(null);setOpenError('');return;}
  const c=new AbortController();let pending=false;
  setResult(null);
  async function load(){
   if(c.signal.aborted||pending)return;pending=true;
   try{
    const params=new URLSearchParams({q:q.trim(),kind,participation,workflowStatus});
    if(before)params.set('before',before);
    const data=await apiJson<Page>(base+'/register?'+params.toString(),{signal:c.signal});
    if(!c.signal.aborted)setResult({key,data});
   }catch(e){if(!c.signal.aborted)setResult({key,error:err(e)});}
   finally{pending=false;}
  }
  const debounce=setTimeout(load,200);
  // Do not reshuffle an older page while the user is browsing. A manual
  // refresh resets pagination to the newest activity boundary.
  const timer=before?undefined:setInterval(load,10000);
  let liveDelay:ReturnType<typeof setTimeout>|undefined;const changed=()=>{if(!before){clearTimeout(liveDelay);liveDelay=setTimeout(load,400);}};window.addEventListener('erp-discussion-changed',changed);window.addEventListener('erp-chat-live',changed);
  return()=>{c.abort();clearTimeout(debounce);clearTimeout(liveDelay);if(timer!==undefined)clearInterval(timer);window.removeEventListener('erp-discussion-changed',changed);window.removeEventListener('erp-chat-live',changed);};
 },[active,key,q,kind,participation,workflowStatus,before]);
 useEffect(()=>{return()=>{operation.current?.abort();operation.current=null;};},[active]);
 function reset(){setCursors([]);setRefresh(n=>n+1);setOpenError('');}
 function openDiscussion(r:Row){
  if(!activeRef.current||operation.current)return;
  setOpenError('');
  // Context host opens by stable identity and the existing read-only /open
  // and /messages endpoints enforce current membership/document permissions.
  if(!onOpenDiscussion(target(r)))setOpenError('Discussion access unavailable. Refresh your session or register.');
 }
 async function openRecord(r:Row){
  if(!activeRef.current||operation.current)return;
  const c=new AbortController();operation.current=c;setOpening(r.threadId);setOpenError('');
  const startKey=key;
  try{
   const data=await apiJson<OpenResult>(base+'/open',{method:'POST',body:JSON.stringify({kind:r.kind,id:r.documentId}),signal:c.signal});
   if(c.signal.aborted||!activeRef.current||currentKey.current!==startKey)return;
   if(data.state!=='ready'||data.thread?.id!==r.threadId||data.document?.kind!==r.kind||data.document?.id!==r.documentId)throw new Error('Discussion unavailable. Refresh the register.');
   onOpenDocument(data.document.kind,data.document.id);
  }catch(e){if(!c.signal.aborted&&activeRef.current){reset();setOpenError(err(e));}}
  finally{if(!c.signal.aborted){operation.current=null;setOpening(null);}}
 }
 if(!active)return null;
 const shown=result?.key===key?result:null;
 return <section className="ts-discussion-register" aria-label="ERP document discussion register">
  <header className="ts-register-heading"><div><h3>Document discussions</h3><p>Discussions you own or have been invited to.</p></div><button type="button" title="Refresh latest discussions" aria-label="Refresh discussions" disabled={!!opening} onClick={reset}><RefreshCw size={17}/> Refresh</button></header>
  <div className="ts-register-filters">
   <label className="ts-register-search"><Search size={18} aria-hidden="true"/><input aria-label="Search document discussions" placeholder="Search document, item, owner or assignee" maxLength={120} value={q} disabled={!!opening} onChange={e=>{setQ(e.target.value);reset();}}/></label>
   <label><span>Document type</span><select value={kind} disabled={!!opening} onChange={e=>{setKind(e.target.value as 'ALL'|DocumentKind);reset();}}><option value="ALL">All document types</option>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label><span>Participation</span><select value={participation} disabled={!!opening} onChange={e=>{setParticipation(e.target.value as Participation);reset();}}><option value="all">All my discussions</option><option value="owned">Owned by me</option><option value="invited">Invited discussions</option><option value="assigned">Assigned to me</option><option value="unread">Unread activity</option></select></label>
   <label><span>Discussion status</span><select value={workflowStatus} disabled={!!opening} onChange={e=>{setWorkflowStatus(e.target.value as 'ALL'|WorkflowStatus);reset();}}><option value="ALL">All statuses</option>{Object.entries(workflowLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
  </div>
  <div className="ts-register-filter-summary"><small>{shown?.data?`${shown.data.rows.length} discussions on this page`:""}</small><button type="button" disabled={!!opening} onClick={()=>{setQ('');setKind('ALL');setParticipation('all');setWorkflowStatus('ALL');reset();}}>Clear filters</button></div>
  {openError&&<p className="ts-context-error" role="alert">{openError}</p>}
  {shown?.error?<div role="alert" className="ts-register-state"><p>{shown.error}</p><button type="button" onClick={reset}>Refresh register</button></div>:!shown?.data?<p className="ts-register-state" role="status">Loading discussions…</p>:<>
   <div className="ts-register-list" aria-label="Discussion results">
    {!shown.data.rows.length?<div className="ts-register-empty"><MessagesSquare size={28}/><strong>{q.trim()||kind!=='ALL'||participation!=='all'||workflowStatus!=='ALL'?'No matching discussions':'No discussions found'}</strong><p>{q.trim()||kind!=='ALL'||participation!=='all'||workflowStatus!=='ALL'?'Try another search or change the filters.':'Open an ERP document and select Discuss, or ask the discussion owner to invite you.'}</p></div>:shown.data.rows.map(r=><article className="ts-register-row" key={r.threadId}>
     <div className="ts-register-icon"><FileText size={20}/></div>
     <div className="ts-register-details">
      <div className="ts-register-category"><small>{labels[r.kind]}</small><span className="ts-register-role">{r.isOwner?'Owner':'Invited'}</span>{r.unreadCount>0&&<span className="ts-discussion-unread">{r.unreadCount>99?'99+':r.unreadCount} unread</span>}</div>
      <strong className="ts-register-title">{r.title}</strong>
      {r.detail&&<p>{r.detail}</p>}{r.status&&<small className="ts-register-status">ERP status: {r.status.replace(/_/g,' ')}</small>}
      <div className="ts-register-workflow"><WorkflowBadge status={r.workflowStatus}/><small>Assigned to: {r.isAssignedToMe?'You':r.assigneeName??'Unassigned'}</small></div>
      <small className="ts-register-meta">{r.isOwner?'You are the owner':'Owner: '+r.ownerName} · {r.memberCount} {r.memberCount===1?'participant':'participants'}</small>
      <small className="ts-register-meta">Last activity: {date(r.updatedAt)}</small>
      <small className="ts-register-meta">{r.lastMessageAt?'Last message: '+(r.lastSenderName?r.lastSenderName+' · ':'')+date(r.lastMessageAt):'No messages yet'}</small>
      <div className="ts-register-actions">
       <button className="ts-register-primary" type="button" disabled={!!opening} onClick={()=>openDiscussion(r)}><MessagesSquare size={16}/> Open discussion</button>
       <button type="button" disabled={!!opening} onClick={()=>void openRecord(r)}><ExternalLink size={15}/> {opening===r.threadId?'Checking…':'Open record'}</button>
      </div>
     </div>
    </article>)}
   </div>
   <footer className="ts-register-pages"><button type="button" disabled={!cursors.length||!!opening} onClick={()=>{setCursors(c=>c.slice(0,-1));setOpenError('');}}>Previous</button><small>Page {cursors.length+1}</small><button type="button" disabled={!shown.data.nextBefore||!!opening} onClick={()=>{const next=shown.data?.nextBefore;if(next){setCursors(c=>[...c,next]);setOpenError('');}}}>Next</button></footer>
  </>}
 </section>;
}
