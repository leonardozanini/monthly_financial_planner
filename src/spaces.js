export async function loadUserSpaces(supabase,user) {
  const read=()=>supabase.from('space_members')
    .select('space_id,role,created_at,spaces(name,currency,locale)')
    .eq('user_id',user.id).order('created_at',{ascending:true});
  let membership=await read();
  if(membership.error)throw membership.error;
  const email=user.email?.trim().toLowerCase();
  if(email){
    const pending=await supabase.from('space_invites').select('id,space_id,role').eq('email',email);
    if(pending.error)throw pending.error;
    for(const invite of pending.data||[]){
      const already=(membership.data||[]).some(m=>m.space_id===invite.space_id);
      if(!already){
        const joined=await supabase.from('space_members').insert({
          space_id:invite.space_id,user_id:user.id,role:invite.role
        });
        if(joined.error)continue;
      }
      await supabase.from('space_invites').delete().eq('id',invite.id).eq('space_id',invite.space_id);
    }
    if(pending.data?.length){
      membership=await read();
      if(membership.error)throw membership.error;
    }
  }
  return membership.data||[];
}
export function preferredSpace(userId) {
  try{return localStorage.getItem('selected-space:'+userId)}catch{return null}
}
export function rememberSpace(userId,spaceId) {
  try{localStorage.setItem('selected-space:'+userId,spaceId)}catch{}
}
