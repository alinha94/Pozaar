(() => {
"use strict";

let dragInfo = null;
let dragVitaminIdx = null;
let hoveredSlot = null;
let rafId = null;
let lastTs = 0;

const SAVE_KEY = "POZAAR_V07_RUN_SAVE";

const runState = {
  started: false,
  mode: "journey",
  runSeed: 20261225,
  tampered: false,
  trainerId: "red",
  trainerName: "관동 레드",
  favTypes: ["불꽃", "물", "풀", "전기"],
  day: 1,
  hourIndex: 0,
  level: 1,
  exp: 0,
  bonusMaxHp: 0,
  income: 6,
  secondChanceUsed: false,
  pendingUpgradeCap: null,
  teraShards: 0,
  wins: 0,
  prestige: 20,
  gold: 12,
  enemyLabel: "상대 보드",
  doors: [],
  doorPicked: false,
  activeDoorIdx: 0,
  eventClaimed: false,
  shopOffers: [],
  lootVitamins: []
};

const HOURS = ["1시 조우", "2시 조우", "3시 야생 PvE", "4시 조우", "5시 정비", "6시 트레이너 PvP"];

const DAY_TIER_ODDS = [
  { maxDay: 2, weights: { bronze: 100, silver: 0, gold: 0, diamond: 0 } },
  { maxDay: 3, weights: { bronze: 80, silver: 20, gold: 0, diamond: 0 } },
  { maxDay: 4, weights: { bronze: 70, silver: 30, gold: 0, diamond: 0 } },
  { maxDay: 5, weights: { bronze: 55, silver: 45, gold: 0, diamond: 0 } },
  { maxDay: 6, weights: { bronze: 45, silver: 55, gold: 0, diamond: 0 } },
  { maxDay: 7, weights: { bronze: 30, silver: 55, gold: 15, diamond: 0 } },
  { maxDay: 8, weights: { bronze: 20, silver: 50, gold: 30, diamond: 0 } },
  { maxDay: 9, weights: { bronze: 15, silver: 40, gold: 35, diamond: 10 } },
  { maxDay: 999, weights: { bronze: 10, silver: 30, gold: 45, diamond: 15 } }
];

function computePlayerMaxHp() {
  if (runState.mode === "sandbox") {
    const sel = document.getElementById("sandboxHpSelect");
    return Number(sel ? sel.value : 1200) || 1200;
  }
  return Math.round(350 + (runState.day - 1) * 145 + (runState.level - 1) * 40 + (runState.bonusMaxHp || 0));
}

function computeEnemyMaxHp(encId = "pvp") {
  if (runState.mode === "sandbox") {
    const sel = document.getElementById("sandboxHpSelect");
    return Number(sel ? sel.value : 1200) || 1200;
  }
  const base = 320 + (runState.day - 1) * 155;
  const mult = encId === "pve_easy" ? 0.85 : encId === "pve_boss" ? 1.25 : 1.0;
  return Math.round(base * mult);
}

function effectiveDailyIncome() {
  const coinBonus = hasPassive("player", "amulet_coin") ? 3 : 0;
  return (runState.income || 6) + coinBonus;
}

function canMergeUnits(a, b) {
  if (!a || !b || a === b) return false;
  if (a.origin === "generated" || b.origin === "generated") return false;
  return a.cardId === b.cardId && a.tier === b.tier && canUpgradeWithCap(b, b.tier);
}

function unlockedSlotsForDay(day) { return Math.min(10, 5 + day); }

function computeChecksum(payloadStr) {
  let h = 0x811c9dc5;
  const salt = "POZAAR_V07_GUARD_";
  const s = salt + payloadStr;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

function validateRunIntegrity() {
  if (runState.mode === "sandbox") return true;
  const finiteOk = [runState.day, runState.hourIndex, runState.level, runState.exp, runState.wins, runState.prestige, runState.gold]
    .every(n => typeof n === "number" && Number.isFinite(n));
  if (!finiteOk || runState.gold < 0 || runState.prestige < 0 || runState.exp < 0 || runState.day < 1) {
    runState.tampered = true;
    return false;
  }
  const cap = unlockedSlotsForDay(runState.day);
  if (boardUsed(battle.playerBoard) > cap || boardUsed(battle.pcBox) > MAX_SLOTS) {
    runState.tampered = true;
    return false;
  }
  const hasInvalidUnit = [...battle.playerBoard, ...battle.pcBox].some(u => {
    const c = CARDS.find(x => x.id === u.cardId);
    return !c || !getValidTiersForCard(c).includes(u.tier);
  });
  if (hasInvalidUnit) {
    runState.tampered = true;
    return false;
  }
  return true;
}

function guardAction(actionName) {
  if (!validateRunIntegrity()) {
    pushLog(`[무결성 경고] ${actionName} 차단됨 — 비정상 상태가 감지되어 여정을 초기화합니다.`, "system", "log-sys");
    runState.started = false;
    renderAll();
    return false;
  }
  return true;
}

function serializeUnit(u) {
  return {
    cardId: u.cardId, tier: u.tier, tera: u.tera, origin: u.origin || "shop",
    vitMods: { ...(u.vitMods || defaultVitMods()) },
    cdMod: u.cdMod || 0, maxAmmo: u.maxAmmo
  };
}

function restoreUnit(x) {
  const u = makeUnit(x.cardId, "player", x.tier, x.tera || "none", x.origin || "shop");
  if (x.vitMods && typeof x.vitMods === "object") {
    u.vitMods = { ...defaultVitMods(), ...x.vitMods };
  }
  if (typeof x.cdMod === "number") u.cdMod = x.cdMod;
  setUnitTier(u, u.tier);
  if (x.maxAmmo !== undefined) { u.maxAmmo = x.maxAmmo; u.ammo = x.maxAmmo; }
  return u;
}

function saveRunState() {
  if (runState.mode === "sandbox") {
    pushLog("테스트 모드에서는 세이브가 비활성화되어 있습니다.", "system", "log-sys");
    return;
  }
  if (!guardAction("세이브")) return;
  const snapshot = {
    runState: {
      mode: runState.mode, runSeed: runState.runSeed, trainerId: runState.trainerId,
      trainerName: runState.trainerName, favTypes: runState.favTypes, day: runState.day,
      hourIndex: runState.hourIndex, level: runState.level, exp: runState.exp,
      bonusMaxHp: runState.bonusMaxHp, income: runState.income, secondChanceUsed: runState.secondChanceUsed,
      pendingUpgradeCap: runState.pendingUpgradeCap, teraShards: runState.teraShards,
      wins: runState.wins, prestige: runState.prestige, gold: runState.gold,
      doorPicked: runState.doorPicked, activeDoorIdx: runState.activeDoorIdx,
      eventClaimed: runState.eventClaimed, lootVitamins: runState.lootVitamins
    },
    playerBoard: battle.playerBoard.map(serializeUnit),
    pcBox: battle.pcBox.map(serializeUnit),
    playerPassives: [...battle.playerPassives]
  };
  const json = JSON.stringify(snapshot);
  const sig = computeChecksum(json);
  localStorage.setItem(SAVE_KEY, JSON.stringify({ sig, json }));
  pushLog("여정 세이브 완료 (체크섬 서명 적용).", "system", "log-sys");
}

function loadRunState() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) { pushLog("저장된 여정 데이터가 없습니다.", "system", "log-sys"); return; }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.json !== "string" || computeChecksum(parsed.json) !== parsed.sig) {
      pushLog("[무결성 오류] 세이브 데이터가 변조되었거나 손상되어 로드를 거부했습니다.", "system", "log-sys");
      return;
    }
    const data = JSON.parse(parsed.json);
    Object.assign(runState, data.runState, { started: true, tampered: false, doors: [], shopOffers: [] });
    battle.stats = {};
    battle.playerBoard = (data.playerBoard || []).map(restoreUnit);
    battle.pcBox = (data.pcBox || []).map(restoreUnit);
    battle.playerPassives = [...(data.playerPassives || [])];
    battle.enemyBoard = [];
    battle.enemyPassives = [];
    setBattleSeed(runState.runSeed + runState.day * 101 + runState.hourIndex);
    prepareDoorsForHour();
    pushLog("세이브 로드 완료.", "system", "log-sys");
    renderAll();
  } catch {
    pushLog("[무결성 오류] 세이브 파싱 실패.", "system", "log-sys");
  }
}

let hoveredMeta = null;
const pointerPos = { x: -9999, y: -9999 };

const tooltipEl = (() => {
  const el = document.createElement("div");
  el.id = "hoverTooltip";
  el.className = "hover-tooltip hidden";
  document.body.appendChild(el);
  return el;
})();

function positionTooltipAt(cx, cy) {
  if (tooltipEl.classList.contains("hidden")) return;
  const pad = 14, rect = tooltipEl.getBoundingClientRect();
  let x = cx + pad, y = cy + pad;
  if (x + rect.width > window.innerWidth - 8) x = Math.max(8, cx - rect.width - pad);
  if (y + rect.height > window.innerHeight - 8) y = Math.max(8, cy - rect.height - pad);
  tooltipEl.style.left = `${x}px`; tooltipEl.style.top = `${y}px`;
}

function positionTooltip(e) {
  pointerPos.x = e.clientX;
  pointerPos.y = e.clientY;
  positionTooltipAt(e.clientX, e.clientY);
}

function showTooltip(html, e, meta = null) {
  hoveredMeta = meta;
  tooltipEl.innerHTML = html;
  tooltipEl.classList.remove("hidden");
  if (e) positionTooltip(e);
  else if (pointerPos.x >= 0) positionTooltipAt(pointerPos.x, pointerPos.y);
}

function hideTooltip() {
  hoveredMeta = null;
  hoveredSlot = null;
  tooltipEl.classList.add("hidden");
}

document.addEventListener("pointermove", e => {
  pointerPos.x = e.clientX;
  pointerPos.y = e.clientY;
  if (tooltipEl.classList.contains("hidden")) return;
  const target = e.target && e.target.closest ? e.target.closest("[data-tt-kind]") : null;
  if (!target) {
    hideTooltip();
    updateAdjacentHighlights();
  } else {
    positionTooltipAt(e.clientX, e.clientY);
  }
}, { passive: true });

document.addEventListener("pointerleave", () => {
  hideTooltip();
  updateAdjacentHighlights();
});
window.addEventListener("blur", () => {
  hideTooltip();
  updateAdjacentHighlights();
});

function syncHoveredTooltipLive() {
  if (!hoveredMeta || tooltipEl.classList.contains("hidden")) return;
  if (pointerPos.x < 0 || pointerPos.y < 0) { hideTooltip(); return; }
  const elUnder = document.elementFromPoint(pointerPos.x, pointerPos.y);
  const cardEl = elUnder && elUnder.closest ? elUnder.closest("[data-tt-kind]") : null;
  if (!cardEl) {
    hideTooltip();
    updateAdjacentHighlights();
    return;
  }
  if (hoveredMeta.kind === "unit") {
    const uid = cardEl.getAttribute("data-tt-uid");
    if (!uid || uid !== hoveredMeta.uid) {
      hideTooltip();
      updateAdjacentHighlights();
      return;
    }
    const allUnits = [...battle.playerBoard, ...battle.enemyBoard, ...battle.pcBox];
    const liveU = allUnits.find(x => x.uid === uid);
    if (!liveU) { hideTooltip(); return; }
    tooltipEl.innerHTML = unitTooltipHtml(liveU);
    positionTooltipAt(pointerPos.x, pointerPos.y);
  }
}

function dotImgHtml(src, fallback, alt, extraCls = "") {
  const fb = fallback ? `this.onerror=null;this.src='${fallback}';` : "this.style.display='none';";
  return `<img class="${extraCls}" src="${src}" alt="${alt}" onerror="${fb}" />`;
}

function typeBadgeHtml(typeKo, showText = true) {
  const meta = (typeof TYPE_META !== "undefined" && TYPE_META[typeKo]) || { color: "#cbd5e1", bg: "rgba(148,163,184,0.16)" };
  const icon = typeof typeIconUrl === "function" ? typeIconUrl(typeKo) : "";
  const iconTag = icon ? `<img class="type-mini-icon" src="${icon}" alt="${typeKo}" onerror="this.style.display='none'" />` : "";
  if (!showText) return iconTag;
  return `<span class="type-pill" style="border-color:${meta.color};background:${meta.bg};color:${meta.color}">${iconTag}<span>${typeKo}</span></span>`;
}

function getUnitKeywordIds(u) {
  const keys = [];
  const add = (k) => { if (k && !keys.includes(k) && typeof GIMMICK_GLOSSARY !== "undefined" && GIMMICK_GLOSSARY[k]) keys.push(k); };
  if (u.tier === "legendary") add("고유 전설");
  if (u.distortionWorld) add("반전세계");
  if (u.immuneDestroy) add("파괴 면역");
  if (u.reviveAlly > 0) add("재생");
  if (u.selfDestructAfter > 0 || u.destroyCharge > 0) add("파괴");
  if (u.destroyCharge > 0 || u.revivePassiveChargeRatio > 0 || u.adjCharge > 0 || u.teamCharge > 0) add("충전");
  if (u.selfDmg > 0 || u.selfBurn > 0) add("자해");
  if (u.burn > 0 || u.explodeBurn > 0 || u.selfBurn > 0 || u.tera === "fire") add("화상");
  if (u.poison > 0 || u.tera === "poison") add("맹독");
  if (u.confusion > 0 || u.aoeConfusion > 0 || u.tera === "ghost") add("혼란");
  if (u.freeze > 0) add("빙결");
  if (u.slow > 0) add("감속");
  if (u.cleanse) add("정화");
  if (u.immuneCC || u.tera === "ghost") add("면역");
  if (u.tera !== "none") add("테라스탈");
  if (u.setWeather || u.startWeather || u.clearWeather) add("날씨");
  if (u.ammo !== null || u.reloadAmmo > 0) add("탄약");
  return keys;
}

function renderKeywordChipsHtml(u, interactive = false) {
  const keys = getUnitKeywordIds(u);
  if (!keys.length) return "";
  return `<div class="kw-chips-row">${keys.map(k => {
    const label = k === "고유 전설" ? "✦ 레전더리" : `#${k}`;
    const cls = k === "고유 전설" ? "kw-chip legend" : "kw-chip";
    return interactive
      ? `<button type="button" class="${cls}" data-gloss-key="${k}" title="용어 사전에서 '${k}' 규칙 보기">${label}</button>`
      : `<span class="${cls}">${label}</span>`;
  }).join("")}</div>`;
}

function formatUnitDynamicCondition(u) {
  if (u.selfDestructAfter > 0) {
    const parts = [];
    if (u.explodeDmg > 0) parts.push(`피해 ${u.explodeDmg}`);
    if (u.explodeBurn > 0) parts.push(`화상 ${u.explodeBurn}`);
    return `${u.selfDestructAfter}회 발동 후 [파괴] · [파괴 시] ${parts.join(" + ")}`;
  }
  if (u.cardId === "geodude") return `발동마다 자가 피해 +${u.rankDmg} · 방어막 +${u.rankShield} 영구 성장`;
  if (u.cardId === "bulbasaur") return `아군 치유 기물 회복 +${u.rankHeal} 성장 · 아군 맹독 -4 해독`;
  if (u.cardId === "machop") return `${(u.cond || "").replace("자가 피해 성장", `자가 피해 +${u.rankDmg} 성장`)}`;
  if (u.cardId === "abra") return `발동마다 인접 공격 기물 피해 +${u.rankDmg} 영구 강화`;
  if (u.cardId === "beldum") return `3칸 코어 · 발동마다 인접 아군 공격 기물 피해 +${u.rankDmg} 영구 강화`;
  if (u.cardId === "gible") return `모래바람일 때 연속 발동(+1타) + 매 발동 자가 피해 +${u.rankDmg} 성장`;
  if (u.cardId === "dratini") return `티어 상승 시 쿨 단축 + 매 발동 자가 피해 +${u.rankDmg} 성장`;
  if (u.cardId === "cyndaquil") return `[자해] 아군 본체 화상 +${u.selfBurn}`;
  if (u.cardId === "teddiursa") {
    const pct = Math.round((u.selfDmgPct || 0.05) * 100);
    const est = Math.max(15, Math.round((u.side === "enemy" ? battle.enemyMaxHp : battle.playerMaxHp) * (u.selfDmgPct || 0.05)));
    return `[자해] 아군 최대 HP ${pct}%(현재 ${est}) 소모 · 매 발동 자가 피해 +${u.rankDmg} 성장`;
  }
  return u.cond || "";
}

function buildUnitActiveStatList(u) {
  const list = [];
  if (unitCanDealDamage(u)) {
    const val = u.dmg + u.rankBonusDmg;
    const deltaStr = u.rankBonusDmg > 0 ? ` (+${u.rankBonusDmg})` : "";
    list.push({ cls: "dmg", label: `피해 ${val}${deltaStr}` });
  }
  const effShield = getUnitEffectiveShield(u);
  if (effShield > 0 || u.rankShield > 0) {
    const deltaStr = u.rankBonusShield > 0 ? ` (+${u.rankBonusShield})` : "";
    list.push({ cls: "shd", label: `방어막 ${effShield}${deltaStr}` });
  }
  if (unitCanHeal(u)) {
    const val = u.heal + u.rankBonusHeal;
    const deltaStr = u.rankBonusHeal > 0 ? ` (+${u.rankBonusHeal})` : "";
    list.push({ cls: "heal", label: `회복 ${val}${deltaStr}` });
  }
  const effBurn = getUnitEffectiveBurn(u);
  if (effBurn > 0) list.push({ cls: "dot", label: `화상 ${effBurn}` });
  const effPoison = getUnitEffectivePoison(u);
  if (effPoison > 0) list.push({ cls: "dot", label: `맹독 ${effPoison}` });
  const effConf = getUnitEffectiveConfusion(u);
  if (effConf > 0) list.push({ cls: "conf", label: `혼란 ${effConf}` });
  if (u.aoeConfusion > 0) list.push({ cls: "conf", label: `광역 혼란 ${u.aoeConfusion}` });
  if (u.freeze > 0) list.push({ cls: "shd", label: `빙결 ${u.freeze}s${u.freezeTargets > 1 ? `×${u.freezeTargets}` : ""}` });
  if (u.slow > 0) list.push({ cls: "dot", label: `감속 ${u.slow}s${u.slowTargets > 1 ? `×${u.slowTargets}` : ""}` });
  if (unitCanCrit(u)) {
    const critPct = Math.round((u.crit + (u.tera === "fighting" ? 0.5 : 0)) * 100);
    list.push({ cls: "crit", label: `급소 ${critPct}%` });
  }
  if (u.tera === "electric") list.push({ cls: "tera", label: `⚡쿨속 +15% (실질 ${getUnitEffectiveCd(u)}s)` });
  if (u.tera === "ghost" && !u.immuneCC) list.push({ cls: "tera", label: `상태이상 면역` });
  if (u.reviveAlly > 0) list.push({ cls: "heal", label: `재생 ${u.reviveAlly}기` });
  if (u.immuneDestroy) list.push({ cls: "shd", label: `파괴 면역` });
  if (u.destroyCharge > 0) list.push({ cls: "crit", label: `파괴 시 +${u.destroyCharge}s 충전` });
  return list;
}

function unitTooltipHtml(u) {
  const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
  const urls = spriteUrlsForStage(base, u.tier, u.tera !== "none");
  const teraLabel = TERA_TYPES.find(t => t.id === u.tera)?.label || "없음";
  const activeStats = buildUnitActiveStatList(u);
  const cdText = u.tera === "electric" ? `쿨 ${u.cd}s → ${getUnitEffectiveCd(u)}s` : `쿨 ${u.cd}s`;
  const liveStates = [];
  if (u.confusionStacks > 0) liveStates.push(`현재 혼란 ${u.confusionStacks}`);
  if (u.freezeTimer > 0) liveStates.push(`빙결 ${u.freezeTimer.toFixed(1)}s`);
  if (u.paralyzeTimer > 0) liveStates.push(`감속 ${u.paralyzeTimer.toFixed(1)}s`);
  if (u.hasteTimer > 0) liveStates.push(`가속 ${u.hasteTimer.toFixed(1)}s`);
  const kwHtml = renderKeywordChipsHtml(u, false);

  return `
    <div class="tt-head">
      ${dotImgHtml(urls.artwork || urls.primary, urls.primary, u.name, "tt-art")}
      <div>
        <div class="tt-title">${u.name}${u.origin === "generated" ? " [개별 생성]" : ""}</div>
        <div class="tt-sub">${base.gen || 1}세대 · ${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]} · ${cdText}</div>
        <div class="tt-sub">${base.scaleMode === "cooldown" ? "⏱ 쿨타임 단축형" : "⚔️ 출력 강화형"}</div>
      </div>
    </div>
    ${activeStats.length ? `<div class="tt-row">${activeStats.map(s => `<strong>${s.label}</strong>`).join(" · ")}</div>` : `<div class="tt-row">보조·유틸리티 전용</div>`}
    ${liveStates.length ? `<div class="tt-row" style="color:#f5d0fe;">진행 중: ${liveStates.join(" · ")}</div>` : ""}
    ${u.tera !== "none" ? `<div class="tt-row">테라스탈: ${teraLabel}</div>` : ""}
    ${u.ammo !== null ? `<div class="tt-row">탄약 ${u.ammo}/${u.maxAmmo ?? u.ammo}</div>` : ""}
    ${formatUnitDynamicCondition(u) ? `<div class="tt-cond">${formatUnitDynamicCondition(u)}</div>` : ""}
    ${kwHtml}
    ${kwHtml ? `<div class="tt-kw-hint">상세 규칙은 기물 클릭 후 키워드 또는 상단 [📘 용어 사전] 참고</div>` : ""}
  `;
}

function updateAdjacentHighlights() {
  document.querySelectorAll(".unit-card.adj-linked").forEach(el => el.classList.remove("adj-linked"));
  const focus = hoveredSlot || (battle.selected ? { area: battle.selected.area, idx: battle.selected.idx } : null);
  if (!focus || (focus.area !== "player" && focus.area !== "pc")) return;
  const arr = focus.area === "player" ? battle.playerBoard : battle.pcBox;
  const u = arr[focus.idx];
  if (!u || !u.adjMode) return;
  const gridEl = document.getElementById(focus.area === "player" ? "playerGrid" : "pcBoxGrid");
  if (!gridEl) return;
  const cards = gridEl.querySelectorAll(".unit-card");
  [focus.idx - 1, focus.idx + 1].forEach(i => {
    if (cards[i]) cards[i].classList.add("adj-linked");
  });
}

function applyVitaminToUnit(vitIdx, u) {
  const v = runState.lootVitamins[vitIdx];
  if (!v || !u) return;
  if (!u.vitMods) u.vitMods = defaultVitMods();
  if (v.stat === "dmg") u.vitMods.dmg += v.val;
  else if (v.stat === "shield") u.vitMods.shield += v.val;
  else if (v.stat === "heal") u.vitMods.heal += v.val;
  else if (v.stat === "crit") u.vitMods.crit = Number(((u.vitMods.crit || 0) + v.val).toFixed(2));
  else if (v.stat === "cd") {
    u.cdMod = Number(((u.cdMod || 0) + v.val).toFixed(2));
  } else if (v.stat === "ammo") {
    if (u.maxAmmo !== null) {
      u.maxAmmo += v.val;
      u.ammo = u.maxAmmo;
    } else if (u.dmg > 0) {
      u.vitMods.dmg += 12;
    } else if (u.shield > 0) {
      u.vitMods.shield += 12;
    } else {
      u.vitMods.heal += 12;
    }
  } else if (v.stat === "status") {
    let applied = false;
    if (u.burn > 0) { u.vitMods.burn += v.val; applied = true; }
    if (u.poison > 0) { u.vitMods.poison += v.val; applied = true; }
    if (u.confusion > 0) { u.vitMods.confusion += v.val; applied = true; }
    if (u.aoeConfusion > 0) { u.vitMods.aoeConfusion += v.val; applied = true; }
    if (!applied) u.vitMods.confusion += v.val;
  }
  setUnitTier(u, u.tier);
  runState.lootVitamins.splice(vitIdx, 1);
  pushLog(`${u.name}에게 ${v.name} 사용 (${v.label})`, "system", "log-sys");
  renderAll();
}

function syncSandboxTierOptions() {
  const cardSel = document.getElementById("sandboxCardSelect");
  const tierSel = document.getElementById("sandboxTierSelect");
  if (!cardSel || !tierSel) return;
  const card = CARDS.find(c => c.id === cardSel.value) || CARDS[0];
  const validTiers = getValidTiersForCard(card);
  const prev = tierSel.value;
  tierSel.innerHTML = validTiers.map(t => `<option value="${t}">${TIER_LABEL[t]}</option>`).join("");
  tierSel.value = validTiers.includes(prev) ? prev : validTiers[0];
}

function initStarterUI() {
  document.getElementById("modeJourneyBtn").classList.toggle("active", runState.mode === "journey");
  document.getElementById("modeSandboxBtn").classList.toggle("active", runState.mode === "sandbox");
  document.getElementById("btnBeginRun").textContent = runState.mode === "sandbox" ? "테스트 모드 열기 ✦" : "여정 출발하기 ✦";

  const wrap = document.getElementById("trainerCardsGrid");
  wrap.innerHTML = "";
  TRAINER_PRESETS.forEach(p => {
    const btn = document.createElement("button");
    btn.className = `trainer-select-card ${runState.trainerId === p.id ? "selected" : ""}`;
    btn.innerHTML = `
      <div class="trainer-top-line"><strong>${p.name}</strong><span class="gen-tag">${p.gen || "1세대"}</span></div>
      <span class="muted">${p.role}</span>
      <div class="trainer-types">${p.types.map(t => typeBadgeHtml(t, true)).join("")}</div>
    `;
    btn.onclick = () => { runState.trainerId = p.id; runState.trainerName = p.name; runState.favTypes = [...p.types]; initStarterUI(); };
    wrap.appendChild(btn);
  });

  const cardSel = document.getElementById("sandboxCardSelect");
  if (cardSel && !cardSel.options.length) {
    CARDS.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `[${c.gen || 1}세대·${c.size}칸·${TIER_LABEL[c.startTier]} 시작] ${Object.values(c.stages)[0].name} (${c.type})`;
      cardSel.appendChild(opt);
    });
    cardSel.onchange = syncSandboxTierOptions;
    syncSandboxTierOptions();
  }

  document.getElementById("starterSelectionHint").textContent =
    `선택됨: ${runState.trainerName} (${runState.favTypes.join(" · ")}) · ${runState.mode === "sandbox" ? "테스트 모드(자유 배치·세이브 비활성)" : "여정 모드(12G 출발·일차별 HP 스케일링)"}`;
}

function beginRun() {
  cancelAnimationFrame(rafId);
  battle.running = false; battle.paused = false;
  runState.started = true; runState.tampered = false;
  runState.runSeed = (Date.now() ^ 0x5f3759df) >>> 0;
  setBattleSeed(runState.runSeed);
  runState.day = 1; runState.hourIndex = 0;
  runState.level = 1; runState.exp = 0; runState.bonusMaxHp = 0;
  runState.income = 6; runState.secondChanceUsed = false;
  runState.pendingUpgradeCap = null; runState.enemyLabel = "상대 보드";
  runState.teraShards = 0; runState.wins = 0; runState.prestige = 20; runState.gold = 12; runState.lootVitamins = [];
  battle.playerBoard = []; battle.pcBox = []; battle.playerPassives = []; battle.enemyPassives = []; battle.enemyBoard = [];
  battle.playerMaxHp = computePlayerMaxHp();
  battle.enemyMaxHp = computeEnemyMaxHp("pvp");
  battle.playerHp = battle.playerMaxHp; battle.enemyHp = battle.enemyMaxHp;
  battle.playerShield = 0; battle.enemyShield = 0;
  battle.playerBurn = 0; battle.enemyBurn = 0;
  battle.playerPoison = 0; battle.enemyPoison = 0;
  battle.burnTickTimer = 0; battle.poisonTickTimer = 0;
  battle.weather = "none"; battle.weatherLeft = 0;
  battle.pendingActions = [];
  battle.leftoversTimer = { player: 0, enemy: 0 };
  battle.logs = []; battle.stats = {};
  prepareDoorsForHour();
  pushLog(`${runState.trainerName} ${runState.mode === "sandbox" ? "테스트 모드" : "여정"} 시작! (Day 1 HP ${battle.playerMaxHp})`, "system", "log-sys");
  renderAll();
}

function rollTargetTierForDay(day) {
  const row = DAY_TIER_ODDS.find(r => day <= r.maxDay) || DAY_TIER_ODDS[DAY_TIER_ODDS.length - 1];
  const entries = Object.entries(row.weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = battleRng() * total;
  for (const [tier, w] of entries) {
    r -= w;
    if (r <= 0) return tier;
  }
  return entries[0][0];
}

function getOwnedTierForCard(cardId) {
  const allOwned = [...battle.playerBoard, ...battle.pcBox].filter(u => u.cardId === cardId);
  if (!allOwned.length) return null;
  let best = allOwned[0].tier;
  allOwned.forEach(u => {
    if (TIERS.indexOf(u.tier) > TIERS.indexOf(best)) best = u.tier;
  });
  return best;
}

function buildPokemonOffers(filterFn, useTrainerWeight) {
  const offers = [];
  const basePool = CARDS.filter(c => c.startTier !== "legendary" && filterFn(c));
  const fallbackPool = CARDS.filter(c => c.startTier !== "legendary");

  for (let i = 0; i < 4; i++) {
    let targetTier = rollTargetTierForDay(runState.day);
    let targetIdx = TIERS.indexOf(targetTier);

    const eligibleForTier = (pool, tIdx, tName) => pool.filter(c => {
      const ownedTier = getOwnedTierForCard(c.id);
      if (ownedTier) {
        if (ownedTier === "diamond" || ownedTier === "legendary") return false;
        return ownedTier === tName;
      }
      return TIERS.indexOf(c.startTier) <= tIdx;
    });

    let pool = eligibleForTier(basePool, targetIdx, targetTier);
    if (!pool.length) {
      targetTier = "bronze";
      targetIdx = 0;
      pool = eligibleForTier(fallbackPool, 0, "bronze");
    }

    let candidates = pool;
    if (useTrainerWeight) {
      const wantFav = battleRng() < 0.8;
      const sub = pool.filter(c => wantFav ? runState.favTypes.includes(c.type) : !runState.favTypes.includes(c.type));
      if (sub.length) candidates = sub;
    }

    const card = candidates[Math.floor(battleRng() * candidates.length)];
    offers.push({ kind: "unit", cardId: card.id, tier: targetTier, cost: tierCost(targetTier) });
  }
  return offers;
}

function prepareDoorsForHour() {
  battle.stats = {}; battle.lastEventAt = {}; battle.time = 0; battle.riftWarned = false; battle.riftActive = false; battle.riftTickTimer = 0; battle.riftTickCount = 0; battle.riftTimeoutWin = false;
  battle.playerMaxHp = computePlayerMaxHp();
  battle.enemyMaxHp = computeEnemyMaxHp("pvp");
  battle.playerHp = battle.playerMaxHp; battle.enemyHp = battle.enemyMaxHp;
  battle.playerShield = 0; battle.enemyShield = 0;
  battle.playerBurn = 0; battle.enemyBurn = 0;
  battle.playerPoison = 0; battle.enemyPoison = 0;
  battle.burnTickTimer = 0; battle.poisonTickTimer = 0; battle.leftoversTimer = { player: 0, enemy: 0 }; battle.pendingActions = [];
  battle.enemyBoard = []; battle.enemyPassives = [];
  runState.enemyLabel = "상대 보드";
  runState.doorPicked = false; runState.eventClaimed = false; runState.shopOffers = [];

  const h = runState.hourIndex;
  if (h === 2) {
    runState.doors = [
      { id: "pve_easy", kind: "battle", title: "야생 포켓몬 무리 (하)", sub: "승리 시 +5G · 도핑약 루트" },
      { id: "pve_mid", kind: "battle", title: "엘리트 트레이너 (중)", sub: "승리 시 +7G · 트레이너 기술 또는 희귀 도핑약" },
      { id: "pve_boss", kind: "battle", title: "전설의 그림자 (상)", sub: "승리 시 +9G · 테라 파편 + 보스 전설 영입" }
    ];
    return;
  }
  if (h === 5) {
    runState.doors = [
      { id: "pvp", kind: "battle", title: `Day ${runState.day} 트레이너 결전`, sub: "6시 PvP · 아키타입 고스트 결전" },
      { id: "pvp_prep", kind: "items", title: "결전 직전 프렌들리숍", sub: "도핑약·날개깃털 보충" },
      { id: "pvp_event", kind: "event", title: "수련의 제단 이벤트", sub: "범용 업그레이드 선택지" }
    ];
    return;
  }
  const specPool = [
    { id: "spec_fire_ice", kind: "shop", title: "특화 상점: 불꽃·얼음·날씨", sub: "화상·빙결·날씨 포켓몬 진열", fn: c => ["불꽃", "얼음"].includes(c.type) || !!c.setWeather },
    { id: "spec_small", kind: "shop", title: "특화 상점: 소형(1칸) & 열매", sub: "1칸 속공·혼란·파괴·열매 진열", fn: c => c.size === 1 },
    { id: "spec_ctrl", kind: "shop", title: "특화 상점: 혼란·감속·교란", sub: "혼란·감속·고스트·에스퍼 진열", fn: c => !!(c.confusion || c.aoeConfusion || c.slow) || ["고스트", "에스퍼"].includes(c.type) },
    { id: "spec_tank", kind: "shop", title: "특화 상점: 거대(3칸) & 방어", sub: "3칸 철벽·바위·노말 진열", fn: c => c.size === 3 || ["바위", "풀", "노말"].includes(c.type) }
  ];
  const thirdDoor = (runState.level >= 2 || h === 4)
    ? { id: "skill_merchant", kind: "skills", title: "트레이너 기술 상인", sub: "보드 칸 미사용 기술·구슬 전용" }
    : { id: "event_door", kind: "event", title: "여정 이벤트 (선택형)", sub: "범용 업그레이드 선택지" };
  runState.doors = [
    { id: "general_shop", kind: "shop", title: "일반 포켓몬 상점", sub: `${runState.trainerName} 주력 80%`, fn: () => true, weight: true },
    specPool[(runState.day + h) % specPool.length],
    thirdDoor
  ];
}

function enterDoor(idx) {
  if (runState.doorPicked || !guardAction("문 선택")) return;
  runState.doorPicked = true; runState.activeDoorIdx = idx;
  const door = runState.doors[idx];
  if (!door) return;
  if (door.kind === "battle") { setupEnemyForEncounter(door.id); runState.shopOffers = []; }
  else if (door.kind === "event") { runState.shopOffers = []; }
  else if (door.kind === "shop") { runState.shopOffers = buildPokemonOffers(door.fn || (() => true), !!door.weight); }
  else if (door.kind === "skills") {
    const unowned = PASSIVES.filter(p => !battle.playerPassives.includes(p.id));
    const pool = unowned.length >= 4 ? unowned : PASSIVES;
    runState.shopOffers = pool.slice().sort(() => battleRng() - 0.5).slice(0, 4).map(p => ({ kind: "passive", passive: p, cost: p.cost }));
  } else {
    runState.shopOffers = VITAMINS.slice().sort(() => battleRng() - 0.5).slice(0, 3).map(v => ({ kind: "vitamin", vitamin: v, cost: v.cost }));
  }
  pushLog(`[${door.title}] 입장`, "system", "log-sys");
  renderAll();
}

function tierForDayScale(d, cardId) {
  const c = CARDS.find(x => x.id === cardId);
  if (!c) return "bronze";
  if (c.startTier === "legendary") return "legendary";
  const desired = d >= 9 ? "diamond" : d >= 6 ? "gold" : d >= 3 ? "silver" : "bronze";
  const valid = getValidTiersForCard(c);
  if (valid.includes(desired)) return desired;
  return valid[0];
}

function setupEnemyForEncounter(encId) {
  const d = runState.day;
  battle.enemyMaxHp = computeEnemyMaxHp(encId);
  battle.enemyHp = battle.enemyMaxHp;
  battle.playerMaxHp = computePlayerMaxHp();
  battle.playerHp = battle.playerMaxHp;

  if (encId === "pve_easy") {
    runState.enemyLabel = "야생 포켓몬 무리";
    battle.enemyPassives = [];
    battle.enemyBoard = [
      makeUnit("pikachu", "enemy", tierForDayScale(d, "pikachu")),
      makeUnit("zubat", "enemy", tierForDayScale(d, "zubat")),
      makeUnit("togepi", "enemy", tierForDayScale(d, "togepi"))
    ];
  } else if (encId === "pve_mid") {
    runState.enemyLabel = "엘리트 트레이너";
    battle.enemyPassives = d >= 3 ? ["quick_claw"] : [];
    battle.enemyBoard = [
      makeUnit("aron", "enemy", tierForDayScale(d, "aron")),
      makeUnit("mareep", "enemy", tierForDayScale(d, "mareep")),
      makeUnit("ralts", "enemy", tierForDayScale(d, "ralts"))
    ];
  } else if (encId === "pve_boss") {
    const bossIds = ["mewtwo", "articuno", "zapdos", "ho_oh", "groudon", "kyogre", "rayquaza", "giratina", "darkrai", "dialga"];
    const bossId = bossIds[(d * 3 + runState.hourIndex + Math.floor(battleRng() * bossIds.length)) % bossIds.length];
    const bossCard = CARDS.find(c => c.id === bossId);
    runState.enemyLabel = `전설의 그림자 — ${resolveStage(bossCard, "legendary").name}`;
    battle.enemyPassives = d >= 4 ? ["eviolite", "quick_claw"] : ["eviolite"];
    battle.enemyBoard = [
      makeUnit(bossId, "enemy", "legendary"),
      makeUnit("ninetales", "enemy", tierForDayScale(d, "ninetales")),
      makeUnit("voltorb", "enemy", tierForDayScale(d, "voltorb"))
    ];
  } else {
    // 6시 PvP: 아키타입 고스트 덱 풀에서 선택 + 일차별 슬롯/등급 스케일링
    const arch = PVP_GHOST_ARCHETYPES[(d + Math.floor(battleRng() * PVP_GHOST_ARCHETYPES.length)) % PVP_GHOST_ARCHETYPES.length];
    runState.enemyLabel = `Day ${d} 라이벌 — ${arch.name}`;
    battle.enemyPassives = d >= 4 ? arch.passives.slice(0, 2) : arch.passives.slice(0, 1);
    const cap = unlockedSlotsForDay(d);
    const built = [];
    let used = 0;
    if (d >= 7 && arch.legend) {
      const leg = makeUnit(arch.legend, "enemy", "legendary");
      if (used + leg.size <= cap) { built.push(leg); used += leg.size; }
    }
    arch.units.forEach(cid => {
      const u = makeUnit(cid, "enemy", tierForDayScale(d, cid));
      if (used + u.size <= cap) { built.push(u); used += u.size; }
    });
    battle.enemyBoard = built;
  }
}

function gainExp(amt) {
  runState.exp += amt;
  while (runState.exp >= 3) {
    runState.exp -= 3;
    runState.level += 1;
    runState.pendingUpgradeCap = runState.day <= 2 ? "bronze" : runState.day <= 6 ? "silver" : "gold";
    battle.playerMaxHp = computePlayerMaxHp();
    battle.playerHp = battle.playerMaxHp;
    pushLog(`레벨 업! Lv.${runState.level} (최대 HP ${battle.playerMaxHp}) — 레벨업 보상 선택지 대기 중`, "system", "log-sys");
  }
}

function advanceHour() {
  runState.hourIndex += 1;
  if (runState.hourIndex >= HOURS.length) {
    runState.hourIndex = 0; runState.day += 1;
    const inc = effectiveDailyIncome();
    runState.gold += inc;
    pushLog(`Day ${runState.day} 시작! 일일 수입 +${inc}G · 해금 슬롯 ${unlockedSlotsForDay(runState.day)}칸`, "system", "log-sys");
  }
  prepareDoorsForHour();
  renderAll();
}

function openSecondChanceModal() {
  upgradeModalEl.innerHTML = `
    <div class="upgrade-card">
      <div class="panel-head">
        <h2>🔥 죽음의 문 — 1회 기사회생!</h2>
      </div>
      <div class="muted">프레스티지가 0에 도달했지만 마지막 기회가 열렸습니다. 프레스티지가 5로 회복되며, 아래 반격 보상 1가지를 선택하세요.</div>
      <div class="choice-grid-3">
        <button class="choice-card-btn" id="scChoiceTera">
          <strong>💎 희귀 테라 파편 +1</strong>
          <span>원하는 기물에 테라스탈 인챈트를 즉시 부여합니다.</span>
        </button>
        <button class="choice-card-btn" id="scChoiceGold">
          <strong>🪙 긴급 군자금 +12G</strong>
          <span>상점 리롤과 핵심 기물 합성을 위한 골드를 확보합니다.</span>
        </button>
        <button class="choice-card-btn" id="scChoiceHp">
          <strong>❤️ 최대 체력 +250 영구</strong>
          <span>남은 여정 동안 트레이너 본체 최대 HP가 250 증가합니다.</span>
        </button>
      </div>
    </div>
  `;
  upgradeModalEl.classList.remove("hidden");

  const done = (msg) => {
    runState.secondChanceUsed = true;
    runState.prestige = 5;
    upgradeModalEl.classList.add("hidden");
    pushLog(`[기사회생] 프레스티지 5 회복! ${msg}`, "system", "log-sys");
    advanceHour();
  };
  document.getElementById("scChoiceTera").onclick = () => { runState.teraShards += 1; done("희귀 테라 파편 +1 획득"); };
  document.getElementById("scChoiceGold").onclick = () => { runState.gold += 12; done("긴급 군자금 +12G 획득"); };
  document.getElementById("scChoiceHp").onclick = () => { runState.bonusMaxHp += 250; done("최대 HP +250 증가"); };
}

function finishRunOutcome() {
  if (runState.mode === "sandbox") {
    pushLog("테스트 모드 전투 종료.", "system", "log-sys");
    return;
  }
  const door = runState.doors[runState.activeDoorIdx];
  const playerWin = (battle.enemyHp <= 0 && battle.playerHp > 0) || (battle.riftTimeoutWin && battle.playerHp > 0);
  gainExp(1);

  if (door && door.id.startsWith("pve")) {
    if (playerWin) {
      const rewardGold = door.id === "pve_boss" ? 9 : door.id === "pve_mid" ? 7 : 5;
      runState.gold += rewardGold;
      if (door.id === "pve_boss") {
        runState.teraShards += 1;
        const legendDrop = battle.enemyBoard.find(u => u.tier === "legendary")?.cardId || "ho_oh";
        const legCard = CARDS.find(c => c.id === legendDrop);
        const legSize = legCard ? legCard.size : 3;
        if (boardUsed(battle.pcBox) + legSize <= MAX_SLOTS) {
          battle.pcBox.push(makeUnit(legendDrop, "player", "legendary", "none", "generated"));
          pushLog(`PvE 보스 승리! +${rewardGold}G · 테라 파편 +1 · [${resolveStage(legCard, "legendary").name}] PC박스 영입!`, "system", "log-sys");
        } else {
          runState.gold += 5;
          pushLog(`PvE 보스 승리! +${rewardGold}G · 테라 파편 +1 (PC박스 만석으로 +5G 대체)`, "system", "log-sys");
        }
      } else if (door.id === "pve_mid") {
        const unownedPassives = PASSIVES.filter(p => !battle.playerPassives.includes(p.id));
        if (battle.playerPassives.length < 4 && unownedPassives.length > 0) {
          const rewardP = unownedPassives[Math.floor(battleRng() * unownedPassives.length)];
          battle.playerPassives.push(rewardP.id);
          pushLog(`엘리트 승리! +${rewardGold}G · 트레이너 기술 [${rewardP.name}] 획득!`, "system", "log-sys");
        } else {
          const rareVits = VITAMINS.filter(v => ["cd", "ammo", "status"].includes(v.stat));
          const vit = rareVits[Math.floor(battleRng() * rareVits.length)];
          runState.lootVitamins.push(vit);
          pushLog(`엘리트 승리! +${rewardGold}G · 희귀 도핑약 [${vit.name}] 획득!`, "system", "log-sys");
        }
      } else {
        const vit = VITAMINS[Math.floor(battleRng() * VITAMINS.length)];
        runState.lootVitamins.push(vit);
        pushLog(`PvE 승리! +${rewardGold}G · [${vit.name}] 획득`, "system", "log-sys");
      }
    } else {
      runState.gold += 3;
      pushLog("PvE 패배 (+3G)", "system", "log-sys");
    }
    advanceHour();
    return;
  }

  if (playerWin) {
    runState.wins += 1; runState.gold += 8;
    pushLog(`Day ${runState.day} 결전 승리! (+8G, ${runState.wins}/10승)`, "system", "log-sys");
  } else {
    runState.prestige = Math.max(0, runState.prestige - runState.day);
    runState.gold += 5;
    pushLog(`Day ${runState.day} 결전 패배! 프레스티지 -${runState.day}`, "system", "log-sys");
  }

  if (runState.wins >= 10) {
    pushLog("🏆 10승 달성! 포자르 여정 우승!", "system", "log-sys");
  } else if (runState.prestige <= 0) {
    if (!runState.secondChanceUsed) {
      openSecondChanceModal();
    } else {
      pushLog("프레스티지 소진! [새 여정]을 누르세요.", "system", "log-sys");
    }
  } else {
    advanceHour();
  }
}

const upgradeModalEl = (() => {
  const el = document.createElement("div");
  el.id = "upgradeModal"; el.className = "upgrade-modal hidden"; document.body.appendChild(el);
  return el;
})();

function openLevelUpChoiceModal(maxTier) {
  const rareVits = VITAMINS.filter(v => ["cd", "ammo", "status"].includes(v.stat));
  const pickedVit = rareVits[Math.floor(battleRng() * rareVits.length)];
  upgradeModalEl.innerHTML = `
    <div class="upgrade-card">
      <div class="panel-head">
        <h2>✨ 레벨 업 보상 (Lv.${runState.level}) — 3가지 중 택 1</h2>
      </div>
      <div class="muted">현재 덱 상황에 맞는 성장 방향을 선택하세요.</div>
      <div class="choice-grid-3">
        <button class="choice-card-btn" id="lvlOptUpgrade">
          <strong>⬆️ 기물 1종 업그레이드</strong>
          <span>${TIER_LABEL[maxTier]} 이하 보유 기물 1종을 즉시 다음 티어로 진화시킵니다.</span>
        </button>
        <button class="choice-card-btn" id="lvlOptHpGold">
          <strong>❤️ 최대 HP +180 &amp; +4G</strong>
          <span>트레이너 최대 HP가 영구 180 증가하고 즉시 4G를 얻습니다.</span>
        </button>
        <button class="choice-card-btn" id="lvlOptVitamin">
          <strong>🧪 희귀 도핑약 [${pickedVit.name}]</strong>
          <span>${pickedVit.label} · 가방에 추가되어 원하는 기물에 드래그 적용합니다.</span>
        </button>
      </div>
    </div>
  `;
  upgradeModalEl.classList.remove("hidden");

  document.getElementById("lvlOptUpgrade").onclick = () => {
    openUpgradeChoiceModal(maxTier, "레벨업 강화", null);
  };
  document.getElementById("lvlOptHpGold").onclick = () => {
    runState.bonusMaxHp += 180;
    runState.gold += 4;
    battle.playerMaxHp = computePlayerMaxHp();
    battle.playerHp = battle.playerMaxHp;
    upgradeModalEl.classList.add("hidden");
    pushLog(`레벨업 선택: 최대 HP +180 (총 ${battle.playerMaxHp}) & +4G`, "system", "log-sys");
    renderAll();
  };
  document.getElementById("lvlOptVitamin").onclick = () => {
    runState.lootVitamins.push(pickedVit);
    upgradeModalEl.classList.add("hidden");
    pushLog(`레벨업 선택: 희귀 도핑약 [${pickedVit.name}] 획득!`, "system", "log-sys");
    renderAll();
  };
}

function openUpgradeChoiceModal(maxTier, reasonLabel, onComplete) {
  const candidates = [];
  battle.playerBoard.forEach((u, idx) => { if (canUpgradeWithCap(u, maxTier)) candidates.push({ area: "player", arr: battle.playerBoard, idx, u }); });
  battle.pcBox.forEach((u, idx) => { if (canUpgradeWithCap(u, maxTier)) candidates.push({ area: "pc", arr: battle.pcBox, idx, u }); });

  if (!candidates.length) {
    runState.gold += 4;
    upgradeModalEl.classList.add("hidden");
    pushLog(`${reasonLabel}: ${TIER_LABEL[maxTier]} 이하 진화 가능 기물이 없어 +4G 전환`, "system", "log-sys");
    if (onComplete) onComplete();
    renderAll();
    return;
  }

  upgradeModalEl.innerHTML = `<div class="upgrade-card"><div class="panel-head"><h2>${reasonLabel} — ${TIER_LABEL[maxTier]} 이하 기물 1종 업그레이드</h2><button id="btnSkipUpgrade">건너뛰기 (+2G)</button></div><div class="muted">선택한 기물이 즉시 다음 단계로 진화합니다.</div><div class="upgrade-targets" id="upgradeTargetList"></div></div>`;
  upgradeModalEl.classList.remove("hidden");

  const list = document.getElementById("upgradeTargetList");
  candidates.forEach(({ area, u }) => {
    const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
    const nextTier = UPGRADE_TIERS[UPGRADE_TIERS.indexOf(u.tier) + 1];
    const urls = spriteUrlsForStage(base, nextTier, false);
    const btn = document.createElement("button");
    btn.className = "upgrade-target-btn";
    btn.innerHTML = `${dotImgHtml(urls.primary, urls.fallback, u.name)}<strong>${u.name}</strong><span class="muted">${area === "player" ? "보드" : "PC"} · ${TIER_LABEL[u.tier]} → ${TIER_LABEL[nextTier]}</span>`;
    btn.onclick = () => {
      evolveUnit(u);
      pushLog(`업그레이드 완료! → ${u.name} (${TIER_LABEL[u.tier]})`, "system", "log-sys");
      upgradeModalEl.classList.add("hidden");
      if (onComplete) onComplete();
      renderAll();
    };
    list.appendChild(btn);
  });

  document.getElementById("btnSkipUpgrade").onclick = () => {
    runState.gold += 2; upgradeModalEl.classList.add("hidden");
    if (onComplete) onComplete();
    renderAll();
  };
}

function renderDoors() {
  const wrap = document.getElementById("encounterBar");
  wrap.innerHTML = "";
  if (runState.mode === "sandbox") return;
  runState.doors.forEach((d, idx) => {
    const btn = document.createElement("button");
    const isActive = runState.doorPicked && idx === runState.activeDoorIdx;
    const isUsed = runState.doorPicked && idx !== runState.activeDoorIdx;
    btn.className = `door-card ${isActive ? "active" : ""} ${isUsed ? "used" : ""}`;
    btn.disabled = battle.running || runState.doorPicked;
    btn.innerHTML = `<strong>${d.title}</strong><span>${d.sub}</span>`;
    btn.onclick = () => enterDoor(idx);
    wrap.appendChild(btn);
  });
}

function buildSurfaceStatPills(u) {
  const pills = [];
  const totalDmg = u.dmg + u.rankBonusDmg;
  const totalShd = getUnitEffectiveShield(u);
  const totalHeal = u.heal + u.rankBonusHeal;
  const effBurn = getUnitEffectiveBurn(u);
  const effPoison = getUnitEffectivePoison(u);
  const effConf = getUnitEffectiveConfusion(u);
  if (totalDmg > 0) {
    const dTag = u.rankBonusDmg > 0 ? `<span class="delta-up">+${u.rankBonusDmg}</span>` : "";
    pills.push(`<span class="sp-pill dmg">⚔${totalDmg}${dTag}</span>`);
  }
  if (totalShd > 0) {
    const sTag = u.rankBonusShield > 0 ? `<span class="delta-up">+${u.rankBonusShield}</span>` : "";
    pills.push(`<span class="sp-pill shd">🛡${totalShd}${sTag}</span>`);
  }
  if (totalHeal > 0) {
    const hTag = u.rankBonusHeal > 0 ? `<span class="delta-up">+${u.rankBonusHeal}</span>` : "";
    pills.push(`<span class="sp-pill heal">💚${totalHeal}${hTag}</span>`);
  }
  if (effBurn > 0) pills.push(`<span class="sp-pill dot">🔥${effBurn}</span>`);
  if (effPoison > 0) pills.push(`<span class="sp-pill dot">☠${effPoison}</span>`);
  if (effConf > 0) pills.push(`<span class="sp-pill conf">💫${effConf}</span>`);
  if (u.aoeConfusion > 0) pills.push(`<span class="sp-pill conf">💫광${u.aoeConfusion}</span>`);
  if (u.tera !== "none") {
    const tName = { fire: "불꽃", poison: "독", steel: "강철", fighting: "격투", ghost: "고스트", electric: "전기⚡" }[u.tera] || u.tera;
    pills.push(`<span class="sp-pill tera">✦${tName}</span>`);
  }
  if (u.confusionStacks > 0) pills.push(`<span class="sp-pill conf">혼란${u.confusionStacks}</span>`);
  if (u.freezeTimer > 0) pills.push(`<span class="sp-pill shd">❄${u.freezeTimer.toFixed(1)}s</span>`);
  if (u.paralyzeTimer > 0) pills.push(`<span class="sp-pill dot">⚠감속</span>`);
  if (u.hasteTimer > 0) pills.push(`<span class="sp-pill tag">⚡가속</span>`);
  if (u.immuneDestroy) pills.push(`<span class="sp-pill shd">🛡파괴면역</span>`);
  if (u.destroyCharge > 0) pills.push(`<span class="sp-pill tag">파괴+${u.destroyCharge}s</span>`);
  if (u.selfDestructAfter > 0) {
    pills.push(`<span class="sp-pill tag">파괴 ${u.castsThisBattle}/${u.selfDestructAfter}</span>`);
  } else if (u.gimmickTag) {
    pills.push(`<span class="sp-pill tag">${u.gimmickTag}</span>`);
  } else if (u.scaleMode === "cooldown") {
    pills.push(`<span class="sp-pill tag">쿨단축</span>`);
  }
  if (u.ammo !== null) {
    pills.push(`<span class="sp-pill tag">탄${u.ammo}</span>`);
  }
  return pills.join("");
}

function renderUnitCard(u, area, idx, targetArray) {
  const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
  const urls = spriteUrlsForStage(base, u.tier, u.tera !== "none");
  const pct = Math.min(100, (u.progress / u.cd) * 100);
  const remSec = Math.max(0, u.cd - u.progress);
  const card = document.createElement("div");
  card.className = [
    "unit-card", `span-${u.size}`, `tier-${u.tier}`,
    battle.selected?.area === area && battle.selected?.idx === idx ? "selected" : "",
    u.destroyed ? "destroyed-unit" : "",
    u.freezeTimer > 0 ? "status-freeze" : "", u.paralyzeTimer > 0 ? "status-paralyze" : "",
    u.confusionStacks > 0 ? "status-confused" : "",
    u.hasteTimer > 0 ? "status-haste" : "", (u.lungeUntil > battle.time) ? "lunge" : "", (u.critFlashUntil > battle.time) ? "crit-flash" : ""
  ].filter(Boolean).join(" ");
  card.draggable = area === "player" || area === "pc";
  card.setAttribute("data-tt-kind", "unit");
  card.setAttribute("data-tt-uid", u.uid);
  const activeToast = (u.lastDelta && battle.time <= u.lastDelta.until)
    ? `<div class="unit-delta-toast" style="color:${u.lastDelta.color};border-color:${u.lastDelta.color}">${u.lastDelta.text}</div>`
    : "";
  card.innerHTML = `
    ${activeToast}
    <div class="card-top-bar">
      <div class="card-name-group">
        <span class="tier-dot ${u.tier}"></span>
        <span class="unit-name">${u.name}</span>
      </div>
      ${typeBadgeHtml(u.type, false)}
    </div>
    <div class="sprite-wrap">${dotImgHtml(urls.primary, urls.fallback, u.name)}</div>
    <div class="card-surface-stats">${buildSurfaceStatPills(u)}</div>
    <div class="cd-track">
      <div class="cd-fill" style="width:${pct}%"></div>
      <span class="cd-label">${remSec.toFixed(1)}s</span>
    </div>
  `;
  card.addEventListener("mouseenter", e => {
    hoveredSlot = { area, idx };
    updateAdjacentHighlights();
    showTooltip(unitTooltipHtml(u), e, { kind: "unit", uid: u.uid });
  });
  card.addEventListener("mousemove", positionTooltip);
  card.addEventListener("mouseleave", () => {
    hoveredSlot = null;
    updateAdjacentHighlights();
    hideTooltip();
  });
  card.addEventListener("click", () => { battle.selected = { area, idx }; renderInspector(); renderAll(); });

  if (area === "player" || area === "pc") {
    card.addEventListener("dragstart", () => { dragInfo = { area, idx }; hideTooltip(); });
    card.addEventListener("dragover", e => {
      e.preventDefault();
      if (dragVitaminIdx !== null) {
        card.classList.add("vitamin-target");
        return;
      }
      if (!dragInfo) return;
      const srcArr = dragInfo.area === "player" ? battle.playerBoard : battle.pcBox;
      const dragged = srcArr[dragInfo.idx];
      if (canMergeUnits(dragged, u)) card.classList.add("merge-ready");
      else card.classList.add("drag-over");
    });
    card.addEventListener("dragleave", () => card.classList.remove("drag-over", "merge-ready", "vitamin-target"));
    card.addEventListener("drop", e => {
      e.preventDefault();
      card.classList.remove("drag-over", "merge-ready", "vitamin-target");
      if (dragVitaminIdx !== null) {
        const vIdx = dragVitaminIdx;
        dragVitaminIdx = null;
        applyVitaminToUnit(vIdx, u);
        return;
      }
      if (!dragInfo || !guardAction("드래그 배치")) return;
      const srcArr = dragInfo.area === "player" ? battle.playerBoard : battle.pcBox;
      const dragged = srcArr[dragInfo.idx];
      if (!dragged || (dragInfo.area === area && dragInfo.idx === idx)) return;
      if (canMergeUnits(dragged, u) && evolveUnit(u)) {
        srcArr.splice(dragInfo.idx, 1); dragInfo = null;
        pushLog(`합성 진화 성공! → ${u.name} (${TIER_LABEL[u.tier]})`, "system", "log-sys");
        renderAll(); return;
      }
      const maxCap = (runState.mode === "sandbox" || area !== "player") ? MAX_SLOTS : unlockedSlotsForDay(runState.day);
      if (dragInfo.area !== area && boardUsed(targetArray) + dragged.size > maxCap) { pushLog("칸이 부족합니다.", "system", "log-sys"); return; }
      const [moved] = srcArr.splice(dragInfo.idx, 1); targetArray.splice(idx, 0, moved); dragInfo = null; renderAll();
    });
  }
  return card;
}

function renderBoardContainer(elId, board, area, unlockedCap) {
  const el = document.getElementById(elId);
  el.className = area === "pc" ? "board-grid board-slots-10 pc-box-grid" : "board-grid board-slots-10";
  const activeWeather = battle.weather;
  if ((area === "player" || area === "enemy") && activeWeather !== "none") el.classList.add(`weather-${activeWeather}`);
  el.innerHTML = "";
  const used = boardUsed(board);
  board.forEach((u, idx) => el.appendChild(renderUnitCard(u, area, idx, board)));
  for (let s = used + 1; s <= unlockedCap; s++) {
    const cell = document.createElement("div"); cell.className = "slot-cell free";
    cell.innerHTML = `<span class="slot-num">#${s}</span><span>빈칸</span>`;
    cell.addEventListener("dragover", e => { e.preventDefault(); cell.classList.add("drop-target"); });
    cell.addEventListener("dragleave", () => cell.classList.remove("drop-target"));
    cell.addEventListener("drop", e => {
      e.preventDefault(); cell.classList.remove("drop-target");
      if (!dragInfo || (area !== "player" && area !== "pc") || !guardAction("빈칸 배치")) return;
      const srcArr = dragInfo.area === "player" ? battle.playerBoard : battle.pcBox;
      const dragged = srcArr[dragInfo.idx];
      if (!dragged) return;
      if (dragInfo.area !== area && boardUsed(board) + dragged.size > unlockedCap) return;
      const [moved] = srcArr.splice(dragInfo.idx, 1); board.push(moved); dragInfo = null; renderAll();
    });
    el.appendChild(cell);
  }
  for (let s = unlockedCap + 1; s <= MAX_SLOTS; s++) {
    const cell = document.createElement("div"); cell.className = "slot-cell locked";
    cell.innerHTML = `<span class="slot-num">#${s}</span><span>잠금</span>`;
    el.appendChild(cell);
  }
  updateAdjacentHighlights();
}

function getSelectedUnit() {
  if (!battle.selected) return null;
  const arr = battle.selected.area === "player" ? battle.playerBoard : battle.selected.area === "pc" ? battle.pcBox : battle.enemyBoard;
  return { arr, idx: battle.selected.idx, u: arr[battle.selected.idx], area: battle.selected.area };
}

function renderInspector() {
  const box = document.getElementById("inspectorBox");
  const sel = getSelectedUnit();
  if (!sel || !sel.u) { box.textContent = "기물에 마우스를 올리면 공식 일러스트와 상세 능력치가 표시되고, 클릭하면 이동·판매할 수 있습니다."; return; }
  const { arr, idx, u, area } = sel;
  const editable = area === "player" || area === "pc";
  const isSandbox = runState.mode === "sandbox";
  const canSandboxTier = isSandbox && (area === "enemy" || editable);
  const baseCard = CARDS.find(c => c.id === u.cardId) || CARDS[0];
  const validTiers = getValidTiersForCard(baseCard);
  const isUniqueLegendary = baseCard.startTier === "legendary";
  const tIdx = validTiers.indexOf(u.tier);
  const prevTier = (!isUniqueLegendary && tIdx > 0) ? validTiers[tIdx - 1] : null;
  const nextTier = (!isUniqueLegendary && tIdx >= 0 && tIdx < validTiers.length - 1) ? validTiers[tIdx + 1] : null;
  const sellPrice = Math.max(1, Math.floor(tierCost(u.tier) / 2));

  const sandboxTierActions = canSandboxTier
    ? (isUniqueLegendary
        ? `<span class="legendary-lock-pill">✦ 고유 전설 등급 (승급·강등·제작 불가)</span>`
        : `<button id="actTierDown" ${!prevTier ? "disabled" : ""}>티어 ▼ (${prevTier ? TIER_LABEL[prevTier] : "최저"})</button>
           <button id="actTierUp" ${!nextTier ? "disabled" : ""}>티어 ▲ (${nextTier ? TIER_LABEL[nextTier] : "최고"})</button>`)
    : "";

  const playerActions = editable
    ? `<button id="actSwapArea">${area === "player" ? "PC박스로 이동" : "보드로 출전"}</button>
       <button id="actTeraShard" ${runState.teraShards <= 0 && !isSandbox ? "disabled" : ""}>희귀 테라스탈 (${runState.teraShards})</button>
       <button id="actSell">판매 (+${sellPrice}G)</button>`
    : "";

  const actionRow = (sandboxTierActions || playerActions)
    ? `<div class="inspector-actions">${sandboxTierActions}${playerActions}</div>`
    : "";

  const activeStats = buildUnitActiveStatList(u);
  const statsRowHtml = activeStats.length
    ? `<div class="inspector-stats-row">${activeStats.map(s => `<span class="ist-pill ${s.cls}">${s.label}</span>`).join("")}</div>`
    : `<div class="muted" style="margin:4px 0;">보조·유틸리티 전용 기물</div>`;
  box.innerHTML = `
    <strong>${u.name}</strong> (${area === "enemy" ? "상대 · " : ""}${u.gen || 1}세대 · ${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]} · 쿨 ${u.tera === "electric" ? `${u.cd}s→${getUnitEffectiveCd(u)}s` : `${u.cd}s`} · ${u.scaleMode === "cooldown" ? "쿨타임 단축형" : "출력 강화형"})
    ${statsRowHtml}
    ${formatUnitDynamicCondition(u) ? `<span class="log-cond">${formatUnitDynamicCondition(u)}</span>` : ""}
    ${renderKeywordChipsHtml(u, true)}
    ${actionRow}
  `;

  box.querySelectorAll("[data-gloss-key]").forEach(btn => {
    btn.onclick = () => openGlossary(btn.getAttribute("data-gloss-key"));
  });

  if (canSandboxTier) {
    const downBtn = document.getElementById("actTierDown");
    const upBtn = document.getElementById("actTierUp");
    if (downBtn && prevTier) {
      downBtn.onclick = () => {
        setUnitTier(u, prevTier);
        pushLog(`[테스트] ${area === "enemy" ? "상대" : "아군"} ${u.name} → ${TIER_LABEL[u.tier]}`, "system", "log-sys");
        renderAll();
      };
    }
    if (upBtn && nextTier) {
      upBtn.onclick = () => {
        setUnitTier(u, nextTier);
        pushLog(`[테스트] ${area === "enemy" ? "상대" : "아군"} ${u.name} → ${TIER_LABEL[u.tier]}`, "system", "log-sys");
        renderAll();
      };
    }
  }
  if (editable) {
    document.getElementById("actSwapArea").onclick = () => {
      const dst = area === "player" ? battle.pcBox : battle.playerBoard;
      const cap = (isSandbox || area === "player") ? MAX_SLOTS : unlockedSlotsForDay(runState.day);
      if (boardUsed(dst) + u.size > cap) { pushLog("이동할 공간이 부족합니다.", "system", "log-sys"); return; }
      arr.splice(idx, 1); dst.push(u); battle.selected = null; renderAll();
    };
    document.getElementById("actTeraShard").onclick = () => {
      if (runState.teraShards <= 0 && !isSandbox) return;
      const pool = TERA_TYPES.filter(t => t.id !== "none");
      const picked = pool[Math.floor(battleRng() * pool.length)];
      u.tera = picked.id;
      if (!isSandbox) runState.teraShards -= 1;
      pushLog(`테라스탈 부여! ${u.name} → ${picked.label}`, "system", "log-sys");
      renderAll();
    };
    document.getElementById("actSell").onclick = () => {
      arr.splice(idx, 1); runState.gold += sellPrice; battle.selected = null;
      pushLog(`${u.name} 판매 (+${sellPrice}G)`, "system", "log-sys"); renderAll();
    };
  }
}

function renderPassivesAndLoot() {
  const passiveBadge = p => `<span class="passive-badge-item">${dotImgHtml(p.img, p.fallback, p.name)}<span>${p.name}</span></span>`;
  const pList = battle.playerPassives.map(id => PASSIVES.find(p => p.id === id)).filter(Boolean);
  const eList = battle.enemyPassives.map(id => PASSIVES.find(p => p.id === id)).filter(Boolean);
  document.getElementById("playerPassives").innerHTML = pList.length ? `<span class="passive-badges">${pList.map(passiveBadge).join("")}</span>` : "없음";
  document.getElementById("enemyPassives").innerHTML = eList.length ? `<span class="passive-badges">${eList.map(passiveBadge).join("")}</span>` : "없음";

  const pool = document.getElementById("passivePool"); pool.innerHTML = "";
  pList.forEach(p => {
    const btn = document.createElement("button"); btn.className = "passive-chip"; btn.setAttribute("data-tt-kind", "passive");
    btn.innerHTML = `<span class="chip-top">${dotImgHtml(p.img, p.fallback, p.name)}<span>${p.name}</span></span><span class="chip-desc">${p.desc}</span><span class="chip-cost">판매 +2G</span>`;
    const pTt = `<div class="tt-head">${dotImgHtml(p.img, p.fallback, p.name)}<div><div class="tt-title">${p.name}</div><div class="tt-sub">장착 중 · 판매 +2G</div></div></div><div class="tt-row">${p.desc}</div>`;
    btn.onmouseenter = e => showTooltip(pTt, e);
    btn.onmousemove = positionTooltip;
    btn.onmouseleave = hideTooltip;
    btn.onclick = () => { hideTooltip(); battle.playerPassives = battle.playerPassives.filter(x => x !== p.id); runState.gold += 2; renderAll(); };
    pool.appendChild(btn);
  });

  const bag = document.getElementById("lootBag"); bag.innerHTML = "";
  runState.lootVitamins.forEach((v, idx) => {
    const btn = document.createElement("button"); btn.className = "loot-chip";
    btn.draggable = true;
    const img = `https://img.pokemondb.net/sprites/items/${v.itemSlug}.png`;
    const fb = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${v.itemSlug}.png`;
    btn.innerHTML = `${dotImgHtml(img, fb, v.name)}<span>${v.name} (${v.label})</span>`;
    btn.addEventListener("dragstart", () => { dragVitaminIdx = idx; });
    btn.addEventListener("dragend", () => { dragVitaminIdx = null; });
    btn.onclick = () => {
      const sel = getSelectedUnit();
      if (!sel || !sel.u || (sel.area !== "player" && sel.area !== "pc")) { pushLog("도핑약을 기물 위로 드래그하거나 먼저 내 기물을 클릭하세요.", "system", "log-sys"); return; }
      applyVitaminToUnit(idx, sel.u);
    };
    bag.appendChild(btn);
  });
}

function renderShop() {
  const door = runState.doors[runState.activeDoorIdx];
  const panel = document.getElementById("shopPanel");
  const isBattleDoor = door && door.kind === "battle";
  const isEventDoor = door && door.kind === "event";
  const isSkillDoor = door && door.kind === "skills";
  const showPanel = runState.mode === "journey" && runState.doorPicked && !isBattleDoor;

  panel.classList.toggle("hidden", !showPanel);
  document.getElementById("btnReroll").classList.toggle("hidden", isEventDoor);
  document.getElementById("btnClaimEvent").classList.toggle("hidden", !isEventDoor || runState.eventClaimed);
  document.getElementById("shopTitle").textContent = door ? door.title : "조우";
  document.getElementById("encounterDesc").innerHTML = isEventDoor
    ? "강화 선택지 열기를 누르면 범용 업그레이드 선택지가 열립니다."
    : isSkillDoor
      ? '<div class="skill-shop-banner">트레이너 기술·구슬 전용 상인입니다. 보드 칸을 차지하지 않으며 최대 4개까지 장착됩니다.</div>'
      : "카드를 클릭해 영입합니다. (1·2·3칸 크기 비율이 진열대에 반영되며, 동일 기물·동일 티어는 자동 합성됩니다.)";

  const grid = document.getElementById("poolGrid"); grid.innerHTML = "";
  if (!showPanel || isEventDoor) return;

  runState.shopOffers.forEach((off, idx) => {
    const btn = document.createElement("button");
    if (off.kind === "unit") {
      const base = CARDS.find(c => c.id === off.cardId);
      const stg = resolveStage(base, off.tier);
      const urls = spriteUrlsForStage(base, off.tier, false);
      const sCls = base.size === 1 ? "s1" : base.size === 3 ? "s3" : "s2";
      btn.className = `pool-card size-${base.size} tier-${off.tier}`; btn.setAttribute("data-tt-kind", "offer");
      btn.innerHTML = `
        ${dotImgHtml(urls.primary, urls.fallback, stg.name, "offer-sprite")}
        <strong>${stg.name}</strong>
        <div style="display:flex;gap:4px;align-items:center;justify-content:center;">
          ${typeBadgeHtml(base.type, true)}
          <span class="size-pill ${sCls}">${base.size}칸</span>
        </div>
        <span class="muted num-font">${TIER_LABEL[off.tier]} · ${off.cost}G</span>
      `;
      const tempU = makeUnit(off.cardId, "player", off.tier); delete battle.stats[tempU.uid];
      btn.onmouseenter = e => showTooltip(unitTooltipHtml(tempU), e);
      btn.onmousemove = positionTooltip; btn.onmouseleave = hideTooltip;
      btn.onclick = () => {
        if (!guardAction("구매")) return;
        if (runState.gold < off.cost) { pushLog("골드가 부족합니다.", "system", "log-sys"); return; }
        const existing = battle.playerBoard.find(x => x.origin !== "generated" && x.cardId === off.cardId && x.tier === off.tier) || battle.pcBox.find(x => x.origin !== "generated" && x.cardId === off.cardId && x.tier === off.tier);
        runState.gold -= off.cost; runState.shopOffers.splice(idx, 1); gainExp(1);
        if (existing && evolveUnit(existing)) {
          pushLog(`상점 자동 합성! → ${existing.name} (${TIER_LABEL[existing.tier]})`, "system", "log-sys");
        } else {
          const u = makeUnit(off.cardId, "player", off.tier);
          const cap = unlockedSlotsForDay(runState.day);
          if (boardUsed(battle.playerBoard) + u.size <= cap) battle.playerBoard.push(u);
          else if (boardUsed(battle.pcBox) + u.size <= MAX_SLOTS) battle.pcBox.push(u);
          else { delete battle.stats[u.uid]; runState.gold += off.cost; pushLog("보드와 PC 박스가 가득 찼습니다.", "system", "log-sys"); return; }
          pushLog(`${u.name} 영입 (-${off.cost}G, EXP +1)`, "system", "log-sys");
        }
        renderAll();
      };
    } else if (off.kind === "passive") {
      const p = off.passive; btn.className = "pool-card size-2"; btn.setAttribute("data-tt-kind", "passive");
      btn.innerHTML = `${dotImgHtml(p.img, p.fallback, p.name, "offer-sprite")}<strong>${p.name}</strong><span class="chip-desc">${p.desc}</span><span class="muted num-font">트레이너 기술 · ${off.cost}G</span>`;
      const pTt = `<div class="tt-head">${dotImgHtml(p.img, p.fallback, p.name, "tt-art")}<div><div class="tt-title">${p.name}</div><div class="tt-sub">트레이너 기술 · ${off.cost}G</div></div></div><div class="tt-row">${p.desc}</div><div class="tt-sub">클릭하여 장착 (최대 4개)</div>`;
      btn.onmouseenter = e => showTooltip(pTt, e);
      btn.onmousemove = positionTooltip;
      btn.onmouseleave = hideTooltip;
      btn.onclick = () => {
        if (!guardAction("기술 구매") || runState.gold < off.cost || battle.playerPassives.length >= 4) return;
        runState.gold -= off.cost; battle.playerPassives.push(p.id);
        runState.shopOffers.splice(idx, 1);
        pushLog(`트레이너 기술 [${p.name}] 장착!`, "system", "log-sys");
        renderAll();
      };
    } else if (off.kind === "vitamin") {
      const v = off.vitamin; btn.className = "pool-card size-2";
      const img = `https://img.pokemondb.net/sprites/items/${v.itemSlug}.png`;
      const fb = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${v.itemSlug}.png`;
      btn.innerHTML = `${dotImgHtml(img, fb, v.name, "offer-sprite")}<strong>${v.name}</strong><span class="muted num-font">${v.label} · ${off.cost}G</span>`;
      btn.onclick = () => {
        if (!guardAction("도핑약 구매") || runState.gold < off.cost) return;
        runState.gold -= off.cost; runState.lootVitamins.push(v); runState.shopOffers.splice(idx, 1); renderAll();
      };
    }
    grid.appendChild(btn);
  });
}

function renderLog() {
  const activeCats = new Set([...document.querySelectorAll("#logFilters input[type=checkbox]:checked")].map(cb => cb.dataset.logcat));
  const box = document.getElementById("battleLog");
  box.innerHTML = battle.logs.filter(l => activeCats.has(l.cat)).map(l => `<div class="${l.cls}">[${l.time}s] ${l.msg}</div>`).join("");
}

function renderSingleSideMeter(elId, side, board, curShield) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!board.length) { el.innerHTML = ""; return; }
  const sideStats = board.map(u => ({ u, st: battle.stats[u.uid] || { dmg: 0, shield: 0, heal: 0, casts: 0, crits: 0 } }));
  const totalDmg = sideStats.reduce((s, x) => s + x.st.dmg, 0);
  const totalShd = sideStats.reduce((s, x) => s + x.st.shield, 0);
  const totalHeal = sideStats.reduce((s, x) => s + x.st.heal, 0);
  const dps = battle.time > 0.1 ? (totalDmg / battle.time).toFixed(1) : "0.0";
  const burnSum = Math.round(side === "player" ? battle.playerBurn : battle.enemyBurn);
  const poisonSum = Math.round(side === "player" ? battle.playerPoison : battle.enemyPoison);
  const confSum = Math.round(board.reduce((s, u) => s + (u.confusionStacks || 0), 0));
  const maxUnitVal = Math.max(1, ...sideStats.map(x => x.st.dmg + x.st.shield + x.st.heal));

  const chipsHtml = sideStats.map(({ u, st }) => {
    const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
    const urls = spriteUrlsForStage(base, u.tier, u.tera !== "none");
    const contrib = st.dmg + st.shield + st.heal;
    const pct = Math.min(100, Math.round((contrib / maxUnitVal) * 100));
    const nums = [];
    if (st.dmg > 0 || unitCanDealDamage(u)) nums.push(`⚔${st.dmg}`);
    if (st.shield > 0 || unitCanGainShield(u)) nums.push(`🛡${st.shield}`);
    if (st.heal > 0 || unitCanHeal(u)) nums.push(`💚${st.heal}`);
    if (!nums.length) nums.push(`발동 ${st.casts}회`);
    return `
      <div class="m-unit-chip">
        <div class="m-unit-top">
          <span class="m-unit-name">${dotImgHtml(urls.primary, urls.fallback, u.name)}<span>${u.name}</span></span>
          <span class="m-unit-nums">${nums.join(" ")}</span>
        </div>
        <div class="m-unit-bar"><div style="width:${pct}%"></div></div>
      </div>
    `;
  }).join("");

  el.innerHTML = `
    <div class="meter-summary-row">
      <div class="meter-totals">
        <span class="m-stat dmg">⚔ 누적 피해 ${totalDmg}</span>
        <span class="m-stat dps">DPS ${dps}/s</span>
        <span class="m-stat shd">🛡 방어막 ${Math.round(curShield)} (누적 ${totalShd})</span>
        <span class="m-stat heal">💚 누적 회복 ${totalHeal}</span>
        ${burnSum > 0 ? `<span class="m-stat dmg">🔥 화상 ${burnSum}</span>` : ""}
        ${poisonSum > 0 ? `<span class="m-stat chaos">☠ 맹독 ${poisonSum}</span>` : ""}
        ${confSum > 0 ? `<span class="m-stat chaos">💫 보드 혼란 ${confSum}</span>` : ""}
      </div>
    </div>
    <div class="meter-units-row">${chipsHtml}</div>
  `;
}

function renderCombatStatusBadges() {
  const makeBadges = (shield, burn, poison) => {
    const parts = [];
    if (shield > 0) parts.push(`<span class="cbadge shield">🛡 ${Math.round(shield)}</span>`);
    if (burn > 0) parts.push(`<span class="cbadge burn">🔥 ${Math.round(burn)}</span>`);
    if (poison > 0) parts.push(`<span class="cbadge poison">☠ ${Math.round(poison)}</span>`);
    return parts.join("");
  };
  document.getElementById("playerStatusBadges").innerHTML = makeBadges(battle.playerShield, battle.playerBurn, battle.playerPoison);
  document.getElementById("enemyStatusBadges").innerHTML = makeBadges(battle.enemyShield, battle.enemyBurn, battle.enemyPoison);
  renderSingleSideMeter("enemyCombatMeter", "enemy", battle.enemyBoard, battle.enemyShield);
  renderSingleSideMeter("playerCombatMeter", "player", battle.playerBoard, battle.playerShield);
}

function syncScreens() {
  const starter = document.getElementById("starterScreen"), game = document.getElementById("gameScreen");
  const isSandbox = runState.mode === "sandbox";
  const hasEnemy = runState.started && (isSandbox || runState.doorPicked) && battle.enemyBoard.length > 0;
  starter.classList.toggle("hidden", runState.started); game.classList.toggle("hidden", !runState.started);
  document.getElementById("sandboxBar").classList.toggle("hidden", !isSandbox);
  document.getElementById("btnSaveRun").classList.toggle("hidden", isSandbox);
  document.getElementById("btnStart").classList.toggle("hidden", !hasEnemy || battle.running);
  document.getElementById("btnPause").classList.toggle("hidden", !battle.running);
  document.getElementById("btnRecap").classList.toggle("hidden", !runState.started || Object.keys(battle.stats).length === 0);
  document.getElementById("enemySection").classList.toggle("hidden", !hasEnemy);
}

function renderAll() {
  syncScreens();
  if (!runState.started) return;
  const cap = runState.mode === "sandbox" ? MAX_SLOTS : unlockedSlotsForDay(runState.day);
  renderDoors();
  renderBoardContainer("playerGrid", battle.playerBoard, "player", cap);
  if (battle.enemyBoard.length > 0) renderBoardContainer("enemyGrid", battle.enemyBoard, "enemy", MAX_SLOTS);
  renderBoardContainer("pcBoxGrid", battle.pcBox, "pc", MAX_SLOTS);
  renderPassivesAndLoot(); renderShop(); renderInspector(); renderCombatStatusBadges();

  document.getElementById("modeText").textContent = runState.mode === "sandbox" ? "테스트" : "여정";
  document.getElementById("trainerNameText").textContent = `${runState.trainerName} (${runState.favTypes.join("·")})`;
  document.getElementById("dayText").textContent = runState.day;
  document.getElementById("hourText").textContent = HOURS[runState.hourIndex];
  document.getElementById("levelText").textContent = runState.level;
  document.getElementById("expText").textContent = `${runState.exp}/3`;
  document.getElementById("winsText").textContent = runState.wins;
  document.getElementById("hpPrestigeText").textContent = runState.prestige;
  document.getElementById("goldText").textContent = runState.gold;
  document.getElementById("incomeText").textContent = `+${effectiveDailyIncome()}G/일`;
  document.getElementById("enemyTitle").textContent = runState.enemyLabel || "상대 보드";
  document.getElementById("unlockedSlotsText").textContent = cap;
  document.getElementById("pcBoxCount").textContent = `${boardUsed(battle.pcBox)} / 10칸`;

  const upBtn = document.getElementById("btnUpgradeChoice");
  upBtn.classList.toggle("hidden", !runState.pendingUpgradeCap || runState.mode === "sandbox");
  if (runState.pendingUpgradeCap) upBtn.textContent = `✨ 레벨업 보상 선택`;

  document.getElementById("playerHpText").textContent = `HP ${Math.round(battle.playerHp)} / ${battle.playerMaxHp}`;
  document.getElementById("playerHpBar").style.width = `${Math.max(0, (battle.playerHp / battle.playerMaxHp) * 100)}%`;
  document.getElementById("enemyHpText").textContent = `HP ${Math.round(battle.enemyHp)} / ${battle.enemyMaxHp}`;
  document.getElementById("enemyHpBar").style.width = `${Math.max(0, (battle.enemyHp / battle.enemyMaxHp) * 100)}%`;
  document.getElementById("timerText").textContent = `${battle.time.toFixed(1)}s`;
  const wLabel = { none: "없음", sun: "☀ 쾌청", rain: "🌧 비", sand: "🌪 모래바람", snow: "❄ 눈" }[battle.weather];
  document.getElementById("weatherText").textContent = battle.weatherLeft > 0 ? `${wLabel} (${battle.weatherLeft.toFixed(1)}s)` : wLabel;
  document.getElementById("statusBanner").textContent = battle.running ? (battle.paused ? "일시정지" : "전투 중") : (runState.mode === "sandbox" ? "테스트 대기" : (runState.doorPicked ? (battle.enemyBoard.length ? "전투 대기" : "조우 진행 중") : "문을 선택하세요"));
  const riftEl = document.getElementById("riftBadge");
  const showRiftBadge = battle.riftActive || battle.riftWarned;
  riftEl.classList.toggle("hidden", !showRiftBadge);
  riftEl.classList.toggle("warn", battle.riftWarned && !battle.riftActive);
  if (battle.riftActive) {
    const nextTickDmg = 8 + (battle.riftTickCount + 1) * 3;
    riftEl.textContent = `🌀 시공의 균열 (-${nextTickDmg}/0.25s)`;
  } else if (battle.riftWarned) {
    riftEl.textContent = `⚠ 균열 예고 (${Math.max(0, 30 - battle.time).toFixed(1)}s)`;
  }
  document.querySelector(".arena-card").classList.toggle("rift-active", battle.riftActive);
  syncHoveredTooltipLive();
}

function renderPokedex() {
  const genF = document.getElementById("dexGenFilter").value;
  const sizeF = document.getElementById("dexSizeFilter").value;
  const modeF = document.getElementById("dexModeFilter").value;
  const q = (document.getElementById("dexSearchInput").value || "").trim().toLowerCase();

  const filtered = CARDS.filter(c => {
    if (genF !== "all" && String(c.gen || 1) !== genF) return false;
    if (sizeF !== "all" && String(c.size) !== sizeF) return false;
    if (modeF !== "all" && (c.scaleMode || "output") !== modeF) return false;
    if (q) {
      const names = Object.values(c.stages).map(s => s.name).join(" ").toLowerCase();
      const blob = `${names} ${c.type} ${c.cond || ""} ${c.gimmickTag || ""}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });

  const grid = document.getElementById("pokedexGrid");
  grid.innerHTML = filtered.map(c => {
    const startStg = resolveStage(c, c.startTier);
    const urls = spriteUrlsForStage(c, c.startTier, false);
    const evoNames = Object.values(c.stages).map(s => s.name).join(" → ");
    const cdText = c.scaleMode === "cooldown" && c.cdByTier
      ? Object.entries(c.cdByTier).map(([t, v]) => `${TIER_LABEL[t][0]}:${v}s`).join("→")
      : `${c.cd}s 고정`;
    return `
      <div class="dex-card">
        <div class="dex-card-top">
          ${dotImgHtml(urls.artwork || urls.primary, urls.primary, startStg.name, "dex-art")}
          <div>
            <strong>${startStg.name}</strong>
            <div class="muted">${c.gen || 1}세대 · ${c.size}칸 · ${TIER_LABEL[c.startTier]} 시작</div>
            <div style="margin-top:3px;">${typeBadgeHtml(c.type, true)}</div>
          </div>
        </div>
        <div class="dex-evo-line">진화: ${evoNames}</div>
        <div class="muted num-font">${c.scaleMode === "cooldown" ? "쿨단축" : "출력강화"} (${cdText})</div>
        <div class="dex-cond">${(() => { const tu = makeUnit(c.id, "player", c.startTier); delete battle.stats[tu.uid]; return formatUnitDynamicCondition(tu); })()}</div>
      </div>
    `;
  }).join("");
}

function openRecap() {
  const rows = Object.values(battle.stats).sort((a, b) => b.dmg - a.dmg);
  const maxDmg = Math.max(1, ...rows.map(r => r.dmg));
  document.getElementById("recapBody").innerHTML = rows.map(r => {
    const parts = [];
    if (r.dmg > 0) parts.push(`피해 ${r.dmg}`);
    if (r.shield > 0) parts.push(`방어막 ${r.shield}`);
    if (r.heal > 0) parts.push(`회복 ${r.heal}`);
    if (r.crits > 0) parts.push(`급소 ${r.crits}/${r.casts}`);
    if (!parts.length) parts.push(`발동 ${r.casts}회`);
    return `<div class="recap-row"><div><strong>${r.name}</strong> (${r.side === "player" ? "아군" : "상대"}) — ${parts.join(" · ")}</div><div class="recap-bar"><div style="width:${(r.dmg / maxDmg) * 100}%"></div></div></div>`;
  }).join("");
  document.getElementById("recapDialog").showModal();
}

function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  const wasRunning = battle.running;
  stepBattle(dt);
  if (typeof tickCanvasFx === "function") tickCanvasFx(dt, battle.weather);
  renderAll();
  if (battle.running) rafId = requestAnimationFrame(loop);
  else if (wasRunning) { openRecap(); finishRunOutcome(); renderAll(); }
}


let highlightedGlossaryKey = null;

function renderGlossary() {
  const catF = document.getElementById("glossaryCatFilter").value;
  const q = (document.getElementById("glossarySearchInput").value || "").trim().toLowerCase();
  const entries = (typeof GLOSSARY_ENTRIES !== "undefined" ? GLOSSARY_ENTRIES : []).filter(e => {
    if (catF !== "all" && e.cat !== catF) return false;
    if (q) {
      const blob = `${e.id} ${e.label} ${e.target} ${e.desc}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });
  const grid = document.getElementById("glossaryGrid");
  grid.innerHTML = entries.map(e => `
    <div class="glossary-card ${highlightedGlossaryKey === e.id ? "highlight" : ""}" data-gloss-card="${e.id}">
      <div class="glossary-head">
        <strong>${e.label}</strong>
        <span class="glossary-target">${e.target}</span>
      </div>
      <div class="glossary-desc">${e.desc}</div>
    </div>
  `).join("");
  if (highlightedGlossaryKey) {
    const targetCard = grid.querySelector(`[data-gloss-card="${highlightedGlossaryKey}"]`);
    if (targetCard) targetCard.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function openGlossary(focusKey = null) {
  highlightedGlossaryKey = focusKey;
  document.getElementById("glossaryCatFilter").value = "all";
  document.getElementById("glossarySearchInput").value = "";
  renderGlossary();
  document.getElementById("glossaryDialog").showModal();
}

document.getElementById("btnPokedex").onclick = () => { renderPokedex(); document.getElementById("pokedexDialog").showModal(); };
document.getElementById("btnGlossary").onclick = () => openGlossary(null);
document.getElementById("glossaryCatFilter").onchange = () => { highlightedGlossaryKey = null; renderGlossary(); };
document.getElementById("glossarySearchInput").oninput = () => { highlightedGlossaryKey = null; renderGlossary(); };
["dexGenFilter", "dexSizeFilter", "dexModeFilter"].forEach(id => { document.getElementById(id).onchange = renderPokedex; });
document.getElementById("dexSearchInput").oninput = renderPokedex;

document.getElementById("modeJourneyBtn").onclick = () => { runState.mode = "journey"; initStarterUI(); };
document.getElementById("modeSandboxBtn").onclick = () => { runState.mode = "sandbox"; initStarterUI(); };
document.getElementById("btnSaveRun").onclick = saveRunState;
document.getElementById("btnLoadRun").onclick = loadRunState;
document.getElementById("btnBeginRun").onclick = beginRun;
document.getElementById("btnChangeTrainer").onclick = () => { if (!battle.running) { runState.started = false; renderAll(); } };

const sbHpSel = document.getElementById("sandboxHpSelect");
if (sbHpSel) {
  sbHpSel.onchange = () => {
    if (runState.mode === "sandbox" && !battle.running) {
      const hp = computePlayerMaxHp();
      battle.playerMaxHp = hp; battle.enemyMaxHp = hp;
      battle.playerHp = hp; battle.enemyHp = hp;
      renderAll();
    }
  };
}

document.getElementById("btnStart").onclick = () => {
  if (battle.running || !battle.enemyBoard.length || !guardAction("전투 시작")) return;
  battle.time = 0; battle.riftWarned = false; battle.riftActive = false; battle.riftTickTimer = 0; battle.riftTickCount = 0; battle.riftTimeoutWin = false; battle.stats = {}; battle.lastEventAt = {};
  battle.playerMaxHp = computePlayerMaxHp();
  if (runState.mode === "sandbox") battle.enemyMaxHp = computeEnemyMaxHp("pvp");
  battle.playerHp = battle.playerMaxHp; battle.enemyHp = battle.enemyMaxHp;
  battle.playerShield = 0; battle.enemyShield = 0;
  battle.playerBurn = 0; battle.enemyBurn = 0;
  battle.playerPoison = 0; battle.enemyPoison = 0;
  battle.burnTickTimer = 0; battle.poisonTickTimer = 0; battle.leftoversTimer = { player: 0, enemy: 0 }; battle.pendingActions = [];
  battle.pendingActions = [];
  battle.reviveOrbUsed = { player: false, enemy: false };
  battle.focusSashUsed = { player: false, enemy: false };
  [...battle.playerBoard, ...battle.enemyBoard].forEach(u => {
    u.progress = 0; u.rankBonusDmg = 0; u.rankBonusShield = 0; u.rankBonusHeal = 0;
    u.castsThisBattle = 0; u.destroyed = false; u.ammo = u.maxAmmo;
    u.hasteTimer = 0; u.freezeTimer = 0; u.paralyzeTimer = 0; u.confusionStacks = 0;
    u.lungeUntil = 0; u.critFlashUntil = 0; u.lastDelta = null;
    battle.stats[u.uid] = { name: u.name, side: u.side, dmg: 0, heal: 0, shield: 0, casts: 0, crits: 0 };
  });
  battle.weather = "none"; battle.weatherLeft = 0;
  battle.pendingActions = [];
  battle.leftoversTimer = { player: 0, enemy: 0 };
  applyStartOfBattlePassives();
  battle.running = true; battle.paused = false; lastTs = 0; renderAll(); rafId = requestAnimationFrame(loop);
};
document.getElementById("btnPause").onclick = () => { battle.paused = !battle.paused; renderAll(); };
document.getElementById("btnReset").onclick = () => { cancelAnimationFrame(rafId); battle.running = false; battle.pendingActions = []; runState.started = false; renderAll(); };
document.getElementById("btnRecap").onclick = openRecap;
document.getElementById("btnClearLog").onclick = () => { battle.logs = []; renderLog(); };
document.querySelectorAll("#logFilters input[type=checkbox]").forEach(cb => { cb.onchange = renderLog; });
document.getElementById("btnReroll").onclick = () => {
  if (battle.running || runState.gold < 2 || !guardAction("리롤")) return;
  runState.gold -= 2;
  const door = runState.doors[runState.activeDoorIdx];
  if (door?.kind === "shop") runState.shopOffers = buildPokemonOffers(door.fn || (() => true), !!door.weight);
  else if (door?.kind === "skills") {
    const unowned = PASSIVES.filter(p => !battle.playerPassives.includes(p.id));
    const pool = unowned.length >= 4 ? unowned : PASSIVES;
    runState.shopOffers = pool.slice().sort(() => battleRng() - 0.5).slice(0, 4).map(p => ({ kind: "passive", passive: p, cost: p.cost }));
  }
  renderAll();
};
document.getElementById("btnClaimEvent").onclick = () => {
  if (runState.eventClaimed || !guardAction("이벤트 강화")) return;
  runState.eventClaimed = true;
  const capTier = runState.day <= 2 ? "bronze" : runState.day <= 6 ? "silver" : "gold";
  openUpgradeChoiceModal(capTier, "여정 이벤트 강화", () => advanceHour());
};
document.getElementById("btnSkipEncounter").onclick = () => {
  if (battle.running) return;
  const door = runState.doors[runState.activeDoorIdx];
  if (runState.doorPicked && door?.kind === "battle") { pushLog("전투 조우는 [▶ 전투 시작]으로 진행하세요.", "system", "log-sys"); return; }
  advanceHour();
};
document.getElementById("btnUpgradeChoice").onclick = () => {
  if (!runState.pendingUpgradeCap || !guardAction("레벨업 보상")) return;
  const cap = runState.pendingUpgradeCap;
  runState.pendingUpgradeCap = null;
  openLevelUpChoiceModal(cap);
};
document.getElementById("btnSandboxAddUnit").onclick = () => {
  if (runState.mode !== "sandbox") return;
  const cid = document.getElementById("sandboxCardSelect").value;
  const tier = document.getElementById("sandboxTierSelect").value;
  const u = makeUnit(cid, "player", tier);
  if (boardUsed(battle.playerBoard) + u.size > MAX_SLOTS) { pushLog("아군 보드 10칸이 가득 찼습니다.", "system", "log-sys"); return; }
  battle.playerBoard.push(u); renderAll();
};
document.getElementById("btnSandboxAddEnemy").onclick = () => {
  if (runState.mode !== "sandbox") return;
  const cid = document.getElementById("sandboxCardSelect").value;
  const tier = document.getElementById("sandboxTierSelect").value;
  const u = makeUnit(cid, "enemy", tier);
  if (boardUsed(battle.enemyBoard) + u.size > MAX_SLOTS) { pushLog("상대 보드 10칸이 가득 찼습니다.", "system", "log-sys"); return; }
  battle.enemyBoard.push(u); renderAll();
};
document.getElementById("btnSandboxClearEnemy").onclick = () => {
  if (runState.mode !== "sandbox") return;
  battle.enemyBoard = []; renderAll();
};

initStarterUI();
renderAll();
})();
