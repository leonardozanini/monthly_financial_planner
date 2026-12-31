export function authStorageKey(url){
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

export function clearStoredAuth(storage,key){
  if(!storage||!key)return false;
  try{
    for(const suffix of ['', '-code-verifier', '-user'])storage.removeItem(key+suffix);
    return true;
  }catch{return false}
}

export function missingSession(error){
  return error?.name==='AuthSessionMissingError'||
    ['session_not_found','refresh_token_not_found','refresh_token_already_used','bad_jwt'].includes(error?.code)||
    error?.status===404;
}

// An empty membership result can also be caused by an expired/revoked session.
export async function verifyEmptyMembership(client,userId){
  try{
    const {data,error}=await client.auth.refreshSession();
    if(error)return missingSession(error)||[400,401,403].includes(error.status)?'expired':'unavailable';
    return data?.session?.user?.id===userId?'valid':'expired';
  }catch{return 'unavailable'}
}
