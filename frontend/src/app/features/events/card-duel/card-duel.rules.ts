export type Side = 0 | 1;
export type Trigger = 'play' | 'turn_start' | 'turn_end' | 'destroy';
export type Target = 'self' | 'selected_friend' | 'selected_enemy' | 'friends' | 'enemies' | 'own_player' | 'enemy_player';
export interface Effect {
  trigger: Trigger; target: Target; kind: 'damage' | 'heal' | 'boost' | 'draw' | 'energy' | 'stun' | 'shield';
  amount: number; duration?: number; condition?: 'always' | 'behind' | 'empty_hand'; cost?: number;
}
export interface DuelCard {
  id: string; label: string; description?: string; sprite?: string; unlock_item_id?: string; cost: number; power: number; health: number;
  rows?: string[]; effects?: Effect[]; seal?: string; rank?: number; match_action?: 'skip'|'draw_two'|'wild'; quest_points?: number;
}
export interface DuelConfig {
  title: string; profile: 'rows' | 'endurance' | 'matching'; rows: {id:string; label:string; capacity:number}[];
  cards: DuelCard[]; player_deck: string[]; opponent_deck: string[]; deckbuilding?: boolean; max_copies: number;
  initial_hand: number; energy: number; energy_growth: number; draw_per_turn: number; max_turns: number;
  rounds_to_win: number; max_rounds: number; endurance: number; seed: number;
  win_condition?: 'points' | 'deck_empty'; allow_loss?: boolean; carry_deck?: boolean; point_goal?: number; row_play_limit?: number; round_draw?: number; charge_from_hand?: boolean; quest_goal?: number;
}
export interface Unit { uid: string; card: string; row: string; power: number; health: number; shield: number; stunned: number; boost: number; boostTurns: number; exhausted: boolean }
export interface Player { deck: string[]; hand: string[]; discard: string[]; board: Unit[]; energy: number; endurance: number; wins: number; passed: boolean; reserve?: number; quest?: number; charged?: boolean }
export interface DuelState { deck: string[]; sides: [Player,Player]; turn: Side; round: number; turns: number; moves: number; phase: 'deck'|'main'|'over'; winner: Side | null; scores: [number,number]; serial: number; rng: number; log: string[]; plays?: number; matching?: {stock:string[]; discard:string[]; seal:string; drawn:number|null}; }
export type Move = {kind:'start';deck:string[]} | {kind:'play';index:number;row:string;target?:string} | {kind:'attack';uid:string;target?:string} | {kind:'end'} | {kind:'pass'} | {kind:'draw'} | {kind:'charge';index:number} | {kind:'quest';uid:string};
export const MAX_MOVES = 256;
const ident = (v:unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
const int = (v:unknown,min:number,max:number): v is number => typeof v==='number' && Number.isInteger(v) && v>=min && v<=max;
const label = (v:unknown):boolean => typeof v==='string' && v.trim().length>0 && v.length<=120;
const other = (s:Side):Side => s===0?1:0;
const bounded = (n:number,max=999) => Math.max(0,Math.min(max,n));
const card = (c:DuelConfig,id:string) => c.cards.find(x=>x.id===id)!;
export function validDeck(c:DuelConfig,d:string[]):boolean {
  return Array.isArray(d) && d.length===c.player_deck.length && d.every(id=>c.cards.some(x=>x.id===id) && d.filter(i=>i===id).length<=c.max_copies)&&
    (c.profile!=='matching'||[...d,...c.opponent_deck].some(id=>c.cards.some(x=>x.id===id&&!x.match_action)));
}
export function isDuelConfig(raw:unknown):raw is DuelConfig {
  if (!raw || typeof raw!=='object') return false;
  const c=raw as DuelConfig;
  if (!label(c.title)||!['rows','endurance','matching'].includes(c.profile)||!Array.isArray(c.rows)||c.rows.length<1||c.rows.length>4||
    !c.rows.every(r=>r&&ident(r.id)&&label(r.label)&&int(r.capacity,1,6))||new Set(c.rows.map(r=>r.id)).size!==c.rows.length||
    !Array.isArray(c.cards)||c.cards.length<2||c.cards.length>40||new Set(c.cards.map(x=>x?.id)).size!==c.cards.length||
    !Array.isArray(c.player_deck)||!int(c.player_deck.length,3,24)||!Array.isArray(c.opponent_deck)||!int(c.opponent_deck.length,3,24)||
    !int(c.max_copies,1,12)||!int(c.initial_hand,1,Math.min(12,c.player_deck.length,c.opponent_deck.length))||
    !int(c.energy,1,20)||!int(c.energy_growth,0,5)||!int(c.draw_per_turn,0,4)||!int(c.max_turns,2,c.profile==='matching'?80:24)||
    !int(c.rounds_to_win,1,3)||!int(c.max_rounds,1,5)||c.max_rounds<c.rounds_to_win||!int(c.endurance,1,100)||!int(c.seed,0,2147483647)||
    (c.win_condition!==undefined&&!['points','deck_empty'].includes(c.win_condition)) || (c.deckbuilding!==undefined&&typeof c.deckbuilding!=='boolean')||(c.allow_loss!==undefined&&typeof c.allow_loss!=='boolean')||(c.carry_deck!==undefined&&typeof c.carry_deck!=='boolean')||(c.point_goal!==undefined&&!int(c.point_goal,1,200))||(c.row_play_limit!==undefined&&(!int(c.row_play_limit,1,6)||c.profile!=='rows'))||(c.round_draw!==undefined&&(!int(c.round_draw,0,6)||c.profile!=='rows'))||(c.charge_from_hand!==undefined&&(typeof c.charge_from_hand!=='boolean'||c.profile!=='endurance'))||(c.quest_goal!==undefined&&(!int(c.quest_goal,1,100)||c.profile!=='endurance'))) return false;
  if (!c.cards.every(x=>x&&ident(x.id)&&label(x.label)&&int(x.cost,0,20)&&int(x.power,0,30)&&int(x.health,1,30)&&(x.unlock_item_id===undefined||ident(x.unlock_item_id))&&
    (x.rows===undefined||(Array.isArray(x.rows)&&x.rows.length>0&&x.rows.every(r=>c.rows.some(z=>z.id===r))))&&
    (x.effects===undefined||(Array.isArray(x.effects)&&x.effects.length<=4&&x.effects.every(e=>{
      if(!e||!['play','turn_start','turn_end','destroy'].includes(e.trigger)||!['self','selected_friend','selected_enemy','friends','enemies','own_player','enemy_player'].includes(e.target)||
        !['damage','heal','boost','draw','energy','stun','shield'].includes(e.kind)||!int(e.amount,1,20)||
        (e.duration!==undefined&&!int(e.duration,1,5))||(e.cost!==undefined&&!int(e.cost,0,20))||
        (e.condition!==undefined&&!['always','behind','empty_hand'].includes(e.condition))) return false;
      if(e.target.startsWith('selected_')&&e.trigger!=='play') return false;
      return ['draw','energy'].includes(e.kind)?e.target==='own_player':
        ['boost','stun','shield'].includes(e.kind)?!e.target.endsWith('_player'):true;
    }))))) return false;
  if(c.profile==='matching'&&(c.rows.length<2||c.player_deck.length+c.opponent_deck.length<=2*c.initial_hand||
    c.cards.some(x=>x.effects?.length||x.unlock_item_id||x.quest_points!==undefined||
      !((x.match_action==='wild'&&x.seal===undefined)||(c.rows.some(r=>r.id===x.seal)&&int(x.rank,0,12)&&[undefined,'skip','draw_two'].includes(x.match_action))))||
    ![...c.player_deck,...c.opponent_deck].some(id=>c.cards.find(x=>x.id===id&&!x.match_action))))return false;
  if(c.cards.some(x=>(x.quest_points!==undefined&&(!int(x.quest_points,1,10)||c.profile!=='endurance'))||
    (c.profile!=='matching'&&(x.seal!==undefined||x.rank!==undefined||x.match_action!==undefined))))return false;
  if(c.quest_goal!==undefined&&!c.cards.some(x=>x.quest_points))return false;
  return validDeck(c,c.player_deck)&&c.player_deck.every(id=>!card(c,id).unlock_item_id)&&c.opponent_deck.every(id=>c.cards.some(x=>x.id===id)&&c.opponent_deck.filter(x=>x===id).length<=c.max_copies);
}
function random(s:DuelState):number { s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296 }
function shuffle(s:DuelState,deck:string[]):string[]{const d=[...deck];for(let i=d.length-1;i>0;i--){const j=Math.floor(random(s)*(i+1));[d[i],d[j]]=[d[j],d[i]]}return d}
function player(c:DuelConfig):Player {return {deck:[],hand:[],discard:[],board:[],energy:c.energy,endurance:c.endurance,wins:0,passed:false}}
export function createState(c:DuelConfig):DuelState {return {deck:[...c.player_deck],sides:[player(c),player(c)],turn:0,round:0,turns:0,moves:0,phase:'deck',winner:null,scores:[0,0],serial:0,rng:c.seed,log:[]}}
function draw(p:Player,n:number){while(n-->0&&p.deck.length&&p.hand.length<12)p.hand.push(p.deck.pop()!)}
export function rowPower(p:Player,row:string):number{return p.board.filter(u=>u.row===row).reduce((sum,u)=>sum+u.power+u.boost,0)}
export function points(c:DuelConfig,p:Player):number{return c.rows.reduce((sum,r)=>sum+rowPower(p,r.id),0)}
function beginRound(c:DuelConfig,s:DuelState){
  s.round++;s.turns=0;s.turn=(s.round%2===1?0:1);s.phase='main';
  s.sides.forEach((p,i)=>{
    const carry=s.round>1&&(c.carry_deck??c.profile==='rows');
    if(carry){p.discard.push(...p.board.map(u=>u.card));if(c.round_draw!==undefined)draw(p,c.round_draw);}
    else {p.deck=shuffle(s,i===0?s.deck:c.opponent_deck);p.hand=[];p.discard=[];draw(p,c.initial_hand)}
    p.board=[];p.passed=false;p.endurance=c.endurance;p.energy=c.energy;if(c.charge_from_hand){p.reserve=0;p.charged=false}if(c.quest_goal!==undefined)p.quest=0;
  });
  startTurn(c,s);
}
function endRound(c:DuelConfig,s:DuelState,winner:Side|null){
  s.scores=[points(c,s.sides[0]),points(c,s.sides[1])];
  if(c.profile==='endurance') s.scores=[s.sides[0].endurance,s.sides[1].endurance];
  if(winner!==null)s.sides[winner].wins++;
  if(s.sides.some(p=>p.wins>=c.rounds_to_win)||s.round>=c.max_rounds||s.moves>=MAX_MOVES){
    s.phase='over';s.winner=s.sides[0].wins===s.sides[1].wins?null:s.sides[0].wins>s.sides[1].wins?0:1;
  }else beginRound(c,s);
}
function compare(c:DuelConfig,s:DuelState):Side|null{
  if(c.quest_goal!==undefined&&s.sides[0].quest!==s.sides[1].quest)return (s.sides[0].quest??0)>(s.sides[1].quest??0)?0:1;
  const a=c.profile==='endurance'?s.sides[0].endurance:c.rows.filter(r=>rowPower(s.sides[0],r.id)>rowPower(s.sides[1],r.id)).length;
  const b=c.profile==='endurance'?s.sides[1].endurance:c.rows.filter(r=>rowPower(s.sides[1],r.id)>rowPower(s.sides[0],r.id)).length;
  return a===b?null:a>b?0:1;
}
function damage(u:Unit,n:number){const absorbed=Math.min(u.shield,n);u.shield-=absorbed;u.health=bounded(u.health-(n-absorbed))}
function executeEffects(c:DuelConfig,s:DuelState,side:Side,source:Unit,trigger:Trigger,selected?:string,depth=0){
  if(depth>=6)return;
  const own=s.sides[side],enemy=s.sides[other(side)];
  for(const e of card(c,source.card).effects??[]){
    if(e.trigger!==trigger||own.energy<(e.cost??0)||(e.condition==='behind'&&points(c,own)>=points(c,enemy))||(e.condition==='empty_hand'&&own.hand.length))continue;
    const units=e.target==='self'?[source]:e.target==='friends'?[...own.board]:e.target==='enemies'?[...enemy.board]:
      e.target==='selected_friend'?own.board.filter(u=>u.uid===selected):e.target==='selected_enemy'?enemy.board.filter(u=>u.uid===selected):[];
    if(e.target.startsWith('selected_')&&!units.length)continue;
    own.energy-=e.cost??0;
    if(e.target.endsWith('_player')){
      const p=e.target==='own_player'?own:enemy;
      if(e.kind==='draw')draw(p,e.amount);
      if(e.kind==='energy')p.energy=bounded(p.energy+e.amount,20);
      if(e.kind==='damage')p.endurance=bounded(p.endurance-e.amount,100);
      if(e.kind==='heal')p.endurance=bounded(p.endurance+e.amount,c.endurance);
    }
    for(const u of units){
      if(e.kind==='damage')damage(u,e.amount);
      if(e.kind==='heal')u.health=bounded(u.health+e.amount,card(c,u.card).health);
      if(e.kind==='boost'){if(e.duration){u.boost=bounded(u.boost+e.amount,60);u.boostTurns=Math.max(u.boostTurns,e.duration)}else u.power=bounded(u.power+e.amount,60)}
      if(e.kind==='stun')u.stunned=Math.max(u.stunned,e.duration??e.amount);
      if(e.kind==='shield')u.shield=bounded(u.shield+e.amount,60);
    }
    reap(c,s,depth+1);
  }
}
function reap(c:DuelConfig,s:DuelState,depth=0){
  for(const i of [0,1] as const){const p=s.sides[i];const dead=p.board.filter(u=>u.health<=0);p.board=p.board.filter(u=>u.health>0);
    for(const u of dead){p.discard.push(u.card);executeEffects(c,s,i,u,'destroy',undefined,depth)}}
}
function startTurn(c:DuelConfig,s:DuelState){
  s.turns++;const p=s.sides[s.turn];
  if(c.row_play_limit!==undefined)s.plays=0;
  if(c.charge_from_hand)p.charged=false;
  p.energy=Math.min(20,c.energy+Math.floor((s.turns-1)/2)*c.energy_growth+(p.reserve??0));
  if(s.turns>2)draw(p,c.draw_per_turn);
  for(const u of [...p.board]){u.exhausted=u.stunned>0;if(u.stunned>0)u.stunned--;if(u.boostTurns>0&&--u.boostTurns===0)u.boost=0;
    if(p.board.includes(u))executeEffects(c,s,s.turn,u,'turn_start')}
}
function checkEnd(c:DuelConfig,s:DuelState){
  if(c.quest_goal!==undefined&&s.sides.some(p=>(p.quest??0)>=c.quest_goal!)){
    const a=s.sides[0].quest??0,b=s.sides[1].quest??0;endRound(c,s,a===b?null:a>b?0:1);return;
  }
  if(c.point_goal!==undefined&&s.sides.some(p=>points(c,p)>=c.point_goal!)){const a=points(c,s.sides[0]),b=points(c,s.sides[1]);endRound(c,s,a===b?null:a>b?0:1);return}
  if(c.profile==='endurance'&&s.sides.some(p=>p.endurance<=0)){endRound(c,s,compare(c,s));return}
  if(c.win_condition==='deck_empty'&&s.sides.some(p=>p.deck.length===0&&p.hand.length===0)){
    const a=s.sides[0].deck.length+s.sides[0].hand.length,b=s.sides[1].deck.length+s.sides[1].hand.length;endRound(c,s,a===b?null:a>b?0:1);return}
  if(s.moves>=MAX_MOVES){endRound(c,s,compare(c,s))}
}
export function legalMoves(c:DuelConfig,s:DuelState):Move[]{
  if(s.phase!=='main')return [];
  if(c.profile==='matching')return matchingMoves(c,s);
  const own=s.sides[s.turn],enemy=s.sides[other(s.turn)],moves:Move[]=[];
  own.hand.forEach((id,index)=>{const a=card(c,id);if(a.cost>own.energy||(c.row_play_limit!==undefined&&(s.plays??0)>=c.row_play_limit))return;
    const targetTypes=new Set((a.effects??[]).filter(e=>e.trigger==='play'&&e.target.startsWith('selected_')).map(e=>e.target));
    const targets=[...own.board.filter(()=>targetTypes.has('selected_friend')),...enemy.board.filter(()=>targetTypes.has('selected_enemy'))];
    for(const row of c.rows){if((a.rows&&!a.rows.includes(row.id))||own.board.filter(u=>u.row===row.id).length>=row.capacity)continue;
      if(targets.length)for(const u of targets)moves.push({kind:'play',index,row:row.id,target:u.uid});
      else moves.push({kind:'play',index,row:row.id});}
  });
  if(c.profile==='endurance')for(const u of own.board.filter(u=>!u.exhausted)){
    const targets=enemy.board.filter(v=>v.row===u.row);
    if(targets.length)for(const v of targets)moves.push({kind:'attack',uid:u.uid,target:v.uid});
    else moves.push({kind:'attack',uid:u.uid});
  }
  if(c.charge_from_hand&&!own.charged&&(own.reserve??0)<10)
    own.hand.forEach((_,index)=>moves.push({kind:'charge',index}));
  if(c.quest_goal!==undefined)for(const u of own.board.filter(u=>!u.exhausted&&card(c,u.card).quest_points))moves.push({kind:'quest',uid:u.uid});
  moves.push({kind:'end'});if(c.profile==='rows')moves.push({kind:'pass'});
  return moves;
}
function same(a:Move,b:Move){return JSON.stringify(a)===JSON.stringify(b)}
export function applyMove(c:DuelConfig,previous:DuelState,move:Move):DuelState{
  if(move.kind==='start'){
    if(previous.phase!=='deck'||!validDeck(c,move.deck)||(!c.deckbuilding&&JSON.stringify(move.deck)!==JSON.stringify(c.player_deck)))return previous;
    const s: DuelState=structuredClone(previous);s.deck=[...move.deck];if(c.profile==='matching'){beginMatching(c,s);return s}beginRound(c,s);checkEnd(c,s);return s;
  }
  if(!legalMoves(c,previous).some(m=>same(m,move)))return previous;
  const s:DuelState=structuredClone(previous);s.moves++;if(c.profile==='matching'){applyMatching(c,s,move);return s}const own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  if(move.kind==='play'){
    const id=own.hand.splice(move.index,1)[0],a=card(c,id);own.energy-=a.cost;if(c.row_play_limit!==undefined)s.plays=(s.plays??0)+1;
    const u:Unit={uid:'u'+(++s.serial),card:id,row:move.row,power:a.power,health:a.health,shield:0,stunned:0,boost:0,boostTurns:0,exhausted:true};own.board.push(u);
    executeEffects(c,s,s.turn,u,'play',move.target);s.log.push(a.label+' ausgespielt');
  }else if(move.kind==='charge'){
    const id=own.hand.splice(move.index,1)[0];own.discard.push(id);
    own.reserve=(own.reserve??0)+1;own.charged=true;own.energy=Math.min(20,own.energy+1);s.log.push(card(c,id).label+' für Energie abgelegt');
  }else if(move.kind==='quest'){
    const u=own.board.find(x=>x.uid===move.uid)!;u.exhausted=true;own.quest=(own.quest??0)+(card(c,u.card).quest_points??0);
    s.log.push(card(c,u.card).label+' sammelt Sternpunkte');
  }else if(move.kind==='attack'){
    const u=own.board.find(x=>x.uid===move.uid)!;u.exhausted=true;
    const target=enemy.board.find(x=>x.uid===move.target);
    if(target){damage(target,u.power+u.boost);damage(u,target.power+target.boost);reap(c,s)}
    else enemy.endurance=bounded(enemy.endurance-u.power-u.boost);
    s.log.push(card(c,u.card).label+' greift an');
  }else{
    for(const u of [...own.board])if(own.board.includes(u))executeEffects(c,s,s.turn,u,'turn_end');
    if(move.kind==='pass'){own.passed=true;s.log.push('Runde gepasst')}else s.log.push('Zug beendet');
    if(s.moves>=MAX_MOVES||s.sides.every(p=>p.passed)||s.turns>=c.max_turns||(c.profile==='endurance'&&s.sides.some(p=>p.endurance<=0)))endRound(c,s,compare(c,s));
    else {const next=other(s.turn);if(!s.sides[next].passed)s.turn=next;startTurn(c,s);checkEnd(c,s)}
    if(s.log.length>8)s.log=s.log.slice(-8);
    return s;
  }
  if(s.log.length>8)s.log=s.log.slice(-8);
  checkEnd(c,s);
  if(move.kind==='play'&&c.row_play_limit!==undefined&&(s.plays??0)>=c.row_play_limit&&s.phase==='main'&&s.round===previous.round)
    return applyMove(c,s,{kind:'end'});
  return s;
}
export function computerMove(c:DuelConfig,s:DuelState):Move{
  const moves=legalMoves(c,s),own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  if(c.profile==='matching'){
    const plays=moves.filter((m): m is Extract<Move,{kind:'play'}>=>m.kind==='play');
    const frequency=(seal:string)=>own.hand.filter(id=>card(c,id).seal===seal).length;
    return plays.reduce<Move>((best,m)=>{
      const v=(x:Move)=>x.kind==='play'?(card(c,own.hand[x.index]).match_action==='wild'?3+frequency(x.row):card(c,own.hand[x.index]).match_action?12:8+frequency(x.row)):0;
      return v(m)>v(best)?m:best;
    },moves.find(m=>m.kind==='draw')??moves[0]??{kind:'end'});
  }
  const value=(m:Move):number=>{
    if(m.kind==='play'){const a=card(c,own.hand[m.index]);return 10+a.power+a.health/3-a.cost/3+(rowPower(enemy,m.row)>=rowPower(own,m.row)?3:0)+(a.effects?.length??0)}
    if(m.kind==='attack')return 20;
    if(m.kind==='quest')return 22+(card(c,own.board.find(u=>u.uid===m.uid)!.card).quest_points??0)*2;
    if(m.kind==='charge')return own.hand.length>1&&own.energy<Math.max(...own.hand.map(id=>card(c,id).cost))?14-card(c,own.hand[m.index]).power/3:-1;
    if(m.kind==='pass')return own.hand.length===0?3:
      c.profile==='rows' && (c.carry_deck??true) && s.round<c.max_rounds && s.sides[s.turn].wins+1<c.rounds_to_win &&
      c.rows.filter(r=>rowPower(own,r.id)>rowPower(enemy,r.id)).length>c.rows.filter(r=>rowPower(enemy,r.id)>rowPower(own,r.id)).length ? 40 : -2;
    return 0;
  };
  return moves.reduce((best,m)=>value(m)>value(best)?m:best,moves[0]??{kind:'end'});
}
/** Original shared-pile shedding profile. Rows act as named seals in this profile. */
function beginMatching(c:DuelConfig,s:DuelState){
  s.round=1;s.turn=0;s.turns=1;s.phase='main';
  const stock=shuffle(s,[...s.deck,...c.opponent_deck]);
  // Find a neutral opening before dealing; no action penalty on setup.
  const neutral=stock.findIndex(id=>!card(c,id).match_action);
  if(neutral<0){s.phase='over';return}
  const top=stock.splice(neutral,1)[0];
  s.matching={stock,discard:[top],seal:card(c,top).seal!,drawn:null};
  for(let i=0;i<c.initial_hand;i++)for(const p of s.sides)p.hand.push(stock.pop()!);
}
function matchingMoves(c:DuelConfig,s:DuelState):Move[]{
  const table=s.matching;if(!table)return [];
  const own=s.sides[s.turn],top=card(c,table.discard.at(-1)!);const moves:Move[]=[];
  own.hand.forEach((id,index)=>{
    if(table.drawn!==null&&index!==table.drawn)return;
    const a=card(c,id);
    if(a.match_action==='wild'){for(const seal of c.rows)moves.push({kind:'play',index,row:seal.id});return}
    if(a.seal===table.seal||a.rank===top.rank)moves.push({kind:'play',index,row:a.seal!});
  });
  if(table.drawn!==null)moves.push({kind:'end'});
  else if(own.hand.length<12&&(table.stock.length>0||table.discard.length>1))moves.push({kind:'draw'});
  else moves.push({kind:'end'});
  return moves;
}
function drawMatching(s:DuelState,p:Player,n:number):number{
  const table=s.matching!;const length=p.hand.length;
  while(n-->0&&p.hand.length<12){
    if(!table.stock.length&&table.discard.length>1){
      const top=table.discard.pop()!;table.stock=shuffle(s,table.discard);table.discard=[top];
      s.log.push('Ablage neu gemischt');
    }
    if(!table.stock.length)break;
    p.hand.push(table.stock.pop()!);
  }
  return p.hand.length-length;
}
function matchingFinish(s:DuelState){
  const [a,b]=s.sides.map(p=>p.hand.length);
  s.phase='over';s.scores=[a,b];s.winner=a===b?null:a<b?0:1;
  if(s.winner!==null)s.sides[s.winner].wins=1;
}
function applyMatching(c:DuelConfig,s:DuelState,m:Move){
  const table=s.matching!,own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  let skip=false;
  if(m.kind==='play'){
    const id=own.hand.splice(m.index,1)[0];const a=card(c,id);
    table.discard.push(id);table.seal=m.row;
    s.log.push(a.label+' abgelegt');
    if(a.match_action==='skip'){skip=true;s.log.push('Gegner setzt aus')}
    if(a.match_action==='draw_two'){skip=true;const n=drawMatching(s,enemy,2);s.log.push('Gegner zieht '+n+' Karten')}
    if(a.match_action==='wild')s.log.push('Siegel: '+c.rows.find(r=>r.id===m.row)?.label);
  }else if(m.kind==='draw'){
    const n=drawMatching(s,own,1);table.drawn=n===1?own.hand.length-1:-1;s.log.push('Eine Karte gezogen');
    if(n&&s.moves<MAX_MOVES&&matchingMoves(c,s).some(v=>v.kind==='play')){
      s.log=s.log.slice(-8);return;
    }
  }else s.log.push('Zug beendet');
  table.drawn=null;
  if(!own.hand.length||!enemy.hand.length||s.moves>=MAX_MOVES||s.turns>=c.max_turns){matchingFinish(s)}
  else{if(!skip)s.turn=other(s.turn);s.turns++}
  s.log=s.log.slice(-8);
}

// Store only legal player commands; replay reconstructs all AI turns from the seed.
export interface Replay { deck:string[]; actions:Move[] }
export function isDuelReplay(raw:unknown):raw is string {
  if(typeof raw!=='string'||raw.length>28000)return false;
  if(raw==='')return true;
  try {
    const r=JSON.parse(raw) as Replay;
    return !!r&&Array.isArray(r.deck)&&r.deck.length>=3&&r.deck.length<=24&&r.deck.every(ident)&&
      Array.isArray(r.actions)&&r.actions.length<=MAX_MOVES&&r.actions.every(m=>{
        if(!m||typeof m!=='object')return false;
        const keys=Object.keys(m);
        if(m.kind==='end'||m.kind==='pass'||m.kind==='draw')return keys.length===1;
        if(m.kind==='charge')return keys.length===2&&int(m.index,0,11);
        if(m.kind==='quest')return keys.length===2&&ident(m.uid);
        if(m.kind==='play')return keys.every(k=>['kind','index','row','target'].includes(k))&&int(m.index,0,11)&&ident(m.row)&&(m.target===undefined||ident(m.target));
        return m.kind==='attack'&&keys.every(k=>['kind','uid','target'].includes(k))&&ident(m.uid)&&(m.target===undefined||ident(m.target));
      });
  }catch{return false}
}
export interface DuelFrame {state:DuelState; actor:Side|null; move:Move; text:string}
export function restoreReplay(c:DuelConfig,raw:string,trace?:DuelFrame[],after=0):DuelState{
  let state=createState(c);
  if(!raw||!isDuelReplay(raw))return state;
  try{
    const r=JSON.parse(raw) as Replay;if(!validDeck(c,r.deck)||!Array.isArray(r.actions)||r.actions.length>MAX_MOVES)return state;
    const step=(move:Move,actor:Side|null)=>{
      const next=applyMove(c,state,move);if(next===state)return false;
      const name=move.kind==='play'||move.kind==='charge'?card(c,state.sides[state.turn].hand[move.index]).label:
        move.kind==='attack'||move.kind==='quest'?card(c,state.sides[state.turn].board.find(u=>u.uid===move.uid)!.card).label:'';
      const text=move.kind==='start'?'Karten werden gemischt':move.kind==='play'?name+' gespielt':move.kind==='attack'?name+' greift an':
        move.kind==='quest'?name+' sammelt Sternpunkte':move.kind==='charge'?name+' wird zu Energie':move.kind==='draw'?'Karte gezogen':move.kind==='pass'?'Runde gepasst':'Zug beendet';
      state=next;if(trace&&(state.moves>after||actor===null&&after===0))trace.push({state,actor,move,text});return true;
    };
    step({kind:'start',deck:r.deck},null);
    const ai=()=>{let budget=MAX_MOVES;while(state.phase==='main'&&state.turn===1&&budget-->0){if(!step(computerMove(c,state),1))break}};
    ai();for(const move of r.actions){if(state.phase!=='main'||state.turn!==0||!step(move,0))break;ai()}
    return state;
  }catch{return createState(c)}
}
