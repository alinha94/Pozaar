let dragInfo = null;
let rafId = null;
let lastTs = 0;

const runState = {
  started: false,
  trainerName: "관동 스타터",
  favTypes: ["불꽃", "물", "풀", "전기"],
  day: 1,
  hourIndex: 0, // 0..4 조우/정비, 5 = 6시 트레이너 PvP
  level: 1,
  exp: 0,
  candies: 0,
  wins: 0,
  prestige: 20,
  gold: 12,
  doors: [],
  activeDoorIdx: 0,
  shopOffers: [],
  lootVitamins: []
};

const HOURS = ["1시 조우", "2시 조우", "3시 야생 PvE", "4시 조우", "5시 정비", "6시 트레이너 PvP"];

function unlockedSlotsForDay(day) {
  return Math.min(10, 5 + day); // Day 1: 6칸 -> Day 5+: 10칸
}

const tooltipEl = (() => {
  const el = document.createElement("div");
  el.id = "hoverTooltip";
  el.className = "hover-tooltip hidden";
  document.body.appendChild(el);
  return el;
})();

function positionTooltip(e) {
  if (tooltipEl.classList.contains("hidden")) return;
  const pad = 14;
  const rect = tooltipEl.getBoundingClientRect();
  let x = e.clientX + pad;
  let y = e.clientY + pad;
  if (x + rect.width > window.innerWidth - 8) x = Math.max(8, e.clientX - rect.width - pad);
  if (y + rect.height > window.innerHeight - 8) y = Math.max(8, e.clientY - rect.height - pad);
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}

function showTooltip(html, e) {
  tooltipEl.innerHTML = html;
  tooltipEl.classList.remove("hidden");
  positionTooltip(e);
}

function hideTooltip() {
  tooltipEl.classList.add("hidden");
}

function dotImgHtml(src, fallback, alt) {
  const fb = fallback ? `this.onerror=null;this.src='${fallback}';` : "this.style.display='none';";
  return `<img src="${src}" alt="${alt}" onerror="${fb}" />`;
}

function unitTooltipHtml(u) {
  const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
  const urls = spriteUrlsForStage(base, u.tier, u.tier === "diamond" || u.tera !== "none");
  const totalDmg = u.dmg + u.rankBonusDmg;
  const totalShield = u.shield + u.rankBonusShield;
  const totalHeal = u.heal + u.rankBonusHeal;
  const teraLabel = TERA_TYPES.find(t => t.id === u.tera)?.label || "없음";
  const extraParts = [];
  if (u.burn) extraParts.push(`화상 ${u.burn}`);
  if (u.poison) extraParts.push(`맹독 ${u.poison}`);
  if (u.freeze) extraParts.push(`빙결 ${u.freeze}s`);
  if (u.adjHaste) extraParts.push(`인접가속 ${u.adjHaste}s`);
  if (u.multicast) extraParts.push(`연속 +${u.multicast}`);
  if (u.immuneCC) extraParts.push("방해면역");
  if (u.cleanse) extraParts.push("정화");
  return `
    <div class="tt-head">
      ${dotImgHtml(urls.primary, urls.fallback, u.name)}
      <div>
        <div class="tt-title">${u.name}</div>
        <div class="tt-sub">${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]} · 쿨 ${u.cd}s</div>
      </div>
    </div>
    <div class="tt-row">피해 ${totalDmg} · 방어막 ${totalShield} · 회복 ${totalHeal} · 급소 ${Math.round(u.crit * 100)}%</div>
    ${extraParts.length ? `<div class="tt-row">${extraParts.join(" · ")}</div>` : ""}
    <div class="tt-row">테라스탈: ${teraLabel}${u.ammo !== null ? ` · 탄약 ${u.ammo}` : ""}</div>
    ${u.cond ? `<div class="tt-cond">[조건부] ${u.cond}</div>` : ""}
  `;
}

// --- 트레이너 선택 화면 ---
function initStarterUI() {
  const presetWrap = document.getElementById("trainerPresets");
  presetWrap.innerHTML = "";
  TRAINER_PRESETS.forEach(p => {
    const b = document.createElement("button");
    b.textContent = `${p.name} (${p.types.join("·")})`;
    b.onclick = () => {
      runState.trainerName = p.name;
      runState.favTypes = [...p.types];
      syncStarterCheckboxes();
    };
    presetWrap.appendChild(b);
  });

  const grid = document.getElementById("starterTypeChecks");
  grid.innerHTML = "";
  ALL_TYPES.forEach(t => {
    const lbl = document.createElement("label");
    lbl.className = "type-chip";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = t;
    cb.checked = runState.favTypes.includes(t);
    cb.onchange = () => {
      const checked = [...grid.querySelectorAll("input:checked")].map(x => x.value);
      if (checked.length > 4) { cb.checked = false; return; }
      runState.favTypes = checked;
      runState.trainerName = "커스텀 트레이너";
      updateStarterHint();
    };
    lbl.appendChild(cb);
    lbl.appendChild(document.createTextNode(t));
    grid.appendChild(lbl);
  });
  updateStarterHint();
}

function syncStarterCheckboxes() {
  document.querySelectorAll("#starterTypeChecks input").forEach(cb => {
    cb.checked = runState.favTypes.includes(cb.value);
  });
  updateStarterHint();
}

function updateStarterHint() {
  const n = runState.favTypes.length;
  document.getElementById("starterSelectionHint").textContent =
    n >= 3 && n <= 4 ? `선택됨 (${n}종): ${runState.favTypes.join(", ")}` : `현재 ${n}종 선택 — 3~4종을 선택해 주세요.`;
}

function beginRun() {
  if (runState.favTypes.length < 3 || runState.favTypes.length > 4) {
    pushLog("주력 타입을 3~4종 선택해 주세요.", "system", "log-sys");
    return;
  }
  runState.started = true;
  runState.day = 1;
  runState.hourIndex = 0;
  runState.level = 1;
  runState.exp = 0;
  runState.candies = 0;
  runState.wins = 0;
  runState.prestige = 20;
  runState.gold = 12;
  runState.lootVitamins = [];

  battle.playerBoard = [];
  battle.pcBox = [];
  battle.playerPassives = [];
  battle.playerWeather = "none";
  battle.playerWeatherLeft = 0;

  // 주력 타입 기반 스타터 2마리 지급
  const starters = CARDS.filter(c => c.startTier === "bronze" && !c.itemSlug && runState.favTypes.includes(c.type));
  const pickPool = starters.length ? starters : CARDS.filter(c => c.startTier === "bronze" && !c.itemSlug);
  battle.playerBoard.push(makeUnit(pickPool[0].id, "player", "bronze"));
  if (pickPool[1]) battle.playerBoard.push(makeUnit(pickPool[1].id, "player", "bronze"));

  document.getElementById("starterOverlay").classList.add("hidden");
  generateDoorsForHour();
  renderAll();
}

// --- Day별 티어 확률 & 가중치 상점 ---
function rollShopTier(day) {
  const r = Math.random();
  if (day <= 2) return r < 0.8 ? "bronze" : "silver";
  if (day <= 4) return r < 0.45 ? "bronze" : r < 0.85 ? "silver" : "gold";
  if (day <= 7) return r < 0.2 ? "bronze" : r < 0.55 ? "silver" : r < 0.9 ? "gold" : "diamond";
  return r < 0.35 ? "silver" : r < 0.75 ? "gold" : "diamond";
}

function buildPokemonOffers(filterFn, useTrainerWeight) {
  const offers = [];
  const shoppable = CARDS.filter(c => c.startTier !== "legendary" && filterFn(c));
  const pool = shoppable.length ? shoppable : CARDS.filter(c => c.startTier !== "legendary");

  for (let i = 0; i < 4; i++) {
    let candidates = pool;
    if (useTrainerWeight) {
      const wantFav = Math.random() < 0.8;
      const sub = pool.filter(c => wantFav ? runState.favTypes.includes(c.type) : !runState.favTypes.includes(c.type));
      if (sub.length) candidates = sub;
    }
    const card = candidates[Math.floor(Math.random() * candidates.length)];
    let tier = rollShopTier(runState.day);
    if (TIERS.indexOf(tier) < TIERS.indexOf(card.startTier)) tier = card.startTier;
    if (tier === "legendary") tier = "diamond";
    offers.push({ kind: "unit", cardId: card.id, tier, cost: tierCost(tier) });
  }
  return offers;
}

function generateDoorsForHour() {
  battle.stats = {};
  battle.lastEventAt = {};
  battle.time = 0;
  battle.riftActive = false;
  battle.playerHp = battle.playerMaxHp;
  battle.enemyHp = battle.enemyMaxHp;
  battle.leftoversTimer = 0;

  const h = runState.hourIndex;
  if (h === 2) {
    // 3시 야생 PvE 보스/트레이너 조우
    runState.doors = [
      { id: "pve_easy", title: "야생 포켓몬 무리 (하)", sub: "승리 시 +5G · 도핑약 루트" },
      { id: "pve_mid", title: "엘리트 트레이너 (중)", sub: "승리 시 +7G · 테라스탈 조각" },
      { id: "pve_boss", title: "전설의 그림자 (상)", sub: "승리 시 +9G · 레전더리 기물 드랍" }
    ];
    selectDoor(0);
    return;
  }
  if (h === 5) {
    // 6시 일일 트레이너 PvP 결전
    runState.doors = [
      { id: "pvp", title: `Day ${runState.day} 트레이너 결전 (6시 PvP)`, sub: "상단 ▶ 전투 시작을 눌러 결투 개시" }
    ];
    selectDoor(0);
    return;
  }

  // 일반 조우 시간 (1시, 2시, 4시, 5시): 바자르식 3갈래 문
  const specPool = [
    { id: "spec_fire_ice", title: "특화 상점: 불꽃·얼음", sub: "주력 타입 외 화상·빙결 파츠 영입", fn: c => c.type === "불꽃" || c.type === "얼음" },
    { id: "spec_water_elec", title: "특화 상점: 물·전기", sub: "가속·충전 템포 파츠 영입", fn: c => c.type === "물" || c.type === "전기" },
    { id: "spec_small", title: "특화 상점: 소형(1칸) & 열매", sub: "1칸 핵심 기물과 회복 열매", fn: c => c.size === 1 },
    { id: "spec_tank", title: "특화 상점: 바위·풀·노말", sub: "방어막·회복·성장 파츠", fn: c => ["바위", "풀", "노말"].includes(c.type) }
  ];
  const spec = specPool[(runState.day + h) % specPool.length];

  runState.doors = [
    { id: "general_shop", title: "일반 포켓몬 상점", sub: `주력(${runState.favTypes.join("·")}) 80% 가중치`, fn: () => true, weight: true },
    spec,
    { id: "item_center", title: "프렌들리숍 & 특훈", sub: "트레이너 패시브 · 도핑약 · 테라스탈", kind: "items" }
  ];
  selectDoor(0);
}

function selectDoor(idx) {
  runState.activeDoorIdx = idx;
  const door = runState.doors[idx];
  if (!door) return;

  if (door.id.startsWith("pve") || door.id === "pvp") {
    setupEnemyForEncounter(door.id);
    runState.shopOffers = [];
  } else if (door.kind === "items") {
    battle.enemyBoard = [];
    battle.enemyPassives = [];
    const pOffers = PASSIVES.slice().sort(() => Math.random() - 0.5).slice(0, 2).map(p => ({ kind: "passive", passive: p, cost: p.cost }));
    const vOffers = VITAMINS.slice().sort(() => Math.random() - 0.5).slice(0, 2).map(v => ({ kind: "vitamin", vitamin: v, cost: v.cost }));
    const teraPick = TERA_TYPES.filter(t => t.id !== "none")[Math.floor(Math.random() * 6)];
    runState.shopOffers = [...pOffers, ...vOffers, { kind: "tera", tera: teraPick, cost: 4 }];
  } else {
    battle.enemyBoard = [];
    battle.enemyPassives = [];
    runState.shopOffers = buildPokemonOffers(door.fn || (() => true), !!door.weight);
  }
  renderAll();
}

function setupEnemyForEncounter(encId) {
  const d = runState.day;
  const tierForDay = d <= 2 ? "bronze" : d <= 4 ? "silver" : d <= 7 ? "gold" : "diamond";
  battle.enemyPassives = d >= 3 ? ["icy_rock"] : [];
  if (encId === "pve_easy") {
    battle.enemyBoard = [makeUnit("geodude", "enemy", "bronze"), makeUnit("pidgey", "enemy", "bronze")];
  } else if (encId === "pve_mid") {
    battle.enemyBoard = [makeUnit("onix", "enemy", tierForDay), makeUnit("gastly", "enemy", tierForDay), makeUnit("sitrus_berry", "enemy", "bronze")];
  } else if (encId === "pve_boss") {
    battle.enemyBoard = [makeUnit("articuno", "enemy", "legendary"), makeUnit("lapras", "enemy", "gold"), makeUnit("shellder", "enemy", "gold")];
  } else {
    battle.enemyPassives = d >= 3 ? ["icy_rock", "eviolite"] : ["eviolite"];
    battle.enemyBoard = [
      makeUnit("squirtle", "enemy", tierForDay),
      makeUnit("abra", "enemy", tierForDay),
      makeUnit("dratini", "enemy", d >= 4 ? "gold" : "silver"),
      ...(d >= 6 ? [makeUnit("mewtwo", "enemy", "legendary")] : [])
    ];
  }
}

function gainExp(amt) {
  runState.exp += amt;
  while (runState.exp >= 3) {
    runState.exp -= 3;
    runState.level += 1;
    runState.candies += 1;
    pushLog(`레벨 업! Lv.${runState.level} 달성 — 이상한사탕 +1 지급`, "system", "log-sys");
  }
}

function advanceHour() {
  runState.hourIndex += 1;
  if (runState.hourIndex >= HOURS.length) {
    runState.hourIndex = 0;
    runState.day += 1;
    runState.gold += 6;
    pushLog(`Day ${runState.day} 시작! 기본 수입 +6G · 보드 슬롯 ${unlockedSlotsForDay(runState.day)}칸 해금`, "system", "log-sys");
  }
  generateDoorsForHour();
  renderAll();
}

function finishRunOutcome() {
  const door = runState.doors[runState.activeDoorIdx];
  const playerWin = battle.enemyHp <= 0 && battle.playerHp > 0;
  gainExp(1);

  if (door && door.id.startsWith("pve")) {
    if (playerWin) {
      const rewardGold = door.id === "pve_boss" ? 9 : door.id === "pve_mid" ? 7 : 5;
      runState.gold += rewardGold;
      if (door.id === "pve_boss" && boardUsed(battle.pcBox) + 2 <= MAX_SLOTS) {
        battle.pcBox.push(makeUnit("articuno", "player", "legendary"));
        pushLog(`PvE 보스 승리! +${rewardGold}G 및 레전더리 프리져가 PC 박스에 합류했습니다.`, "system", "log-sys");
      } else {
        const vit = VITAMINS[Math.floor(Math.random() * VITAMINS.length)];
        runState.lootVitamins.push(vit);
        pushLog(`PvE 승리! +${rewardGold}G 및 루트 아이템 [${vit.name}] 획득!`, "system", "log-sys");
      }
    } else {
      runState.gold += 3;
      pushLog("PvE 패배 (+3G 위로금)", "system", "log-sys");
    }
    advanceHour();
    return;
  }

  if (playerWin) {
    runState.wins += 1;
    runState.gold += 8;
    pushLog(`Day ${runState.day} 트레이너 결전 승리! (+8G, 현재 ${runState.wins}/10승)`, "system", "log-sys");
  } else {
    runState.prestige = Math.max(0, runState.prestige - runState.day);
    runState.gold += 5;
    pushLog(`Day ${runState.day} 결전 패배! 프레스티지 -${runState.day} (남은 ${runState.prestige})`, "system", "log-sys");
  }

  if (runState.wins >= 10) {
    pushLog("10승 달성! 여정 최종 우승을 축하합니다!", "system", "log-sys");
  } else if (runState.prestige <= 0) {
    pushLog("프레스티지가 0이 되었습니다. 상단 [새 여정]으로 다시 도전하세요.", "system", "log-sys");
  } else {
    advanceHour();
  }
}

// --- 렌더링 ---
function renderDoors() {
  const wrap = document.getElementById("encounterBar");
  wrap.innerHTML = "";
  runState.doors.forEach((d, idx) => {
    const btn = document.createElement("button");
    btn.className = `door-card ${idx === runState.activeDoorIdx ? "active" : ""}`;
    btn.innerHTML = `<strong>${d.title}</strong><span>${d.sub}</span>`;
    btn.onclick = () => { if (!battle.running) selectDoor(idx); };
    wrap.appendChild(btn);
  });
}

function renderUnitCard(u, area, idx, targetArray) {
  const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
  const shiny = u.tier === "diamond" || u.tera !== "none";
  const urls = spriteUrlsForStage(base, u.tier, shiny);
  const pct = Math.min(100, (u.progress / u.cd) * 100);

  const card = document.createElement("div");
  card.className = [
    "unit-card",
    `span-${u.size}`,
    `tier-${u.tier}`,
    battle.selected?.area === area && battle.selected?.idx === idx ? "selected" : "",
    u.freezeTimer > 0 ? "status-freeze" : "",
    u.paralyzeTimer > 0 ? "status-paralyze" : "",
    u.hasteTimer > 0 ? "status-haste" : "",
    u.lunge ? "lunge" : "",
    u.critFlash ? "crit-flash" : ""
  ].filter(Boolean).join(" ");
  card.draggable = area === "player" || area === "pc";

  card.innerHTML = `
    <div class="sprite-wrap">${dotImgHtml(urls.primary, urls.fallback, u.name)}</div>
    <div class="unit-name">${u.name}</div>
    <div class="unit-stats">${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]}${u.ammo !== null ? ` · 탄${u.ammo}` : ""}</div>
    <div class="rank-badges">
      ${u.rankBonusDmg ? `<span class="rbadge">+${u.rankBonusDmg}공</span>` : ""}
      ${u.rankBonusShield ? `<span class="rbadge">+${u.rankBonusShield}방</span>` : ""}
      ${u.tera !== "none" ? `<span class="rbadge tera">테라:${u.tera}</span>` : ""}
    </div>
    <div class="cd-track"><div class="cd-fill" style="width:${pct}%"></div></div>
  `;

  card.addEventListener("mouseenter", e => showTooltip(unitTooltipHtml(u), e));
  card.addEventListener("mousemove", positionTooltip);
  card.addEventListener("mouseleave", hideTooltip);
  card.addEventListener("click", () => {
    battle.selected = { area, idx };
    renderInspector();
    renderAll();
  });

  if (area === "player" || area === "pc") {
    card.addEventListener("dragstart", () => { dragInfo = { area, idx }; hideTooltip(); });
    card.addEventListener("dragover", e => {
      e.preventDefault();
      if (!dragInfo) return;
      const srcArr = dragInfo.area === "player" ? battle.playerBoard : battle.pcBox;
      const dragged = srcArr[dragInfo.idx];
      if (dragged && dragged !== u && dragged.cardId === u.cardId && dragged.tier === u.tier && u.tier !== "diamond" && u.tier !== "legendary") {
        card.classList.add("merge-ready");
      } else {
        card.classList.add("drag-over");
      }
    });
    card.addEventListener("dragleave", () => card.classList.remove("drag-over", "merge-ready"));
    card.addEventListener("drop", e => {
      e.preventDefault();
      card.classList.remove("drag-over", "merge-ready");
      if (!dragInfo) return;
      const srcArr = dragInfo.area === "player" ? battle.playerBoard : battle.pcBox;
      const dragged = srcArr[dragInfo.idx];
      if (!dragged || (dragInfo.area === area && dragInfo.idx === idx)) return;

      // 동일 기물 + 동일 티어 겹쳐서 합성 진화
      if (dragged.cardId === u.cardId && dragged.tier === u.tier && evolveUnit(u)) {
        srcArr.splice(dragInfo.idx, 1);
        dragInfo = null;
        pushLog(`합성 진화 성공! → ${u.name} (${TIER_LABEL[u.tier]})`, "system", "log-sys");
        renderAll();
        return;
      }

      // 영역 내 또는 보드 ↔ PC박스 이동
      const maxCap = area === "player" ? unlockedSlotsForDay(runState.day) : MAX_SLOTS;
      if (dragInfo.area !== area && boardUsed(targetArray) + dragged.size > maxCap) {
        pushLog(`${area === "player" ? "해금된 보드" : "PC 박스"} 칸이 부족합니다.`, "system", "log-sys");
        return;
      }
      const [moved] = srcArr.splice(dragInfo.idx, 1);
      targetArray.splice(idx, 0, moved);
      dragInfo = null;
      renderAll();
    });
  }
  return card;
}

function renderBoardContainer(elId, board, area, unlockedCap) {
  const el = document.getElementById(elId);
  el.className = area === "pc" ? "board-grid pc-box-grid" : "board-grid";
  if (area === "player" && battle.playerWeather !== "none") {
    el.classList.add(`weather-${battle.playerWeather}`);
  }
  el.innerHTML = "";

  board.forEach((u, idx) => el.appendChild(renderUnitCard(u, area, idx, board)));

  const used = boardUsed(board);
  const free = Math.max(0, unlockedCap - used);
  if (free > 0) {
    const empty = document.createElement("div");
    empty.className = "empty-slot";
    empty.style.gridColumn = `span ${free}`;
    empty.textContent = `+ ${free}칸 여유`;
    empty.addEventListener("dragover", e => e.preventDefault());
    empty.addEventListener("drop", e => {
      e.preventDefault();
      if (!dragInfo || (area !== "player" && area !== "pc")) return;
      const srcArr = dragInfo.area === "player" ? battle.playerBoard : battle.pcBox;
      const dragged = srcArr[dragInfo.idx];
      if (!dragged) return;
      if (dragInfo.area !== area && boardUsed(board) + dragged.size > unlockedCap) return;
      const [moved] = srcArr.splice(dragInfo.idx, 1);
      board.push(moved);
      dragInfo = null;
      renderAll();
    });
    el.appendChild(empty);
  }

  const locked = MAX_SLOTS - unlockedCap;
  if (locked > 0) {
    const lockDiv = document.createElement("div");
    lockDiv.className = "locked-slot";
    lockDiv.style.gridColumn = `span ${locked}`;
    lockDiv.textContent = `🔒 ${locked}칸 (다음 날 해금)`;
    el.appendChild(lockDiv);
  }
}

function getSelectedUnit() {
  if (!battle.selected) return null;
  const arr = battle.selected.area === "player" ? battle.playerBoard : battle.selected.area === "pc" ? battle.pcBox : battle.enemyBoard;
  return { arr, idx: battle.selected.idx, u: arr[battle.selected.idx], area: battle.selected.area };
}

function renderInspector() {
  const box = document.getElementById("inspectorBox");
  const sel = getSelectedUnit();
  if (!sel || !sel.u) {
    box.textContent = "기물에 마우스를 올리면 능력치 툴팁이 표시되고, 클릭하면 이동·진화·판매할 수 있습니다.";
    return;
  }
  const { arr, idx, u, area } = sel;
  const editable = area === "player" || area === "pc";
  const sellPrice = Math.max(1, Math.floor(tierCost(u.tier) / 2));

  box.innerHTML = `
    <strong>${u.name}</strong> (${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]} · 쿨 ${u.cd}s)<br/>
    피해 ${u.dmg + u.rankBonusDmg} · 방어막 ${u.shield + u.rankBonusShield} · 회복 ${u.heal + u.rankBonusHeal} · 급소 ${Math.round(u.crit * 100)}%
    ${u.cond ? `<br/><span class="log-cond">[조건부] ${u.cond}</span>` : ""}
    ${editable ? `
      <div class="inspector-actions">
        <button id="actSwapArea">${area === "player" ? "PC박스로 이동" : "보드로 출전"}</button>
        <button id="actCandy" ${runState.candies <= 0 ? "disabled" : ""}>🍬 이상한사탕 진화 (${runState.candies})</button>
        <button id="actSell">판매 (+${sellPrice}G)</button>
      </div>
    ` : ""}
  `;
  if (editable) {
    document.getElementById("actSwapArea").onclick = () => {
      const dst = area === "player" ? battle.pcBox : battle.playerBoard;
      const cap = area === "player" ? MAX_SLOTS : unlockedSlotsForDay(runState.day);
      if (boardUsed(dst) + u.size > cap) { pushLog("이동할 공간이 부족합니다.", "system", "log-sys"); return; }
      arr.splice(idx, 1);
      dst.push(u);
      battle.selected = null;
      renderAll();
    };
    document.getElementById("actCandy").onclick = () => {
      if (runState.candies <= 0) return;
      if (evolveUnit(u)) {
        runState.candies -= 1;
        pushLog(`이상한사탕 사용! → ${u.name} (${TIER_LABEL[u.tier]})`, "system", "log-sys");
        renderAll();
      }
    };
    document.getElementById("actSell").onclick = () => {
      arr.splice(idx, 1);
      runState.gold += sellPrice;
      battle.selected = null;
      pushLog(`${u.name} 판매 (+${sellPrice}G)`, "system", "log-sys");
      renderAll();
    };
  }
}

function renderPassivesAndLoot() {
  const passiveBadge = p => `<span class="passive-badge-item">${dotImgHtml(p.img, p.fallback, p.name)}<span>${p.name}</span></span>`;
  const pList = battle.playerPassives.map(id => PASSIVES.find(p => p.id === id)).filter(Boolean);
  const eList = battle.enemyPassives.map(id => PASSIVES.find(p => p.id === id)).filter(Boolean);
  document.getElementById("playerPassives").innerHTML = pList.length ? `<span class="passive-badges">${pList.map(passiveBadge).join("")}</span>` : "없음";
  document.getElementById("enemyPassives").innerHTML = eList.length ? `<span class="passive-badges">${eList.map(passiveBadge).join("")}</span>` : "없음";

  const pool = document.getElementById("passivePool");
  pool.innerHTML = "";
  pList.forEach(p => {
    const btn = document.createElement("button");
    btn.className = "passive-chip";
    btn.innerHTML = `${dotImgHtml(p.img, p.fallback, p.name)}<span>${p.name} (판매 +2G)</span>`;
    btn.onmouseenter = e => showTooltip(`<div class="tt-title">${p.name}</div><div class="tt-row">${p.desc}</div>`, e);
    btn.onmousemove = positionTooltip;
    btn.onmouseleave = hideTooltip;
    btn.onclick = () => {
      battle.playerPassives = battle.playerPassives.filter(x => x !== p.id);
      runState.gold += 2;
      renderAll();
    };
    pool.appendChild(btn);
  });

  const bag = document.getElementById("lootBag");
  bag.innerHTML = "";
  runState.lootVitamins.forEach((v, idx) => {
    const btn = document.createElement("button");
    btn.className = "loot-chip";
    const img = `https://img.pokemondb.net/sprites/items/${v.itemSlug}.png`;
    const fb = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${v.itemSlug}.png`;
    btn.innerHTML = `${dotImgHtml(img, fb, v.name)}<span>${v.name} (${v.label})</span>`;
    btn.onclick = () => {
      const sel = getSelectedUnit();
      if (!sel || !sel.u || (sel.area !== "player" && sel.area !== "pc")) {
        pushLog("먼저 도핑약을 먹일 내 포켓몬을 클릭하세요.", "system", "log-sys");
        return;
      }
      if (v.stat === "dmg") sel.u.dmg += v.val;
      if (v.stat === "shield") sel.u.shield += v.val;
      if (v.stat === "heal") sel.u.heal += v.val;
      if (v.stat === "crit") sel.u.crit += v.val;
      runState.lootVitamins.splice(idx, 1);
      pushLog(`${sel.u.name}에게 ${v.name} 사용 (${v.label})`, "system", "log-sys");
      renderAll();
    };
    bag.appendChild(btn);
  });
}

function renderShop() {
  const door = runState.doors[runState.activeDoorIdx];
  const panel = document.getElementById("shopPanel");
  const isBattleDoor = door && (door.id.startsWith("pve") || door.id === "pvp");
  document.getElementById("shopTitle").textContent = door ? door.title : "조우";
  document.getElementById("encounterDesc").textContent = isBattleDoor
    ? "상단 [▶ 전투 시작] 버튼을 눌러 전투를 진행하세요."
    : "카드를 클릭해 구매합니다. (상점 진열 클릭 시 보유 슬롯에 자동 배치)";

  const grid = document.getElementById("poolGrid");
  grid.innerHTML = "";
  if (isBattleDoor) return;

  runState.shopOffers.forEach((off, idx) => {
    const btn = document.createElement("button");
    btn.className = "pool-card";

    if (off.kind === "unit") {
      const base = CARDS.find(c => c.id === off.cardId);
      const stg = resolveStage(base, off.tier);
      const urls = spriteUrlsForStage(base, off.tier, off.tier === "diamond");
      btn.innerHTML = `${dotImgHtml(urls.primary, urls.fallback, stg.name)}<strong>${stg.name}</strong><span class="muted">${base.type} · ${base.size}칸 · ${TIER_LABEL[off.tier]} · ${off.cost}G</span>`;
      const tempU = makeUnit(off.cardId, "player", off.tier);
      delete battle.stats[tempU.uid];
      btn.onmouseenter = e => showTooltip(unitTooltipHtml(tempU), e);
      btn.onmousemove = positionTooltip;
      btn.onmouseleave = hideTooltip;
      btn.onclick = () => {
        if (runState.gold < off.cost) { pushLog("골드가 부족합니다.", "system", "log-sys"); return; }
        const u = makeUnit(off.cardId, "player", off.tier);
        const cap = unlockedSlotsForDay(runState.day);
        if (boardUsed(battle.playerBoard) + u.size <= cap) {
          battle.playerBoard.push(u);
        } else if (boardUsed(battle.pcBox) + u.size <= MAX_SLOTS) {
          battle.pcBox.push(u);
        } else {
          delete battle.stats[u.uid];
          pushLog("보드와 PC 박스가 모두 가득 찼습니다.", "system", "log-sys");
          return;
        }
        runState.gold -= off.cost;
        runState.shopOffers.splice(idx, 1);
        gainExp(1);
        pushLog(`${u.name} 영입 (-${off.cost}G, EXP +1)`, "system", "log-sys");
        renderAll();
      };
    } else if (off.kind === "passive") {
      const p = off.passive;
      btn.innerHTML = `${dotImgHtml(p.img, p.fallback, p.name)}<strong>${p.name}</strong><span class="muted">트레이너 패시브 · ${off.cost}G</span>`;
      btn.onmouseenter = e => showTooltip(`<div class="tt-title">${p.name}</div><div class="tt-row">${p.desc}</div>`, e);
      btn.onmousemove = positionTooltip;
      btn.onmouseleave = hideTooltip;
      btn.onclick = () => {
        if (runState.gold < off.cost) { pushLog("골드가 부족합니다.", "system", "log-sys"); return; }
        if (battle.playerPassives.length >= 4) { pushLog("패시브는 최대 4개까지 장착됩니다.", "system", "log-sys"); return; }
        runState.gold -= off.cost;
        battle.playerPassives.push(p.id);
        if (runState.day >= 3) {
          if (p.id === "heat_rock") { battle.playerWeather = "sun"; battle.playerWeatherLeft = 8; }
          if (p.id === "damp_rock") { battle.playerWeather = "rain"; battle.playerWeatherLeft = 8; }
          if (p.id === "icy_rock") { battle.playerWeather = "snow"; battle.playerWeatherLeft = 8; }
        }
        runState.shopOffers.splice(idx, 1);
        renderAll();
      };
    } else if (off.kind === "vitamin") {
      const v = off.vitamin;
      const img = `https://img.pokemondb.net/sprites/items/${v.itemSlug}.png`;
      const fb = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${v.itemSlug}.png`;
      btn.innerHTML = `${dotImgHtml(img, fb, v.name)}<strong>${v.name}</strong><span class="muted">${v.label} · ${off.cost}G</span>`;
      btn.onclick = () => {
        if (runState.gold < off.cost) { pushLog("골드가 부족합니다.", "system", "log-sys"); return; }
        runState.gold -= off.cost;
        runState.lootVitamins.push(v);
        runState.shopOffers.splice(idx, 1);
        pushLog(`${v.name} 구매 완료 (하단 도핑약 주머니에서 적용)`, "system", "log-sys");
        renderAll();
      };
    } else if (off.kind === "tera") {
      const t = off.tera;
      const img = "https://img.pokemondb.net/sprites/items/tera-orb.png";
      const fb = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/star-piece.png";
      btn.innerHTML = `${dotImgHtml(img, fb, t.label)}<strong>테라피스: ${t.label}</strong><span class="muted">선택 기물 인챈트 · ${off.cost}G</span>`;
      btn.onclick = () => {
        const sel = getSelectedUnit();
        if (!sel || !sel.u || (sel.area !== "player" && sel.area !== "pc")) {
          pushLog("먼저 테라스탈을 부여할 내 기물을 클릭하세요.", "system", "log-sys");
          return;
        }
        if (runState.gold < off.cost) { pushLog("골드가 부족합니다.", "system", "log-sys"); return; }
        runState.gold -= off.cost;
        sel.u.tera = t.id;
        runState.shopOffers.splice(idx, 1);
        pushLog(`${sel.u.name}에게 테라스탈 [${t.label}] 부여!`, "system", "log-sys");
        renderAll();
      };
    }
    grid.appendChild(btn);
  });
}

function renderLog() {
  const activeCats = new Set(
    [...document.querySelectorAll("#logFilters input[type=checkbox]:checked")].map(cb => cb.dataset.logcat)
  );
  const box = document.getElementById("battleLog");
  box.innerHTML = battle.logs
    .filter(l => activeCats.has(l.cat))
    .map(l => `<div class="${l.cls}">[${l.time}s] ${l.msg}</div>`)
    .join("");
}

function renderAll() {
  const cap = unlockedSlotsForDay(runState.day);
  renderDoors();
  renderBoardContainer("playerGrid", battle.playerBoard, "player", cap);
  renderBoardContainer("enemyGrid", battle.enemyBoard, "enemy", MAX_SLOTS);
  renderBoardContainer("pcBoxGrid", battle.pcBox, "pc", MAX_SLOTS);
  renderPassivesAndLoot();
  renderShop();
  renderInspector();

  document.getElementById("trainerNameText").textContent = `${runState.trainerName} (${runState.favTypes.join("·")})`;
  document.getElementById("dayText").textContent = runState.day;
  document.getElementById("hourText").textContent = HOURS[runState.hourIndex];
  document.getElementById("levelText").textContent = runState.level;
  document.getElementById("expText").textContent = `${runState.exp}/3`;
  document.getElementById("winsText").textContent = runState.wins;
  document.getElementById("hpPrestigeText").textContent = runState.prestige;
  document.getElementById("goldText").textContent = runState.gold;
  document.getElementById("unlockedSlotsText").textContent = cap;
  document.getElementById("pcBoxCount").textContent = `${boardUsed(battle.pcBox)} / 10칸`;

  const candyBtn = document.getElementById("btnCandy");
  candyBtn.classList.toggle("hidden", runState.candies <= 0);
  candyBtn.textContent = `🍬 이상한사탕 (${runState.candies})`;

  document.getElementById("playerHpText").textContent = `HP ${Math.round(battle.playerHp)} / ${battle.playerMaxHp}`;
  document.getElementById("enemyHpText").textContent = `HP ${Math.round(battle.enemyHp)} / ${battle.enemyMaxHp}`;
  document.getElementById("timerText").textContent = `${battle.time.toFixed(1)}s`;
  const wLabel = { none: "없음 (Day 3+ 해금)", sun: "쾌청", rain: "비", sand: "모래바람", snow: "눈" }[battle.playerWeather];
  document.getElementById("weatherText").textContent = battle.playerWeatherLeft > 0 ? `${wLabel} (${battle.playerWeatherLeft.toFixed(1)}s)` : wLabel;
  document.getElementById("statusBanner").textContent = battle.running ? (battle.paused ? "일시정지" : "전투 중") : "조우 / 정비 중";
  document.getElementById("riftBadge").classList.toggle("hidden", !battle.riftActive);
  document.querySelector(".arena-card").classList.toggle("rift-active", battle.riftActive);
}

function openRecap() {
  const rows = Object.values(battle.stats).sort((a, b) => b.dmg - a.dmg);
  const maxDmg = Math.max(1, ...rows.map(r => r.dmg));
  document.getElementById("recapBody").innerHTML = rows.map(r => `
    <div class="recap-row">
      <div><strong>${r.name}</strong> (${r.side === "player" ? "아군" : "상대"}) — 피해 ${r.dmg} · 방어막 ${r.shield} · 회복 ${r.heal} · 급소 ${r.crits}/${r.casts}</div>
      <div class="recap-bar"><div style="width:${(r.dmg / maxDmg) * 100}%"></div></div>
    </div>
  `).join("");
  document.getElementById("recapDialog").showModal();
}

function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  const wasRunning = battle.running;
  stepBattle(dt);
  renderAll();
  if (battle.running) {
    rafId = requestAnimationFrame(loop);
  } else if (wasRunning) {
    openRecap();
    finishRunOutcome();
    renderAll();
  }
}

document.getElementById("btnBeginRun").onclick = beginRun;
document.getElementById("btnChangeTrainer").onclick = () => {
  if (battle.running) return;
  document.getElementById("starterOverlay").classList.remove("hidden");
};
document.getElementById("btnStart").onclick = () => {
  if (battle.running) return;
  if (!battle.enemyBoard.length) {
    pushLog("현재 시간은 상점/특훈 조우입니다. 3시 PvE 또는 6시 PvP를 선택하세요.", "system", "log-sys");
    return;
  }
  battle.running = true;
  battle.paused = false;
  lastTs = 0;
  rafId = requestAnimationFrame(loop);
};
document.getElementById("btnPause").onclick = () => { battle.paused = !battle.paused; renderAll(); };
document.getElementById("btnReset").onclick = () => {
  cancelAnimationFrame(rafId);
  battle.running = false;
  document.getElementById("starterOverlay").classList.remove("hidden");
};
document.getElementById("btnRecap").onclick = openRecap;
document.getElementById("btnClearLog").onclick = () => { battle.logs = []; renderLog(); };
document.querySelectorAll("#logFilters input[type=checkbox]").forEach(cb => {
  cb.onchange = renderLog;
});
document.getElementById("btnReroll").onclick = () => {
  if (battle.running) return;
  if (runState.gold < 2) { pushLog("리롤 골드(2G)가 부족합니다.", "system", "log-sys"); return; }
  runState.gold -= 2;
  selectDoor(runState.activeDoorIdx);
};
document.getElementById("btnSkipEncounter").onclick = () => {
  if (battle.running) return;
  const door = runState.doors[runState.activeDoorIdx];
  if (door && door.id === "pvp") {
    pushLog("6시 트레이너 결전은 [▶ 전투 시작]으로 치러야 합니다.", "system", "log-sys");
    return;
  }
  advanceHour();
};
document.getElementById("btnCandy").onclick = () => {
  const sel = getSelectedUnit();
  if (!sel || !sel.u || (sel.area !== "player" && sel.area !== "pc")) {
    pushLog("먼저 진화시킬 내 기물을 클릭하세요.", "system", "log-sys");
    return;
  }
  if (runState.candies > 0 && evolveUnit(sel.u)) {
    runState.candies -= 1;
    pushLog(`이상한사탕 사용! → ${sel.u.name} (${TIER_LABEL[sel.u.tier]})`, "system", "log-sys");
    renderAll();
  }
};

initStarterUI();
generateDoorsForHour();
renderAll();
