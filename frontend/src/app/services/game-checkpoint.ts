/** Local save can take a short turn through the IndexedDB journal. Never trap
 * someone in a game because the device or network cannot save. */
export async function settleGameCheckpoint(pending:()=>boolean,notify:()=>void,maximumMs=900):Promise<boolean>{
  // Let StagePause effects stop the active physics/event and publish its latest state.
  await new Promise<void>(resolve=>setTimeout(resolve,0));
  const until=performance.now()+maximumMs;
  while(pending()&&performance.now()<until)await new Promise<void>(resolve=>setTimeout(resolve,20));
  notify();
  return true;
}
