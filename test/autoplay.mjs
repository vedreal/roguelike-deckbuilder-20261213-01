// Headless auto-player: greedy bot plays full runs through the real engine.
// Asserts the game is winnable AND losable, never soft-locks, and every
// screen transition terminates. Run: node test/autoplay.mjs [runs]
import * as E from '../game/src/engine.js';

function cardValue(s, card) {
  const d = E.cardDef(card), c = s.combat;
  let v = 0;
  if (d.dmg) v += d.dmg * (d.hits || 1) * (d.target === 'all' ? c.enemies.filter(e => e.hp > 0).length : 1) + c.str * (d.hits || 1);
  if (d.block) v += d.block * (E.incomingDamage(s) > c.block ? 1.15 : 0.45);
  if (d.vuln) v += d.vuln * 4; if (d.weak) v += d.weak * 3.5;
  if (d.poison) v += d.poison * 1.6 * (d.target === 'all' ? c.enemies.filter(e => e.hp > 0).length : 1);
  if (d.str) v += d.str * 7; if (d.dex) v += d.dex * 6; if (d.thorns) v += d.thorns * 2.5;
  if (d.regen) v += d.regen * 4; if (d.draw) v += d.draw * 2.5; if (d.energy) v += d.energy * 4;
  if (d.heal) v += d.heal * (s.hp < s.maxHp * 0.7 ? 1 : 0.3);
  if (d.poisonMult) v += Math.max(...c.enemies.map(e => e.poison)) * 1.5;
  if (d.unplayable) v = -99;
  return v / (d.cost + 0.6);
}
function bestTarget(s) {
  let bi = 0, bv = -1;
  s.combat.enemies.forEach((e, i) => { if (e.hp > 0 && (bv < 0 || e.hp < bv)) { bv = e.hp; bi = i; } });
  return bi;
}
function playCombatTurn(s) {
  // potion when desperate or to finish
  if (s.hp < s.maxHp * 0.45) {
    const hi = s.potions.indexOf('heal'); if (hi >= 0) E.usePotion(s, hi, bestTarget(s));
    const bi = s.potions.indexOf('block'); if (bi >= 0 && E.incomingDamage(s) > s.combat.block + 8) E.usePotion(s, bi, bestTarget(s));
  }
  const bossFight = s.combat.enemies.some(e => e.boss || e.elite);
  for (const [id, when] of [['fire', bossFight], ['str', bossFight], ['poison', bossFight], ['energy', true]])
    if (when) { const i = s.potions.indexOf(id); if (i >= 0 && s.screen === 'combat') E.usePotion(s, i, bestTarget(s)); }
  for (let guard = 0; guard < 30 && s.screen === 'combat'; guard++) {
    const playable = E.playableCards(s).filter(p => p.ok);
    if (!playable.length) break;
    playable.sort((a, b) => cardValue(s, b.card) - cardValue(s, a.card));
    const pick = playable[0];
    if (cardValue(s, pick.card) <= 0) break;
    if (!E.playCard(s, pick.i, bestTarget(s))) break;
  }
  if (s.screen === 'combat') E.endTurn(s);
}
const REWARD_SCORE = (id) => {
  const d = E.CARDS[id];
  return (d.dmg || 0) * (d.hits || 1) + (d.block || 0) * 0.9 + (d.str || 0) * 8 + (d.dex || 0) * 7 +
    (d.poison || 0) * 1.4 + (d.draw || 0) * 3 + (d.energy || 0) * 5 + (d.regen || 0) * 4 +
    (d.rarity === 'rare' ? 9 : d.rarity === 'uncommon' ? 4 : 0) - d.cost * 2;
};
export function autoRun(seed, hero = 'archivist') {
  const s = E.createRun(seed, hero);
  for (let step = 0; step < 4000; step++) {
    if (s.over) return s;
    if (s.screen === 'map') {
      if (!s.map.available.length) throw new Error(`soft-lock: map with no available nodes seed=${seed}`);
      const nodes = s.map.available.map(id => s.map.nodes.find(n => n.id === id));
      const pref = (n) => {
        if (n.type === 'boss') return 100;
        if (n.type === 'rest') return s.hp < s.maxHp * 0.55 ? 90 : 30;
        if (n.type === 'elite') return s.hp > s.maxHp * 0.6 && s.floor > 2 ? 70 : 15;
        if (n.type === 'shop') return s.gold > 120 ? 65 : 25;
        if (n.type === 'event') return 55;
        return 50;
      };
      nodes.sort((a, b) => pref(b) - pref(a));
      E.chooseNode(s, nodes[0].id);
    } else if (s.screen === 'combat') playCombatTurn(s);
    else if (s.screen === 'reward') {
      const scored = s.reward.cards.map((id, i) => [REWARD_SCORE(id), i]).sort((a, b) => b[0] - a[0]);
      E.chooseReward(s, s.deck.length > 26 && scored[0][0] < 10 ? null : scored[0][1]);
    } else if (s.screen === 'shop') {
      for (let i = 0; i < s.shop.cards.length; i++)
        if (!s.shop.cards[i].sold && REWARD_SCORE(s.shop.cards[i].id) > 12) E.shopBuyCard(s, i);
      E.shopBuyRelic(s); E.shopBuyPotion(s);
      const strikes = s.deck.findIndex(c => c.id === 'strike' && !c.up);
      if (strikes >= 0 && s.deck.length > 14) E.shopRemoveCard(s, strikes);
      E.leaveShop(s);
    } else if (s.screen === 'rest') {
      if (s.hp < s.maxHp * 0.6) E.restHeal(s);
      else {
        const i = s.deck.findIndex(c => !c.up && E.CARDS[c.id].rarity !== 'status');
        if (i >= 0) E.restUpgrade(s, i); else E.restHeal(s);
      }
    } else if (s.screen === 'event') E.eventChoice(s, s.hp < s.maxHp * 0.4 ? 0 : 0);
    else throw new Error(`unknown screen ${s.screen} seed=${seed}`);
  }
  throw new Error(`run did not terminate seed=${seed} screen=${s.screen} act=${s.act} floor=${s.floor}`);
}

const N = Number(process.argv[2] || 300);
let wins = 0, losses = 0; const byHero = {}, deathAct = {};
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const hero = ['archivist', 'pyromancer', 'warden'][i % 3];
  const s = autoRun(`bot-${i}`, hero);
  byHero[hero] = byHero[hero] || { w: 0, n: 0 }; byHero[hero].n++;
  if (s.over === 'win') { wins++; byHero[hero].w++; }
  else { losses++; deathAct[s.act] = (deathAct[s.act] || 0) + 1; }
}
console.log(`runs=${N} wins=${wins} (${(wins / N * 100).toFixed(1)}%) losses=${losses} deathsByAct=${JSON.stringify(deathAct)}`);
for (const [h, v] of Object.entries(byHero)) console.log(`  ${h}: ${v.w}/${v.n} (${(v.w / v.n * 100).toFixed(1)}%)`);
console.log(`card pool=${E.REWARD_POOL.length} relics=${Object.keys(E.RELICS).length} enemies=${Object.keys(E.ENEMIES).length} time=${Date.now() - t0}ms`);
if (wins === 0) { console.error('FAIL: auto-player never wins — game may be unwinnable'); process.exit(1); }
if (losses === 0) { console.error('FAIL: auto-player never loses — game has no teeth'); process.exit(1); }
console.log('PASS: winnable, losable, no soft-locks');
