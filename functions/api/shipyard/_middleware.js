import { authorisedAdmin, respond } from '../../_lib/shipyard.mjs';

// The pilot is private even on the default pages.dev hostname. Access at the
// custom domain is defence in depth, not a substitute for JWT verification.
// Keep this gate in place until a separately reviewed public launch.
export async function onRequest({ request, env, next }) {
  const identity = await authorisedAdmin(request, env);
  if (!identity) return respond({ ok: false, error: 'Private Shipyard pilot: access required' }, 403);
  return next();
}
