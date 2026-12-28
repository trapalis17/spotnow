import AsyncStorage from '@react-native-async-storage/async-storage';

const url=process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/,'')||'';
const TOKEN_KEY='spotnow:backend:session:v1';
export const backendEnabled=Boolean(url);

export class BackendRequestError extends Error {
  constructor(public readonly status:number,message:string){super(message);this.name='BackendRequestError';}
}
export type BackendUser={id:string;email:string;name:string;role:'user'|'venue_owner'|'admin';createdAt:string};
type AuthResponse={token:string;expiresAt:string;user:BackendUser};

/**
 * The remote API is opt-in. The existing offline demo remains unchanged without
 * EXPO_PUBLIC_API_URL. Only a public base URL belongs in EXPO_PUBLIC_*.
 */
export async function getBackendSessionToken():Promise<string|null>{
 return backendEnabled?AsyncStorage.getItem(TOKEN_KEY):null;
}
export async function clearBackendSessionToken():Promise<void>{await AsyncStorage.removeItem(TOKEN_KEY);}
export async function hasBackendSession():Promise<boolean>{return Boolean(await getBackendSessionToken());}

export async function backendRequest<T>(
 path:string,{method='GET',body,auth=true}:{method?:'GET'|'POST'|'PUT'|'PATCH'|'DELETE';body?:unknown;auth?:boolean}={}
):Promise<T>{
 if(!backendEnabled)throw new BackendRequestError(0,'The backend URL is not configured');
 const token=auth?await getBackendSessionToken():null;
 if(auth&&!token)throw new BackendRequestError(401,'Please log in');
 const response=await fetch(url+path,{
  method,
  headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 });
 let payload:unknown=null;
 try{payload=await response.json();}catch{}
 if(!response.ok){
  const message=payload&&typeof payload==='object'&&'error' in payload&&typeof payload.error==='string'
   ?payload.error:'API request failed ('+response.status+')';
  throw new BackendRequestError(response.status,message);
 }
 return payload as T;
}
export async function registerBackendAccount(
 name:string,email:string,password:string,accountType:'user'|'venue_owner'='user'
):Promise<AuthResponse>{
 const result=await backendRequest<AuthResponse>('/auth/register',{
  method:'POST',body:{name,email,password,accountType},auth:false
 });
 await AsyncStorage.setItem(TOKEN_KEY,result.token);
 return result;
}
export async function loginBackendAccount(email:string,password:string):Promise<AuthResponse>{
 const result=await backendRequest<AuthResponse>('/auth/login',{
  method:'POST',body:{email,password},auth:false
 });
 await AsyncStorage.setItem(TOKEN_KEY,result.token);
 return result;
}
export async function logoutBackendAccount():Promise<void>{
 try{
  if(await hasBackendSession())await backendRequest('/auth/logout',{method:'POST'});
 }finally{await clearBackendSessionToken();}
}
export async function backendAccount():Promise<BackendUser>{
 const result=await backendRequest<{user:BackendUser}>('/auth/me');
 return result.user;
}
