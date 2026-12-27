import {useEffect,useRef,useState} from 'react';
import {MessagesSquare,X,Maximize2,Minimize2} from 'lucide-react';
import {API,apiJson} from './api';
import ChatPanel from './ChatPanel';
import DiscussionRegister,{type RegisterTarget} from './DiscussionRegister';
import type {ContextRequest} from './DiscussDocumentButton';
import MessagingPage from './MessagingPage';
import DiscussionNotifications from './DiscussionNotifications';
import './floating-messages.css';
import './communication-refinement.css';
const tabs=['Chats','Inbox','Compose Message','Sent Messages','Archived Messages'];
export default function FloatingMessages({userId,onOpenDocument,onOpenDiscussion,contextRequest,onContextConsumed}:{userId:string;onOpenDocument:(kind:string,id:string)=>void;onOpenDiscussion:(target:RegisterTarget)=>boolean;contextRequest:ContextRequest|null;onContextConsumed:(key:number)=>void}){
 const [open,setOpen]=useState(false),[mode,setMode]=useState('Chats'),[count,setCount]=useState<number|null>(null),[notice,setNotice]=useState(false),[failed,setFailed]=useState(false);
 const [connected,setConnected]=useState(false);
 const [discussionCount,setDiscussionCount]=useState<number|null>(null),[discussionFailed,setDiscussionFailed]=useState(false),[discussionNotice,setDiscussionNotice]=useState(false);
 const previousDiscussion=useRef<number|null>(null);
 useEffect(()=>{const stream=new EventSource(`${API}/api/chat/events`,{withCredentials:true});
 const update=()=>window.dispatchEvent(new Event('erp-chat-live'));
 stream.addEventListener('ready',()=>{setConnected(true);update();});stream.addEventListener('change',update);stream.onerror=()=>setConnected(false);
 return()=>{stream.close();};},[userId]);
 const [maximized,setMaximized]=useState(false);
 const previous=useRef<number|null>(null), launcher=useRef<HTMLButtonElement>(null), close=useRef<HTMLButtonElement>(null);
 useEffect(()=>{let active=true;let pending=false;const controller=new AbortController();
 async function poll(){if(pending||!active)return;pending=true;try{const [formal,chat]=await Promise.all([apiJson<{count:number}>('/api/messages/unread-count',{signal:controller.signal}),apiJson<{count:number;notificationCount:number}>('/api/chat/unread-count',{signal:controller.signal})]);const r={count:formal.count+chat.count};if(!active)return;const alertCount=formal.count+chat.notificationCount;if(previous.current!==null&&alertCount>previous.current)setNotice(true);previous.current=alertCount;setCount(r.count);setFailed(false);}catch{if(active)setFailed(true);}finally{pending=false;}}
 const refresh=()=>{void poll();};void poll();const timer=window.setInterval(refresh,3000);window.addEventListener('focus',refresh);window.addEventListener('erp-chat-live',refresh);window.addEventListener('erp-messages-changed',refresh);return()=>{active=false;controller.abort();clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('erp-chat-live',refresh);window.removeEventListener('erp-messages-changed',refresh);};},[userId]);
 useEffect(()=>{let active=true,pending=false;const c=new AbortController();let scheduled:ReturnType<typeof setTimeout>|undefined;
  async function poll(){if(!active||pending)return;pending=true;try{
   const r=await apiJson<{count:number;notificationCount:number}>('/api/chat/discussion/notifications/unread-count',{signal:c.signal});
   if(!active)return;
   if(previousDiscussion.current!==null&&r.notificationCount>previousDiscussion.current)setDiscussionNotice(true);
   previousDiscussion.current=r.notificationCount;setDiscussionCount(r.count);setDiscussionFailed(false);
  }catch{if(active){setDiscussionFailed(true);setDiscussionCount(null);setDiscussionNotice(false);previousDiscussion.current=null;}}finally{pending=false;}}
  const refresh=()=>{clearTimeout(scheduled);scheduled=setTimeout(poll,350);};
  void poll();const timer=window.setInterval(poll,5000);
  window.addEventListener('focus',refresh);window.addEventListener('erp-chat-live',refresh);window.addEventListener('erp-discussion-changed',refresh);
  return()=>{active=false;c.abort();clearInterval(timer);clearTimeout(scheduled);window.removeEventListener('focus',refresh);window.removeEventListener('erp-chat-live',refresh);window.removeEventListener('erp-discussion-changed',refresh);};
 },[userId]);
 useEffect(()=>{if(!discussionNotice)return;const timer=window.setTimeout(()=>setDiscussionNotice(false),6000);return()=>clearTimeout(timer);},[discussionNotice]);
 useEffect(()=>{const beat=()=>{void apiJson('/api/chat/heartbeat',{method:'POST',body:'{}'}).catch(()=>{});};beat();const t=setInterval(beat,15000);return()=>clearInterval(t);},[userId]);
 useEffect(()=>{if(!notice)return;const timer=window.setTimeout(()=>setNotice(false),6000);return()=>clearTimeout(timer);},[notice]);
 useEffect(()=>{if(open&&!contextRequest)close.current?.focus();},[open]);
 useEffect(()=>{if(contextRequest){setOpen(true);setMode(contextRequest.origin==='notification'?'Notifications':contextRequest.origin==='register'?'Discussions':'Chats');setNotice(false);setDiscussionNotice(false);}},[contextRequest]);
 function cancelContext(){if(contextRequest)onContextConsumed(contextRequest.key);}
 function hide(){cancelContext();setOpen(false);launcher.current?.focus();}
 const registerThread=mode==='Discussions'&&contextRequest?.origin==='register';
 const notificationThread=mode==='Notifications'&&contextRequest?.origin==='notification';
 const chatVisible=mode==='Chats'||registerThread||notificationThread;
 const registerVisible=mode==='Discussions'&&!registerThread;
 const notificationVisible=mode==='Notifications'&&!notificationThread;
 const announcementVisible=mode!=='Chats'&&mode!=='Discussions'&&mode!=='Notifications';
 const total=count===null&&discussionCount===null?null:(count??0)+(discussionCount??0);
 function switchSection(section:string){cancelContext();setDiscussionNotice(false);setMode(section==='Announcements'?'Inbox':section);}
 function openRecord(kind:string,id:string){onOpenDocument(kind,id);hide();}
 return <div className="floating-communication" onKeyDown={e=>{if(e.key==='Escape'&&open){e.stopPropagation();hide();}}}>
 {discussionNotice&&!open&&<div className="floating-message-toast" role="status">New discussion activity <button onClick={()=>{setMode('Notifications');setOpen(true);setDiscussionNotice(false);}}>Open</button></div>}
 {notice&&!open&&!discussionNotice&&<div className="floating-message-toast" role="status">New unread messages <button onClick={()=>{setOpen(true);setNotice(false);}}>Open</button></div>}
 <section id="floating-message-panel" className={"floating-message-panel"+(maximized?" maximized":"")} hidden={!open} aria-label="Message Centre"><header><strong>Team Syon Chat <small className="ts-live-status">{connected?"Live":"Polling fallback"}</small></strong><button onClick={()=>setMaximized(v=>!v)} aria-label={maximized?"Restore":"Maximize"} title={maximized?"Restore":"Maximize"}>{maximized?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button><button ref={close} onClick={hide} aria-label="Close messages"><X size={20}/></button></header><nav aria-label="Message folders">{["Chats","Discussions","Notifications","Announcements"].map(t=><button key={t} aria-pressed={t==="Announcements"?announcementVisible:mode===t} onClick={()=>switchSection(t)}>{t}{t==="Notifications"&&discussionCount!==null&&discussionCount>0&&<span className="ts-floating-discussion-count"> {discussionCount>99?"99+":discussionCount}</span>}</button>)}</nav>{announcementVisible&&<nav aria-label="Announcement folders">{tabs.filter(t=>t!=="Chats").map(t=><button key={t} aria-pressed={mode===t} onClick={()=>setMode(t)}>{t==='Inbox'?'Formal inbox':t==='Compose Message'?'Compose notice':t==='Sent Messages'?'Sent':t==='Archived Messages'?'Archive':t}</button>)}</nav>}{(failed||discussionFailed)&&<p className="floating-message-error" role="status">{discussionFailed?"Discussion notification count unavailable; retrying.":"Unread count unavailable; retrying automatically."}</p>}<div className="floating-message-content"><div className="ts-chat-host" hidden={!chatVisible}><ChatPanel userId={userId} active={open&&chatVisible} contextRequest={contextRequest} onContextConsumed={onContextConsumed} onOpenDocument={openRecord}/></div><div className="ts-discussion-register-host" hidden={!registerVisible}><DiscussionRegister active={open&&registerVisible} onOpenDiscussion={onOpenDiscussion} onOpenDocument={openRecord}/></div><div className="ts-notification-host" hidden={!notificationVisible}><DiscussionNotifications active={open&&notificationVisible} onOpenDiscussion={onOpenDiscussion}/></div>{open&&announcementVisible&&<MessagingPage key={userId+mode} mode={mode} userId={userId} onNavigate={setMode}/>}</div></section>
 <button ref={launcher} className="floating-message-launcher" aria-label={`Messages${total===null?'':`, ${total} unread`}${failed||discussionFailed?', count may be stale':''}`} aria-expanded={open} aria-controls="floating-message-panel" title="Internal messages" onClick={()=>{if(open)hide();else{setOpen(true);setNotice(false);setDiscussionNotice(false);}}}><MessagesSquare size={25}/>{total!==null&&total>0&&<span className="floating-message-count">{total>99?'99+':total}</span>}</button>
 </div>;
}
