export const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
export async function apiFetch(path:string,init:RequestInit={}) {
  return fetch(`${API}${path}`,{...init,credentials:"include",headers:{...(init.body?{"Content-Type":"application/json"}:{}),...init.headers}});
}
export async function apiJson<T>(path:string,init:RequestInit={}):Promise<T> {
  const r=await apiFetch(path,init);const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(typeof data.error==="string"?data.error:`Request failed (${r.status})`);
  return data as T;
}
export type Role="ADMIN"|"MANAGEMENT"|"PRODUCTION"|"QUALITY"|"INVENTORY"|"DISPATCH"|"CLIENT";
export type ERPUser={id:string;name:string;email:string;role:Role;active:boolean;clientId:string|null;createdAt:string;lastLoginAt:string|null};
export type AuthData={user:ERPUser;permissions:string[]};
