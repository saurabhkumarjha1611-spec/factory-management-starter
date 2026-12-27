import {useEffect,useState} from 'react';
import {ChevronDown,ChevronUp,History} from 'lucide-react';
import {apiJson} from './api';
import './discussion-workflow.css';

export type WorkflowStatus='OPEN'|'IN_PROGRESS'|'RESOLVED';
export const workflowLabels:Record<WorkflowStatus,string>={OPEN:'Open',IN_PROGRESS:'In progress',RESOLVED:'Resolved'};
export type WorkflowSummary={id:string;workflowStatus:WorkflowStatus;workflowVersion:number;assigneeId:string|null;assignee:{id:string;name:string}|null;resolvedAt:string|null;resolvedById:string|null;resolvedBy:{id:string;name:string}|null;resolutionNote:string|null};
export type WorkflowCommand={expectedVersion:number}&({action:'assign';assigneeId:string}|{action:'unassign'|'start'}|{action:'resolve'|'reopen';note:string});
type Member={id:string;name:string;available:boolean};
type Event={id:string;action:'ASSIGN'|'UNASSIGN'|'START'|'RESOLVE'|'REOPEN'|'ASSIGNEE_REMOVED'|'CREATE'|'MEMBER_ADDED'|'MEMBER_REMOVED';previousStatus:WorkflowStatus;nextStatus:WorkflowStatus;previousAssigneeName:string|null;nextAssigneeName:string|null;targetName:string|null;note:string|null;createdAt:string;actor:{id:string;name:string}};
type HistoryPage={rows:Event[];nextBefore:string|null};
const date=(d:string)=>new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const errorText=(e:unknown)=>e instanceof Error?e.message:'Request failed';
export function WorkflowBadge({status}:{status:WorkflowStatus}){return <span className={'ts-workflow-badge '+status.toLowerCase()}>{workflowLabels[status]}</span>;}
function eventTitle(e:Event){
 switch(e.action){
  case 'CREATE':return 'Discussion created';
  case 'MEMBER_ADDED':return 'Participant invited: '+(e.targetName??'Employee');
  case 'MEMBER_REMOVED':return 'Participant removed: '+(e.targetName??'Employee');
  case 'ASSIGN':return 'Assigned to '+(e.nextAssigneeName??'participant');
  case 'UNASSIGN':return 'Unassigned '+(e.previousAssigneeName??'participant');
  case 'ASSIGNEE_REMOVED':return 'Assignment cleared — participant removed';
  case 'START':return 'Marked in progress';
  case 'RESOLVE':return 'Resolved';
  case 'REOPEN':return 'Reopened';
 }
}
function WorkflowHistory({thread}:{thread:WorkflowSummary}){
 const [cursors,setCursors]=useState<string[]>([]),[refresh,setRefresh]=useState(0);
 const [result,setResult]=useState<{key:string;data?:HistoryPage;error?:string}|null>(null);
 const before=cursors[cursors.length-1],key=JSON.stringify([thread.id,thread.workflowVersion,before,refresh]);
 useEffect(()=>{
  const c=new AbortController();
  apiJson<HistoryPage>('/api/chat/discussion/'+encodeURIComponent(thread.id)+'/workflow'+(before?'?before='+encodeURIComponent(before):''),{signal:c.signal})
   .then(data=>{if(!c.signal.aborted)setResult({key,data});}).catch(e=>{if(!c.signal.aborted)setResult({key,error:errorText(e)});});
  return()=>c.abort();
 },[thread.id,before,key]);
 const shown=result?.key===key?result:null;
 return <div className="ts-workflow-history" aria-label="Discussion activity and audit history">
  {shown?.error?<p role="alert" className="ts-context-error">{shown.error} <button type="button" onClick={()=>{setCursors([]);setRefresh(n=>n+1);}}>Retry</button></p>:!shown?.data?<small role="status">Loading discussion activity…</small>:<>
   {shown.data.rows.length?shown.data.rows.map(e=><article key={e.id}><strong>{eventTitle(e)}</strong><small>{e.actor.name} · {date(e.createdAt)}</small>{e.previousStatus!==e.nextStatus&&<small>{workflowLabels[e.previousStatus]} → {workflowLabels[e.nextStatus]}</small>}{e.note&&<p>{e.note}</p>}</article>):<small>No recorded activity yet.</small>}
   <div className="ts-context-pages"><button type="button" disabled={!cursors.length} onClick={()=>setCursors(c=>c.slice(0,-1))}>Newer</button><small>Page {cursors.length+1}</small><button type="button" disabled={!shown.data.nextBefore} onClick={()=>{if(shown.data?.nextBefore)setCursors(c=>[...c,shown.data!.nextBefore!]);}}>Older</button></div>
  </>}
 </div>;
}

export default function DiscussionWorkflowPanel({thread,members,userId,isOwner,busy,expanded,onExpanded,onChange}:{thread:WorkflowSummary;members:Member[];userId:string;isOwner:boolean;busy:boolean;expanded:boolean;onExpanded:(value:boolean)=>void;onChange:(command:WorkflowCommand)=>void}){
 const [history,setHistory]=useState(false);
 // Capture the workflow version when editing so a polling update cannot
 // silently turn an old confirmation into a new command.
 const [editing,setEditing]=useState<{action:'resolve'|'reopen'|'assign';version:number;value:string}|null>(null);
 const closed=thread.workflowStatus==='RESOLVED',canTransition=isOwner||thread.assigneeId===userId;
 const unavailable=thread.assigneeId&&!members.some(m=>m.id===thread.assigneeId&&m.available);
 const stale=editing!==null&&editing.version!==thread.workflowVersion;
 function submit(){
  if(!editing||stale||busy)return;
  if(editing.action==='assign'){
   if(!isOwner||closed||!members.some(m=>m.id===editing.value&&m.available))return;
   onChange({action:'assign',assigneeId:editing.value,expectedVersion:editing.version});
  }else{
   if(!canTransition||!editing.value.trim()||(editing.action==='reopen'?!closed:closed))return;
   onChange({action:editing.action,note:editing.value.trim(),expectedVersion:editing.version});
  }
 }
 return <section className="ts-workflow-panel" aria-label="Discussion workflow">
  <div className="ts-workflow-summary">
   <div><WorkflowBadge status={thread.workflowStatus}/><small className="ts-workflow-assignee">Assigned to: <strong>{thread.assigneeId===userId?'You':thread.assignee?.name??'Unassigned'}</strong>{unavailable?' · Access unavailable':''}</small></div>
   <button type="button" aria-expanded={expanded} onClick={()=>{onExpanded(!expanded);setEditing(null);}}>{expanded?'Hide workflow':'Workflow'} {expanded?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button>
  </div>
  {closed&&<div className="ts-workflow-resolution"><strong>Resolution</strong><p>{thread.resolutionNote}</p><small>{thread.resolvedBy?.name??'Employee'}{thread.resolvedAt?' · '+date(thread.resolvedAt):''}</small></div>}
  {expanded&&<div className="ts-workflow-expanded">
   <div className="ts-workflow-actions">
    {isOwner&&!closed&&<><button type="button" disabled={busy} onClick={()=>setEditing({action:'assign',version:thread.workflowVersion,value:thread.assigneeId??''})}>{thread.assigneeId?'Reassign':'Assign'}</button>{thread.assigneeId&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm('Clear the current assignment?'))onChange({action:'unassign',expectedVersion:thread.workflowVersion});}}>Unassign</button>}</>}
    {canTransition&&!closed&&<>{thread.workflowStatus==='OPEN'&&<button type="button" disabled={busy} onClick={()=>onChange({action:'start',expectedVersion:thread.workflowVersion})}>Start work</button>}<button type="button" disabled={busy} onClick={()=>setEditing({action:'resolve',version:thread.workflowVersion,value:''})}>Resolve</button></>}
    {canTransition&&closed&&<button type="button" disabled={busy} onClick={()=>setEditing({action:'reopen',version:thread.workflowVersion,value:''})}>Reopen</button>}
    <button type="button" aria-expanded={history} onClick={()=>setHistory(v=>!v)}><History size={15}/> {history?'Hide activity':'Activity / audit'}</button>
   </div>
   {editing&&<div className="ts-workflow-edit">
    {stale?<p role="alert" className="ts-context-error">Workflow changed. Cancel and choose the action again.</p>:editing.action==='assign'?<label>Assign to an eligible participant<select aria-label="Assign to participant" disabled={busy} value={editing.value} onChange={e=>setEditing({...editing,value:e.target.value})}><option value="">Select participant</option>{members.filter(m=>m.available).map(m=><option key={m.id} value={m.id}>{m.name}{m.id===userId?' (You)':''}</option>)}</select></label>:<label>{editing.action==='resolve'?'Resolution remarks (required)':'Reason for reopening (required)'}<textarea rows={3} maxLength={2000} disabled={busy} value={editing.value} onChange={e=>setEditing({...editing,value:e.target.value})}/></label>}
    <div className="ts-workflow-actions"><button type="button" disabled={busy} onClick={()=>setEditing(null)}>Cancel</button><button className="ts-discussion-primary" type="button" disabled={busy||stale||!editing.value.trim()||(editing.action==='assign'&&!members.some(m=>m.id===editing.value&&m.available))} onClick={submit}>{editing.action==='assign'?'Confirm assignment':editing.action==='resolve'?'Confirm resolution':'Confirm reopening'}</button></div>
   </div>}
   {history&&<WorkflowHistory thread={thread}/>}
  </div>}
 </section>;
}
