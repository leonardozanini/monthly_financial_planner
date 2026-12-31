// Membership is checked against the database, never against cached JWT roles.
export async function checkSpaceAccess(client, userId, spaceId, expectedRole) {
  const {data,error}=await client.from('space_members')
    .select('role').eq('user_id',userId).eq('space_id',spaceId).maybeSingle();
  if(error)return 'unavailable';
  if(!data)return 'revoked';
  return data.role===expectedRole?'allowed':'changed';
}

export function authTransition(event,session,currentUserId) {
  if(event==='SIGNED_OUT')return currentUserId?'clear':'none';
  if(session?.user?.id&&currentUserId&&session.user.id!==currentUserId)return 'clear';
  if(session?.user?.id&&!currentUserId)return 'boot';
  return 'none';
}

