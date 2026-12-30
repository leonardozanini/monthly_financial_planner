const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function invitationUrl(id, origin) {
  if (!uuid.test(id)) throw new Error('Convite inválido');
  const url = new URL('/', origin);
  url.searchParams.set('convite', id);
  return url.toString();
}

export function invitationId(search) {
  const id = new URLSearchParams(search).get('convite');
  return id && uuid.test(id) ? id : null;
}

export function withoutInvitation(href) {
  const url = new URL(href);
  url.searchParams.delete('convite');
  return url.toString();
}
