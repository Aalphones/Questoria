/** No update prompt or reload on gameplay, edit screens, or direct sessions.
 * A map/galaxy is a natural boundary; the player still chooses to reload. */
export function safeUpdateRoute(url:string):boolean {
  const path=url.split(/[?#]/,1)[0].replace(/\/$/,'');
  return path===''||/^\/theme\/[^/]+\/(?:timeline|map(?:\/[^/]+)?)$/.test(path);
}
