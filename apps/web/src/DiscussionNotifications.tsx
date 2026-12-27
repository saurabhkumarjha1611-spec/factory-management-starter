import {useEffect,useRef,useState} from 'react';
import {Bell,Check,RefreshCw,AtSign} from 'lucide-react';
import {apiJson} from './api';
import type {DocumentKind} from './DiscussDocumentButton';
import type {RegisterTarget} from './DiscussionRegister';
import './discussion-notifications.css';

type Kind='MESSAGE'|'MENTION'|'ASSIGNED'|'UNASSIGNED'|'INVITED'|'STARTED'|'RESOLVED'|'REOPENED';
type Row={id:string;threadId:string;documentId:string;kind:DocumentKind;title:string;eventKind:Kind;actorName:string;createdAt:string;readAt:string|null};
type Page={rows:Row[];nextBefore:string|null};
type Filter='all'|'messages'|'mentions'|'assignments'|'workflow'|'invites';
const base='/api/chat/discussion/notifications';
const titles:Record<Kind,string>={MESSAGE:'New discussion message',MENTION:'Mentioned you',ASSIGNED:'Assigned to you',UNASSIGNED:'Assignment removed',INVITED:'Invited you to a discussion',STARTED:'Started work',RESOLVED:'Discussion resolved',REOPENED:'Discussion reopened'};
const documentLabels:Record<DocumentKind,string>={ORDER:'Production Orders',RECEIPT:'Receipts from Production',ISSUE:'Issues for Production',GRN:'Goods Receipt Notes (GRN)',BOM:'Bills of Materials',QC:'Production Quality Inspection'};
const date=(d:string)=>new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const err=(e:unknown)=>e instanceof Error?e.message:'Request failed';
export const discussionChanged=()=>window.dispatchEvent(new Event('erp-discussion-changed'));

export default function DiscussionNotifications({active,onOpenDiscussion}:{active:boolean;onOpenDiscussion:(target:RegisterTarget)=>boolean}){
 const [unread,setUnread]=useState(true),[kind,setKind]=useState<Filter>('all'),[cursors,setCursors]=useState<string[]>([]),[revision,setRevision]=useState(0);
 const [result,setResult]=useState<{key:string;data?:Page;error?:string}|null>(null),[actionError,setActionError]=useState(''),[busy,setBusy]=useState<string|null>(null);
 const operation=useRef<AbortController|null>(null);
 const before=cursors[cursors.length-1],key=JSON.stringify([unread,kind,before,revision]);
 const current=useRef({active,key});current.current={active,key};
 useEffect(()=>{
  if(!active){setResult(null);setActionError('');setBusy(null);return;}
  const c=new AbortController();let pending=false;setResult(null);
  async function load(){
   if(c.signal.aborted||pending)return;pending=true;
   try{
    const params=new URLSearchParams({unread:String(unread),kind});if(before)params.set('before',before);
    const data=await apiJson<Page>(base+'?'+params.toString(),{signal:c.signal});
    if(!c.signal.aborted)setResult({key,data});
   }catch(e){if(!c.signal.aborted)setResult({key,error:err(e)});}finally{pending=false;}
  }
  void load();const timer=before?undefined:setInterval(load,8000);
  let debounce:ReturnType<typeof setTimeout>|undefined;
  const changed=()=>{if(!before){clearTimeout(debounce);debounce=setTimeout(load,400);}};
  window.addEventListener('erp-chat-live',changed);window.addEventListener('erp-discussion-changed',changed);
  return()=>{c.abort();clearTimeout(debounce);if(timer!==undefined)clearInterval(timer);window.removeEventListener('erp-chat-live',changed);window.removeEventListener('erp-discussion-changed',changed);};
 },[active,key,unread,kind,before]);
 useEffect(()=>()=>{operation.current?.abort();operation.current=null;},[active]);
 function reset(){setCursors([]);setRevision(v=>v+1);setActionError('');}
 async function act(row:Row,open:boolean){
  if(operation.current||!current.current.active)return;
  const c=new AbortController();operation.current=c;setBusy(row.id);setActionError('');const startKey=key;
  try{
   if(open){
    const target=await apiJson<RegisterTarget>(base+'/'+encodeURIComponent(row.id)+'/open',{method:'POST',body:'{}',signal:c.signal});
    if(c.signal.aborted||!current.current.active||current.current.key!==startKey)return;
    if(target.threadId!==row.threadId||target.kind!==row.kind||target.id!==row.documentId)throw new Error('Notification target could not be verified.');
    if(!onOpenDiscussion({...target,origin:'notification'}))throw new Error('Discussion access unavailable. Refresh your session.');
   }else{
    await apiJson(base+'/'+encodeURIComponent(row.id)+'/read',{method:'POST',body:'{}',signal:c.signal});
    if(c.signal.aborted||!current.current.active||current.current.key!==startKey)return;
   }
   discussionChanged();reset();
  }catch(e){if(!c.signal.aborted&&current.current.active){reset();setActionError(err(e));}}
  finally{if(!c.signal.aborted){operation.current=null;setBusy(null);}}
 }
 if(!active)return null;
 const shown=result?.key===key?result:null;
 return <section className="ts-discussion-register ts-notification-center" aria-label="Discussion notifications">
  <header className="ts-register-heading"><div><h3>Discussion notifications</h3><p>Messages, mentions, assignments and activity in your discussions.</p></div><button type="button" onClick={reset} disabled={!!busy}><RefreshCw size={16}/> Refresh</button></header>
  <div className="ts-notification-filters"><label>Read status<select value={unread?'unread':'all'} disabled={!!busy} onChange={e=>{setUnread(e.target.value==='unread');reset();}}><option value="unread">Unread</option><option value="all">All activity</option></select></label><label>Type<select value={kind} disabled={!!busy} onChange={e=>{setKind(e.target.value as Filter);reset();}}><option value="all">All types</option><option value="messages">Messages</option><option value="mentions">Mentions</option><option value="assignments">Assignments</option><option value="workflow">Workflow changes</option><option value="invites">Invitations</option></select></label></div>
  {actionError&&<p role="alert" className="ts-context-error">{actionError}</p>}
  {shown?.error?<div className="ts-register-state" role="alert"><p>{shown.error}</p><button type="button" onClick={reset}>Refresh</button></div>:!shown?.data?<p className="ts-register-state" role="status">Loading notifications…</p>:<>
   <div className="ts-register-list">{shown.data.rows.length?shown.data.rows.map(r=><article className={'ts-register-row ts-notification-row'+(!r.readAt?' unread':'')} key={r.id}>
    <div className="ts-register-icon">{r.eventKind==='MENTION'?<AtSign size={18}/>:<Bell size={18}/>}</div>
    <div className="ts-register-details"><div className="ts-register-category"><strong>{titles[r.eventKind]}</strong>{!r.readAt&&<span className="ts-discussion-unread">Unread</span>}</div><small>{documentLabels[r.kind]} · {r.title}</small><small className="ts-register-meta">{r.actorName} · {date(r.createdAt)}</small>
     <div className="ts-register-actions"><button type="button" className="ts-register-primary" disabled={!!busy} onClick={()=>void act(r,true)}>Open discussion</button>{!r.readAt&&<button type="button" disabled={!!busy} onClick={()=>void act(r,false)}><Check size={15}/> Mark read</button>}</div>
    </div>
   </article>):<div className="ts-register-empty"><Bell size={26}/><strong>{unread?'No unread notifications':'No notifications'}</strong><p>New discussion activity will appear here.</p></div>}</div>
   <footer className="ts-register-pages"><button type="button" disabled={!cursors.length||!!busy} onClick={()=>setCursors(c=>c.slice(0,-1))}>Previous</button><small>Page {cursors.length+1}</small><button type="button" disabled={!shown.data.nextBefore||!!busy} onClick={()=>{const next=shown.data?.nextBefore;if(next)setCursors(c=>[...c,next]);}}>Next</button></footer>
  </>}
 </section>;
}
