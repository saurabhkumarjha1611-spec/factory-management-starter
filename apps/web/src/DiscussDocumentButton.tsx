import {createContext,useContext} from 'react';
import {MessagesSquare} from 'lucide-react';
import './contextual-share.css';

export type DocumentKind='ORDER'|'RECEIPT'|'ISSUE'|'GRN'|'BOM'|'QC';
export type DocumentTarget={kind:DocumentKind;id:string};
export type ContextRequest=DocumentTarget & {key:number;userId:string} & ({origin?:'document';expectedDiscussionId?:never}|{origin:'register'|'notification';expectedDiscussionId:string});
export const discussionPermission:Record<DocumentKind,string>={
 ORDER:'production.view',RECEIPT:'production.view',ISSUE:'production.view',
 GRN:'inventory.view',BOM:'production.view',QC:'quality.view'
};
export const DiscussionContext=createContext<{permissions:string[];request:(target:DocumentTarget)=>void}|null>(null);

// Render only on existing record detail screens. No document metadata or number
// is trusted from the button; the chat API resolves the immutable ID.
export default function DiscussDocumentButton({kind,id}:DocumentTarget){
 const context=useContext(DiscussionContext);
 if(!context||!id||!context.permissions.includes(discussionPermission[kind]))return null;
 return <button type="button" className="secondary-btn ts-discuss-button" title="Share this ERP document in Team Syon Chat" onClick={()=>context.request({kind,id})}><MessagesSquare size={16} aria-hidden="true"/> Discuss</button>;
}
