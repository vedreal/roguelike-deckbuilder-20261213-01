// ASHEN LEDGER — pure game engine (no DOM). The browser UI and the headless
// auto-player tests both drive this exact state machine, so a simulated run
// exercises the same rules a human plays.
// You are the last Archivist of a burning library-tower. Every floor is a
// page, every card a spell copied from a book that is already on fire.

// ---------- seeded RNG (mulberry32, state lives inside the run) ----------
export function rngNext(s) {
  s.rngState = (s.rngState + 0x6D2B79F5) >>> 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rand = (s, n) => Math.floor(rngNext(s) * n);
export const randRange = (s, a, b) => a + rand(s, b - a + 1);
export function shuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = rand(s, i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
export function hashSeed(str) {
  let h = 2166136261;
  for (const c of String(str)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------- cards ----------
// Fields: cost, type attack|skill|power, rarity, target enemy|all|self,
// dmg/hits/block/draw/energy/heal, vuln/weak/poison (on target), str/dex
// (self, permanent this combat), thorns/regen (self), exhaust, retain.
// `up` overrides fields when the card is upgraded (+).
export const CARDS = {
  // starters / commons
  strike:      { name:'Ember Strike', cost:1, type:'attack', rarity:'common', icon:'🗡', dmg:6, text:'Deal 6 damage.', up:{dmg:9,text:'Deal 9 damage.'} },
  guard:       { name:'Parchment Guard', cost:1, type:'skill', rarity:'common', icon:'🛡', block:5, text:'Gain 5 Block.', up:{block:8,text:'Gain 8 Block.'} },
  jab:         { name:'Quill Jab', cost:0, type:'attack', rarity:'common', icon:'🪶', dmg:3, draw:1, text:'Deal 3 damage. Draw 1 card.', up:{dmg:5,text:'Deal 5 damage. Draw 1 card.'} },
  cinder:      { name:'Cinder Toss', cost:1, type:'attack', rarity:'common', icon:'🔥', dmg:4, vuln:1, text:'Deal 4 damage. Apply 1 Vulnerable.', up:{dmg:6,vuln:2,text:'Deal 6 damage. Apply 2 Vulnerable.'} },
  inkbolt:     { name:'Ink Bolt', cost:1, type:'attack', rarity:'common', icon:'🖋', dmg:7, text:'Deal 7 damage.', up:{dmg:10,text:'Deal 10 damage.'} },
  shelve:      { name:'Shelve', cost:1, type:'skill', rarity:'common', icon:'📚', block:4, draw:1, text:'Gain 4 Block. Draw 1 card.', up:{block:7,text:'Gain 7 Block. Draw 1 card.'} },
  footnote:    { name:'Footnote', cost:0, type:'skill', rarity:'common', icon:'✎', block:3, text:'Gain 3 Block.', up:{block:5,text:'Gain 5 Block.'} },
  marginalia:  { name:'Marginalia', cost:1, type:'skill', rarity:'common', icon:'📝', weak:2, text:'Apply 2 Weak.', up:{weak:3,text:'Apply 3 Weak.'} },
  venomink:    { name:'Venom Ink', cost:1, type:'skill', rarity:'common', icon:'☠', poison:4, text:'Apply 4 Poison.', up:{poison:6,text:'Apply 6 Poison.'} },
  twin:        { name:'Twin Verses', cost:1, type:'attack', rarity:'common', icon:'⚔', dmg:4, hits:2, text:'Deal 4 damage twice.', up:{dmg:6,text:'Deal 6 damage twice.'} },
  candle:      { name:'Candlelight', cost:1, type:'skill', rarity:'common', icon:'🕯', draw:2, text:'Draw 2 cards.', up:{draw:3,text:'Draw 3 cards.'} },
  bluster:     { name:'Bluster', cost:1, type:'attack', rarity:'common', icon:'🌬', dmg:5, weak:1, text:'Deal 5 damage. Apply 1 Weak.', up:{dmg:8,text:'Deal 8 damage. Apply 1 Weak.'} },
  heavy:       { name:'Folio Slam', cost:2, type:'attack', rarity:'common', icon:'📕', dmg:14, text:'Deal 14 damage.', up:{dmg:19,text:'Deal 19 damage.'} },
  brace:       { name:'Iron Binding', cost:2, type:'skill', rarity:'common', icon:'⛓', block:11, text:'Gain 11 Block.', up:{block:15,text:'Gain 15 Block.'} },
  // uncommons
  flurry:      { name:'Page Flurry', cost:1, type:'attack', rarity:'uncommon', icon:'🍃', dmg:3, hits:3, text:'Deal 3 damage 3 times.', up:{dmg:4,text:'Deal 4 damage 3 times.'} },
  wildfire:    { name:'Wildfire', cost:2, type:'attack', rarity:'uncommon', icon:'🌋', dmg:9, target:'all', vuln:1, text:'Deal 9 damage to ALL enemies. Apply 1 Vulnerable.', up:{dmg:12,text:'Deal 12 damage to ALL enemies. Apply 1 Vulnerable.'} },
  secondwind:  { name:'Second Wind', cost:1, type:'skill', rarity:'uncommon', icon:'💨', block:6, energy:1, text:'Gain 6 Block and 1 Energy.', up:{block:9,text:'Gain 9 Block and 1 Energy.'} },
  annotate:    { name:'Annotate', cost:1, type:'power', rarity:'uncommon', icon:'✒', str:2, text:'Gain 2 Strength.', up:{str:3,text:'Gain 3 Strength.'} },
  calligraphy: { name:'Calligraphy', cost:1, type:'power', rarity:'uncommon', icon:'🖌', dex:2, text:'Gain 2 Dexterity.', up:{dex:3,text:'Gain 3 Dexterity.'} },
  thornpage:   { name:'Thorn Page', cost:1, type:'power', rarity:'uncommon', icon:'🌵', thorns:3, text:'Gain 3 Thorns.', up:{thorns:5,text:'Gain 5 Thorns.'} },
  leech:       { name:'Ink Leech', cost:2, type:'attack', rarity:'uncommon', icon:'🦇', dmg:8, heal:4, text:'Deal 8 damage. Heal 4 HP.', up:{dmg:11,heal:6,text:'Deal 11 damage. Heal 6 HP.'} },
  purge:       { name:'Purge the Draft', cost:1, type:'skill', rarity:'uncommon', icon:'🗑', exhaust:true, draw:2, energy:1, text:'Gain 1 Energy. Draw 2 cards. Exhaust.', up:{draw:3,text:'Gain 1 Energy. Draw 3 cards. Exhaust.'} },
  crescendo:   { name:'Crescendo', cost:2, type:'attack', rarity:'uncommon', icon:'🎼', dmg:10, vuln:2, text:'Deal 10 damage. Apply 2 Vulnerable.', up:{dmg:14,text:'Deal 14 damage. Apply 2 Vulnerable.'} },
  venomcloud:  { name:'Venom Cloud', cost:2, type:'skill', rarity:'uncommon', icon:'🧪', target:'all', poison:5, text:'Apply 5 Poison to ALL enemies.', up:{poison:7,text:'Apply 7 Poison to ALL enemies.'} },
  bulwark:     { name:'Bulwark Chapter', cost:2, type:'skill', rarity:'uncommon', icon:'🏰', block:8, draw:1, text:'Gain 8 Block. Draw 1 card.', up:{block:12,text:'Gain 12 Block. Draw 1 card.'} },
  riposte:     { name:'Riposte', cost:1, type:'attack', rarity:'uncommon', icon:'🤺', dmg:6, block:6, text:'Deal 6 damage. Gain 6 Block.', up:{dmg:9,block:9,text:'Deal 9 damage. Gain 9 Block.'} },
  // rares
  apocalypse:  { name:'Final Chapter', cost:3, type:'attack', rarity:'rare', icon:'☄', dmg:24, target:'all', text:'Deal 24 damage to ALL enemies.', up:{dmg:32,text:'Deal 32 damage to ALL enemies.'} },
  phoenix:     { name:'Phoenix Margin', cost:2, type:'power', rarity:'rare', icon:'🦅', regen:4, str:1, text:'Gain 4 Regen and 1 Strength.', up:{regen:6,text:'Gain 6 Regen and 1 Strength.'} },
  timestop:    { name:'Borrowed Hour', cost:2, type:'skill', rarity:'rare', icon:'⏳', exhaust:true, energy:2, draw:3, text:'Gain 2 Energy. Draw 3 cards. Exhaust.', up:{cost:1,text:'Gain 2 Energy. Draw 3 cards. Exhaust.'} },
  execution:   { name:'Red Pen', cost:2, type:'attack', rarity:'rare', icon:'🖍', dmg:16, vuln:2, weak:1, text:'Deal 16 damage. Apply 2 Vulnerable and 1 Weak.', up:{dmg:22,text:'Deal 22 damage. Apply 2 Vulnerable and 1 Weak.'} },
  aegis:       { name:'Aegis of Stacks', cost:2, type:'skill', rarity:'rare', icon:'🔰', block:18, thorns:2, text:'Gain 18 Block and 2 Thorns.', up:{block:24,text:'Gain 24 Block and 2 Thorns.'} },
  catalyst:    { name:'Catalyst Ink', cost:1, type:'skill', rarity:'rare', icon:'⚗', poisonMult:2, text:'Double an enemy\'s Poison.', up:{poisonMult:3,text:'Triple an enemy\'s Poison.'} },
  grandfinale: { name:'Grand Finale', cost:2, type:'attack', rarity:'rare', icon:'🎆', dmg:5, hits:4, text:'Deal 5 damage 4 times.', up:{dmg:7,text:'Deal 7 damage 4 times.'} },
  omniscience: { name:'Omniscience', cost:1, type:'power', rarity:'rare', icon:'👁', str:2, dex:2, text:'Gain 2 Strength and 2 Dexterity.', up:{str:3,dex:3,text:'Gain 3 Strength and 3 Dexterity.'} },
  // status / curse-like (added by enemies & events)
  ash:         { name:'Ash', cost:1, type:'skill', rarity:'status', icon:'🌫', exhaust:true, text:'Unplayable clutter. Exhausts if played for 1 Energy.', unplayable:true },
  burnpage:    { name:'Burning Page', cost:0, type:'skill', rarity:'status', icon:'🔥', selfDmg:2, exhaust:true, text:'Take 2 damage. Exhaust.', up:{selfDmg:1,text:'Take 1 damage. Exhaust.'} },
};
export const cardDef = (c) => {
  const d = CARDS[c.id];
  return c.up && d.up ? { ...d, ...d.up } : d;
};
export const REWARD_POOL = Object.keys(CARDS).filter(id => CARDS[id].rarity !== 'status');

export const RELICS = {
  emberheart:{ name:'Ember Heart', icon:'❤', text:'+12 Max HP. Heal 12.' },
  brasskey:  { name:'Brass Key', icon:'🗝', text:'Start each combat with 8 Block.' },
  quill:     { name:'Silver Quill', icon:'🪶', text:'Draw 1 extra card on turn 1.' },
  lantern:   { name:'Storm Lantern', icon:'🏮', text:'+1 Energy on turn 1.' },
  coinpurse: { name:'Coin Purse', icon:'👛', text:'Gain 25% more gold.' },
  whetstone: { name:'Whetstone', icon:'🪨', text:'Start each combat with 1 Strength.' },
  vellum:    { name:'Vellum Cloak', icon:'🧥', text:'Start each combat with 1 Dexterity.' },
  hourglass: { name:'Hourglass', icon:'⏳', text:'Every 3rd turn, gain 1 Energy.' },
  bloodink:  { name:'Blood Ink', icon:'🩸', text:'Heal 3 HP after each combat.' },
  thornband: { name:'Thorn Band', icon:'💍', text:'Start each combat with 3 Thorns.' },
  phoenixegg:{ name:'Phoenix Egg', icon:'🥚', text:'Once per run, survive death at 15 HP.' },
  magnifier: { name:'Magnifying Glass', icon:'🔍', text:'Card rewards offer 4 choices.' },
  anvil:     { name:'Pocket Anvil', icon:'⚒', text:'Rest sites also upgrade a random card.' },
  teacup:    { name:'Bottomless Teacup', icon:'🍵', text:'Potions are twice as strong.' },
};
export const POTIONS = {
  fire:   { name:'Fire Potion', icon:'🧨', text:'Deal 20 damage to an enemy.' },
  block:  { name:'Stone Potion', icon:'🪨', text:'Gain 12 Block.' },
  energy: { name:'Spark Potion', icon:'⚡', text:'Gain 2 Energy.' },
  heal:   { name:'Mend Potion', icon:'🧪', text:'Heal 15 HP.' },
  poison: { name:'Venom Potion', icon:'☠', text:'Apply 8 Poison.' },
  str:    { name:'Rage Potion', icon:'💢', text:'Gain 2 Strength.' },
};

export const HEROES = {
  archivist: { name:'The Archivist', icon:'📖', hp:80, blurb:'Balanced. A strike for every shelf, a guard for every door.',
    deck:['strike','strike','strike','strike','strike','guard','guard','guard','guard','cinder','shelve'] },
  pyromancer:{ name:'The Pyromancer', icon:'🔥', hp:74, blurb:'Fragile, furious. Vulnerable, poison and wildfire.',
    deck:['strike','strike','strike','strike','guard','guard','guard','cinder','cinder','venomink','jab'] },
  warden:    { name:'The Warden', icon:'🛡', hp:85, blurb:'A walking fortress. Block, thorns, patience.',
    deck:['strike','strike','strike','strike','guard','guard','guard','guard','guard','brace','footnote'] },
};

// ---------- enemies ----------
// pattern: list of intents cycled (with jitter). Intent kinds:
// atk dmg(x hits) | block n | buff str | debuff vuln/weak | poison | summonAsh | heal
export const ENEMIES = {
  // act 1 — The Lower Stacks
  moth:    { name:'Dust Moth', icon:'🦋', hp:[18,24], act:1, pattern:[{k:'atk',d:6},{k:'atk',d:4,h:2},{k:'debuff',weak:1}] },
  rat:     { name:'Margin Rat', icon:'🐀', hp:[16,22], act:1, pattern:[{k:'atk',d:5},{k:'atk',d:7},{k:'block',n:6}] },
  imp:     { name:'Cinder Imp', icon:'👺', hp:[20,27], act:1, pattern:[{k:'atk',d:7},{k:'buff',str:2},{k:'atk',d:5}] },
  wraith:  { name:'Index Wraith', icon:'👻', hp:[24,32], act:1, pattern:[{k:'debuff',vuln:1},{k:'atk',d:9},{k:'atk',d:6,h:2}] },
  golem:   { name:'Book Golem', icon:'🗿', hp:[34,44], act:1, pattern:[{k:'atk',d:10},{k:'block',n:10},{k:'atk',d:7,h:2}] },
  spider:  { name:'Bookmark Spider', icon:'🕷', hp:[22,30], act:1, pattern:[{k:'poison',n:3},{k:'atk',d:6},{k:'atk',d:8}] },
  // act 1 elite + boss
  knight:  { name:'Ashen Knight', icon:'♞', hp:[62,72], act:1, elite:true, pattern:[{k:'atk',d:11},{k:'block',n:12},{k:'atk',d:6,h:3},{k:'buff',str:2}] },
  librarian:{ name:'The Head Librarian', icon:'🧙', hp:[105,120], act:1, boss:true, pattern:[{k:'atk',d:12},{k:'summonAsh'},{k:'atk',d:7,h:2},{k:'buff',str:2},{k:'debuff',vuln:2,weak:1}] },
  // act 2 — The Burning Galleries
  hound:   { name:'Ember Hound', icon:'🐺', hp:[34,44], act:2, pattern:[{k:'atk',d:9},{k:'atk',d:6,h:2},{k:'buff',str:1}] },
  cultist: { name:'Pyre Cultist', icon:'🕯', hp:[32,42], act:2, pattern:[{k:'buff',str:3},{k:'atk',d:10},{k:'atk',d:12}] },
  serpent: { name:'Ink Serpent', icon:'🐍', hp:[38,50], act:2, pattern:[{k:'poison',n:4},{k:'atk',d:11},{k:'block',n:9}] },
  sentinel:{ name:'Gallery Sentinel', icon:'🗽', hp:[52,66], act:2, pattern:[{k:'block',n:14},{k:'atk',d:14},{k:'atk',d:8,h:2}] },
  banshee: { name:'Margin Banshee', icon:'👹', hp:[36,46], act:2, pattern:[{k:'debuff',weak:2},{k:'atk',d:13},{k:'debuff',vuln:1}] },
  phoenix: { name:'Gallery Phoenix', icon:'🦅', hp:[70,85], act:2, elite:true, pattern:[{k:'atk',d:8,h:2},{k:'heal',n:10},{k:'atk',d:16},{k:'buff',str:2}] },
  curator: { name:'The Curator of Ash', icon:'🎭', hp:[150,170], act:2, boss:true, pattern:[{k:'atk',d:15},{k:'atk',d:8,h:3},{k:'summonAsh'},{k:'buff',str:3},{k:'debuff',vuln:2}] },
  // act 3 — The Final Folio
  reaper:  { name:'Page Reaper', icon:'💀', hp:[55,70], act:3, pattern:[{k:'atk',d:16},{k:'debuff',vuln:2},{k:'atk',d:10,h:2}] },
  dragon:  { name:'Wyrmling of Print', icon:'🐉', hp:[68,86], act:3, pattern:[{k:'atk',d:12,h:2},{k:'buff',str:2},{k:'atk',d:20}] },
  oracle:  { name:'Blind Oracle', icon:'🔮', hp:[50,64], act:3, pattern:[{k:'poison',n:5},{k:'debuff',weak:2,vuln:1},{k:'atk',d:14}] },
  titan:   { name:'Atlas Titan', icon:'🌍', hp:[85,105], act:3, pattern:[{k:'block',n:18},{k:'atk',d:19},{k:'atk',d:11,h:2}] },
  lich:    { name:'The Proofreader', icon:'☠', hp:[105,125], act:3, elite:true, pattern:[{k:'debuff',vuln:2,weak:1},{k:'atk',d:11,h:3},{k:'heal',n:14},{k:'atk',d:22}] },
  author:  { name:'THE AUTHOR', icon:'✍', hp:[210,240], act:3, boss:true, pattern:[{k:'atk',d:18},{k:'summonAsh'},{k:'atk',d:10,h:3},{k:'buff',str:3},{k:'debuff',vuln:2,weak:1},{k:'atk',d:26}] },
};
const ACT_NAMES = ['The Lower Stacks', 'The Burning Galleries', 'The Final Folio'];
export const actName = (a) => ACT_NAMES[a - 1] || 'Beyond';

// ---------- map ----------
// 8 rows per act, 3-4 columns, edges to next row (col-1..col+1), boss on top.
export function genMap(s) {
  const rows = 8, nodes = [];
  for (let r = 0; r < rows; r++) {
    const cols = r === 0 ? 3 : randRange(s, 3, 4);
    for (let c = 0; c < cols; c++) {
      let type = 'fight';
      const roll = rngNext(s);
      if (r === 0) type = 'fight';
      else if (r === rows - 1) type = rngNext(s) < 0.6 ? 'rest' : 'shop';
      else if (roll < 0.42) type = 'fight';
      else if (roll < 0.55) type = 'event';
      else if (roll < 0.66) type = 'elite';
      else if (roll < 0.78) type = 'rest';
      else if (roll < 0.88) type = 'shop';
      else type = 'fight';
      nodes.push({ id: `${r}-${c}`, row: r, col: c, cols, type, next: [], done: false });
    }
  }
  const boss = { id: 'boss', row: rows, col: 1, cols: 3, type: 'boss', next: [], done: false };
  nodes.push(boss);
  const byRow = (r) => nodes.filter(n => n.row === r);
  for (let r = 0; r < rows; r++) {
    const cur = byRow(r), nxt = r === rows - 1 ? [boss] : byRow(r + 1);
    for (const n of cur) {
      const targets = nxt.filter(m => Math.abs((m.col / Math.max(1, m.cols - 1)) - (n.col / Math.max(1, n.cols - 1))) <= 0.51);
      const picks = shuffle(s, [...(targets.length ? targets : nxt)]).slice(0, randRange(s, 1, Math.min(2, targets.length || 1)));
      n.next = [...new Set(picks.map(p => p.id))];
    }
    // every next-row node must be reachable
    for (const m of nxt) if (!cur.some(n => n.next.includes(m.id))) {
      const near = cur.reduce((a, b) => Math.abs(b.col - m.col) < Math.abs(a.col - m.col) ? b : a);
      near.next.push(m.id);
    }
  }
  return { nodes, current: null, available: byRow(0).map(n => n.id) };
}

// ---------- run ----------
export function createRun(seedStr, heroId = 'archivist') {
  const hero = HEROES[heroId] || HEROES.archivist;
  const s = {
    seed: String(seedStr ?? 'ashen'), hero: heroId,
    rngState: hashSeed(seedStr ?? 'ashen') || 1,
    screen: 'map', act: 1, floor: 0,
    hp: hero.hp, maxHp: hero.hp, gold: 60,
    deck: hero.deck.map(id => ({ id, up: false })),
    relics: [], potions: ['fire', null, null],
    map: null, combat: null, reward: null, shop: null, event: null,
    log: [`You enter ${ACT_NAMES[0]}. The shelves are already smouldering.`],
    stats: { kills: 0, cardsPlayed: 0, dmgDealt: 0, goldEarned: 0, elites: 0, turns: 0 },
    phoenixUsed: false, over: null,
  };
  s.map = genMap(s);
  return s;
}
export const hasRelic = (s, id) => s.relics.includes(id);
function gainGold(s, n) {
  if (hasRelic(s, 'coinpurse')) n = Math.round(n * 1.25);
  s.gold += n; s.stats.goldEarned += n; return n;
}
function heal(s, n) { s.hp = Math.min(s.maxHp, s.hp + n); }
function randomRelic(s) {
  const pool = Object.keys(RELICS).filter(id => !s.relics.includes(id));
  if (!pool.length) { gainGold(s, 40); return null; }
  const id = pool[rand(s, pool.length)];
  s.relics.push(id);
  if (id === 'emberheart') { s.maxHp += 12; heal(s, 12); }
  return id;
}
function rollCardReward(s, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const roll = rngNext(s);
    const rarity = roll < 0.45 ? 'common' : roll < 0.84 ? 'uncommon' : 'rare';
    const pool = REWARD_POOL.filter(id => CARDS[id].rarity === rarity && !out.includes(id));
    out.push(pool[rand(s, pool.length)]);
  }
  return out;
}
function rollPotion(s) { const k = Object.keys(POTIONS); return k[rand(s, k.length)]; }
function addPotion(s, id) {
  const i = s.potions.indexOf(null);
  if (i >= 0) { s.potions[i] = id; return true; }
  return false;
}

// ---------- combat ----------
function pickEncounter(s, type) {
  const pool = Object.entries(ENEMIES).filter(([, e]) => e.act === s.act &&
    (type === 'boss' ? e.boss : type === 'elite' ? e.elite : !e.boss && !e.elite));
  if (type !== 'fight') return [pool[rand(s, pool.length)][0]];
  // packs stay small: 1-2 foes, a rare trio only deep in later acts
  const roll = rngNext(s);
  const n = s.floor < 3 ? (roll < 0.55 ? 1 : 2)
    : roll < 0.45 ? 1 : roll < 0.88 ? 2 : (s.act >= 2 ? 3 : 2);
  const out = [];
  for (let i = 0; i < n; i++) out.push(pool[rand(s, pool.length)][0]);
  // soften early triple packs: first floors never face 3
  return out;
}
export function startCombat(s, type) {
  const ids = pickEncounter(s, type);
  const scale = 0.82 + (s.act - 1) * 0.06 + Math.max(0, s.floor - 4) * 0.012;
  const enemies = ids.map(id => {
    const e = ENEMIES[id];
    const hp = Math.round(randRange(s, e.hp[0], e.hp[1]) * (type === 'fight' ? scale : type === 'boss' ? 0.76 : 0.82));
    return { id, name: e.name, icon: e.icon, hp, maxHp: hp, block: 0,
      vuln: 0, weak: 0, poison: 0, str: 0, intentIdx: rand(s, e.pattern.length), intent: null, boss: !!e.boss, elite: !!e.elite };
  });
  s.combat = {
    type, enemies, turn: 0, energy: 3, maxEnergy: 3, block: 0,
    str: 0, dex: 0, thorns: 0, regen: 0, vuln: 0, weak: 0,
    draw: shuffle(s, s.deck.map(c => ({ ...c }))), hand: [], discard: [], exhaust: [],
    fx: [], // {kind:'dmg'|'block'|'heal'|'poison', target:-1|enemyIdx, amount, text}
  };
  if (hasRelic(s, 'brasskey')) s.combat.block += 8;
  if (hasRelic(s, 'whetstone')) s.combat.str += 1;
  if (hasRelic(s, 'vellum')) s.combat.dex += 1;
  if (hasRelic(s, 'thornband')) s.combat.thorns += 3;
  for (const e of enemies) rollIntent(s, e);
  s.screen = 'combat';
  startPlayerTurn(s, true);
  s.log.push(type === 'boss' ? `⚠ ${enemies[0].name} bars the way up.` :
    type === 'elite' ? `An elite guardian: ${enemies[0].name}!` :
    `Ambushed by ${enemies.map(e => e.name).join(' and ')}.`);
}
function rollIntent(s, e) {
  const pat = ENEMIES[e.id].pattern;
  const base = pat[e.intentIdx % pat.length];
  // clone + soften raw attack numbers a touch so block play can keep up;
  // intentText reads the same stored intent, so the telegraph stays honest
  e.intent = base.k === 'atk' ? { ...base, d: Math.max(2, Math.round(base.d * 0.82)) } : { ...base };
  e.intentIdx++;
}
export function intentText(e) {
  const i = e.intent; if (!i) return '';
  switch (i.k) {
    case 'atk': { const d = Math.max(0, i.d + e.str); return `⚔ ${d}${i.h ? '×' + i.h : ''}`; }
    case 'block': return `🛡 ${i.n}`;
    case 'buff': return `⬆ +${i.str} Str`;
    case 'debuff': return `💀 ${i.vuln ? i.vuln + ' Vuln ' : ''}${i.weak ? i.weak + ' Weak' : ''}`.trim();
    case 'poison': return `☠ ${i.n} Poison`;
    case 'summonAsh': return '🌫 Ash';
    case 'heal': return `✚ Heal ${i.n}`;
    default: return '?';
  }
}
export function incomingDamage(s) {
  if (!s.combat) return 0;
  let total = 0;
  for (const e of s.combat.enemies) {
    if (e.hp <= 0 || !e.intent || e.intent.k !== 'atk') continue;
    let d = Math.max(0, e.intent.d + e.str);
    if (e.weak > 0) d = Math.floor(d * 0.75);
    total += d * (e.intent.h || 1);
  }
  return total;
}
function drawCards(s, n) {
  const c = s.combat;
  for (let i = 0; i < n; i++) {
    if (!c.draw.length) {
      if (!c.discard.length) return;
      c.draw = shuffle(s, c.discard); c.discard = [];
    }
    if (c.hand.length < 10) c.hand.push(c.draw.pop());
    else c.discard.push(c.draw.pop());
  }
}
function startPlayerTurn(s, first = false) {
  const c = s.combat;
  c.turn++; s.stats.turns++;
  c.block = first ? c.block : 0;
  c.energy = c.maxEnergy + (first && hasRelic(s, 'lantern') ? 1 : 0) +
    (hasRelic(s, 'hourglass') && c.turn % 3 === 0 ? 1 : 0);
  if (c.regen > 0) { heal(s, c.regen); c.fx.push({ kind: 'heal', target: -1, amount: c.regen }); }
  drawCards(s, 5 + (first && hasRelic(s, 'quill') ? 1 : 0));
}
function damageEnemy(s, e, raw, idx) {
  const c = s.combat;
  let d = raw;
  if (e.vuln > 0) d = Math.floor(d * 1.5);
  const blocked = Math.min(e.block, d); e.block -= blocked; d -= blocked;
  e.hp -= d; s.stats.dmgDealt += d;
  c.fx.push({ kind: 'dmg', target: idx, amount: d, blocked });
  if (e.hp <= 0 && !e.counted) { e.counted = true; s.stats.kills++; s.log.push(`${e.name} crumbles to ash.`); }
  return d;
}
function damagePlayer(s, raw, source) {
  const c = s.combat;
  let d = raw;
  if (c && c.vuln > 0) d = Math.floor(d * 1.5);
  const blocked = Math.min(c ? c.block : 0, d);
  if (c) c.block -= blocked;
  d -= blocked; s.hp -= d;
  if (c) c.fx.push({ kind: 'dmg', target: -1, amount: d, blocked });
  if (source && c && c.thorns > 0 && source.hp > 0) damageEnemy(s, source, c.thorns, c.enemies.indexOf(source));
  checkDeath(s);
  return d;
}
function checkDeath(s) {
  if (s.hp > 0) return;
  if (hasRelic(s, 'phoenixegg') && !s.phoenixUsed) {
    s.phoenixUsed = true; s.hp = 15;
    s.log.push('🥚 The Phoenix Egg cracks — you refuse to burn!');
    return;
  }
  s.hp = 0; s.over = 'lose'; s.screen = 'gameover';
}
export function playableCards(s) {
  if (!s.combat) return [];
  return s.combat.hand.map((c, i) => ({ i, card: c, def: cardDef(c), ok: cardDef(c).cost <= s.combat.energy && !cardDef(c).unplayable }));
}
export function playCard(s, handIdx, targetIdx = 0) {
  const c = s.combat; if (!c || s.screen !== 'combat') return false;
  const card = c.hand[handIdx]; if (!card) return false;
  const d = cardDef(card);
  if (d.unplayable || d.cost > c.energy) return false;
  const alive = c.enemies.map((e, i) => i).filter(i => c.enemies[i].hp > 0);
  if (!alive.length) return false;
  if (!alive.includes(targetIdx)) targetIdx = alive[0];
  c.energy -= d.cost;
  c.hand.splice(handIdx, 1);
  s.stats.cardsPlayed++;
  const targets = d.target === 'all' ? alive : [targetIdx];
  if (d.dmg) for (const ti of targets) for (let h = 0; h < (d.hits || 1); h++)
    if (c.enemies[ti].hp > 0) damageEnemy(s, c.enemies[ti], Math.max(0, d.dmg + c.str), ti);
  for (const ti of targets) {
    const e = c.enemies[ti];
    if (d.vuln) e.vuln += d.vuln;
    if (d.weak) e.weak += d.weak;
    if (d.poison) { e.poison += d.poison; c.fx.push({ kind: 'poison', target: ti, amount: d.poison }); }
    if (d.poisonMult) e.poison = Math.min(999, e.poison * d.poisonMult);
  }
  if (d.block) { const b = d.block + c.dex; c.block += b; c.fx.push({ kind: 'block', target: -1, amount: b }); }
  if (d.str) c.str += d.str;
  if (d.dex) c.dex += d.dex;
  if (d.thorns) c.thorns += d.thorns;
  if (d.regen) c.regen += d.regen;
  if (d.heal) { heal(s, d.heal); c.fx.push({ kind: 'heal', target: -1, amount: d.heal }); }
  if (d.energy) c.energy += d.energy;
  if (d.selfDmg) damagePlayer(s, d.selfDmg, null);
  if (d.draw) drawCards(s, d.draw);
  (d.exhaust ? c.exhaust : c.discard).push(card);
  if (c.enemies.every(e => e.hp <= 0)) winCombat(s);
  return true;
}
export function usePotion(s, slot, targetIdx = 0) {
  const c = s.combat; const id = s.potions[slot];
  if (!c || !id || s.screen !== 'combat') return false;
  const mult = hasRelic(s, 'teacup') ? 2 : 1;
  const alive = c.enemies.map((e, i) => i).filter(i => c.enemies[i].hp > 0);
  if (!alive.includes(targetIdx)) targetIdx = alive[0];
  const e = c.enemies[targetIdx];
  if (id === 'fire') damageEnemy(s, e, 20 * mult, targetIdx);
  if (id === 'block') c.block += 12 * mult;
  if (id === 'energy') c.energy += 2 * mult;
  if (id === 'heal') heal(s, 15 * mult);
  if (id === 'poison') e.poison += 8 * mult;
  if (id === 'str') c.str += 2 * mult;
  s.potions[slot] = null;
  s.log.push(`Used ${POTIONS[id].name}.`);
  if (c.enemies.every(x => x.hp <= 0)) winCombat(s);
  return true;
}
export function endTurn(s) {
  const c = s.combat; if (!c || s.screen !== 'combat') return;
  // burning pages in hand bite; the rest is discarded
  for (const card of [...c.hand]) if (card.id === 'burnpage') damagePlayer(s, 2, null);
  c.discard.push(...c.hand); c.hand = [];
  if (s.over) return;
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    // poison ticks before the enemy acts
    if (e.poison > 0) {
      e.hp -= e.poison; c.fx.push({ kind: 'poison', target: c.enemies.indexOf(e), amount: e.poison });
      e.poison = Math.max(0, e.poison - 1);
      if (e.hp <= 0) { if (!e.counted) { e.counted = true; s.stats.kills++; } continue; }
    }
    e.block = 0;
    const i = e.intent;
    if (i.k === 'atk') {
      let d = Math.max(0, i.d + e.str);
      if (e.weak > 0) d = Math.floor(d * 0.75);
      for (let h = 0; h < (i.h || 1); h++) { damagePlayer(s, d, e); if (s.over || e.hp <= 0) break; }
    } else if (i.k === 'block') e.block += i.n;
    else if (i.k === 'buff') e.str += i.str;
    else if (i.k === 'debuff') { c.vuln += i.vuln || 0; c.weak += i.weak || 0; }
    else if (i.k === 'poison') { damagePlayer(s, i.n, null); s.log.push(`${e.name} spits venom for ${i.n}.`); }
    else if (i.k === 'summonAsh') { c.discard.push({ id: 'ash', up: false }, { id: 'ash', up: false }); s.log.push(`${e.name} fills your deck with Ash.`); }
    else if (i.k === 'heal') e.hp = Math.min(e.maxHp, e.hp + i.n);
    if (s.over) return;
    if (e.vuln > 0) e.vuln--;
    if (e.weak > 0) e.weak--;
    rollIntent(s, e);
  }
  if (c.enemies.every(e => e.hp <= 0)) { winCombat(s); return; }
  if (c.vuln > 0) c.vuln--;
  if (c.weak > 0) c.weak--;
  startPlayerTurn(s);
}
function winCombat(s) {
  const c = s.combat, type = c.type;
  if (hasRelic(s, 'bloodink')) heal(s, 3);
  const gold = gainGold(s, type === 'boss' ? randRange(s, 80, 110) : type === 'elite' ? randRange(s, 35, 55) : randRange(s, 14, 28));
  const reward = { gold, cards: rollCardReward(s, hasRelic(s, 'magnifier') ? 4 : 3),
    potion: rngNext(s) < 0.4 ? rollPotion(s) : null, relic: null, type };
  if (type === 'elite') { reward.relic = randomRelic(s); s.stats.elites++; }
  if (type === 'boss') reward.relic = randomRelic(s);
  s.reward = reward; s.combat = null; s.screen = 'reward';
  s.log.push(`Victory! +${gold} gold.`);
}
export function chooseReward(s, idx) {
  if (s.screen !== 'reward') return;
  const r = s.reward;
  if (idx !== null && r.cards[idx]) { s.deck.push({ id: r.cards[idx], up: false }); s.log.push(`Added ${CARDS[r.cards[idx]].name} to your deck.`); }
  if (r.potion) addPotion(s, r.potion);
  const wasBoss = r.type === 'boss';
  s.reward = null;
  if (wasBoss) {
    if (s.act >= 3) { s.over = 'win'; s.screen = 'victory'; s.log.push('The Author sets down the pen. The library is yours.'); return; }
    s.act++; s.floor = 0; heal(s, Math.round(s.maxHp * 0.45));
    s.map = genMap(s); s.screen = 'map';
    s.log.push(`You climb into ${actName(s.act)}.`);
    return;
  }
  advanceMap(s);
}
function advanceMap(s) {
  const cur = s.map.nodes.find(n => n.id === s.map.current);
  s.map.available = cur ? cur.next.filter(id => !s.map.nodes.find(n => n.id === id).done) : [];
  s.screen = 'map';
}

// ---------- map nodes: shop / rest / event ----------
export const EVENTS = [
  { id:'fountain', title:'The Ink Fountain', icon:'⛲', text:'A fountain of living ink murmurs your name. Drink, and something in you rewrites itself.',
    choices:[{label:'Drink deep (+14 HP, gain Ash)', apply:s=>{heal(s,14);s.deck.push({id:'ash',up:false});return 'Warm ink. You feel mended, and heavier.';}},
             {label:'Bottle it (gain a potion)', apply:s=>{addPotion(s,rollPotion(s));return 'You cork the murmur for later.';}},
             {label:'Walk away', apply:()=>'The murmur fades.'}] },
  { id:'scribe', title:'The Bound Scribe', icon:'⛓', text:'A scribe chained to his desk begs: "One page of yours for my freedom. Any page."',
    choices:[{label:'Give a card (remove a random card, +60 gold)', apply:s=>{const i=rand(s,s.deck.length);const [c]=s.deck.splice(i,1);gainGold(s,60);return `He takes your ${CARDS[c.id].name} and vanishes, laughing.`;}},
             {label:'Refuse', apply:()=>'His chains rattle long after you leave.'}] },
  { id:'shrine', title:'Shrine of Margins', icon:'🕯', text:'Candles burn in the white space around an enormous page.',
    choices:[{label:'Pray (upgrade a random card)', apply:s=>{const pool=s.deck.filter(c=>!c.up);if(pool.length){const c=pool[rand(s,pool.length)];c.up=true;return `${CARDS[c.id].name} glows, improved.`;}return 'Nothing left to improve.';}},
             {label:'Take the offerings (+45 gold)', apply:s=>{gainGold(s,45);return 'The candles gutter. Worth it.';}}] },
  { id:'gambler', title:'The Page Gambler', icon:'🎲', text:'"Double or nothing, Archivist. The tower loves a wager."',
    choices:[{label:'Wager 40 gold', apply:s=>{if(s.gold<40)return 'You cannot cover the bet.';s.gold-=40;if(rngNext(s)<0.55){gainGold(s,90);return 'The page lands face-up. You win 90 gold!';}return 'Face-down. The tower keeps your 40.';}},
             {label:'Decline', apply:()=>'He shrugs and shuffles the deck of fates.'}] },
  { id:'mirror', title:'The Mirror Shelf', icon:'🪞', text:'Every book here is about you. One of them is open to tomorrow.',
    choices:[{label:'Read tomorrow (+8 Max HP, take 6 damage)', apply:s=>{s.maxHp+=8;heal(s,8);s.hp-=6;checkDeath(s);return 'You know too much now. It helps.';}},
             {label:'Close the book (heal 10)', apply:s=>{heal(s,10);return 'Some pages are kinder unread.';}}] },
  { id:'forge', title:'The Ember Forge', icon:'🔨', text:'A forge that burns books for fuel. Its smith nods at your deck.',
    choices:[{label:'Forge (upgrade 2 random cards, take 5 damage)', apply:s=>{s.hp-=5;const pool=s.deck.filter(c=>!c.up);for(let k=0;k<2&&pool.length;k++){const c=pool.splice(rand(s,pool.length),1)[0];c.up=true;}checkDeath(s);return 'Sparks, hammering, stronger pages.';}},
             {label:'Warm your hands (heal 8)', apply:s=>{heal(s,8);return 'For a moment, the tower is almost kind.';}}] },
];
export function chooseNode(s, nodeId) {
  if (s.screen !== 'map' || !s.map.available.includes(nodeId)) return false;
  const node = s.map.nodes.find(n => n.id === nodeId);
  node.done = true; s.map.current = nodeId; s.map.available = [];
  s.floor = node.row + 1;
  if (node.type === 'fight' || node.type === 'elite' || node.type === 'boss') startCombat(s, node.type);
  else if (node.type === 'shop') openShop(s);
  else if (node.type === 'rest') { s.screen = 'rest'; }
  else if (node.type === 'event') { s.event = EVENTS[rand(s, EVENTS.length)]; s.screen = 'event'; }
  return true;
}
function openShop(s) {
  const cards = rollCardReward(s, 5).map(id => ({ id,
    price: CARDS[id].rarity === 'rare' ? randRange(s, 140, 175) : CARDS[id].rarity === 'uncommon' ? randRange(s, 75, 105) : randRange(s, 45, 70),
    sold: false }));
  const relicPool = Object.keys(RELICS).filter(id => !s.relics.includes(id));
  s.shop = { cards,
    relic: relicPool.length ? { id: relicPool[rand(s, relicPool.length)], price: randRange(s, 140, 190), sold: false } : null,
    potion: { id: rollPotion(s), price: randRange(s, 35, 55), sold: false },
    removePrice: 75, removed: false };
  s.screen = 'shop';
  s.log.push('A merchant of singed pages waves you over.');
}
export function shopBuyCard(s, i) {
  const it = s.shop?.cards[i]; if (!it || it.sold || s.gold < it.price) return false;
  s.gold -= it.price; it.sold = true; s.deck.push({ id: it.id, up: false }); return true;
}
export function shopBuyRelic(s) {
  const it = s.shop?.relic; if (!it || it.sold || s.gold < it.price) return false;
  s.gold -= it.price; it.sold = true; s.relics.push(it.id);
  if (it.id === 'emberheart') { s.maxHp += 12; heal(s, 12); }
  return true;
}
export function shopBuyPotion(s) {
  const it = s.shop?.potion; if (!it || it.sold || s.gold < it.price || !s.potions.includes(null)) return false;
  s.gold -= it.price; it.sold = true; addPotion(s, it.id); return true;
}
export function shopRemoveCard(s, deckIdx) {
  if (!s.shop || s.shop.removed || s.gold < s.shop.removePrice || !s.deck[deckIdx]) return false;
  s.gold -= s.shop.removePrice; s.shop.removed = true;
  const [c] = s.deck.splice(deckIdx, 1);
  s.log.push(`The merchant burns your ${CARDS[c.id].name}.`);
  return true;
}
export function leaveShop(s) { if (s.screen === 'shop') { s.shop = null; advanceMap(s); } }
export function restHeal(s) {
  if (s.screen !== 'rest') return;
  heal(s, Math.round(s.maxHp * 0.3));
  if (hasRelic(s, 'anvil')) { const pool = s.deck.filter(c => !c.up); if (pool.length) pool[rand(s, pool.length)].up = true; }
  s.log.push('You rest among the stacks.');
  advanceMap(s);
}
export function restUpgrade(s, deckIdx) {
  if (s.screen !== 'rest' || !s.deck[deckIdx] || s.deck[deckIdx].up) return false;
  s.deck[deckIdx].up = true;
  s.log.push(`Upgraded ${CARDS[s.deck[deckIdx].id].name}.`);
  advanceMap(s); return true;
}
export function eventChoice(s, i) {
  if (s.screen !== 'event' || !s.event.choices[i]) return null;
  const msg = s.event.choices[i].apply(s);
  s.event = null;
  if (!s.over) advanceMap(s);
  return msg;
}
export function score(s) {
  return s.stats.kills * 10 + s.stats.elites * 50 + (s.act - 1) * 200 + s.floor * 15 +
    s.deck.length * 2 + s.relics.length * 25 + (s.over === 'win' ? 1000 : 0) + Math.max(0, s.hp);
}
