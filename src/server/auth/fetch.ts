/**
 * On our own server the sign-in service runs beside the app, so server-side calls go straight
 * to it (AUTH_INTERNAL_URL) instead of out to the public address and back.
 * With hosted Supabase the setting is absent and this is plain fetch.
 */
export const authFetch: typeof fetch = (input, init) => {
  const internal = process.env.AUTH_INTERNAL_URL;
  const publicBase = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`;
  if (!internal) return fetch(input, init);
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (!url.startsWith(publicBase)) return fetch(input, init);
  const target = internal.replace(/\/$/, "") + url.slice(publicBase.length);
  return input instanceof Request ? fetch(new Request(target, input), init) : fetch(target, init);
};
