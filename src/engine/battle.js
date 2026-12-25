function notifyUnitDelta(u, text, color = "#fde047") {
  if (!u || !text) return;
  u.lastDelta = { text, color, until: battle.time + 1.15 };
  if (typeof spawnUnitFloatingDelta === "function") {
    spawnUnitFloatingDelta(u.uid, text, color);
  }
}

function getUnitEffectiveShield(u) {
  if (!u) return 0;
  const baseVal = u.shield + u.rankBonusShield;
  if (baseVal > 0) return u.tera === "steel" ? Math.round(baseVal * 1.4) : baseVal;
  return u.tera === "steel" ? 35 : 0;
}

function getUnitEffectiveBurn(u) {
  if (!u) return 0;
  if (u.burn > 0) return u.tera === "fire" ? Math.round(u.burn * 1.2) : u.burn;
  return u.tera === "fire" ? 6 : 0;
}

function getUnitEffectivePoison(u) {
  if (!u) return 0;
  if (u.poison > 0) return u.tera === "poison" ? Math.round(u.poison * 1.15) : u.poison;
  return u.tera === "poison" ? 5 : 0;
}

function getUnitEffectiveConfusion(u) {
  if (!u) return 0;
  if (u.confusion > 0) return u.confusion;
  return u.tera === "ghost" ? 14 : 0;
}

function getUnitEffectiveCd(u) {
  if (!u) return 4.0;
  const raw = u.tera === "electric" ? (u.cd / 1.15) : u.cd;
  return Number(Math.max(0.85, raw).toFixed(2));
}

function unitCanDealDamage(u) {
  return !!u && (u.dmg > 0 || u.rankBonusDmg > 0 || u.rankDmg > 0 || u.explodeDmg > 0);
}
function unitCanGainShield(u) {
  return !!u && (u.shield > 0 || u.rankBonusShield > 0 || u.rankShield > 0 || u.cardId === "chansey" || u.tera === "steel");
}
function unitCanHeal(u) {
  return !!u && (u.heal > 0 || u.rankBonusHeal > 0 || u.rankHeal > 0);
}
function unitCanCrit(u) {
  return !!u && (u.crit > 0 || u.tera === "fighting");
}

let battleRng = Math.random;
function setBattleSeed(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  battleRng = function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_SLOTS = 10;
const COOL_FLOOR = 1.0;
const ICD_SEC = 0.25;

const battle = {
  running: false, paused: false, time: 0,
  riftWarned: false, riftActive: false, riftTickTimer: 0, riftTickCount: 0, riftTimeoutWin: false,
  playerHp: 1200, enemyHp: 1200, playerMaxHp: 1200, enemyMaxHp: 1200,
  playerShield: 0, enemyShield: 0,
  playerBurn: 0, enemyBurn: 0,
  playerPoison: 0, enemyPoison: 0,
  burnTickTimer: 0, poisonTickTimer: 0,
  weather: "none", weatherLeft: 0,
  playerPassives: [], enemyPassives: [],
  playerBoard: [], enemyBoard: [], pcBox: [],
  pendingActions: [],
  reviveOrbUsed: { player: false, enemy: false },
  focusSashUsed: { player: false, enemy: false },
  leftoversTimer: { player: 0, enemy: 0 },
  selected: null, logs: [], stats: {}, lastEventAt: {}
};

const TIER_OUTPUT_MULT = {
  bronze: 1.0,
  silver: 1.48,
  gold: 2.18,
  diamond: 3.15,
  legendary: 3.45
};

const TIER_COOLDOWN_MODE_MULT = {
  bronze: 1.0,
  silver: 1.18,
  gold: 1.38,
  diamond: 1.62,
  legendary: 1.75
};

function computeCdForCardTier(base, tier) {
  if (base.scaleMode === "cooldown" && base.cdByTier) {
    const order = ["bronze", "silver", "gold", "diamond", "legendary"];
    const idx = order.indexOf(tier);
    for (let i = idx; i >= 0; i--) {
      if (typeof base.cdByTier[order[i]] === "number") {
        return Math.max(COOL_FLOOR, base.cdByTier[order[i]]);
      }
    }
  }
  return Math.max(COOL_FLOOR, base.cd || 4.0);
}

function tierMultiplierFor(base, tier) {
  const table = base.scaleMode === "cooldown" ? TIER_COOLDOWN_MODE_MULT : TIER_OUTPUT_MULT;
  const targetMult = table[tier] || 1.0;
  const startMult = table[base.startTier] || 1.0;
  return Math.max(0.75, targetMult / startMult);
}

function applyTierCondUpgrade(u, newTier) {
  const map = (typeof TIER_COND_UPGRADE !== "undefined" && TIER_COND_UPGRADE[u.cardId]) || null;
  const entry = map && map[newTier];
  if (entry) {
    if (entry.cond) u.cond = entry.cond;
    if (typeof entry.charge === "number") u.chargeBonus = entry.charge;
    if (typeof entry.shieldBonus === "number") u.condShieldBonus = entry.shieldBonus;
  }
}

function defaultVitMods() {
  return { dmg: 0, shield: 0, heal: 0, burn: 0, poison: 0, confusion: 0, aoeConfusion: 0, crit: 0 };
}

function recalcUnitFromBase(u, base, tier) {
  const stg = resolveStage(base, tier);
  const scale = tierMultiplierFor(base, tier);
  const dotScale = Math.pow(scale, 0.85);
  const vm = u.vitMods || defaultVitMods();

  u.tier = tier;
  u.name = stg.name;
  u.dmg = Math.max(0, Math.round((base.dmg || 0) * scale) + (vm.dmg || 0));
  u.shield = Math.max(0, Math.round((base.shield || 0) * scale) + (vm.shield || 0));
  u.heal = Math.max(0, Math.round((base.heal || 0) * scale) + (vm.heal || 0));
  u.burn = Math.max(0, Math.round((base.burn || 0) * dotScale) + (vm.burn || 0));
  u.poison = Math.max(0, Math.round((base.poison || 0) * dotScale) + (vm.poison || 0));
  u.confusion = Math.max(0, Math.round((base.confusion || 0) * dotScale) + (vm.confusion || 0));
  u.aoeConfusion = Math.max(0, Math.round((base.aoeConfusion || 0) * dotScale) + (vm.aoeConfusion || 0));
  u.explodeDmg = Math.round((base.explodeDmg || 0) * scale);
  u.explodeBurn = Math.round((base.explodeBurn || 0) * dotScale);
  u.selfBurn = base.selfBurn ? Math.max(1, Math.round(base.selfBurn * dotScale)) : 0;
  u.rankDmg = base.rankDmg ? Math.max(1, Math.round(base.rankDmg * scale)) : 0;
  u.rankShield = base.rankShield ? Math.max(1, Math.round(base.rankShield * scale)) : 0;
  u.rankHeal = base.rankHeal ? Math.max(1, Math.round(base.rankHeal * scale)) : 0;

  const cdPenaltyOrBonus = u.cdMod || 0;
  u.cd = Math.max(COOL_FLOOR, Number((computeCdForCardTier(base, tier) + cdPenaltyOrBonus).toFixed(2)));
  u.multicast = base.multicast || 0;

  let baseCrit = base.crit || 0;
  if (base.crit && (tier === "gold" || tier === "diamond")) {
    baseCrit = Math.min(0.65, Number((base.crit + (tier === "diamond" ? 0.12 : 0.06)).toFixed(2)));
  }
  u.crit = Math.min(1.0, Number((baseCrit + (vm.crit || 0)).toFixed(2)));

  u.cond = base.cond || "";
  applyTierCondUpgrade(u, tier);
  if (battle.stats[u.uid]) battle.stats[u.uid].name = u.name;
}

function setUnitTier(u, newTier) {
  const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
  const validTiers = getValidTiersForCard(base);
  if (!validTiers.includes(newTier)) return false;
  if (!u.vitMods) u.vitMods = defaultVitMods();
  recalcUnitFromBase(u, base, newTier);
  return true;
}

function makeUnit(cardId, side, tierOverride, tera = "none", origin = "shop") {
  const base = CARDS.find(c => c.id === cardId) || CARDS[0];
  const validTiers = getValidTiersForCard(base);
  const requested = tierOverride || base.startTier || "bronze";
  const tier = validTiers.includes(requested) ? requested : validTiers[0];
  const stg = resolveStage(base, tier);
  const uid = `${side}_${base.id}_${battleRng().toString(36).slice(2, 7)}`;
  battle.stats[uid] = { name: stg.name, side, dmg: 0, heal: 0, shield: 0, casts: 0, crits: 0 };
  const unitObj = {
    uid, side, cardId: base.id, gen: base.gen || 1, itemSlug: base.itemSlug || null,
    name: stg.name, type: base.type, size: base.size, scaleMode: base.scaleMode || "output",
    gimmickTag: base.gimmickTag || "", adjMode: base.adjMode || "",
    cd: computeCdForCardTier(base, tier), cdMod: 0,
    vitMods: defaultVitMods(),
    dmg: 0, shield: 0, heal: 0, burn: 0, poison: 0, confusion: 0, aoeConfusion: 0,
    freeze: base.freeze || 0, freezeTargets: base.freezeTargets || 1,
    slow: base.slow || 0, slowTargets: base.slowTargets || 1,
    snowBonusDmg: base.snowBonusDmg || 0, snowBonusFreeze: base.snowBonusFreeze || 0,
    crit: base.crit || 0,
    adjHaste: base.adjHaste || 0, adjCharge: base.adjCharge || 0,
    teamHaste: base.teamHaste || 0, teamCharge: base.teamCharge || 0,
    multicast: base.multicast || 0,
    immuneCC: !!base.immuneCC, immuneDestroy: !!base.immuneDestroy, cleanse: !!base.cleanse,
    distortionWorld: !!base.distortionWorld,
    selfDmg: base.selfDmg || 0, selfDmgPct: base.selfDmgPct || 0, selfBurn: base.selfBurn || 0,
    selfDestructAfter: base.selfDestructAfter || 0,
    explodeDmg: 0, explodeBurn: 0,
    startWeather: base.startWeather || "",
    setWeather: base.setWeather || "",
    clearWeather: !!base.clearWeather,
    reloadAmmo: base.reloadAmmo || 0,
    reviveAlly: base.reviveAlly || 0,
    reviveChargeRatio: base.reviveChargeRatio || 0,
    revivePassiveChargeRatio: base.revivePassiveChargeRatio || 0,
    destroyCharge: base.destroyCharge || 0,
    rankType: base.rankType || "none", rankDmg: 0, rankShield: 0, rankHeal: 0,
    cond: base.cond || "", tier, tera, origin, progress: 0,
    maxAmmo: base.ammo ?? null, ammo: base.ammo ?? null,
    castsThisBattle: 0, destroyed: false,
    rankBonusDmg: 0, rankBonusShield: 0, rankBonusHeal: 0, chargeBonus: 0, condShieldBonus: 35,
    hasteTimer: 0, freezeTimer: 0, paralyzeTimer: 0, confusionStacks: 0,
    lungeUntil: 0, critFlashUntil: 0, lastDelta: null
  };
  recalcUnitFromBase(unitObj, base, tier);
  return unitObj;
}

function canUpgradeWithCap(u, maxTier) {
  const base = CARDS.find(c => c.id === u.cardId);
  if (!base || base.startTier === "legendary" || u.tier === "legendary" || u.tier === "diamond") return false;
  const uIdx = UPGRADE_TIERS.indexOf(u.tier);
  const capIdx = UPGRADE_TIERS.indexOf(maxTier);
  if (uIdx < 0 || capIdx < 0 || uIdx > capIdx || uIdx >= UPGRADE_TIERS.length - 1) return false;
  const nextTier = UPGRADE_TIERS[uIdx + 1];
  return getValidTiersForCard(base).includes(nextTier);
}

function evolveUnit(u, forcedNextTier = null) {
  const base = CARDS.find(c => c.id === u.cardId);
  if (!base || base.startTier === "legendary" || u.tier === "legendary" || u.tier === "diamond") return false;
  const idx = UPGRADE_TIERS.indexOf(u.tier);
  if (idx < 0 || idx >= UPGRADE_TIERS.length - 1) return false;
  const nextTier = forcedNextTier || UPGRADE_TIERS[idx + 1];
  if (!getValidTiersForCard(base).includes(nextTier)) return false;
  return setUnitTier(u, nextTier);
}

function boardUsed(board) { return board.reduce((s, u) => s + u.size, 0); }

function pushLog(msg, cat = "system", cls = "") {
  battle.logs.unshift({ time: battle.time.toFixed(1), msg, cat, cls });
  if (battle.logs.length > 180) battle.logs.pop();
  if (typeof renderLog === "function") renderLog();
}

function hasPassive(side, id) {
  return (side === "player" ? battle.playerPassives : battle.enemyPassives).includes(id);
}

function scheduleBattleAction(delaySec, fn) {
  battle.pendingActions.push({ at: battle.time + Math.max(0, delaySec), fn });
}

function setFieldWeather(w, dur, sourceLabel) {
  if (!w || w === "none") return;
  battle.weather = w;
  battle.weatherLeft = Math.max(0, dur);
  const wKo = { sun: "쾌청", rain: "비", sand: "모래바람", snow: "눈" }[w] || w;
  if (sourceLabel) pushLog(`[날씨] ${sourceLabel} → 전장 ${wKo} ${dur.toFixed(1)}s 전개!`, "status", "log-sys");
}

function applyStartOfBattlePassives() {
  // 상대 → 아군 순서로 적용해 동일 시작 날씨 충돌 시 플레이어 측이 우선 적용
  const activateSide = (side) => {
    const isP = side === "player";
    const board = isP ? battle.playerBoard : battle.enemyBoard;
    const sideLabel = isP ? "아군" : "상대";
    if (hasPassive(side, "heat_rock")) setFieldWeather("sun", 8.0, `${sideLabel} 뜨거운바위`);
    if (hasPassive(side, "damp_rock")) setFieldWeather("rain", 8.0, `${sideLabel} 축축한바위`);
    if (hasPassive(side, "smooth_rock")) {
      setFieldWeather("sand", 8.0, `${sideLabel} 보송보송바위`);
      addShield(side, 120, null);
      pushLog(`[기술] ${sideLabel} 보송보송바위 → 시작 방어막 +120!`, "defense", "log-def");
    }
    if (hasPassive(side, "icy_rock")) setFieldWeather("snow", 8.0, `${sideLabel} 차가운바위`);
    if (hasPassive(side, "quick_claw") && board.length > 0) {
      chargeUnit(board[0], 1.5, `${sideLabel} 선제공격손톱`);
    }
    // 전설 시작 날씨 (그란돈/가이오가)
    board.forEach(u => {
      if (u.startWeather) setFieldWeather(u.startWeather, 8.0, `${u.name}(전투 시작)`);
    });
  };
  activateSide("enemy");
  activateSide("player");
}

function addShield(side, amount, sourceUid) {
  if (amount <= 0) return;
  const val = Math.round(amount);
  if (side === "player") battle.playerShield += val;
  else battle.enemyShield += val;
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].shield += val;
}

function applyHeal(side, amount, sourceUid, isCond = false) {
  if (amount <= 0) return;
  const val = Math.round(amount);
  if (side === "player") {
    battle.playerHp = Math.min(battle.playerMaxHp, battle.playerHp + val);
    // 더 바자르 기본 규칙: 직접 회복 시 본체 화상·맹독 각 1 해독
    if (!isCond) {
      if (battle.playerBurn > 0) battle.playerBurn = Math.max(0, battle.playerBurn - 1);
      if (battle.playerPoison > 0) battle.playerPoison = Math.max(0, battle.playerPoison - 1);
    }
  } else {
    battle.enemyHp = Math.min(battle.enemyMaxHp, battle.enemyHp + val);
    if (!isCond) {
      if (battle.enemyBurn > 0) battle.enemyBurn = Math.max(0, battle.enemyBurn - 1);
      if (battle.enemyPoison > 0) battle.enemyPoison = Math.max(0, battle.enemyPoison - 1);
    }
  }
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].heal += val;
  if (!isCond) emitEvent("heal", side, sourceUid);
}

function addTrainerBurn(targetSide, amount) {
  if (amount <= 0) return;
  const v = Math.round(amount);
  if (targetSide === "player") battle.playerBurn += v;
  else battle.enemyBurn += v;
}

function addTrainerPoison(targetSide, amount) {
  if (amount <= 0) return;
  const v = Math.round(amount);
  if (targetSide === "player") battle.playerPoison += v;
  else battle.enemyPoison += v;
}

function applyHpDamage(targetSide, amount, sourceUid, label, bypassShield = false, shieldHalfEff = false, quiet = false, allowSimultaneous = false) {
  if (amount <= 0) return 0;
  if (!allowSimultaneous && (battle.playerHp <= 0 || battle.enemyHp <= 0)) return 0;
  if (allowSimultaneous && (targetSide === "player" ? battle.playerHp : battle.enemyHp) <= 0) return 0;
  let dmg = Math.round(amount);
  let absorbed = 0;
  if (!bypassShield) {
    const curSh = targetSide === "player" ? battle.playerShield : battle.enemyShield;
    if (curSh > 0) {
      const effDmg = shieldHalfEff ? Math.max(1, Math.round(dmg * 0.5)) : dmg;
      absorbed = Math.min(curSh, effDmg);
      if (targetSide === "player") battle.playerShield -= absorbed;
      else battle.enemyShield -= absorbed;
      if (absorbed >= effDmg) {
        dmg = 0;
      } else {
        const remainRatio = (effDmg - absorbed) / Math.max(1, effDmg);
        dmg = Math.round(dmg * remainRatio);
      }
    }
  }
  if (dmg > 0) {
    if (targetSide === "player") battle.playerHp = Math.max(0, battle.playerHp - dmg);
    else battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
  }
  const totalDealt = absorbed + dmg;
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].dmg += totalDealt;
  if (!quiet) {
    if (absorbed > 0 && dmg > 0) pushLog(`${label} → 방어막 ${absorbed} 흡수 + ${dmg} HP 피해`, "damage", "log-crit");
    else if (absorbed > 0) pushLog(`${label} → 방어막 ${absorbed} 완전 방어!`, "defense", "log-def");
    else pushLog(`${label} → ${dmg} 실제 피해`, "damage", "log-crit");
  }

  if (!quiet && typeof spawnFloatingText === "function" && totalDealt >= 8) {
    spawnFloatingText(absorbed > 0 && dmg === 0 ? `🛡️-${absorbed}` : `-${totalDealt}`, targetSide === "player", totalDealt >= 140 ? "#ff5c77" : "#fbbf24");
  }
  if (totalDealt >= 150 && typeof triggerScreenShake === "function") triggerScreenShake(180);

  // 기합의띠(Focus Sash): HP 35% 이하 도달 시 전투당 1회 방어막 +220
  const curHp = targetSide === "player" ? battle.playerHp : battle.enemyHp;
  const maxHp = targetSide === "player" ? battle.playerMaxHp : battle.enemyMaxHp;
  if (curHp > 0 && curHp <= maxHp * 0.35 && hasPassive(targetSide, "focus_sash") && !battle.focusSashUsed[targetSide]) {
    battle.focusSashUsed[targetSide] = true;
    addShield(targetSide, 220, null);
    pushLog(`[기술] ${targetSide === "player" ? "아군" : "상대"} 기합의띠 발동 → 방어막 +220!`, "defense", "log-def");
  }

  // 조개껍질방울(Shell Bell): 단발 피해 100 이상 시 공격자 HP +24 회복
  const attackerSide = targetSide === "player" ? "enemy" : "player";
  if (sourceUid && totalDealt >= 100 && hasPassive(attackerSide, "shell_bell")) {
    applyHeal(attackerSide, 24, null, true);
    pushLog(`[기술] ${attackerSide === "player" ? "아군" : "상대"} 조개껍질방울 → HP +24 회복`, "defense", "log-def");
  }

  if (dmg > 0) emitEvent("hp_damage", targetSide, null);
  return totalDealt;
}

// ================= 기물 대상 효과 헬퍼 (기라티나 [반전세계] 완전 대응) =================
function chargeUnit(u, sec, sourceLabel) {
  if (!u || u.destroyed || sec <= 0) return;
  if (u.distortionWorld) {
    u.progress = Math.max(0, u.progress - sec);
    notifyUnitDelta(u, `🌀역충전-${sec.toFixed(1)}s`, "#c084fc");
    if (sourceLabel) pushLog(`[반전세계] ${sourceLabel} → ${u.name} 역충전 -${sec.toFixed(1)}s`, "cond", "log-cond");
    return;
  }
  if (u.freezeTimer > 0) return;
  u.progress = Math.min(u.cd, u.progress + sec);
  if (sourceLabel) pushLog(`[조건부] ${sourceLabel} → ${u.name} 충전 +${sec.toFixed(1)}s`, "cond", "log-cond");
  notifyUnitDelta(u, `⚡+${sec.toFixed(1)}s`, "#38bdf8");
}

function applyHasteToUnit(u, dur, sourceLabel) {
  if (!u || u.destroyed || dur <= 0) return;
  if (u.distortionWorld) {
    u.paralyzeTimer = Math.max(u.paralyzeTimer, dur);
    notifyUnitDelta(u, `🌀반전:감속`, "#c084fc");
    if (sourceLabel) pushLog(`[반전세계] ${sourceLabel} 가속 → ${u.name} 감속 ${dur.toFixed(1)}s로 반전!`, "status");
    return;
  }
  u.hasteTimer = Math.max(u.hasteTimer, dur);
}

function applySlowToUnit(u, dur, sourceLabel) {
  if (!u || u.destroyed || dur <= 0) return false;
  if (u.distortionWorld) {
    u.hasteTimer = Math.max(u.hasteTimer, dur);
    notifyUnitDelta(u, `🌀반전:가속!`, "#34d399");
    pushLog(`[반전세계] ${sourceLabel} 감속 → ${u.name} 가속 ${dur.toFixed(1)}s로 반전!`, "cond", "log-cond");
    return true;
  }
  if (u.immuneCC || u.tera === "ghost") return false;
  u.paralyzeTimer = Math.max(u.paralyzeTimer, dur);
  notifyUnitDelta(u, `⚠감속 ${dur.toFixed(1)}s`, "#fb923c");
  pushLog(`${sourceLabel} → ${u.name} 감속 ${dur.toFixed(1)}s`, "status");
  return true;
}

function applyFreezeToUnit(u, dur, sourceLabel) {
  if (!u || u.destroyed || dur <= 0) return false;
  if (u.distortionWorld) {
    u.progress = Math.min(u.cd, u.progress + dur);
    notifyUnitDelta(u, `🌀반전:+${dur.toFixed(1)}s`, "#34d399");
    pushLog(`[반전세계] ${sourceLabel} 빙결 → ${u.name} 충전 +${dur.toFixed(1)}s로 반전!`, "cond", "log-cond");
    return true;
  }
  if (u.immuneCC || u.tera === "ghost") return false;
  u.freezeTimer = Math.max(u.freezeTimer, dur);
  notifyUnitDelta(u, `❄빙결 ${dur.toFixed(1)}s`, "#67e8f9");
  pushLog(`${sourceLabel} → ${u.name} 빙결 ${dur.toFixed(1)}s`, "status");
  return true;
}

// 조건부 반감형 혼란 부여: 미적용(0) -> 1배, 기존 혼란(>0) -> 0.5배(최소 1)
function applyUnitConfusion(u, amount, sourceLabel) {
  if (!u || u.destroyed || amount <= 0) return 0;
  if (!u.distortionWorld && (u.immuneCC || u.tera === "ghost")) return 0;
  const added = u.confusionStacks > 0 ? Math.max(1, Math.floor(amount / 2)) : Math.round(amount);
  u.confusionStacks += added;
  const tag = u.confusionStacks === added ? "1x" : "반감";
  notifyUnitDelta(u, `💫+${added}`, "#e879f9");
  if (sourceLabel) pushLog(`${sourceLabel} → ${u.name} 혼란 +${added}(${tag}, 누적 ${u.confusionStacks})`, "status");
  return added;
}

function pickBestConfusionTarget(liveEnemies) {
  const valid = liveEnemies.filter(e => e.distortionWorld || (!e.immuneCC && e.tera !== "ghost"));
  if (!valid.length) return null;
  const clean = valid.filter(e => e.confusionStacks === 0);
  const pool = clean.length ? clean : valid.slice().sort((a, b) => a.confusionStacks - b.confusionStacks).slice(0, Math.min(2, valid.length));
  return pool[Math.floor(battleRng() * pool.length)];
}

function destroyUnit(u, side, reasonLabel = "파괴") {
  if (!u || u.destroyed) return false;
  if (u.immuneDestroy) {
    notifyUnitDelta(u, "🛡파괴면역", "#fde047");
    pushLog(`[파괴 면역] ${u.name}은(는) ${reasonLabel} 효과에 파괴되지 않았습니다!`, "cond", "log-cond");
    return false;
  }
  u.destroyed = true;
  emitEvent("ally_destroyed", side, u.uid);
  return true;
}

function reviveDestroyedAlly(side, sourceLabel, chargeRatio = 0) {
  const allies = side === "player" ? battle.playerBoard : battle.enemyBoard;
  const dead = allies.find(u => u.destroyed);
  if (!dead) return false;
  dead.destroyed = false;
  dead.castsThisBattle = 0;
  dead.confusionStacks = 0;
  dead.freezeTimer = 0;
  dead.paralyzeTimer = 0;
  const passiveBooster = allies.find(a => !a.destroyed && a.revivePassiveChargeRatio > 0);
  const effectiveRatio = Math.max(chargeRatio, passiveBooster ? passiveBooster.revivePassiveChargeRatio : 0);
  dead.progress = effectiveRatio > 0 ? Number((dead.cd * effectiveRatio).toFixed(2)) : 0;
  const pct = Math.round(effectiveRatio * 100);
  const boostNote = effectiveRatio > 0
    ? (passiveBooster && passiveBooster.name !== sourceLabel
        ? ` (${passiveBooster.name} 패시브: 쿨 ${pct}% 충전)`
        : ` (쿨 ${pct}% 충전)`)
    : " (쿨 0%)";
  notifyUnitDelta(dead, effectiveRatio > 0 ? `✨재생(${pct}%)` : "✨재생!", "#34d399");
  pushLog(`[재생] ${sourceLabel} → ${dead.name} 복귀${boostNote}!`, "cond", "log-cond");
  return true;
}

function emitEvent(ev, side, actorUid) {
  const key = `${side}_${ev}_${actorUid || "any"}`;
  const now = battle.time;
  if (battle.lastEventAt[key] && now - battle.lastEventAt[key] < ICD_SEC) return;
  battle.lastEventAt[key] = now;

  const allies = side === "player" ? battle.playerBoard : battle.enemyBoard;
  const enemies = side === "player" ? battle.enemyBoard : battle.playerBoard;

  // 트레이너 스킬 조건부 트리거
  if (ev === "burn_applied" && hasPassive(side, "magmarizer")) {
    addShield(side, 18, null);
    pushLog(`[기술] ${side === "player" ? "아군" : "상대"} 마그마부스터 → 방어막 +18`, "defense", "log-def");
  }
  if (ev === "confusion_applied" && hasPassive(side, "bright_powder")) {
    const liveAllies = allies.filter(a => !a.destroyed);
    if (liveAllies.length) {
      applyHasteToUnit(liveAllies[liveAllies.length - 1], 1.5, "반짝가루");
    }
  }
  if (ev === "slow_applied" && hasPassive(side, "metronome")) {
    allies.forEach(a => { if (!a.destroyed) chargeUnit(a, 0.3, "메트로놈"); });
  }

  // 아군 기물 조건부 반응
  allies.forEach((u, idx) => {
    if (u.destroyed) return;
    if (ev === "ally_cast" && actorUid && actorUid !== u.uid) {
      const actorIdx = allies.findIndex(x => x.uid === actorUid);
      if (Math.abs(actorIdx - idx) === 1 && (u.cardId === "pikachu" || u.cardId === "riolu" || u.cardId === "zapdos")) {
        const ch = u.cardId === "zapdos" ? 0.5 : (u.chargeBonus || 0.45);
        chargeUnit(u, ch, `${u.name} 인접 반응`);
      }
    }
    if (ev === "burn_applied" && u.cardId === "charmander") chargeUnit(u, u.chargeBonus || 0.3, `${u.name} 화상 반응`);
    if (ev === "shield_gained" && u.cardId === "onix") chargeUnit(u, u.chargeBonus || 0.55, `${u.name} 방어막 반응`);
    if (ev === "heal" && u.cardId === "chansey") {
      const sb = u.condShieldBonus || 35;
      addShield(side, sb, u.uid);
      pushLog(`[조건부] ${u.name} 회복 연동 → 방어막 +${sb}`, "cond", "log-cond");
    }
    if (ev === "hp_damage" && u.cardId === "machop") {
      chargeUnit(u, u.chargeBonus || 0.35, `${u.name} 근성`);
      u.rankBonusDmg += u.rankDmg;
      notifyUnitDelta(u, `+${u.rankDmg}⚔`, "#fb7185");
    }
    if (ev === "freeze_applied" && u.cardId === "lapras") {
      chargeUnit(u, u.chargeBonus || 0.75, `${u.name} 빙결 반응`);
    }
    if (ev === "ally_destroyed" && u.destroyCharge > 0 && u.uid !== actorUid) {
      chargeUnit(u, u.destroyCharge, `${u.name} 파괴 반응`);
    }
  });

  // 상대가 혼란 자해를 겪었을 때 → 반대편 다크라이 충전
  if (ev === "confusion_triggered") {
    enemies.forEach(u => {
      if (!u.destroyed && u.cardId === "darkrai") {
        chargeUnit(u, 0.6, `${u.name} 악몽 반응`);
      }
    });
  }
}

function castOnce(u, allies, enemies, isPlayer, hitIdx) {
  if (u.destroyed || !battle.running || battle.playerHp <= 0 || battle.enemyHp <= 0) return;
  const side = isPlayer ? "player" : "enemy";
  const enemySide = isPlayer ? "enemy" : "player";
  const st = battle.stats[u.uid];

  const activeWeather = battle.weather;
  const myMaxHp = isPlayer ? battle.playerMaxHp : battle.enemyMaxHp;

  const bandMult = hasPassive(side, "choice_band") ? 1.25 : 1;
  const evioMult = hasPassive(side, "eviolite") ? 1.35 : 1;
  const sunBoost = activeWeather === "sun" ? 1.25 : 1;
  const sandShieldBoost = activeWeather === "sand" ? 1.25 : 1;
  const snowIceBoost = (activeWeather === "snow" && u.type === "얼음") ? (1.20 + (u.snowBonusDmg || 0)) : 1;
  const snowFreezeBonus = (activeWeather === "snow" && u.type === "얼음") ? (0.4 + (u.snowBonusFreeze || 0)) : 0;

  // 화염구슬: 자해 기물 + 화상 기물(불꽃 테라 포함) 모두 피해 +30%
  const isFlameOrbUnit = u.selfDmg > 0 || u.selfDmgPct > 0 || u.selfBurn > 0 || u.burn > 0 || u.explodeBurn > 0 || u.tera === "fire";
  const flameOrbMult = (isFlameOrbUnit && hasPassive(side, "flame_orb")) ? 1.30 : 1;
  const lifeOrbMult = hasPassive(side, "life_orb") ? 1.35 : 1;

  const wideLensCrit = hasPassive(side, "wide_lens") ? 0.15 : 0;
  const totalCritRate = u.crit + (u.tera === "fighting" ? 0.5 : 0) + wideLensCrit;
  const isCrit = totalCritRate > 0 && battleRng() < totalCritRate;
  const critMult = isCrit ? 2 : 1;

  if (st) { st.casts += 1; if (isCrit) st.crits += 1; }
  u.lungeUntil = battle.time + 0.22;
  u.critFlashUntil = isCrit ? battle.time + 0.25 : 0;

  // 자해 기믹 처리 (비율 자해 / 고정 자해 / 자가 화상 / 생명의구슬 2%)
  if (u.selfDmgPct > 0) {
    const selfAmt = Math.max(15, Math.round(myMaxHp * u.selfDmgPct));
    applyHpDamage(side, selfAmt, null, `[자해] ${u.name} 반동`, true);
  } else if (u.selfDmg > 0) {
    applyHpDamage(side, u.selfDmg, null, `[자해] ${u.name} 반동`, true);
  }
  if (u.selfBurn > 0) {
    addTrainerBurn(side, u.selfBurn);
    pushLog(`[자해] ${u.name} → ${isPlayer ? "아군" : "상대"} 트레이너 화상 +${u.selfBurn}`, "status");
  }
  if (hasPassive(side, "life_orb")) {
    const loDmg = Math.max(8, Math.round(myMaxHp * 0.02));
    applyHpDamage(side, loDmg, null, `[생명의구슬] ${u.name} 생명력 소모`, true);
  }
  if (battle.playerHp <= 0 || battle.enemyHp <= 0) return;

  // 공유 전장 날씨 전개
  if (u.setWeather) setFieldWeather(u.setWeather, 6.0, u.name);

  // 방어막 생성 (강철 테라는 방어막 미보유 시에도 +35 생성)
  const effShieldBase = getUnitEffectiveShield(u);
  if (effShieldBase > 0) {
    const sh = Math.round(effShieldBase * evioMult * sandShieldBoost * critMult);
    addShield(side, sh, u.uid);
    pushLog(`${u.name} 방어막 +${sh}`, "defense", "log-def");
    emitEvent("shield_gained", side, u.uid);
  }

  // 피해
  if (u.dmg > 0 || u.rankBonusDmg > 0) {
    const rawDmg = (u.dmg + u.rankBonusDmg) * bandMult * sunBoost * snowIceBoost * flameOrbMult * lifeOrbMult * critMult;
    applyHpDamage(enemySide, rawDmg, u.uid, `${u.name}${isCrit ? " 급소2x" : ""}(${hitIdx + 1}타)`);
  }
  if (battle.playerHp <= 0 || battle.enemyHp <= 0) return;

  // 회복 & 정화
  if (u.heal > 0 || u.rankBonusHeal > 0) {
    const h = Math.round((u.heal + u.rankBonusHeal) * critMult);
    applyHeal(side, h, u.uid, false);
    pushLog(`${u.name} 회복 +${h}`, "defense", "log-def");
  }
  if (u.cleanse) {
    if (isPlayer) { battle.playerBurn = 0; battle.playerPoison = 0; }
    else { battle.enemyBurn = 0; battle.enemyPoison = 0; }
    allies.forEach(a => { a.freezeTimer = 0; a.paralyzeTimer = 0; a.confusionStacks = 0; });
    pushLog(`${u.name} → ${isPlayer ? "아군" : "상대"} 본체 화상/맹독 & 아군 기물 빙결/감속/혼란 정화!`, "defense", "log-def");
  }

  // 상태이상 부여 — 화상·맹독은 상대 트레이너 본체 대상
  const enemyLabel = isPlayer ? "상대 트레이너" : "아군 트레이너";
  const effBurn = Math.round(getUnitEffectiveBurn(u) * sunBoost * critMult);
  if (effBurn > 0) {
    addTrainerBurn(enemySide, effBurn);
    pushLog(`${u.name} → ${enemyLabel} 화상 +${effBurn}`, "status");
    emitEvent("burn_applied", side, u.uid);
  }
  const effPoison = Math.round(getUnitEffectivePoison(u) * critMult);
  if (effPoison > 0) {
    addTrainerPoison(enemySide, effPoison);
    pushLog(`${u.name} → ${enemyLabel} 맹독 +${effPoison}`, "status");
  }

  // 기물 대상 상태이상: 빙결 · 감속 · 혼란(단일 / 광역)
  const liveEnemies = enemies.filter(e => !e.destroyed);
  if (u.freeze > 0 && liveEnemies.length) {
    const pool = liveEnemies.filter(e => e.distortionWorld || (!e.immuneCC && e.tera !== "ghost"));
    const count = Math.min(u.freezeTargets || 1, pool.length);
    const shuffled = pool.slice().sort(() => battleRng() - 0.5).slice(0, count);
    const fDur = Number((u.freeze + snowFreezeBonus).toFixed(1));
    let anyFrozen = false;
    shuffled.forEach(t => { if (applyFreezeToUnit(t, fDur, u.name)) anyFrozen = true; });
    if (anyFrozen) emitEvent("freeze_applied", side, u.uid);
  }
  if (u.slow > 0 && liveEnemies.length) {
    const pool = liveEnemies.filter(e => e.distortionWorld || (!e.immuneCC && e.tera !== "ghost"));
    const count = Math.min(u.slowTargets || 1, pool.length);
    const shuffled = pool.slice().sort(() => battleRng() - 0.5).slice(0, count);
    let anySlowed = false;
    shuffled.forEach(t => { if (applySlowToUnit(t, u.slow, u.name)) anySlowed = true; });
    if (anySlowed) emitEvent("slow_applied", side, u.uid);
  }
  if (u.aoeConfusion > 0 && liveEnemies.length) {
    const cVal = Math.round(u.aoeConfusion * critMult);
    let hitAny = 0;
    liveEnemies.forEach(t => {
      if (applyUnitConfusion(t, cVal, null) > 0) hitAny += 1;
    });
    if (hitAny > 0) {
      pushLog(`${u.name} → 적 보드 광역 혼란 ${cVal} (${hitAny}기, 조건부 반감 적용)`, "status");
      emitEvent("confusion_applied", side, u.uid);
    }
  }
  const singleConfVal = Math.round(getUnitEffectiveConfusion(u) * critMult);
  if (singleConfVal > 0 && liveEnemies.length) {
    const t = pickBestConfusionTarget(liveEnemies);
    if (t && applyUnitConfusion(t, singleConfVal, u.name) > 0) {
      emitEvent("confusion_applied", side, u.uid);
    }
  }

  // 인접 가속 / 전체 가속 / 인접 충전 / 전체 충전 (기라티나 반전 자동 적용)
  if (u.adjHaste > 0) {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => { if (allies[i] && !allies[i].destroyed) applyHasteToUnit(allies[i], u.adjHaste, `${u.name} 인접`); });
  }
  if (u.teamHaste > 0) {
    allies.forEach(a => { if (!a.destroyed && a.uid !== u.uid) applyHasteToUnit(a, u.teamHaste, `${u.name} 전체`); });
  }
  if (u.adjCharge > 0) {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => { if (allies[i] && !allies[i].destroyed) chargeUnit(allies[i], u.adjCharge, `${u.name} 인접 충전`); });
  }
  if (u.teamCharge > 0) {
    allies.forEach(a => { if (!a.destroyed && a.uid !== u.uid) chargeUnit(a, u.teamCharge, `${u.name} 시간의 포효`); });
  }

  // 탄약 재충전 & 재생(부활)
  if (u.reloadAmmo > 0) {
    const ammoTargets = allies.filter(a => !a.destroyed && a.maxAmmo !== null && a.ammo < a.maxAmmo);
    if (ammoTargets.length) {
      const target = ammoTargets[0];
      target.ammo = Math.min(target.maxAmmo, target.ammo + u.reloadAmmo);
      notifyUnitDelta(target, `탄약+${u.reloadAmmo}`, "#fde047");
      pushLog(`${u.name} → ${target.name} 탄약 +${u.reloadAmmo} 보충!`, "cond", "log-cond");
    }
  }
  if (u.reviveAlly > 0) {
    reviveDestroyedAlly(side, u.name, u.reviveChargeRatio || 0);
  }

  // 랭크업 성장 (티어 스케일링 반영)
  if (u.rankType === "self") {
    u.rankBonusDmg += u.rankDmg;
    u.rankBonusShield += u.rankShield;
    if (u.rankDmg > 0) notifyUnitDelta(u, `+${u.rankDmg}⚔`, "#fb7185");
    else if (u.rankShield > 0) notifyUnitDelta(u, `+${u.rankShield}🛡`, "#38bdf8");
  } else if (u.rankType === "adj") {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => {
      if (allies[i] && !allies[i].destroyed && unitCanDealDamage(allies[i])) {
        allies[i].rankBonusDmg += u.rankDmg;
        notifyUnitDelta(allies[i], `+${u.rankDmg}⚔`, "#fde047");
      }
    });
  } else if (u.rankType === "team") {
    allies.forEach(a => {
      if (!a.destroyed && unitCanHeal(a)) {
        a.rankBonusHeal += u.rankHeal;
        notifyUnitDelta(a, `+${u.rankHeal}💚`, "#34d399");
      }
    });
    if (isPlayer && battle.playerPoison > 0) { battle.playerPoison = Math.max(0, battle.playerPoison - 4); pushLog(`${u.name} → 아군 트레이너 맹독 -4 해독`, "defense", "log-def"); }
    else if (!isPlayer && battle.enemyPoison > 0) { battle.enemyPoison = Math.max(0, battle.enemyPoison - 4); pushLog(`${u.name} → 상대 트레이너 맹독 -4 해독`, "defense", "log-def"); }
  }

  emitEvent("ally_cast", side, u.uid);
}

function triggerUnit(u, allies, enemies, isPlayer) {
  if (u.destroyed) return;
  if (u.ammo !== null) { if (u.ammo <= 0) return; u.ammo -= 1; }
  const side = isPlayer ? "player" : "enemy";
  const enemySide = isPlayer ? "enemy" : "player";

  // 혼란 발동 판정 (쿨타임 완료 1사이클당 1회 · 방어막 100% 흡수 · 발동 후 반감)
  if (u.confusionStacks > 0) {
    const cDmg = u.confusionStacks;
    u.confusionStacks = Math.floor(u.confusionStacks / 2);
    if (u.distortionWorld) {
      applyHeal(side, cDmg, u.uid, false);
      notifyUnitDelta(u, `🌀반전:+${cDmg}💚`, "#34d399");
      pushLog(`[반전세계] ${u.name} 혼란 → 트레이너 HP +${cDmg} 회복으로 반전! (잔여 ${u.confusionStacks})`, "defense", "log-def");
    } else {
      applyHpDamage(side, cDmg, null, `💫 [혼란] ${u.name} 자해 (잔여 ${u.confusionStacks})`, false, false);
      notifyUnitDelta(u, `💫-${cDmg}`, "#e879f9");
      emitEvent("confusion_triggered", side, u.uid);
    }
    if (battle.playerHp <= 0 || battle.enemyHp <= 0) return;
  }

  // 레쿠쟈 에어록: 발동 즉시 전장 날씨 소멸 (날씨 제거 시 +1.0s 충전 / 원래 무날씨였으면 +1연타)
  let airLockCleared = false;
  if (u.clearWeather && battle.weather !== "none") {
    const wKo = { sun: "쾌청", rain: "비", sand: "모래바람", snow: "눈" }[battle.weather] || battle.weather;
    battle.weather = "none";
    battle.weatherLeft = 0;
    airLockCleared = true;
    pushLog(`[에어록] ${u.name} → 전장의 ${wKo} 날씨를 즉시 소멸시켰습니다!`, "status", "log-sys");
    chargeUnit(u, 1.0, `${u.name} 에어록`);
  }

  const activeWeather = battle.weather;
  u.castsThisBattle += 1;
  const weatherExtra =
    (u.cardId === "totodile" && activeWeather === "rain") ? 1 :
    (u.cardId === "gible" && activeWeather === "sand") ? 1 :
    (u.cardId === "rayquaza" && !airLockCleared && activeWeather === "none") ? 1 : 0;
  const totalHits = 1 + (u.multicast || 0) + weatherExtra;

  // 1타는 즉시 실행, 추가 연타는 델타 타임 큐(battle.pendingActions)로 스케줄 (일시정지·배속 100% 동기화)
  castOnce(u, allies, enemies, isPlayer, 0);
  for (let h = 1; h < totalHits; h++) {
    scheduleBattleAction(h * ICD_SEC, () => {
      if (!battle.running || battle.playerHp <= 0 || battle.enemyHp <= 0 || u.destroyed) return;
      castOnce(u, allies, enemies, isPlayer, h);
    });
  }

  // 자폭/파괴 기믹도 델타 타임 큐로 처리
  if (u.selfDestructAfter > 0 && u.castsThisBattle >= u.selfDestructAfter) {
    const destructDelay = totalHits > 1 ? (totalHits * ICD_SEC) : 0.12;
    scheduleBattleAction(destructDelay, () => {
      if (!battle.running || battle.playerHp <= 0 || battle.enemyHp <= 0 || u.destroyed) return;
      if (!destroyUnit(u, side, "자폭")) return;
      applyHpDamage(enemySide, u.explodeDmg || 120, u.uid, `[파괴 시 효과] ${u.name} 대폭발`);
      if (u.explodeBurn > 0) {
        addTrainerBurn(enemySide, u.explodeBurn);
        pushLog(`[파괴 시 효과] ${u.name} → ${isPlayer ? "상대" : "아군"} 트레이너 화상 +${u.explodeBurn}`, "status");
        emitEvent("burn_applied", side, u.uid);
      }
      if (hasPassive(side, "revive_herb") && !battle.reviveOrbUsed[side]) {
        battle.reviveOrbUsed[side] = true;
        reviveDestroyedAlly(side, "기력의조각", 0);
      }
    });
  }
}

function flushPendingActions() {
  if (!battle.pendingActions.length) return;
  battle.pendingActions.sort((a, b) => a.at - b.at);
  while (battle.pendingActions.length && battle.pendingActions[0].at <= battle.time) {
    const act = battle.pendingActions.shift();
    if (!battle.running || battle.playerHp <= 0 || battle.enemyHp <= 0) break;
    act.fn();
  }
}

function stepBattle(dt) {
  if (!battle.running || battle.paused) return;
  const speed = Number(document.getElementById("speedSelect").value || 1);
  const delta = dt * speed;
  battle.time += delta;

  // 지연된 연타/자폭 이벤트 처리
  flushPendingActions();
  if (battle.playerHp <= 0 || battle.enemyHp <= 0) {
    battle.running = false;
    battle.pendingActions = [];
    const res = battle.enemyHp <= 0 && battle.playerHp <= 0 ? "무승부" : battle.enemyHp <= 0 ? "승리!" : "패배";
    pushLog(`전투 종료 — ${res}`, "system", "log-sys");
    return;
  }

  // 공유 전장 날씨 타이머
  if (battle.weatherLeft > 0) {
    battle.weatherLeft = Math.max(0, battle.weatherLeft - delta);
    if (battle.weatherLeft === 0) battle.weather = "none";
  }

  // 먹다남은음식 (아군·상대 양측 대칭 작동)
  ["player", "enemy"].forEach(side => {
    const hp = side === "player" ? battle.playerHp : battle.enemyHp;
    if (hp > 0 && hasPassive(side, "leftovers")) {
      battle.leftoversTimer[side] = (battle.leftoversTimer[side] || 0) + delta;
      while (battle.leftoversTimer[side] >= 4.0) {
        battle.leftoversTimer[side] -= 4.0;
        applyHeal(side, 65, null, false);
        pushLog(`먹다남은음식 → ${side === "player" ? "아군" : "상대"} HP +65 회복`, "defense", "log-def");
      }
    }
  });

  // 더 바자르 모래폭풍 방식 시공의 균열: 20초 예고 → 30초 개방 → 0.25초 점증 틱(방어막 우선 흡수) → 60초 생존 승리
  if (battle.time >= 20 && !battle.riftWarned) {
    battle.riftWarned = true;
    pushLog("⚠ [시공의 균열] 10초 뒤(30.0s) 시공의 균열이 개방됩니다!", "status", "log-sys");
  }
  if (battle.time >= 30) {
    if (!battle.riftActive) {
      battle.riftActive = true;
      pushLog("🌀 [시공의 균열] 개방! 0.25초마다 양측 트레이너에게 점증 피해(방어막 우선 흡수)!", "status", "log-crit");
    }
    battle.riftTickTimer += delta;
    while (battle.riftTickTimer >= 0.25 && battle.playerHp > 0 && battle.enemyHp > 0) {
      battle.riftTickTimer -= 0.25;
      battle.riftTickCount += 1;
      const tickDmg = 8 + battle.riftTickCount * 3;
      const showTickLog = (battle.riftTickCount % 4 === 1);
      applyHpDamage("player", tickDmg, null, `🌀 시공의 균열(${tickDmg}/틱)`, false, false, !showTickLog, true);
      applyHpDamage("enemy", tickDmg, null, `🌀 시공의 균열(${tickDmg}/틱)`, false, false, !showTickLog, true);
      if (battle.playerHp <= 0 || battle.enemyHp <= 0) break;
      if (battle.riftTickCount >= 120) {
        battle.riftTimeoutWin = true;
        battle.running = false;
        battle.pendingActions = [];
        pushLog("전투 종료 — 60초 시공의 균열 생존 판정 승리!", "system", "log-sys");
        return;
      }
    }
  }

  // 트레이너 본체 화상 틱 (0.5초 주기 · 방어막 50% 효율 · 틱당 스택 -1)
  battle.burnTickTimer += delta;
  while (battle.burnTickTimer >= 0.5) {
    battle.burnTickTimer -= 0.5;
    if (battle.playerBurn > 0 && battle.playerHp > 0) {
      applyHpDamage("player", battle.playerBurn, null, `🔥 아군 트레이너 화상(${battle.playerBurn})`, false, true);
      battle.playerBurn = Math.max(0, battle.playerBurn - 1);
    }
    if (battle.enemyBurn > 0 && battle.enemyHp > 0) {
      applyHpDamage("enemy", battle.enemyBurn, null, `🔥 상대 트레이너 화상(${battle.enemyBurn})`, false, true);
      battle.enemyBurn = Math.max(0, battle.enemyBurn - 1);
    }
  }

  // 트레이너 본체 맹독 틱 (1.0초 주기 · 방어막 무시 · 감소 없음)
  battle.poisonTickTimer += delta;
  while (battle.poisonTickTimer >= 1.0) {
    battle.poisonTickTimer -= 1.0;
    if (battle.playerPoison > 0 && battle.playerHp > 0) {
      applyHpDamage("player", battle.playerPoison, null, `☠ 아군 트레이너 맹독(${battle.playerPoison})`, true, false);
    }
    if (battle.enemyPoison > 0 && battle.enemyHp > 0) {
      applyHpDamage("enemy", battle.enemyPoison, null, `☠ 상대 트레이너 맹독(${battle.enemyPoison})`, true, false);
    }
  }

  const tickSide = (board, enemies, isPlayer) => {
    const activeWeather = battle.weather;
    board.forEach(u => {
      if (u.destroyed || battle.playerHp <= 0 || battle.enemyHp <= 0) return;
      if (u.freezeTimer > 0) { u.freezeTimer = Math.max(0, u.freezeTimer - delta); return; }
      let rate = 1;
      if (u.tera === "electric") rate *= 1.15;
      if (activeWeather === "rain" && (u.type === "물" || u.type === "전기")) rate *= 1.25;
      if (u.paralyzeTimer > 0) { u.paralyzeTimer = Math.max(0, u.paralyzeTimer - delta); rate *= 0.5; }
      if (u.hasteTimer > 0) { u.hasteTimer = Math.max(0, u.hasteTimer - delta); rate *= 2; }
      u.progress += delta * rate;
      if (u.progress >= u.cd) { u.progress -= u.cd; triggerUnit(u, board, enemies, isPlayer); }
    });
  };

  tickSide(battle.playerBoard, battle.enemyBoard, true);
  if (battle.playerHp > 0 && battle.enemyHp > 0) tickSide(battle.enemyBoard, battle.playerBoard, false);

  if (battle.playerHp <= 0 || battle.enemyHp <= 0) {
    battle.running = false;
    battle.pendingActions = [];
    const res = battle.enemyHp <= 0 && battle.playerHp <= 0 ? "무승부" : battle.enemyHp <= 0 ? "승리!" : "패배";
    pushLog(`전투 종료 — ${res}`, "system", "log-sys");
  }
}
