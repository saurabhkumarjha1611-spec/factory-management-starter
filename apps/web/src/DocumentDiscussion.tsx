import {useEffect,useRef,useState} from 'react';
import {FileText,MessageSquare,RefreshCw,Send,Users,X,AtSign,Check} from 'lucide-react';
import {apiJson} from './api';
import type {ContextRequest} from './DiscussDocumentButton';
import type {VerifiedDocument,ShareTarget} from './ContextualSharePicker';
import './document-discussion.css';
import {discussionChanged} from './DiscussionNotifications';
import DiscussionWorkflowPanel,{type WorkflowSummary,type WorkflowCommand} from './DiscussionWorkflowPanel';

const base='/api/chat/discussion';
const errorText=(e:unknown)=>e instanceof Error?e.message:'Request failed';
const date=(d:string)=>new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const labels={ORDER:'Production Orders',RECEIPT:'Receipts from Production',ISSUE:'Issues for Production',GRN:'Goods Receipt Notes (GRN)',BOM:'Bills of Materials',QC:'Production Quality Inspection'};
type Thread=WorkflowSummary & {kind:VerifiedDocument['kind'];documentId:string;createdById:string;createdAt:string};
type Lookup={state:'empty'|'restricted';document:VerifiedDocument}|{state:'ready';document:VerifiedDocument;thread:Thread;isOwner:boolean};
type Participant=ShareTarget & {owner:boolean;available:boolean;joinedAt:string};
type Mention={id:string;name:string};
type Message={id:string;body:string;mentions?:Mention[]|null;createdAt:string;sender:{id:string;name:string}};
type Preference='ALL'|'IMPORTANT'|'NONE';
type Page={thread:Thread;document:VerifiedDocument;isOwner:boolean;unreadCount:number;notificationPreference:Preference;rows:Message[];members:Participant[];nextBefore:string|null};
type Candidates={rows:ShareTarget[];hasMore:boolean};
export type DiscussionDraft={text:string;requestId?:string;mentionIds?:string[]};
function uuid(){
 if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
function DocumentCard({document}:{document:VerifiedDocument}){
 return <div className="ts-context-doc"><FileText size={23} aria-hidden="true"/><div><small>{labels[document.kind]}</small><strong>{document.title}</strong>{document.detail&&<p>{document.detail}</p>}<small>{[document.status,document.quantity,document.result].filter(Boolean).join(' · ')}</small></div></div>;
}
function ParticipantPicker({threadId,busy,revision,onAdd}:{threadId:string;busy:boolean;revision:number;onAdd:(id:string)=>void}){
 const [q,setQ]=useState(''),[page,setPage]=useState(0),[retry,setRetry]=useState(0);
 const [result,setResult]=useState<{key:string;data?:Candidates;error?:string}|null>(null);
 const key=JSON.stringify([q,page,revision,retry]);
 useEffect(()=>{
  const c=new AbortController();const t=setTimeout(()=>{
   apiJson<Candidates>(`${base}/${encodeURIComponent(threadId)}/eligible?q=${encodeURIComponent(q.trim())}&page=${page}`,{signal:c.signal})
    .then(data=>{if(!c.signal.aborted)setResult({key,data});})
    .catch(e=>{if(!c.signal.aborted)setResult({key,error:errorText(e)});});
  },200);
  return()=>{clearTimeout(t);c.abort();};
 },[threadId,q,page,revision,retry,key]);
 const shown=result?.key===key?result:null;
 return <section className="ts-discussion-invites">
  <h4>Invite employees</h4>
  <p className="ts-context-instruction">Invited employees with ERP access can read the entire discussion history.</p>
  <input aria-label="Search eligible employees" placeholder="Search by name" value={q} maxLength={100} onChange={e=>{setQ(e.target.value);setPage(0);}} disabled={busy}/>
  {shown?.error?<p role="alert" className="ts-context-error">{shown.error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:!shown?.data?<p role="status" className="ts-context-instruction">Loading eligible employees…</p>:<>
   <div className="ts-discussion-list">{shown.data.rows.length?shown.data.rows.map(p=><div key={p.id}><span><strong>{p.name}</strong><small>{p.role}</small></span><button type="button" disabled={busy} onClick={()=>onAdd(p.id)}>Add</button></div>):<p className="ts-context-instruction">No matching eligible employees.</p>}</div>
   <div className="ts-context-pages"><button type="button" disabled={page===0||busy} onClick={()=>setPage(n=>n-1)}>Previous</button><small>Page {page+1}</small><button type="button" disabled={!shown.data.hasMore||busy} onClick={()=>setPage(n=>n+1)}>Next</button></div>
  </>}
 </section>;
}
function ThreadView({thread,userId,draft,onDraftChange,onRecheck,onCancel}:{thread:Thread;userId:string;draft:DiscussionDraft;onDraftChange:(d:DiscussionDraft)=>void;onRecheck:()=>void;onCancel:()=>void}){
 const [snapshot,setSnapshot]=useState<Page|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const [cursors,setCursors]=useState<string[]>([]),[participants,setParticipants]=useState(false),[busy,setBusy]=useState(false),[workflowOpen,setWorkflowOpen]=useState(false),[actionError,setActionError]=useState('');
 const operation=useRef<AbortController|null>(null),mounted=useRef(false),scroll=useRef<HTMLDivElement>(null);
 const [mentionOpen,setMentionOpen]=useState(false),[mentionSearch,setMentionSearch]=useState('');
 const mentionIds=draft.mentionIds??[];
 const readIds=useRef(new Set<string>());
 const before=cursors[cursors.length-1];const threadPath=`${base}/${encodeURIComponent(thread.id)}`;
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;operation.current?.abort();};},[]);
 useEffect(()=>{
  const c=new AbortController();let pending=false;
  setSnapshot(null);setError('');
  async function load(){
   if(pending||c.signal.aborted)return;pending=true;
   try{
    const r=await apiJson<Page>(`${threadPath}/messages${before?'?before='+encodeURIComponent(before):''}`,{signal:c.signal});
    if(c.signal.aborted)return;
    if(r.thread.id!==thread.id||r.document.kind!==thread.kind||r.document.id!==thread.documentId)throw new Error('Discussion identity could not be verified');
    const near=!scroll.current||scroll.current.scrollHeight-scroll.current.scrollTop-scroll.current.clientHeight<100;
    setSnapshot(r);setError('');
    if(!before&&near)requestAnimationFrame(()=>{if(!c.signal.aborted&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;});
   }catch(e){
    // Hide all discussion content after access/network failure, until revalidated.
    if(!c.signal.aborted){setSnapshot(null);setError(errorText(e));setParticipants(false);}
   }finally{pending=false;}
  }
  void load();const timer=setInterval(load,5000);
  let liveDelay:ReturnType<typeof setTimeout>|undefined;const changed=()=>{clearTimeout(liveDelay);liveDelay=setTimeout(load,400);};window.addEventListener('erp-chat-live',changed);
  return()=>{c.abort();clearInterval(timer);clearTimeout(liveDelay);window.removeEventListener('erp-chat-live',changed);};
 },[threadPath,thread.id,thread.kind,thread.documentId,before,revision]);
 // Only acknowledge message notifications for bubbles actually visible in the
 // foreground history viewport. Workflow notices require an explicit read/open.
 useEffect(()=>{
  if(!snapshot||participants||!scroll.current||typeof IntersectionObserver==='undefined')return;
  const c=new AbortController(),root=scroll.current,queue=new Set<string>();let timer:ReturnType<typeof setTimeout>|undefined,pending=false;
  async function flush(){
   if(pending||c.signal.aborted||document.visibilityState!=='visible'||!queue.size)return;
   const ids=[...queue].filter(id=>!readIds.current.has(id)).slice(0,30);
   if(!ids.length){queue.clear();return;}pending=true;
   try{
    const r=await apiJson<{count:number}>(threadPath+'/read',{method:'POST',body:JSON.stringify({messageIds:ids}),signal:c.signal});
    if(!c.signal.aborted){for(const id of ids){readIds.current.add(id);queue.delete(id);}if(readIds.current.size>600)readIds.current=new Set(ids);if(r.count)discussionChanged();}
   }catch{/* Next page poll retries; manual Mark read remains available. */}
   finally{pending=false;}
  }
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){const id=(entry.target as HTMLElement).dataset.messageId;if(id&&entry.isIntersecting&&document.visibilityState==='visible'&&!readIds.current.has(id))queue.add(id);else if(id&&!entry.isIntersecting)queue.delete(id);}
   clearTimeout(timer);timer=setTimeout(flush,250);
  },{root,threshold:0.25});
  const nodes=Array.from(root.querySelectorAll<HTMLElement>('[data-message-id]'));
  const observe=()=>{observer.disconnect();if(document.visibilityState==='visible')nodes.forEach(el=>observer.observe(el));else{queue.clear();clearTimeout(timer);}};
  observe();document.addEventListener('visibilitychange',observe);
  return()=>{c.abort();observer.disconnect();clearTimeout(timer);document.removeEventListener('visibilitychange',observe);};
 },[snapshot,participants,threadPath]);
 async function act(fn:(signal:AbortSignal)=>Promise<void>){
  if(operation.current||!snapshot)return;
  const c=new AbortController();operation.current=c;setBusy(true);setActionError('');
  try{await fn(c.signal);}catch(e){if(!c.signal.aborted&&mounted.current){setActionError(errorText(e));setRevision(n=>n+1);}}
  finally{if(!c.signal.aborted&&mounted.current){operation.current=null;setBusy(false);}}
 }
 async function send(){
  const text=draft.text.trim();if(!text||text.length>10000||!snapshot||operation.current||snapshot.thread.workflowStatus==='RESOLVED')return;
  const requestId=draft.requestId||uuid();
  // Persist retry token with the draft even if the panel is closed before response.
  onDraftChange({...draft,requestId});
  await act(async signal=>{
   await apiJson<Message>(threadPath+'/messages',{method:'POST',body:JSON.stringify({body:text,requestId,mentionIds}),signal});
   if(signal.aborted||!mounted.current)return;
   onDraftChange({text:''});setMentionOpen(false);setCursors([]);setRevision(n=>n+1);discussionChanged();
  });
 }
 async function changeWorkflow(command:WorkflowCommand){
  await act(async signal=>{
   await apiJson(threadPath+'/workflow',{method:'POST',body:JSON.stringify(command),signal});
   if(!signal.aborted&&mounted.current){setRevision(n=>n+1);discussionChanged();}
  });
 }
 async function changeMember(id:string,action:'add'|'remove'){
  if(!snapshot?.isOwner)return;
  if(action==='remove'&&!window.confirm('Remove this employee from the discussion? They will lose access immediately.'))return;
  await act(async signal=>{
   await apiJson(threadPath+'/members',{method:'POST',body:JSON.stringify({userId:id,action}),signal});
   if(!signal.aborted&&mounted.current){setRevision(n=>n+1);discussionChanged();}
  });
 }
 async function markAllRead(){
  await act(async signal=>{
   await apiJson(threadPath+'/read',{method:'POST',body:JSON.stringify({all:true}),signal});
   if(!signal.aborted&&mounted.current){setRevision(n=>n+1);discussionChanged();}
  });
 }
 async function preference(value:Preference){
  await act(async signal=>{
   await apiJson(threadPath+'/preferences',{method:'PATCH',body:JSON.stringify({notificationPreference:value}),signal});
   if(!signal.aborted&&mounted.current){setRevision(n=>n+1);discussionChanged();}
  });
 }
 function updateText(text:string){
  onDraftChange({text,mentionIds});
  const match=/(?:^|\s)@([^@\s]{0,40})$/.exec(text);
  if(match){setMentionOpen(true);setMentionSearch(match[1]);}
 }
 function chooseMention(id:string){
  if(!snapshot||mentionIds.includes(id)||mentionIds.length>=10||!snapshot.members.some(m=>m.id===id&&m.available&&m.id!==userId))return;
  // Trailing @query becomes an explicit recipient chip rather than an ambiguous string.
  onDraftChange({text:draft.text.replace(/(^|\s)@[^@\s]{0,40}$/,'$1'),mentionIds:[...mentionIds,id]});setMentionSearch('');setMentionOpen(false);
 }
 if(!snapshot)return <section className="ts-discussion-view"><div className="ts-context-heading"><h3>Document discussion</h3><button type="button" aria-label="Close discussion" onClick={onCancel}><X size={18}/></button></div>{error?<><p role="alert" className="ts-context-error">{error}</p><div className="ts-discussion-controls"><button type="button" onClick={()=>setRevision(n=>n+1)}>Retry</button><button type="button" onClick={onRecheck}>Check document access</button></div></>:<p role="status">Loading discussion…</p>}</section>;
 return <section className="ts-discussion-view ts-discussion-active">
  <div className="ts-context-heading"><h3>Document discussion</h3><div className="ts-discussion-controls"><button type="button" title="Refresh discussion" aria-label="Refresh discussion" disabled={busy} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={17}/></button><button type="button" title="Close discussion" aria-label="Close discussion" onClick={onCancel}><X size={18}/></button></div></div>
  <div className="ts-discussion-settings">
  <DocumentCard document={snapshot.document}/>
  <DiscussionWorkflowPanel thread={snapshot.thread} members={snapshot.members} userId={userId} isOwner={snapshot.isOwner} busy={busy} expanded={workflowOpen} onExpanded={setWorkflowOpen} onChange={command=>void changeWorkflow(command)}/>
  <div className="ts-discussion-controls"><button type="button" aria-expanded={participants} onClick={()=>setParticipants(v=>!v)}><Users size={16}/> Participants ({snapshot.members.length})</button><small>Invite-only · {snapshot.isOwner?'You manage access':'Participant'}</small></div>
  <div className="ts-discussion-preferences"><label className="ts-discussion-preference" title="Important only alerts for mentions, invitations, assignments, resolution and reopening. Muted still keeps unread activity.">Discussion alerts<select aria-label="Discussion notification preference" value={snapshot.notificationPreference} disabled={busy} onChange={e=>void preference(e.target.value as Preference)}><option value="ALL">All activity</option><option value="IMPORTANT">Important only</option><option value="NONE">Muted</option></select></label><button type="button" disabled={busy||snapshot.unreadCount===0} onClick={()=>void markAllRead()}><Check size={15}/> Mark discussion read{snapshot.unreadCount>0?' ('+snapshot.unreadCount+')':''}</button>{snapshot.unreadCount>0&&<span className="ts-discussion-unread">{snapshot.unreadCount>99?'99+':snapshot.unreadCount} unread</span>}</div>
  </div>
  {actionError&&<p className="ts-context-error" role="alert">{actionError}</p>}
  {participants?<div className="ts-discussion-participants">
   <div className="ts-discussion-list">{snapshot.members.map(m=><div key={m.id}><span><strong>{m.name}{m.id===userId?' (You)':''}</strong><small>{m.owner?'Owner · ':''}{m.role}{m.available?'':' · Access unavailable'}</small></span>{snapshot.isOwner&&!m.owner&&<button type="button" disabled={busy} onClick={()=>void changeMember(m.id,'remove')}>Remove</button>}</div>)}</div>
   {snapshot.isOwner&&<ParticipantPicker threadId={thread.id} busy={busy} revision={revision} onAdd={id=>void changeMember(id,'add')}/>}
   <button type="button" onClick={()=>setParticipants(false)}>Back to conversation</button>
  </div>:<>
   <div className="ts-context-pages"><button type="button" disabled={busy||!snapshot.nextBefore} onClick={()=>{const next=snapshot.nextBefore;if(next)setCursors(c=>[...c,next]);}}>Older messages</button><small>{before?'Earlier messages':'Latest messages'}</small><button type="button" disabled={busy||!before} onClick={()=>setCursors(c=>c.slice(0,-1))}>Newer</button></div>
   <div className="ts-discussion-history" ref={scroll} aria-label="Discussion messages">{snapshot.rows.length?snapshot.rows.map(m=><article key={m.id} data-message-id={m.sender.id===userId?undefined:m.id} className={m.sender.id===userId?'own':''}><small>{m.sender.id===userId?'You':m.sender.name} · {date(m.createdAt)}</small>{Array.isArray(m.mentions)&&m.mentions.length>0&&<div className="ts-mention-labels">{m.mentions.map(x=><span key={x.id} className={'ts-mention-chip'+(x.id===userId?' mentioned-me':'')}>@{x.id===userId?'You':x.name}</span>)}</div>}<p>{m.body}</p></article>):<p className="ts-context-instruction">No messages yet. Invite colleagues and start the discussion.</p>}</div>
   {snapshot.thread.workflowStatus==='RESOLVED'?<div className="ts-workflow-readonly">Resolved — new messages are disabled until reopened.{draft.text.trim()&&<p>Your unsent draft is retained.</p>}</div>:<div className="ts-mention-composer">
    <div className="ts-mention-toolbar"><button type="button" aria-expanded={mentionOpen} disabled={busy||mentionIds.length>=10} onClick={()=>{setMentionOpen(v=>!v);setMentionSearch('');}}><AtSign size={15}/> Mention</button>{mentionIds.map(id=><span className="ts-mention-chip" key={id}>@{snapshot.members.find(m=>m.id===id)?.name??'Unavailable employee'}<button type="button" aria-label="Remove mention" disabled={busy} onClick={()=>onDraftChange({text:draft.text,mentionIds:mentionIds.filter(x=>x!==id)})}><X size={12}/></button></span>)}</div>
    {mentionOpen&&<div className="ts-mention-picker"><input aria-label="Search participants to mention" placeholder="Find a participant" value={mentionSearch} onChange={e=>setMentionSearch(e.target.value)}/><div>{snapshot.members.filter(m=>m.available&&m.id!==userId&&!mentionIds.includes(m.id)&&m.name.toLowerCase().includes(mentionSearch.toLowerCase())).map(m=><button type="button" disabled={busy||mentionIds.length>=10} key={m.id} onClick={()=>chooseMention(m.id)}>{m.name}</button>)}</div><small>Select up to 10 current participants. Only selected mentions create mention alerts.</small></div>}
    <form className="ts-discussion-composer" onSubmit={e=>{e.preventDefault();void send();}}>
    <textarea aria-label="Discussion message" placeholder="Write a message about this document…" maxLength={10000} disabled={busy} rows={2} value={draft.text} onChange={e=>updateText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/>
    <button type="submit" aria-label="Send discussion message" disabled={busy||!draft.text.trim()}><Send size={18}/></button>
   </form></div>}
  </>}
 </section>;
}
export default function DocumentDiscussion({request,draft,onDraftChange,onCancel}:{request:ContextRequest;draft:DiscussionDraft;onDraftChange:(d:DiscussionDraft)=>void;onCancel:()=>void}){
 const [lookup,setLookup]=useState<Lookup|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[creating,setCreating]=useState(false);
 const action=useRef<AbortController|null>(null),heading=useRef<HTMLHeadingElement>(null);
 const identity=JSON.stringify({kind:request.kind,id:request.id});
 function checkIdentity(r:Lookup){
  if(r.document.kind!==request.kind||r.document.id!==request.id||r.state==='ready'&&(r.thread.kind!==request.kind||r.thread.documentId!==request.id))throw new Error('Document identity could not be verified');
  if((request.origin==='register'||request.origin==='notification')&&(r.state!=='ready'||r.thread.id!==request.expectedDiscussionId))throw new Error('Discussion unavailable. Return to the previous list and refresh.');
  return r;
 }
 useEffect(()=>{heading.current?.focus();return()=>action.current?.abort();},[]);
 useEffect(()=>{
  const c=new AbortController();setLookup(null);setError('');
  apiJson<Lookup>(base+'/open',{method:'POST',body:identity,signal:c.signal})
   .then(r=>{if(!c.signal.aborted)setLookup(checkIdentity(r));})
   .catch(e=>{if(!c.signal.aborted)setError(errorText(e));});
  return()=>c.abort();
 },[identity,retry]);
 async function create(){
  if(request.origin==='register'||request.origin==='notification'||action.current||lookup?.state!=='empty')return;
  const c=new AbortController();action.current=c;setCreating(true);setError('');
  try{const r=await apiJson<Lookup>(base+'/create',{method:'POST',body:identity,signal:c.signal});if(!c.signal.aborted)setLookup(checkIdentity(r));}
  catch(e){if(!c.signal.aborted){setError(errorText(e));setLookup(null);}}
  finally{if(!c.signal.aborted){action.current=null;setCreating(false);}}
 }
 if(lookup?.state==='ready')return <ThreadView key={lookup.thread.id} thread={lookup.thread} userId={request.userId} draft={draft} onDraftChange={onDraftChange} onRecheck={()=>setRetry(n=>n+1)} onCancel={onCancel}/>;
 return <section className="ts-discussion-view"><div className="ts-context-heading"><h3 ref={heading} tabIndex={-1}>Document discussion</h3><button type="button" aria-label="Close discussion" onClick={onCancel}><X size={18}/></button></div>
  {error?<><p role="alert" className="ts-context-error">{error}</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></>:!lookup?<p role="status">Checking document and discussion access…</p>:<>
   <DocumentCard document={lookup.document}/>
   {lookup.state==='restricted'?<><p className="ts-context-instruction">This document has an invite-only discussion. Ask an existing discussion owner to add you. Sharing the ERP document in ordinary chat is still available.</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Check access again</button></>:<>
    <div className="ts-discussion-start"><MessageSquare size={30}/><h4>Start a dedicated discussion</h4><p>Keep messages together for this ERP record. You will be the owner and can invite employees with the required document access.</p><button type="button" className="ts-discussion-primary" disabled={creating} onClick={()=>void create()}>{creating?'Creating…':'Create discussion'}</button></div>
   </>}
  </>}
 </section>;
}
