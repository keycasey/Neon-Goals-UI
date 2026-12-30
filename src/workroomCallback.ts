// Fall back to module-time cleanup if the inline bootstrap was blocked.
declare const takeWorkroomQuery: undefined | (() => string);
const path = '/settings/workroom/discord/callback';
export const isWorkroomCallback = location.pathname === path;
export const callbackInput = (() => {
  if (!isWorkroomCallback) return;
  const query = new URLSearchParams(typeof takeWorkroomQuery === 'function' ? takeWorkroomQuery() : location.search);
  history.replaceState(null, '', path);
  let tabKey: string | null;
  try {
    tabKey = sessionStorage.getItem('workroom.oauth.tab');
    sessionStorage.removeItem('workroom.oauth.tab');
  } catch { return; }
  if (!tabKey || !/^[A-Za-z0-9_-]{43}$/.test(tabKey)) return;
  const code = query.get('code'), state = query.get('state');
  if (query.has('error') || query.getAll('code').length !== 1 || query.getAll('state').length !== 1
    || !code || !state || !/^[A-Za-z0-9._~-]{1,512}$/.test(code) || !/^[A-Za-z0-9_-]{43}$/.test(state)) return;
  return {code,state,tabKey};
})();
