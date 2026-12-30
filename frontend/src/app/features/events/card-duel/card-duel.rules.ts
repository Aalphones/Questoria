export type Side = 0 | 1;
export type Trigger = 'play' | 'turn_start' | 'turn_end' | 'destroy';
export type Target = 'self' | 'selected_friend' | 'selected_enemy' | 'friends' | 'enemies' | 'own_player' | 'enemy_player';
export interface Effect {
  trigger: Trigger; target: Target; kind: 'damage' | 'heal' | 'boost' | 'draw' | 'energy' | 'stun' | 'shield';
  amount: number; duration?: number; condition?: 'always' | 'behind' | 'empty_hand'; cost?: number;
}
export interface DuelCard {
  id: string; label: string; description?: string; sprite?: string; unlock_item_id?: string; cost: number; power: number; health: number;
  rows?: string[]; effects?: Effect[]; seal?: string; rank?: number; match_action?: 'skip'|'draw_two'|'wild'; quest_points?: number; inkable?: boolean; creature_kind?: 'basic'|'evolution'|'energy'; element?: string; evolves_from?: string; attack_energy?: string[];
}
export interface DuelConfig {
  title: string; profile: 'rows' | 'endurance' | 'matching' | 'gwent' | 'pokemon' | 'lorcana' | 'snap'; rows: {id:string; label:string; capacity:number; rule?: 'first_boost'|'power_bonus'|'cost_limit'; amount?: number}[];
  cards: DuelCard[]; player_deck: string[]; opponent_deck: string[]; deckbuilding?: boolean; max_copies: number;
  initial_hand: number; energy: number; energy_growth: number; draw_per_turn: number; max_turns: number;
  rounds_to_win: number; max_rounds: number; endurance: number; seed: number;
  win_condition?: 'points' | 'deck_empty'; allow_loss?: boolean; carry_deck?: boolean; point_goal?: number; row_play_limit?: number; round_draw?: number; charge_from_hand?: boolean; quest_goal?: number; prize_goal?: number;
}
export interface Unit { uid: string; card: string; row: string; power: number; health: number; shield: number; stunned: number; boost: number; boostTurns: number; exhausted: boolean; enteredTurn?: number; attached?: string[]; evolution?: string[] }
export interface Player { deck: string[]; hand: string[]; discard: string[]; board: Unit[]; energy: number; endurance: number; wins: number; passed: boolean; reserve?: number; quest?: number; charged?: boolean; ink?: string[]; prizes?: string[]; prizeCount?: number; pending?: Unit[]; retreated?: boolean }
export interface DuelState { deck: string[]; sides: [Player,Player]; turn: Side; round: number; turns: number; moves: number; phase: 'deck'|'main'|'over'; winner: Side | null; scores: [number,number]; serial: number; rng: number; log: string[]; plays?: number; matching?: {stock:string[]; discard:string[]; seal:string; drawn:number|null}; }
export type Move = {kind:'start';deck:string[]} | {kind:'play';index:number;row:string;target?:string} | {kind:'attack';uid:string;target?:string} | {kind:'end'} | {kind:'pass'} | {kind:'draw'} | {kind:'charge';index:number} | {kind:'quest';uid:string} | {kind:'promote';uid:string} | {kind:'retreat';uid:string} | {kind:'undo';uid:string};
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
  if (!label(c.title)||!['rows','endurance','matching','gwent','pokemon','lorcana','snap'].includes(c.profile)||!Array.isArray(c.rows)||c.rows.length<1||c.rows.length>4||
    !c.rows.every(r=>r&&ident(r.id)&&label(r.label)&&int(r.capacity,1,6))||new Set(c.rows.map(r=>r.id)).size!==c.rows.length||
    !Array.isArray(c.cards)||c.cards.length<2||c.cards.length>40||new Set(c.cards.map(x=>x?.id)).size!==c.cards.length||
    !Array.isArray(c.player_deck)||!int(c.player_deck.length,3,24)||!Array.isArray(c.opponent_deck)||!int(c.opponent_deck.length,3,24)||
    !int(c.max_copies,1,12)||!int(c.initial_hand,1,Math.min(12,c.player_deck.length,c.opponent_deck.length))||
    !int(c.energy,1,20)||!int(c.energy_growth,0,5)||!int(c.draw_per_turn,0,4)||!int(c.max_turns,2,c.profile==='matching'||c.profile==='pokemon'||c.profile==='lorcana'?80:24)||
    !int(c.rounds_to_win,1,3)||!int(c.max_rounds,1,5)||c.max_rounds<c.rounds_to_win||!int(c.endurance,1,100)||!int(c.seed,0,2147483647)||
    (c.win_condition!==undefined&&!['points','deck_empty'].includes(c.win_condition)) || (c.deckbuilding!==undefined&&typeof c.deckbuilding!=='boolean')||(c.allow_loss!==undefined&&typeof c.allow_loss!=='boolean')||(c.carry_deck!==undefined&&typeof c.carry_deck!=='boolean')||(c.point_goal!==undefined&&!int(c.point_goal,1,200))||(c.row_play_limit!==undefined&&(!int(c.row_play_limit,1,6)||!['rows','gwent'].includes(c.profile)))||(c.round_draw!==undefined&&(!int(c.round_draw,0,6)||!['rows','gwent'].includes(c.profile)))||(c.charge_from_hand!==undefined&&(typeof c.charge_from_hand!=='boolean'||!['endurance','lorcana'].includes(c.profile)))||(c.quest_goal!==undefined&&(!int(c.quest_goal,1,100)||!['endurance','lorcana'].includes(c.profile)))) return false;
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
  if(c.cards.some(x=>(x.quest_points!==undefined&&(!int(x.quest_points,1,10)||!['endurance','lorcana'].includes(c.profile)))||
    (c.profile!=='matching'&&(x.seal!==undefined||x.rank!==undefined||x.match_action!==undefined))))return false;
  if(c.quest_goal!==undefined&&!c.cards.some(x=>x.quest_points))return false;
  if(!profileConfig(c))return false;
  return validDeck(c,c.player_deck)&&c.player_deck.every(id=>!card(c,id).unlock_item_id)&&c.opponent_deck.every(id=>c.cards.some(x=>x.id===id)&&c.opponent_deck.filter(x=>x===id).length<=c.max_copies);
}
/** These profiles deliberately fix their core mechanics rather than accepting contradictory generic flags. */
function profileConfig(c:DuelConfig):boolean {
  const special=c.profile==='pokemon';
  if(c.cards.some(a=>a.inkable!==undefined&&(c.profile!=='lorcana'||typeof a.inkable!=='boolean')||
    !special&&(a.creature_kind!==undefined||a.element!==undefined||a.evolves_from!==undefined||a.attack_energy!==undefined)))return false;
  if(c.rows.some(r=>(r.rule!==undefined&&(c.profile!=='snap'||!['first_boost','power_bonus','cost_limit'].includes(r.rule)||!int(r.amount,1,6)))||(r.amount!==undefined&&r.rule===undefined)))return false;
  if(!special&&c.prize_goal!==undefined)return false;
  if(c.profile==='gwent')return c.rounds_to_win===2&&c.max_rounds===3&&c.rows.length>=2&&c.initial_hand>=4&&c.cards.every(a=>a.cost===0&&!(a.effects??[]).some(e=>e.kind==='energy'||e.kind==='stun'||((e.kind==='damage'||e.kind==='heal')&&e.target.endsWith('_player'))))&&
    c.carry_deck!==false&&(c.row_play_limit===undefined||c.row_play_limit===1)&&(c.draw_per_turn===0)&&(c.round_draw===undefined||c.round_draw===0)&&c.win_condition!=='deck_empty'&&c.point_goal===undefined;
  if(c.profile==='lorcana')return c.rows.length===1&&c.max_rounds===1&&c.rounds_to_win===1&&c.quest_goal!==undefined&&c.point_goal===undefined&&c.win_condition!=='deck_empty'&&
    c.cards.every(a=>a.quest_points!==undefined&&a.inkable!==undefined&&!(a.effects??[]).some(e=>(e.kind==='damage'||e.kind==='heal')&&e.target.endsWith('_player')))&&c.cards.some(a=>a.inkable);
  if(c.profile==='snap')return c.rows.length===3&&c.rows.every(r=>r.capacity===4)&&c.max_rounds===1&&c.rounds_to_win===1&&c.max_turns===6&&
    c.energy===1&&c.energy_growth===1&&c.draw_per_turn===1&&c.cards.every(a=>a.cost<=6&&!(a.effects??[]).some(e=>e.target.startsWith('selected_')||e.kind==='stun'||((e.kind==='damage'||e.kind==='heal')&&e.target.endsWith('_player'))))&&
    c.point_goal===undefined&&c.win_condition!=='deck_empty';
  if(special){
    if(c.deckbuilding)return false;
    if(c.rows.length!==2||!c.rows.some(r=>r.id==='active'&&r.capacity===1)||!c.rows.some(r=>r.id==='bench')||!int(c.prize_goal,1,6)||
      c.max_rounds!==1||c.rounds_to_win!==1||c.point_goal!==undefined||c.win_condition==='deck_empty')return false;
    if(!c.cards.every(a=>['basic','evolution','energy'].includes(a.creature_kind??'')&&ident(a.element)&&
      !a.effects?.length&&(a.creature_kind==='energy'?(a.evolves_from===undefined&&a.attack_energy===undefined):
      Array.isArray(a.attack_energy)&&a.attack_energy.length>=1&&a.attack_energy.length<=6&&a.attack_energy.every(ident)&&
      (a.creature_kind==='basic'?a.evolves_from===undefined:c.cards.some(b=>b.id===a.evolves_from&&b.creature_kind==='basic'&&a.health>=b.health)))))return false;
    if(![c.player_deck,c.opponent_deck].every(d=>d.length>=c.initial_hand+c.prize_goal!+1&&d.some(id=>c.cards.find(a=>a.id===id)?.creature_kind==='basic')&&
      c.cards.filter(a=>d.includes(a.id)&&a.creature_kind!=='energy').every(a=>a.attack_energy!.every(e=>d.some(id=>{const b=c.cards.find(x=>x.id===id);return b?.creature_kind==='energy'&&b.element===e})))))return false;
  }
  return true;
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
    const carry=s.round>1&&(c.carry_deck??(c.profile==='rows'||c.profile==='gwent'));
    if(carry){p.discard.push(...p.board.map(u=>u.card));if(c.profile!=='gwent'&&c.round_draw!==undefined)draw(p,c.round_draw);}
    else {p.deck=shuffle(s,i===0?s.deck:c.opponent_deck);p.hand=[];p.discard=[];draw(p,c.initial_hand)}
    p.board=[];p.passed=false;p.endurance=c.endurance;p.energy=c.energy;if(c.charge_from_hand){p.reserve=0;p.charged=false}if(c.quest_goal!==undefined)p.quest=0;
  });
  startTurn(c,s);
}
function endRound(c:DuelConfig,s:DuelState,winner:Side|null){
  s.scores=[points(c,s.sides[0]),points(c,s.sides[1])];
  if(c.profile==='endurance') s.scores=[s.sides[0].endurance,s.sides[1].endurance];
  if(winner!==null)s.sides[winner].wins++;
  else if(c.profile==='gwent'){s.sides[0].wins++;s.sides[1].wins++;}
  if(s.sides.some(p=>p.wins>=c.rounds_to_win)||s.round>=c.max_rounds||s.moves>=MAX_MOVES){
    s.phase='over';s.winner=s.sides[0].wins===s.sides[1].wins?null:s.sides[0].wins>s.sides[1].wins?0:1;
  }else beginRound(c,s);
}
function compare(c:DuelConfig,s:DuelState):Side|null{
  if(c.quest_goal!==undefined&&s.sides[0].quest!==s.sides[1].quest)return (s.sides[0].quest??0)>(s.sides[1].quest??0)?0:1;
  if(c.profile==='gwent'){const a=points(c,s.sides[0]),b=points(c,s.sides[1]);return a===b?null:a>b?0:1;}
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
  if(c.row_play_limit!==undefined||c.profile==='gwent')s.plays=0;
  if(c.charge_from_hand||c.profile==='lorcana')p.charged=false;
  p.energy=Math.min(20,c.energy+Math.floor((s.turns-1)/2)*c.energy_growth+(p.reserve??0));
  if(s.turns>2&&c.profile!=='gwent')draw(p,c.draw_per_turn);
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
  if(c.profile==='pokemon')return creatureMoves(c,s);
  if(c.profile==='snap')return snapMoves(c,s);
  if(c.profile==='lorcana')return inkMoves(c,s);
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
  if(c.profile!=='gwent')moves.push({kind:'end'});if(c.profile==='rows'||c.profile==='gwent')moves.push({kind:'pass'});
  return moves;
}
function same(a:Move,b:Move){return JSON.stringify(a)===JSON.stringify(b)}
export function applyMove(c:DuelConfig,previous:DuelState,move:Move):DuelState{
  if(move.kind==='start'){
    if(previous.phase!=='deck'||!validDeck(c,move.deck)||(!c.deckbuilding&&JSON.stringify(move.deck)!==JSON.stringify(c.player_deck)))return previous;
    const s: DuelState=structuredClone(previous);s.deck=[...move.deck];if(c.profile==='matching'){beginMatching(c,s);return s}if(c.profile==='pokemon'||c.profile==='snap'||c.profile==='lorcana'){beginSpecial(c,s);return s}beginRound(c,s);checkEnd(c,s);return s;
  }
  if(!legalMoves(c,previous).some(m=>same(m,move)))return previous;
  const s:DuelState=structuredClone(previous);s.moves++;if(c.profile==='matching'){applyMatching(c,s,move);return s}if(c.profile==='pokemon'||c.profile==='snap'||c.profile==='lorcana'){applySpecial(c,s,move);return s}const own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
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
  if(move.kind==='play'&&c.profile==='gwent'&&s.phase==='main'){
    if(s.turns>=c.max_turns){endRound(c,s,compare(c,s));return s}
    if(!s.sides[other(s.turn)].passed)s.turn=other(s.turn);startTurn(c,s);return s;
  }
  if(move.kind==='play'&&c.row_play_limit!==undefined&&(s.plays??0)>=c.row_play_limit&&s.phase==='main'&&s.round===previous.round)
    return applyMove(c,s,{kind:'end'});
  return s;
}
export function computerMove(c:DuelConfig,s:DuelState):Move{
  const moves=legalMoves(c,s),own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  if(c.profile==='pokemon'||c.profile==='lorcana'||c.profile==='snap')return specialComputer(c,s,moves);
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
    if(m.kind==='pass'&&c.profile==='gwent'){
      const ahead=points(c,own)>points(c,enemy), behind=points(c,enemy)-points(c,own);
      if(!own.hand.length||enemy.passed&&ahead)return 100;
      if(s.round<3&&ahead&&own.hand.length>=2&&s.turns>=3)return 50;
      if(s.round<3&&behind>Math.max(0,...own.hand.map(id=>card(c,id).power))&&own.hand.length<=3&&!enemy.passed)return 40;
      return -2;
    }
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
    return !!r&&Object.keys(r).length===2&&Array.isArray(r.deck)&&r.deck.length>=3&&r.deck.length<=24&&r.deck.every(ident)&&
      Array.isArray(r.actions)&&r.actions.length<=MAX_MOVES&&r.actions.every(m=>{
        if(!m||typeof m!=='object')return false;
        const keys=Object.keys(m);
        if(m.kind==='end'||m.kind==='pass'||m.kind==='draw')return keys.length===1;
        if(m.kind==='charge')return keys.length===2&&int(m.index,0,11);
        if(m.kind==='quest'||m.kind==='promote'||m.kind==='retreat'||m.kind==='undo')return keys.length===2&&ident(m.uid);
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
        move.kind==='attack'||move.kind==='quest'||move.kind==='retreat'||move.kind==='promote'?card(c,state.sides[state.turn].board.find(u=>u.uid===move.uid)!.card).label:'';
      const text=move.kind==='start'?'Karten werden gemischt':move.kind==='play'?name+' gespielt':move.kind==='attack'?name+' greift an':
        move.kind==='quest'?name+' sammelt Sternpunkte':move.kind==='promote'?name+' übernimmt Aktivplatz':move.kind==='retreat'?name+' wechselt auf Aktivplatz':move.kind==='undo'?'Karte zurückgenommen':move.kind==='charge'?name+' wird zu Energie':move.kind==='draw'?'Karte gezogen':move.kind==='pass'?'Runde gepasst':'Zug beendet';
      state=next;if(trace&&(state.moves>after||actor===null&&after===0))trace.push({state,actor,move,text});return true;
    };
    step({kind:'start',deck:r.deck},null);
    const ai=()=>{let budget=MAX_MOVES;while(state.phase==='main'&&state.turn===1&&budget-->0){if(!step(computerMove(c,state),1))break}};
    ai();for(const move of r.actions){if(state.phase!=='main'||state.turn!==0||!step(move,0)){if(['gwent','pokemon','lorcana','snap'].includes(c.profile))return createState(c);break;}ai()}
    return state;
  }catch{return createState(c)}
}

/** Creature, ink and location games use independent turn rules, sharing only card storage and bounded effects. */
function newUnit(c:DuelConfig,s:DuelState,id:string,row:string):Unit {
  const a=card(c,id);
  return {uid:'u'+(++s.serial),card:id,row,power:a.power,health:a.health,shield:0,stunned:0,boost:0,boostTurns:0,exhausted:false,enteredTurn:s.turns};
}
function specialFinish(c:DuelConfig,s:DuelState,winner:Side|null){
  s.phase='over';s.winner=winner;s.sides.forEach((p,i)=>p.wins=winner===i?1:0);
  s.scores=c.profile==='pokemon'?s.sides.map(p=>p.prizeCount??0) as [number,number]:
    c.profile==='lorcana'?s.sides.map(p=>p.quest??0) as [number,number]:s.sides.map(p=>points(c,p)) as [number,number];
}
function scoreWinner(a:number,b:number):Side|null {return a===b?null:a>b?0:1}
function beginSpecial(c:DuelConfig,s:DuelState){
  s.phase='main';s.round=1;s.turn=0;s.turns=1;
  for(const i of [0,1] as const){
    const p=s.sides[i];p.deck=shuffle(s,i===0?s.deck:c.opponent_deck);
    if(c.profile==='pokemon'){
      // A guaranteed basic creature establishes the active spot before prize cards are set aside.
      const index=p.deck.findIndex(id=>card(c,id).creature_kind==='basic');
      if(index<0){specialFinish(c,s,other(i));return}
      const first=p.deck.splice(index,1)[0];p.board.push(newUnit(c,s,first,'active'));
      p.board[0].enteredTurn=0;p.prizes=p.deck.splice(0,c.prize_goal!);p.prizeCount=0;p.charged=false;p.retreated=false;
    }else if(c.profile==='lorcana'){p.ink=[];p.quest=0;p.reserve=0;p.energy=0;p.charged=false;}
    else{p.pending=[];p.energy=1;}
    draw(p,c.initial_hand);
  }
  s.log.push(c.profile==='pokemon'?'Aktivplatz und Preiskarten vorbereitet':c.profile==='lorcana'?'Leeres Tintenfass – füge eine Karte hinzu':'Drei Orte, sechs Züge');
}
function rotateSpecial(c:DuelConfig,s:DuelState){
  if(s.moves>=MAX_MOVES||s.turns>=c.max_turns){
    const [a,b]=s.sides;
    specialFinish(c,s,c.profile==='pokemon'?scoreWinner(a.prizeCount??0,b.prizeCount??0):scoreWinner(a.quest??0,b.quest??0));return;
  }
  s.turn=other(s.turn);s.turns++;
  const own=s.sides[s.turn];
  own.charged=false;own.retreated=false;
  // First turn may use the dealt starting hand; from then on draw one.
  if(!own.deck.length){specialFinish(c,s,other(s.turn));return}
  draw(own,1);
  if(c.profile==='lorcana'){
    own.energy=own.ink?.length??0;
    for(const u of [...own.board]){u.exhausted=u.stunned>0;if(u.stunned>0)u.stunned--;
      if(u.boostTurns>0&&--u.boostTurns===0)u.boost=0;
      if(own.board.includes(u))executeEffects(c,s,s.turn,u,'turn_start')}
  }
}
function creatureMoves(c:DuelConfig,s:DuelState):Move[]{
  const own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  const active=own.board.find(u=>u.row==='active'),target=enemy.board.find(u=>u.row==='active');
  if(!active)return own.board.filter(u=>u.row==='bench').map(u=>({kind:'promote',uid:u.uid}));
  const moves:Move[]=[];
  own.hand.forEach((id,index)=>{
    const a=card(c,id);
    if(a.creature_kind==='basic'&&own.board.filter(u=>u.row==='bench').length<c.rows.find(r=>r.id==='bench')!.capacity)
      moves.push({kind:'play',index,row:'bench'});
    if(a.creature_kind==='energy'&&!own.charged)
      for(const u of own.board)if((u.attached?.length??0)<12)moves.push({kind:'play',index,row:u.row,target:u.uid});
    if(a.creature_kind==='evolution'&&s.turns>2)
      for(const u of own.board)if(u.card===a.evolves_from&&(u.enteredTurn??0)<s.turns)moves.push({kind:'play',index,row:u.row,target:u.uid});
  });
  const required=card(c,active.card).attack_energy??[];
  const available=(active.attached??[]).map(id=>card(c,id).element);
  if(target&&s.turns>1&&required.every(e=>{const i=available.indexOf(e);if(i<0)return false;available.splice(i,1);return true}))
    moves.push({kind:'attack',uid:active.uid,target:target.uid});
  if(!own.retreated&&active.attached?.length)
    for(const u of own.board.filter(u=>u.row==='bench'))moves.push({kind:'retreat',uid:u.uid});
  moves.push({kind:'end'});return moves;
}
function applyCreature(c:DuelConfig,s:DuelState,m:Move){
  const own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  if(m.kind==='play'){
    const id=own.hand.splice(m.index,1)[0],a=card(c,id),u=own.board.find(x=>x.uid===m.target);
    if(a.creature_kind==='energy'&&u){u.attached=[...(u.attached??[]),id];own.charged=true;s.log.push(a.label+' angelegt')}
    else if(a.creature_kind==='evolution'&&u){
      const damageTaken=card(c,u.card).health-u.health;u.evolution=[...(u.evolution??[]),u.card];u.card=id;
      u.power=a.power;u.health=a.health-damageTaken;u.enteredTurn=s.turns;s.log.push(a.label+' entwickelt');
    }else{own.board.push(newUnit(c,s,id,m.row));s.log.push(a.label+' auf Bank')}
  }else if(m.kind==='promote'){
    own.board.find(u=>u.uid===m.uid)!.row='active';
  }else if(m.kind==='retreat'){
    const a=own.board.find(u=>u.row==='active')!,b=own.board.find(u=>u.uid===m.uid)!;
    own.discard.push(a.attached!.pop()!);a.row='bench';b.row='active';own.retreated=true;
  }else if(m.kind==='attack'){
    const a=own.board.find(u=>u.uid===m.uid)!,b=enemy.board.find(u=>u.uid===m.target)!;
    b.health=Math.max(0,b.health-a.power);
    if(b.health===0){
      enemy.board=enemy.board.filter(u=>u.uid!==b.uid);enemy.discard.push(b.card,...b.attached??[],...b.evolution??[]);
      const prize=own.prizes?.pop();if(prize){own.prizeCount=(own.prizeCount??0)+1;
        if(own.hand.length<12)own.hand.push(prize);else own.discard.push(prize);}
      s.log.push('K. o. – eine Preiskarte gewonnen');
      if(!enemy.board.length||!own.prizes?.length){specialFinish(c,s,s.turn);return}
    }
    rotateSpecial(c,s);
  }else if(m.kind==='end')rotateSpecial(c,s);
}
function inkMoves(c:DuelConfig,s:DuelState):Move[]{
  const own=s.sides[s.turn],enemy=s.sides[other(s.turn)],moves:Move[]=[];
  own.hand.forEach((id,index)=>{
    const a=card(c,id);if(a.inkable&&!own.charged&&(own.ink?.length??0)<20)moves.push({kind:'charge',index});
    if(a.cost>own.energy||own.board.length>=c.rows[0].capacity)return;
    const targetTypes=new Set((a.effects??[]).filter(e=>e.trigger==='play'&&e.target.startsWith('selected_')).map(e=>e.target));
    const targets=[...own.board.filter(()=>targetTypes.has('selected_friend')),...enemy.board.filter(()=>targetTypes.has('selected_enemy'))];
    if(targets.length)for(const u of targets)moves.push({kind:'play',index,row:c.rows[0].id,target:u.uid});
    else moves.push({kind:'play',index,row:c.rows[0].id});
  });
  for(const u of own.board.filter(u=>!u.exhausted&&(u.enteredTurn??0)<s.turns)){
    moves.push({kind:'quest',uid:u.uid});
    for(const v of enemy.board.filter(v=>v.exhausted))moves.push({kind:'attack',uid:u.uid,target:v.uid});
  }
  moves.push({kind:'end'});return moves;
}
function applyInk(c:DuelConfig,s:DuelState,m:Move){
  const own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  if(m.kind==='charge'){
    own.ink!.push(own.hand.splice(m.index,1)[0]);own.reserve=own.ink!.length;own.energy++;own.charged=true;
  }else if(m.kind==='play'){
    const id=own.hand.splice(m.index,1)[0];own.energy-=card(c,id).cost;
    const u=newUnit(c,s,id,m.row);own.board.push(u);executeEffects(c,s,s.turn,u,'play',m.target);
  }else if(m.kind==='quest'){
    const u=own.board.find(x=>x.uid===m.uid)!;u.exhausted=true;own.quest=(own.quest??0)+card(c,u.card).quest_points!;
    if(own.quest>=c.quest_goal!){specialFinish(c,s,s.turn);return}
  }else if(m.kind==='attack'){
    const u=own.board.find(x=>x.uid===m.uid)!,v=enemy.board.find(x=>x.uid===m.target)!;
    u.exhausted=true;damage(v,u.power+u.boost);damage(u,v.power+v.boost);reap(c,s);
  }else if(m.kind==='end'){
    for(const u of [...own.board])if(own.board.includes(u))executeEffects(c,s,s.turn,u,'turn_end');
    rotateSpecial(c,s);
  }
}
/** The first three turns publicly reveal one authored location at a time. */
export function locationRevealed(c:DuelConfig,s:DuelState,row:string):boolean{
  return c.profile!=='snap'||c.rows.findIndex(r=>r.id===row)<s.turns;
}
function applyLocationArrival(c:DuelConfig,s:DuelState,p:Player,u:Unit){
  const row=c.rows.find(r=>r.id===u.row)!;
  if(!locationRevealed(c,s,row.id))return;
  if(row.rule==='first_boost'&&!p.board.some(v=>v.row===u.row)||row.rule==='power_bonus')u.power+=(row.amount??1);
}
function revealNextLocation(c:DuelConfig,s:DuelState){
  const row=c.rows[s.turns-1];if(!row)return;
  s.log.push(row.label+' enthüllt');
  for(const p of s.sides){
    const cards=p.board.filter(u=>u.row===row.id);
    // Already-revealed cards under a previously hidden site get its ongoing power rule exactly once.
    if(row.rule==='first_boost'&&cards[0])cards[0].power+=(row.amount??1);
    else if(row.rule==='power_bonus')for(const u of cards)u.power+=(row.amount??1);
  }
}
function snapMoves(c:DuelConfig,s:DuelState):Move[]{
  const own=s.sides[s.turn],moves:Move[]=[];
  own.hand.forEach((id,index)=>{
    const a=card(c,id);if(a.cost>own.energy)return;
    for(const row of c.rows){
      if(a.rows&&!a.rows.includes(row.id)||locationRevealed(c,s,row.id)&&row.rule==='cost_limit'&&a.cost>(row.amount??3)||
        own.board.filter(u=>u.row===row.id).length+(own.pending??[]).filter(u=>u.row===row.id).length>=row.capacity)continue;
      moves.push({kind:'play',index,row:row.id});
    }
  });
  for(const u of own.pending??[])moves.push({kind:'undo',uid:u.uid});
  moves.push({kind:'end'});return moves;
}
function stageSnap(c:DuelConfig,s:DuelState,side:Side,m:Extract<Move,{kind:'play'}>){
  const p=s.sides[side],id=p.hand.splice(m.index,1)[0];
  p.energy-=card(c,id).cost;p.pending!.push(newUnit(c,s,id,m.row));
}
function snapLeader(c:DuelConfig,s:DuelState):Side|null{
  const [a,b]=s.sides;
  const wins=c.rows.map(r=>scoreWinner(rowPower(a,r.id),rowPower(b,r.id)));
  const majority=scoreWinner(wins.filter(x=>x===0).length,wins.filter(x=>x===1).length);
  return majority??scoreWinner(points(c,a),points(c,b));
}
function applySnap(c:DuelConfig,s:DuelState,m:Move){
  const own=s.sides[0],enemy=s.sides[1];
  if(m.kind==='play'){stageSnap(c,s,0,m);return}
  if(m.kind==='undo'){
    const u=own.pending!.find(x=>x.uid===m.uid)!;own.pending=own.pending!.filter(x=>x.uid!==u.uid);
    own.hand.push(u.card);own.energy+=card(c,u.card).cost;return;
  }
  // Opponent plans against the previously revealed board, never against the player's staged cards;
  // its list is not visible or applied until both sides have committed.
  s.turn=1;
  for(let n=0;n<12;n++){
    const plays=snapMoves(c,s).filter((x):x is Extract<Move,{kind:'play'}>=>x.kind==='play');
    if(!plays.length)break;
    const value=(p:Extract<Move,{kind:'play'}>)=>{
      const a=card(c,enemy.hand[p.index]),gap=rowPower(own,p.row)-rowPower(enemy,p.row)-
        enemy.pending!.filter(u=>u.row===p.row).reduce((v,u)=>v+u.power,0);
      return a.power+Math.min(4,Math.max(-2,gap))+ (a.effects?.length??0)-a.cost/4;
    };
    stageSnap(c,s,1,plays.reduce((best,p)=>value(p)>value(best)?p:best,plays[0]));
  }
  const first=snapLeader(c,s)??(random(s)<.5?0:1),order=[first,other(first)] as const;
  for(const side of order){
    const p=s.sides[side];
    for(const u of p.pending!){
      applyLocationArrival(c,s,p,u);
      p.board.push(u);executeEffects(c,s,side,u,'play');
    }
    p.pending=[];
  }
  for(const side of order)for(const u of [...s.sides[side].board])if(s.sides[side].board.includes(u))executeEffects(c,s,side,u,'turn_end');
  s.turn=0;s.log.push('Beide Seiten decken auf');
  if(s.turns>=6||s.moves>=MAX_MOVES){specialFinish(c,s,snapLeader(c,s));return}
  s.turns++;revealNextLocation(c,s);for(const side of [0,1] as const){const p=s.sides[side];p.energy=s.turns;draw(p,1);
    for(const u of [...p.board]){
      if(u.boostTurns>0&&--u.boostTurns===0)u.boost=0;
      if(p.board.includes(u))executeEffects(c,s,side,u,'turn_start')
    }
  }
}
function applySpecial(c:DuelConfig,s:DuelState,m:Move){
  if(c.profile==='pokemon')applyCreature(c,s,m);
  else if(c.profile==='lorcana')applyInk(c,s,m);
  else applySnap(c,s,m);
  if(s.phase==='main'&&s.moves>=MAX_MOVES){
    if(c.profile==='snap')specialFinish(c,s,snapLeader(c,s));
    else specialFinish(c,s,scoreWinner(...s.sides.map(p=>c.profile==='pokemon'?p.prizeCount??0:p.quest??0) as [number,number]));
  }
  s.log=s.log.slice(-8);
}
function specialComputer(c:DuelConfig,s:DuelState,moves:Move[]):Move{
  const own=s.sides[s.turn],enemy=s.sides[other(s.turn)];
  const score=(m:Move):number=>{
    if(m.kind==='promote')return 100+(own.board.find(u=>u.uid===m.uid)?.attached?.length??0)*10;
    // Undo belongs to a human planning a turn. In a bot it causes an endless play/undo loop.
    if(m.kind==='undo')return -100;
    if(m.kind==='retreat')return -2;
    if(m.kind==='play'){
      const a=card(c,own.hand[m.index]),u=own.board.find(x=>x.uid===m.target);
      if(c.profile==='pokemon'){
        if(a.creature_kind==='energy')return u?.row==='active'?80+(card(c,u.card).attack_energy?.includes(a.element!)?5:0):20;
        if(a.creature_kind==='evolution')return 90;
        return own.board.length<3?30:1;
      }
      return 20+a.power+(a.quest_points??0)*2-a.cost;
    }
    if(m.kind==='attack'){
      const a=own.board.find(u=>u.uid===m.uid)!,v=enemy.board.find(u=>u.uid===m.target);
      if(c.profile==='pokemon')return 70;
      return v&&a.power>=v.health&&v.power<a.health?85:12;
    }
    if(m.kind==='quest')return 60+(card(c,own.board.find(u=>u.uid===m.uid)!.card).quest_points??0);
    if(m.kind==='charge')return own.hand.length>1&&(own.ink?.length??0)<5?40-card(c,own.hand[m.index]).power:-1;
    return 0;
  };
  return moves.reduce((best,m)=>score(m)>score(best)?m:best,moves[0]??{kind:'end'});
}
