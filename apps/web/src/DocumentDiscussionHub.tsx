import {useState} from 'react';
import {ArrowLeft,MessagesSquare,Share2} from 'lucide-react';
import ContextualSharePicker,{type TargetTab,type ShareTarget,type VerifiedDocument} from './ContextualSharePicker';
import DocumentDiscussion,{type DiscussionDraft} from './DocumentDiscussion';
import type {ContextRequest} from './DiscussDocumentButton';

// Dedicated discussion is the default; retain the E.4A contextual share flow.
export default function DocumentDiscussionHub({request,busy,draft,onDraftChange,onCancel,onChoose}:{request:ContextRequest;busy:boolean;draft:DiscussionDraft;onDraftChange:(d:DiscussionDraft)=>void;onCancel:()=>void;onChoose:(tab:TargetTab,recipient:ShareTarget,doc:VerifiedDocument,signal:AbortSignal)=>Promise<void>}){
 const [mode,setMode]=useState<'discussion'|'share'>('discussion');
 if(request.origin==='register'||request.origin==='notification')return <section className="ts-discussion-hub" aria-label="ERP document discussion">
  <div className="ts-register-back"><button type="button" onClick={onCancel}><ArrowLeft size={16}/> {request.origin==='notification'?'Back to notifications':'Back to discussions'}</button></div>
  <DocumentDiscussion request={request} draft={draft} onDraftChange={onDraftChange} onCancel={onCancel}/>
 </section>;
 return <section className="ts-discussion-hub" aria-label="ERP document communication">
  <div className="ts-discussion-mode"><button type="button" aria-pressed={mode==='discussion'} disabled={busy} onClick={()=>setMode('discussion')}><MessagesSquare size={16}/> Discussion</button><button type="button" disabled={busy} aria-pressed={mode==='share'} onClick={()=>setMode('share')}><Share2 size={16}/> Share in chat</button></div>
  {mode==='discussion'?<DocumentDiscussion request={request} draft={draft} onDraftChange={onDraftChange} onCancel={onCancel}/>:<ContextualSharePicker request={request} busy={busy} onCancel={onCancel} onChoose={onChoose}/>}
 </section>;
}
