import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import "./sidebar-search.css";
export type MenuEntry={label:string;page:string;group:string};
const aliases:Record<string,string>={
 "Goods Receipts":"GRN purchase receipt", "Create Goods Receipt":"GRN purchase receipt", "GRN Approvals":"purchase approval",
 "Bills of Materials":"BOM recipe", "Create BOM":"bill of materials recipe", "Production Orders":"PO manufacturing", "Create Production Order":"PO manufacturing",
 "Issues for Production":"PMI material issue", "Create Issue for Production":"PMI material issue", "Receipts from Production":"PRD production receipt", "Create Receipt from Production":"PRD production receipt",
 "Batch Traceability":"genealogy recall", "Historical Genealogy":"trace reconciliation", "Pending QC":"quality inspection", "Item Master":"materials products", "FEFO Allocation":"first expiry first out batch selection", "FEFO Override History":"audit deviation", "Expiring Soon":"shelf life expiry"
};
export function rankMenus(entries:MenuEntry[],query:string){
 const q=query.trim().toLowerCase(); if(!q)return [];
 return entries.map(entry=>{const label=entry.label.toLowerCase();const hay=(entry.label+" "+entry.group+" "+(aliases[entry.label]||"")).toLowerCase();return {entry,score:q.split(/\s+/).every(t=>hay.includes(t))?(label===q?0:label.startsWith(q)?1:label.includes(q)?2:3):99};}).filter(x=>x.score<99).sort((a,b)=>a.score-b.score||a.entry.label.localeCompare(b.entry.label)).map(x=>x.entry);
}
function highlight(label:string,query:string){const q=query.trim().toLowerCase();const i=q?label.toLowerCase().indexOf(q):-1;return i<0?label:<>{label.slice(0,i)}<mark>{label.slice(i,i+q.length)}</mark>{label.slice(i+q.length)}</>;}
export default function SidebarSearch({entries,onNavigate,onReveal}:{entries:MenuEntry[];onNavigate:(entry:MenuEntry)=>void;onReveal:()=>void}){
 const [query,setQuery]=useState("");const [open,setOpen]=useState(false);const [active,setActive]=useState(0);const [recent,setRecent]=useState<string[]>([]);
 const input=useRef<HTMLInputElement>(null);const root=useRef<HTMLDivElement>(null);
 const matches=query.trim()?rankMenus(entries,query):recent.map(p=>entries.find(e=>e.page===p)).filter((e):e is MenuEntry=>!!e);
 const results=matches.slice(0,10);const index=Math.min(active,Math.max(0,results.length-1));
 function choose(entry:MenuEntry){setRecent(old=>[entry.page,...old.filter(p=>p!==entry.page)].slice(0,5));setQuery("");setOpen(false);setActive(0);input.current?.blur();onNavigate(entry);}
 useEffect(()=>{function shortcut(e:KeyboardEvent){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();onReveal();setOpen(true);requestAnimationFrame(()=>input.current?.focus());}}window.addEventListener("keydown",shortcut);return()=>window.removeEventListener("keydown",shortcut);},[onReveal]);
 useEffect(()=>{if(open)root.current?.querySelector('[data-selected="true"]')?.scrollIntoView({block:"nearest"});},[open,index]);
 return <div className="sidebar-search" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null)){setOpen(false);setQuery("");setActive(0);}}}>
 <div className="sidebar-search-field"><Search size={15}/><input ref={input} aria-label="Search ERP menu" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls="sidebar-search-results" aria-activedescendant={open&&results.length?`sidebar-option-${index}`:undefined} placeholder="Search menu…" value={query} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setActive(0);setOpen(true);}} onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();setOpen(false);setQuery("");setActive(0);input.current?.blur();}else if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();setOpen(true);setActive(Math.max(0,Math.min(results.length-1,index+(e.key==="ArrowDown"?1:-1))));}else if(e.key==="Enter"&&open&&results[index]){e.preventDefault();choose(results[index]);}}}/>{query?<button type="button" aria-label="Clear search" onClick={()=>{setQuery("");setActive(0);input.current?.focus();}}><X size={14}/></button>:<kbd>Ctrl K</kbd>}</div>
 {open&&<div className="sidebar-search-panel"><div className="sidebar-search-caption" aria-live="polite">{query.trim()?`${matches.length} matching menus`:"Recently opened via search"}</div><div role="listbox" id="sidebar-search-results" className="sidebar-search-results">{results.map((entry,i)=><div role="option" aria-selected={i===index} data-selected={i===index} id={`sidebar-option-${i}`} key={entry.page} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(entry)} className="sidebar-search-option"><strong>{highlight(entry.label,query)}</strong><small>{entry.group}</small></div>)}</div>{!results.length&&<p>{query.trim()?"No matching accessible menu.":"Type a menu name or abbreviation."}</p>}{matches.length>10&&<p>Showing 10 results. Refine your search.</p>}</div>}
 </div>;
}
