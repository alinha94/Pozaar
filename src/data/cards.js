const UPGRADE_TIERS = ["bronze", "silver", "gold", "diamond"];
const TIERS = ["bronze", "silver", "gold", "diamond", "legendary"];
const TIER_LABEL = { bronze: "브론즈", silver: "실버", gold: "골드", diamond: "다이아", legendary: "레전더리" };

function getValidTiersForCard(card) {
  if (!card) return ["bronze"];
  if (card.startTier === "legendary") return ["legendary"];
  const startIdx = Math.max(0, UPGRADE_TIERS.indexOf(card.startTier || "bronze"));
  return UPGRADE_TIERS.slice(startIdx).filter(t => !!card.stages[t]);
}

const ALL_TYPES = ["불꽃", "물", "풀", "전기", "바위", "얼음", "고스트", "격투", "에스퍼", "드래곤", "비행", "노말"];

const TYPE_META = {
  "불꽃": { slug: "fire", color: "#fb7185", bg: "rgba(251, 113, 133, 0.18)" },
  "물": { slug: "water", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.18)" },
  "풀": { slug: "grass", color: "#4ade80", bg: "rgba(74, 222, 128, 0.18)" },
  "전기": { slug: "electric", color: "#facc15", bg: "rgba(250, 204, 21, 0.18)" },
  "바위": { slug: "rock", color: "#d6a86c", bg: "rgba(214, 168, 108, 0.20)" },
  "얼음": { slug: "ice", color: "#67e8f9", bg: "rgba(103, 232, 249, 0.18)" },
  "고스트": { slug: "ghost", color: "#c084fc", bg: "rgba(192, 132, 252, 0.20)" },
  "격투": { slug: "fighting", color: "#f97316", bg: "rgba(249, 115, 22, 0.20)" },
  "에스퍼": { slug: "psychic", color: "#f472b6", bg: "rgba(244, 114, 182, 0.18)" },
  "드래곤": { slug: "dragon", color: "#818cf8", bg: "rgba(129, 140, 248, 0.20)" },
  "비행": { slug: "flying", color: "#93c5fd", bg: "rgba(147, 197, 253, 0.18)" },
  "노말": { slug: "normal", color: "#cbd5e1", bg: "rgba(203, 213, 225, 0.16)" },
  "열매": { slug: "grass", color: "#34d399", bg: "rgba(52, 211, 153, 0.18)" }
};

function typeIconUrl(typeKo) {
  const m = TYPE_META[typeKo] || TYPE_META["노말"];
  return `https://raw.githubusercontent.com/duiker101/pokemon-type-svg-icons/master/icons/${m.slug}.svg`;
}

const TRAINER_PRESETS = [
  { id: "red", name: "관동 레드", gen: "1세대", role: "3대 속성·가속 엔진", types: ["불꽃", "물", "풀", "전기"] },
  { id: "lance", name: "챔피언 목호", gen: "2세대", role: "드래곤·비행·초중량 폭딜", types: ["드래곤", "비행", "불꽃", "물"] },
  { id: "agatha", name: "사천왕 국화", gen: "1세대", role: "맹독·혼란·고스트 교란", types: ["고스트", "에스퍼", "비행"] },
  { id: "lorelei", name: "사천왕 칸나", gen: "1세대", role: "빙결·방어막 통제", types: ["얼음", "물", "에스퍼"] },
  { id: "steven", name: "챔피언 성호", gen: "3세대", role: "강철·바위 철벽 요새", types: ["바위", "에스퍼", "노말"] },
  { id: "cynthia", name: "챔피언 난천", gen: "4세대", role: "모래바람·치명타·감속 연쇄", types: ["드래곤", "격투", "전기", "얼음"] }
];

// 리워크된 테라스탈(인챈트): 해당 스탯이 없어도 신규 효과를 직접 부여
const TERA_TYPES = [
  { id: "none", label: "없음" },
  { id: "fire", label: "불꽃 (화상 +20% · 미보유 시 화상 +6 부여)" },
  { id: "poison", label: "독 (맹독 +15% · 미보유 시 맹독 +5 부여)" },
  { id: "steel", label: "강철 (방어막 +40% · 미보유 시 방어막 +35 부여)" },
  { id: "fighting", label: "격투 (급소 확률 +50% 부여)" },
  { id: "ghost", label: "고스트 (빙결·감속·혼란 면역 + 적 1기 혼란 14)" },
  { id: "electric", label: "전기 (이 기물 쿨타임 속도 +15% 영구 가속)" }
];

const PASSIVES = [
  { id: "heat_rock", name: "뜨거운바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/heat-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/heat-rock.png", desc: "전투 시작 시 쾌청 8초 발동 (피해·화상 +25%)" },
  { id: "damp_rock", name: "축축한바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/damp-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/damp-rock.png", desc: "전투 시작 시 비 8초 발동 (물·전기 쿨속도 1.25배)" },
  { id: "smooth_rock", name: "보송보송바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/smooth-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/smooth-rock.png", desc: "전투 시작 시 모래바람 8초 (방어막 +25%) + 시작 방어막 +120" },
  { id: "icy_rock", name: "차가운바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/icy-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/icy-rock.png", desc: "전투 시작 시 눈 8초 발동 (얼음 피해 +20%, 빙결 +0.4s)" },
  { id: "leftovers", name: "먹다남은음식", cost: 5, img: "https://img.pokemondb.net/sprites/items/leftovers.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/leftovers.png", desc: "4초마다 트레이너 HP +65 회복" },
  { id: "choice_band", name: "구애머리띠", cost: 5, img: "https://img.pokemondb.net/sprites/items/choice-band.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/choice-band.png", desc: "아군 기물 피해 +25%" },
  { id: "eviolite", name: "진화의휘석", cost: 5, img: "https://img.pokemondb.net/sprites/items/eviolite.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/eviolite.png", desc: "아군 기물 방어막 생성 +35%" },
  { id: "flame_orb", name: "화염구슬", cost: 5, img: "https://img.pokemondb.net/sprites/items/flame-orb.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/flame-orb.png", desc: "[자해 시너지] 자해/화상 기물 피해 +30%" },
  { id: "life_orb", name: "생명의구슬", cost: 5, img: "https://img.pokemondb.net/sprites/items/life-orb.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/life-orb.png", desc: "발동마다 아군 최대 HP 2%(최소 8) 소모, 피해 +35%" },
  { id: "revive_herb", name: "기력의조각", cost: 6, img: "https://img.pokemondb.net/sprites/items/revive.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/revive.png", desc: "[재생] 전투 중 처음 파괴된 아군 기물 1기 복귀 (쿨 0%)" },
  { id: "quick_claw", name: "선제공격손톱", cost: 5, img: "https://img.pokemondb.net/sprites/items/quick-claw.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/quick-claw.png", desc: "전투 시작 시 가장 왼쪽 아군 기물 쿨 +1.5s 즉시 충전" },
  { id: "focus_sash", name: "기합의띠", cost: 5, img: "https://img.pokemondb.net/sprites/items/focus-sash.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/focus-sash.png", desc: "전투당 1회, 아군 HP가 35% 이하로 떨어지면 방어막 +220 획득" },
  { id: "wide_lens", name: "광각렌즈", cost: 5, img: "https://img.pokemondb.net/sprites/items/wide-lens.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/wide-lens.png", desc: "아군 전체 기물 급소 확률 +15%" },
  { id: "shell_bell", name: "조개껍질방울", cost: 5, img: "https://img.pokemondb.net/sprites/items/shell-bell.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/shell-bell.png", desc: "아군이 단발 피해 100 이상 입힐 때마다 트레이너 HP +24 회복" },
  { id: "bright_powder", name: "반짝가루", cost: 5, img: "https://img.pokemondb.net/sprites/items/bright-powder.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/bright-powder.png", desc: "아군이 적에게 혼란 부여 시 가장 오른쪽 아군 기물 가속 1.5s" },
  { id: "metronome", name: "메트로놈", cost: 5, img: "https://img.pokemondb.net/sprites/items/metronome.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/metronome.png", desc: "아군이 적 기물 감속 부여 시 아군 전체 쿨 +0.3s 충전" },
  { id: "magmarizer", name: "마그마부스터", cost: 5, img: "https://img.pokemondb.net/sprites/items/magmarizer.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/magmarizer.png", desc: "아군이 상대에게 화상 부여 시 트레이너 방어막 +18 획득" },
  { id: "amulet_coin", name: "부적금화", cost: 6, img: "https://img.pokemondb.net/sprites/items/amulet-coin.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/amulet-coin.png", desc: "[경제] 매일 아침 일일 수입 +3G 영구 증가" }
];

const VITAMINS = [
  { id: "protein", name: "타우린", cost: 3, itemSlug: "protein", stat: "dmg", val: 14, label: "피해 +14 영구" },
  { id: "iron", name: "사포닌", cost: 3, itemSlug: "iron", stat: "shield", val: 18, label: "방어막 +18 영구" },
  { id: "hp_up", name: "맥스업", cost: 3, itemSlug: "hp-up", stat: "heal", val: 18, label: "회복 +18 영구" },
  { id: "dire_hit", name: "크리티컬커터", cost: 3, itemSlug: "dire-hit", stat: "crit", val: 0.06, label: "급소 +6% 영구" },
  { id: "swift_feather", name: "날개깃털", cost: 4, itemSlug: "swift-wing", stat: "cd", val: -0.25, label: "쿨타임 -0.25s 영구 (하한 1.0s)" },
  { id: "pp_up", name: "포인트업", cost: 4, itemSlug: "pp-up", stat: "ammo", val: 1, label: "탄약 기물 최대 탄약 +1 (비탄약 시 주스탯 +12)" },
  { id: "spell_tag", name: "저주의부적", cost: 4, itemSlug: "spell-tag", stat: "status", val: 5, label: "화상·맹독·혼란 수치 +5 영구" }
];

// 1~4세대 48종 카드 풀 (1칸 12종 / 2칸 21종 / 3칸 15종 · 전설 10종 포함 · 정식 진화 완비)
const CARDS = [
  // ================= 1칸 (소형 · 12종) =================
  {
    id: "pikachu", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "전기", size: 1, cd: 2.9, dmg: 30, adjMode: "react", cond: "인접 아군 기물 발동 시 이 기물 충전 +0.45s",
    stages: {
      bronze: { name: "피츄", dexId: 172, slug: "pichu" },
      silver: { name: "피카츄", dexId: 25, slug: "pikachu" },
      gold: { name: "라이츄", dexId: 26, slug: "raichu" },
      diamond: { name: "라이츄(이로치)", dexId: 26, slug: "raichu", shiny: true }
    }
  },
  {
    id: "geodude", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "바위", size: 1, cd: 3.5, dmg: 32, shield: 28, rankType: "self", rankDmg: 8, rankShield: 7, cond: "발동마다 자가 피해 +8 · 방어막 +7 영구 성장",
    stages: {
      bronze: { name: "꼬마돌", dexId: 74, slug: "geodude" },
      silver: { name: "데구리", dexId: 75, slug: "graveler" },
      gold: { name: "딱구리", dexId: 76, slug: "golem" },
      diamond: { name: "딱구리(이로치)", dexId: 76, slug: "golem", shiny: true }
    }
  },
  {
    id: "zubat", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "비행", size: 1, cd: 3.2, dmg: 24, confusion: 22, gimmickTag: "혼란", cond: "초음파 · 미혼란 적 기물 우선 저격",
    stages: {
      bronze: { name: "주뱃", dexId: 41, slug: "zubat" },
      silver: { name: "골뱃", dexId: 42, slug: "golbat" },
      gold: { name: "크로뱃", dexId: 169, slug: "crobat" },
      diamond: { name: "크로뱃(이로치)", dexId: 169, slug: "crobat", shiny: true }
    }
  },
  {
    id: "togepi", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "노말", size: 1, cd: 3.4, heal: 34, adjHaste: 1.5, adjMode: "buff", cond: "인접 아군 기물에 가속 1.5s 부여",
    stages: {
      bronze: { name: "토게피", dexId: 175, slug: "togepi" },
      silver: { name: "토게틱", dexId: 176, slug: "togetic" },
      gold: { name: "토게키스", dexId: 468, slug: "togekiss" },
      diamond: { name: "토게키스(이로치)", dexId: 468, slug: "togekiss", shiny: true }
    }
  },
  {
    id: "ralts", gen: 3, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "에스퍼", size: 1, cd: 3.5, heal: 28, adjCharge: 0.55, cleanse: true, adjMode: "buff", cond: "인접 아군 충전 +0.55s · 아군 [정화]",
    stages: {
      bronze: { name: "랄토스", dexId: 280, slug: "ralts" },
      silver: { name: "킬리아", dexId: 281, slug: "kirlia" },
      gold: { name: "가디안", dexId: 282, slug: "gardevoir" },
      diamond: { name: "가디안(이로치)", dexId: 282, slug: "gardevoir", shiny: true }
    }
  },
  {
    id: "rattata", gen: 1, evoCount: 2, startTier: "silver", scaleMode: "output", type: "노말", size: 1, cd: 2.6, crit: 0.22, dmg: 38, adjMode: "trigger", cond: "초고속 1칸 치명타 트리거",
    stages: {
      silver: { name: "꼬렛", dexId: 19, slug: "rattata" },
      gold: { name: "레트라", dexId: 20, slug: "raticate" },
      diamond: { name: "레트라(이로치)", dexId: 20, slug: "raticate", shiny: true }
    }
  },
  {
    id: "voltorb", gen: 1, evoCount: 2, startTier: "silver", scaleMode: "output", type: "전기", size: 1, cd: 3.1, dmg: 44, selfDestructAfter: 3, explodeDmg: 175, explodeBurn: 18, gimmickTag: "파괴", cond: "3회 발동 후 [파괴] · [파괴 시] 폭발 피해 + 화상 부여",
    stages: {
      silver: { name: "찌리리공", dexId: 100, slug: "voltorb" },
      gold: { name: "붐볼", dexId: 101, slug: "electrode" },
      diamond: { name: "붐볼(이로치)", dexId: 101, slug: "electrode", shiny: true }
    }
  },
  {
    id: "marill", gen: 2, evoCount: 2, startTier: "silver", scaleMode: "output", type: "물", size: 1, cd: 3.0, crit: 0.20, dmg: 32, multicast: 1, cond: "2연타 치명타 소형 어태커",
    stages: {
      silver: { name: "마릴", dexId: 183, slug: "marill" },
      gold: { name: "마릴리", dexId: 184, slug: "azumarill" },
      diamond: { name: "마릴리(이로치)", dexId: 184, slug: "azumarill", shiny: true }
    }
  },
  {
    id: "sableye", gen: 3, evoCount: 1, startTier: "gold", scaleMode: "cooldown", type: "고스트", size: 1, cd: 4.4, cdByTier: { gold: 4.4, diamond: 3.3 }, poison: 16, aoeConfusion: 20, immuneCC: true, gimmickTag: "혼란", cond: "상태이상 [면역] · 적 전체 [혼란]",
    stages: {
      gold: { name: "깜까미", dexId: 302, slug: "sableye" },
      diamond: { name: "깜까미(이로치)", dexId: 302, slug: "sableye", shiny: true }
    }
  },
  {
    id: "rotom", gen: 4, evoCount: 1, startTier: "gold", scaleMode: "output", type: "전기", size: 1, cd: 2.9, dmg: 52, freeze: 0.9, adjHaste: 1.6, adjMode: "buff", cond: "인접 아군 가속 1.6s 부여",
    stages: {
      gold: { name: "로토무", dexId: 479, slug: "rotom" },
      diamond: { name: "로토무(이로치)", dexId: 479, slug: "rotom", shiny: true }
    }
  },
  {
    id: "sitrus_berry", gen: 1, evoCount: 2, startTier: "bronze", scaleMode: "output", type: "열매", size: 1, cd: 5.0, heal: 135, ammo: 2, itemSlug: "sitrus-berry", cond: "탄약 2발 · 즉각 회복",
    stages: { bronze: { name: "자뭉열매" }, silver: { name: "자뭉열매+" }, gold: { name: "자뭉열매++" }, diamond: { name: "자뭉열매(특제)" } }
  },
  {
    id: "lum_berry", gen: 1, evoCount: 2, startTier: "bronze", scaleMode: "cooldown", type: "열매", size: 1, cd: 5.8, cdByTier: { bronze: 5.8, silver: 4.8, gold: 3.8, diamond: 2.8 }, heal: 110, ammo: 2, cleanse: true, itemSlug: "lum-berry", cond: "탄약 2발 · 아군 [정화]",
    stages: { bronze: { name: "리샘열매" }, silver: { name: "리샘열매+" }, gold: { name: "리샘열매++" }, diamond: { name: "리샘열매(특제)" } }
  },

  // ================= 2칸 (중형 · 21종) =================
  {
    id: "charmander", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "불꽃", size: 2, cd: 4.4, dmg: 54, burn: 14, cond: "아군이 상대에게 화상 부여 시 이 기물 충전 +0.3s",
    stages: {
      bronze: { name: "파이리", dexId: 4, slug: "charmander" },
      silver: { name: "리자드", dexId: 5, slug: "charmeleon" },
      gold: { name: "리자몽", dexId: 6, slug: "charizard" },
      diamond: { name: "리자몽(이로치)", dexId: 6, slug: "charizard", shiny: true }
    }
  },
  {
    id: "squirtle", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "물", size: 2, cd: 4.1, dmg: 42, shield: 50, adjHaste: 1.5, adjMode: "buff", cond: "인접 아군 가속 1.5s 부여",
    stages: {
      bronze: { name: "꼬부기", dexId: 7, slug: "squirtle" },
      silver: { name: "어니부기", dexId: 8, slug: "wartortle" },
      gold: { name: "거북왕", dexId: 9, slug: "blastoise" },
      diamond: { name: "거북왕(이로치)", dexId: 9, slug: "blastoise", shiny: true }
    }
  },
  {
    id: "bulbasaur", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "풀", size: 2, cd: 4.8, heal: 64, poison: 12, rankType: "team", rankHeal: 10, cond: "아군 치유 기물 회복 +10 성장 · 아군 맹독 -4 해독",
    stages: {
      bronze: { name: "이상해씨", dexId: 1, slug: "bulbasaur" },
      silver: { name: "이상해풀", dexId: 2, slug: "ivysaur" },
      gold: { name: "이상해꽃", dexId: 3, slug: "venusaur" },
      diamond: { name: "이상해꽃(이로치)", dexId: 3, slug: "venusaur", shiny: true }
    }
  },
  {
    id: "pidgey", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "비행", size: 2, cd: 4.3, crit: 0.22, dmg: 44, multicast: 1, cond: "2연타 치명타 비행 어태커",
    stages: {
      bronze: { name: "구구", dexId: 16, slug: "pidgey" },
      silver: { name: "피죤", dexId: 17, slug: "pidgeotto" },
      gold: { name: "피죤투", dexId: 18, slug: "pidgeot" },
      diamond: { name: "피죤투(이로치)", dexId: 18, slug: "pidgeot", shiny: true }
    }
  },
  {
    id: "gastly", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "고스트", size: 2, cd: 4.7, dmg: 50, poison: 16, immuneCC: true, cond: "상태이상 [면역] · 고농도 [맹독]",
    stages: {
      bronze: { name: "고오스", dexId: 92, slug: "gastly" },
      silver: { name: "고우스트", dexId: 93, slug: "haunter" },
      gold: { name: "팬텀", dexId: 94, slug: "gengar" },
      diamond: { name: "팬텀(이로치)", dexId: 94, slug: "gengar", shiny: true }
    }
  },
  {
    id: "machop", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "격투", size: 2, cd: 4.5, crit: 0.24, dmg: 68, rankType: "react_hit", rankDmg: 11, cond: "아군 트레이너 HP 피격 시 이 기물 충전 +0.35s & 자가 피해 +11 성장",
    stages: {
      bronze: { name: "알통몬", dexId: 66, slug: "machop" },
      silver: { name: "근육몬", dexId: 67, slug: "machoke" },
      gold: { name: "괴력몬", dexId: 68, slug: "machamp" },
      diamond: { name: "괴력몬(이로치)", dexId: 68, slug: "machamp", shiny: true }
    }
  },
  {
    id: "abra", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "에스퍼", size: 2, cd: 4.5, dmg: 48, confusion: 24, rankType: "adj", rankDmg: 10, adjMode: "buff", gimmickTag: "혼란", cond: "발동마다 인접 공격 기물 피해 +10 영구 강화",
    stages: {
      bronze: { name: "캐이시", dexId: 63, slug: "abra" },
      silver: { name: "윤겔라", dexId: 64, slug: "kadabra" },
      gold: { name: "후딘", dexId: 65, slug: "alakazam" },
      diamond: { name: "후딘(이로치)", dexId: 65, slug: "alakazam", shiny: true }
    }
  },
  {
    id: "mareep", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "전기", size: 2, cd: 4.3, dmg: 46, shield: 36, slow: 2.0, gimmickTag: "감속", cond: "전기자석파 · 적 1기 [감속] 2.0s",
    stages: {
      bronze: { name: "메리프", dexId: 179, slug: "mareep" },
      silver: { name: "보송송", dexId: 180, slug: "flaaffy" },
      gold: { name: "전룡", dexId: 181, slug: "ampharos" },
      diamond: { name: "전룡(이로치)", dexId: 181, slug: "ampharos", shiny: true }
    }
  },
  {
    id: "poliwag", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "물", size: 2, cd: 4.6, dmg: 38, heal: 42, setWeather: "rain", adjHaste: 1.5, adjMode: "buff", gimmickTag: "비", cond: "[날씨] 비 6s 전개 · 인접 아군 가속 1.5s",
    stages: {
      bronze: { name: "발챙이", dexId: 60, slug: "poliwag" },
      silver: { name: "슈륙챙이", dexId: 61, slug: "poliwhirl" },
      gold: { name: "왕구리", dexId: 186, slug: "politoed" },
      diamond: { name: "왕구리(이로치)", dexId: 186, slug: "politoed", shiny: true }
    }
  },
  {
    id: "cyndaquil", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "불꽃", size: 2, cd: 4.2, dmg: 74, burn: 18, selfBurn: 4, gimmickTag: "자해", cond: "[자해] 아군 본체 화상 +4",
    stages: {
      bronze: { name: "브케인", dexId: 155, slug: "cyndaquil" },
      silver: { name: "마그케인", dexId: 156, slug: "quilava" },
      gold: { name: "블레이범", dexId: 157, slug: "typhlosion" },
      diamond: { name: "블레이범(이로치)", dexId: 157, slug: "typhlosion", shiny: true }
    }
  },
  {
    id: "totodile", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "물", size: 2, cd: 4.0, crit: 0.20, dmg: 64, cond: "비 날씨일 때 연속 발동(+1타) 추가",
    stages: {
      bronze: { name: "리아코", dexId: 158, slug: "totodile" },
      silver: { name: "엘리게이", dexId: 159, slug: "croconaw" },
      gold: { name: "장크로다일", dexId: 160, slug: "feraligatr" },
      diamond: { name: "장크로다일(이로치)", dexId: 160, slug: "feraligatr", shiny: true }
    }
  },
  {
    id: "chikorita", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "cooldown", type: "풀", size: 2, cd: 6.0, cdByTier: { bronze: 6.0, silver: 5.0, gold: 4.1, diamond: 3.3 }, shield: 55, heal: 55, cond: "티어 상승 시 쿨 단축 · 방어막+회복 겸비",
    stages: {
      bronze: { name: "치코리타", dexId: 152, slug: "chikorita" },
      silver: { name: "베이리프", dexId: 153, slug: "bayleef" },
      gold: { name: "메가니움", dexId: 154, slug: "meganium" },
      diamond: { name: "메가니움(이로치)", dexId: 154, slug: "meganium", shiny: true }
    }
  },
  {
    id: "gible", gen: 4, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "드래곤", size: 2, cd: 4.4, dmg: 62, rankType: "self", rankDmg: 12, cond: "모래바람일 때 연속 발동(+1타) + 매 발동 자가 피해 +12 성장",
    stages: {
      bronze: { name: "딥상어동", dexId: 443, slug: "gible" },
      silver: { name: "한바이트", dexId: 444, slug: "gabite" },
      gold: { name: "한카리아스", dexId: 445, slug: "garchomp" },
      diamond: { name: "한카리아스(이로치)", dexId: 445, slug: "garchomp", shiny: true }
    }
  },
  {
    id: "ninetales", gen: 1, evoCount: 2, startTier: "silver", scaleMode: "output", type: "불꽃", size: 2, cd: 4.6, dmg: 58, burn: 16, setWeather: "sun", gimmickTag: "쾌청", cond: "[날씨] 발동 시 쾌청 6s 전개",
    stages: {
      silver: { name: "식스테일", dexId: 37, slug: "vulpix" },
      gold: { name: "나인테일", dexId: 38, slug: "ninetales" },
      diamond: { name: "나인테일(이로치)", dexId: 38, slug: "ninetales", shiny: true }
    }
  },
  {
    id: "teddiursa", gen: 2, evoCount: 2, startTier: "silver", scaleMode: "output", type: "노말", size: 2, cd: 4.1, dmg: 88, selfDmgPct: 0.05, rankType: "self", rankDmg: 26, gimmickTag: "자해", cond: "[자해] 아군 최대 HP 5% 소모 · 매 발동 자가 피해 +26 성장",
    stages: {
      silver: { name: "깜지곰", dexId: 216, slug: "teddiursa" },
      gold: { name: "링곰", dexId: 217, slug: "ursaring" },
      diamond: { name: "링곰(이로치)", dexId: 217, slug: "ursaring", shiny: true }
    }
  },
  {
    id: "scyther", gen: 1, evoCount: 2, startTier: "silver", scaleMode: "output", type: "비행", size: 2, cd: 3.6, crit: 0.26, dmg: 66, shield: 40, cond: "고속 치명타 + 방어막 생성",
    stages: {
      silver: { name: "스라크", dexId: 123, slug: "scyther" },
      gold: { name: "핫삼", dexId: 212, slug: "scizor" },
      diamond: { name: "핫삼(이로치)", dexId: 212, slug: "scizor", shiny: true }
    }
  },
  {
    id: "snover", gen: 4, evoCount: 2, startTier: "silver", scaleMode: "output", type: "얼음", size: 2, cd: 4.7, dmg: 56, freeze: 0.9, setWeather: "snow", gimmickTag: "눈", cond: "[날씨] 발동 시 눈 6s 전개",
    stages: {
      silver: { name: "눈쓰개", dexId: 459, slug: "snover" },
      gold: { name: "눈설왕", dexId: 460, slug: "abomasnow" },
      diamond: { name: "눈설왕(이로치)", dexId: 460, slug: "abomasnow", shiny: true }
    }
  },
  {
    id: "riolu", gen: 4, evoCount: 2, startTier: "silver", scaleMode: "output", type: "격투", size: 2, cd: 3.9, crit: 0.24, dmg: 70, adjMode: "react", cond: "인접 아군 기물 발동 시 이 기물 충전 +0.4s",
    stages: {
      silver: { name: "리오르", dexId: 447, slug: "riolu" },
      gold: { name: "루카리오", dexId: 448, slug: "lucario" },
      diamond: { name: "루카리오(이로치)", dexId: 448, slug: "lucario", shiny: true }
    }
  },
  {
    id: "articuno", gen: 1, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "얼음", size: 2, cd: 4.6, dmg: 145, freeze: 1.3, freezeTargets: 2, snowBonusDmg: 0.35, snowBonusFreeze: 0.3, cond: "적 2기 동시 [빙결] 1.3s · 눈 날씨 시 피해 +35% & 빙결 +0.3s 추가",
    stages: { legendary: { name: "프리져", dexId: 144, slug: "articuno" } }
  },
  {
    id: "zapdos", gen: 1, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "전기", size: 2, cd: 4.2, dmg: 135, teamHaste: 1.8, adjMode: "react", cond: "아군 전체 가속 1.8s · 인접 아군 발동 시 충전 +0.5s",
    stages: { legendary: { name: "썬더", dexId: 145, slug: "zapdos" } }
  },
  {
    id: "darkrai", gen: 4, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "고스트", size: 2, cd: 4.8, dmg: 120, aoeConfusion: 28, immuneCC: true, gimmickTag: "혼란", cond: "상태이상 [면역] · 적 혼란 자해 시 이 기물 충전 +0.6s",
    stages: { legendary: { name: "다크라이", dexId: 491, slug: "darkrai" } }
  },

  // ================= 3칸 (대형 · 15종) =================
  {
    id: "aron", gen: 3, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "바위", size: 3, cd: 5.6, dmg: 68, shield: 155, cond: "3칸 철벽 요새 · 대형 방어막 생성 및 유지 특화",
    stages: {
      bronze: { name: "가보리", dexId: 304, slug: "aron" },
      silver: { name: "갱도라", dexId: 305, slug: "lairon" },
      gold: { name: "보스로라", dexId: 306, slug: "aggron" },
      diamond: { name: "보스로라(이로치)", dexId: 306, slug: "aggron", shiny: true }
    }
  },
  {
    id: "larvitar", gen: 2, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "바위", size: 3, cd: 6.0, dmg: 112, shield: 80, setWeather: "sand", gimmickTag: "모래바람", cond: "[날씨] 모래바람 6s 전개 + 3칸 초중량 타격",
    stages: {
      bronze: { name: "애버라스", dexId: 246, slug: "larvitar" },
      silver: { name: "데기라스", dexId: 247, slug: "pupitar" },
      gold: { name: "마기라스", dexId: 248, slug: "tyranitar" },
      diamond: { name: "마기라스(이로치)", dexId: 248, slug: "tyranitar", shiny: true }
    }
  },
  {
    id: "dratini", gen: 1, evoCount: 3, startTier: "bronze", scaleMode: "cooldown", type: "드래곤", size: 3, cd: 7.5, cdByTier: { bronze: 7.5, silver: 6.1, gold: 4.8, diamond: 3.8 }, crit: 0.18, dmg: 140, rankType: "self", rankDmg: 22, cond: "티어 상승 시 쿨 단축 + 매 발동 자가 피해 +22 성장",
    stages: {
      bronze: { name: "미뇽", dexId: 147, slug: "dratini" },
      silver: { name: "신뇽", dexId: 148, slug: "dragonair" },
      gold: { name: "망나뇽", dexId: 149, slug: "dragonite" },
      diamond: { name: "망나뇽(이로치)", dexId: 149, slug: "dragonite", shiny: true }
    }
  },
  {
    id: "beldum", gen: 3, evoCount: 3, startTier: "bronze", scaleMode: "output", type: "에스퍼", size: 3, cd: 5.5, dmg: 76, shield: 72, rankType: "adj", rankDmg: 13, adjMode: "buff", cond: "3칸 코어 · 발동마다 인접 아군 공격 기물 피해 +13 영구 강화",
    stages: {
      bronze: { name: "메탕", dexId: 374, slug: "beldum" },
      silver: { name: "메탕구", dexId: 375, slug: "metang" },
      gold: { name: "메타그로스", dexId: 376, slug: "metagross" },
      diamond: { name: "메타그로스(이로치)", dexId: 376, slug: "metagross", shiny: true }
    }
  },
  {
    id: "onix", gen: 1, evoCount: 2, startTier: "silver", scaleMode: "output", type: "바위", size: 3, cd: 5.5, dmg: 88, shield: 185, cond: "3칸 철벽 · 아군이 방어막 획득 시 이 기물 충전 +0.6s",
    stages: {
      silver: { name: "롱스톤", dexId: 95, slug: "onix" },
      gold: { name: "강철톤", dexId: 208, slug: "steelix" },
      diamond: { name: "강철톤(이로치)", dexId: 208, slug: "steelix", shiny: true }
    }
  },
  {
    id: "chansey", gen: 1, evoCount: 2, startTier: "silver", scaleMode: "cooldown", type: "노말", size: 3, cd: 6.6, cdByTier: { silver: 6.6, gold: 5.3, diamond: 4.1 }, heal: 175, shield: 95, cond: "3칸 수호신 · 아군 트레이너 회복 시 방어막 +35 추가 획득",
    stages: {
      silver: { name: "럭키", dexId: 113, slug: "chansey" },
      gold: { name: "해피너스", dexId: 242, slug: "blissey" },
      diamond: { name: "해피너스(이로치)", dexId: 242, slug: "blissey", shiny: true }
    }
  },
  {
    id: "snorlax", gen: 1, evoCount: 1, startTier: "gold", scaleMode: "cooldown", type: "노말", size: 3, cd: 7.0, cdByTier: { gold: 7.0, diamond: 5.3 }, shield: 165, heal: 130, reloadAmmo: 1, cond: "아군 탄약 기물 +1 재충전 + 초대형 방어/회복",
    stages: {
      gold: { name: "잠만보", dexId: 143, slug: "snorlax" },
      diamond: { name: "잠만보(이로치)", dexId: 143, slug: "snorlax", shiny: true }
    }
  },
  {
    id: "lapras", gen: 1, evoCount: 1, startTier: "gold", scaleMode: "cooldown", type: "얼음", size: 3, cd: 6.0, cdByTier: { gold: 6.0, diamond: 4.4 }, dmg: 145, freeze: 1.2, cond: "아군이 적 기물 빙결 유발 시 이 기물 충전 +0.75s",
    stages: {
      gold: { name: "라프라스", dexId: 131, slug: "lapras" },
      diamond: { name: "라프라스(이로치)", dexId: 131, slug: "lapras", shiny: true }
    }
  },
  {
    id: "mewtwo", gen: 1, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "에스퍼", size: 3, cd: 5.5, crit: 0.25, dmg: 245, shield: 120, rankType: "self", rankDmg: 30, cond: "매 발동 자가 피해 +30 영구 성장",
    stages: { legendary: { name: "뮤츠", dexId: 150, slug: "mewtwo" } }
  },
  {
    id: "ho_oh", gen: 2, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "불꽃", size: 3, cd: 30.0, heal: 320, burn: 45, reviveAlly: 1, revivePassiveChargeRatio: 0.75, destroyCharge: 10.0, immuneDestroy: true, gimmickTag: "재생", cond: "[파괴 면역] · 파괴된 아군 1기 [재생] · 패시브: 아군 [재생] 시 쿨 75% 충전 / 아군 [파괴] 시 +10s 충전",
    stages: { legendary: { name: "칠색조", dexId: 250, slug: "ho-oh" } }
  },
  {
    id: "groudon", gen: 3, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "바위", size: 3, cd: 5.8, dmg: 220, shield: 110, burn: 20, startWeather: "sun", setWeather: "sun", gimmickTag: "쾌청", cond: "가뭄 · 전투 시작 및 발동 시 쾌청 전개",
    stages: { legendary: { name: "그란돈", dexId: 383, slug: "groudon" } }
  },
  {
    id: "kyogre", gen: 3, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "물", size: 3, cd: 5.6, dmg: 145, heal: 90, multicast: 1, startWeather: "rain", setWeather: "rain", gimmickTag: "비", cond: "잔비 · 전투 시작 및 발동 시 비 전개 · 2연타",
    stages: { legendary: { name: "가이오가", dexId: 382, slug: "kyogre" } }
  },
  {
    id: "rayquaza", gen: 3, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "드래곤", size: 3, cd: 5.4, crit: 0.30, dmg: 185, clearWeather: true, cond: "에어록 · 전장 날씨 즉시 소멸 (날씨 제거 시 +1.0s 충전 / 무날씨 시 +1연타)",
    stages: { legendary: { name: "레쿠쟈", dexId: 384, slug: "rayquaza" } }
  },
  {
    id: "giratina", gen: 4, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "고스트", size: 3, cd: 5.4, dmg: 225, shield: 95, distortionWorld: true, gimmickTag: "반전세계", cond: "[반전세계] 이 기물에 적용되는 모든 기물 효과 반전",
    stages: { legendary: { name: "기라티나", dexId: 487, slug: "giratina" } }
  },
  {
    id: "dialga", gen: 4, evoCount: 0, startTier: "legendary", scaleMode: "output", type: "드래곤", size: 3, cd: 5.8, dmg: 195, teamCharge: 1.2, slow: 2.0, slowTargets: 2, gimmickTag: "감속", cond: "아군 전체 쿨 +1.2s 충전 · 적 2기 [감속] 2.0s",
    stages: { legendary: { name: "디아루가", dexId: 483, slug: "dialga" } }
  }
];

function resolveStage(card, tier) {
  const order = ["bronze", "silver", "gold", "diamond", "legendary"];
  const idx = order.indexOf(tier);
  for (let i = idx; i >= 0; i--) {
    if (card.stages[order[i]]) return card.stages[order[i]];
  }
  return Object.values(card.stages)[0];
}

function tierCost(tier) {
  return { bronze: 3, silver: 4, gold: 6, diamond: 8, legendary: 9 }[tier] || 4;
}

function spriteUrlsForStage(card, tier, teraActive) {
  if (card.itemSlug) {
    const itemUrl = `https://img.pokemondb.net/sprites/items/${card.itemSlug}.png`;
    const itemFb = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${card.itemSlug}.png`;
    return { primary: itemUrl, fallback: itemFb, artwork: itemFb };
  }
  const st = resolveStage(card, tier);
  const shiny = !!st.shiny || !!teraActive;
  const mode = shiny ? "shiny" : "normal";
  const artBase = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork";
  return {
    primary: `https://img.pokemondb.net/sprites/black-white/anim/${mode}/${st.slug}.gif`,
    fallback: shiny
      ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/shiny/${st.dexId}.png`
      : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/${st.dexId}.png`,
    artwork: shiny ? `${artBase}/shiny/${st.dexId}.png` : `${artBase}/${st.dexId}.png`
  };
}

const TIER_COND_UPGRADE = {
  charmander: {
    bronze: { cond: "아군이 상대에게 화상 부여 시 이 기물 충전 +0.3s", charge: 0.3 },
    silver: { cond: "아군이 상대에게 화상 부여 시 이 기물 충전 +0.45s", charge: 0.45 },
    gold: { cond: "리자몽 연소 · 아군이 화상 부여 시 이 기물 충전 +0.65s", charge: 0.65 },
    diamond: { cond: "리자몽(이로치) · 아군이 화상 부여 시 이 기물 충전 +0.9s", charge: 0.9 }
  },
  pikachu: {
    bronze: { cond: "피츄 · 인접 아군 기물 발동 시 이 기물 충전 +0.35s", charge: 0.35 },
    silver: { cond: "피카츄 · 인접 아군 기물 발동 시 이 기물 충전 +0.5s", charge: 0.5 },
    gold: { cond: "라이츄 연쇄 · 인접 아군 기물 발동 시 이 기물 충전 +0.75s", charge: 0.75 },
    diamond: { cond: "라이츄(이로치) · 인접 아군 기물 발동 시 이 기물 충전 +1.0s", charge: 1.0 }
  },
  riolu: {
    silver: { cond: "인접 아군 기물 발동 시 이 기물 충전 +0.4s", charge: 0.4 },
    gold: { cond: "루카리오 파동 · 인접 아군 기물 발동 시 이 기물 충전 +0.65s", charge: 0.65 },
    diamond: { cond: "루카리오(이로치) · 인접 아군 기물 발동 시 이 기물 충전 +0.9s", charge: 0.9 }
  },
  onix: {
    silver: { cond: "3칸 철벽 · 아군이 방어막 획득 시 이 기물 충전 +0.6s", charge: 0.6 },
    gold: { cond: "강철톤 철벽 · 아군이 방어막 획득 시 이 기물 충전 +0.85s", charge: 0.85 },
    diamond: { cond: "강철톤(이로치) · 아군이 방어막 획득 시 이 기물 충전 +1.15s", charge: 1.15 }
  },
  chansey: {
    silver: { cond: "3칸 수호신 · 아군 트레이너 회복 시 방어막 +35 추가", shieldBonus: 35 },
    gold: { cond: "해피너스 보강 · 아군 트레이너 회복 시 방어막 +60 추가", shieldBonus: 60 },
    diamond: { cond: "해피너스(이로치) · 아군 트레이너 회복 시 방어막 +90 추가", shieldBonus: 90 }
  },
  machop: {
    bronze: { cond: "아군 트레이너 HP 피격 시 이 기물 충전 +0.35s & 자가 피해 성장", charge: 0.35 },
    silver: { cond: "아군 트레이너 HP 피격 시 이 기물 충전 +0.55s & 자가 피해 성장", charge: 0.55 },
    gold: { cond: "괴력몬 근성 · 아군 트레이너 HP 피격 시 충전 +0.8s & 자가 피해 성장", charge: 0.8 },
    diamond: { cond: "괴력몬(이로치) · 아군 트레이너 HP 피격 시 충전 +1.05s & 자가 피해 성장", charge: 1.05 }
  },
  lapras: {
    gold: { cond: "아군이 적 기물 빙결 유발 시 이 기물 충전 +0.75s", charge: 0.75 },
    diamond: { cond: "라프라스(이로치) · 아군이 적 기물 빙결 유발 시 이 기물 충전 +1.1s", charge: 1.1 }
  }
};

// 6시 PvP 아키타입 고스트 덱 풀 (일차에 따라 티어·전설 자동 스케일링)
const PVP_GHOST_ARCHETYPES = [
  { name: "관동 화상 연소 덱", passives: ["heat_rock", "magmarizer"], units: ["charmander", "cyndaquil", "ninetales", "voltorb"], legend: "groudon" },
  { name: "성도 혼란 교란 덱", passives: ["bright_powder", "eviolite"], units: ["zubat", "abra", "gastly", "sableye"], legend: "darkrai" },
  { name: "신오 감속 템포 덱", passives: ["metronome", "quick_claw"], units: ["mareep", "pikachu", "ralts", "riolu"], legend: "dialga" },
  { name: "관동 빙결 통제 덱", passives: ["icy_rock", "eviolite"], units: ["snover", "lapras", "rotom", "squirtle"], legend: "articuno" },
  { name: "호연 철벽 요새 덱", passives: ["smooth_rock", "eviolite"], units: ["aron", "onix", "geodude", "chansey"], legend: "mewtwo" },
  { name: "비 속공 연타 덱", passives: ["damp_rock", "wide_lens"], units: ["poliwag", "totodile", "marill", "pikachu"], legend: "kyogre" },
  { name: "모래바람 폭딜 덱", passives: ["smooth_rock", "choice_band"], units: ["larvitar", "gible", "machop", "rattata"], legend: "rayquaza" },
  { name: "반전 자해·파괴 덱", passives: ["flame_orb", "revive_herb"], units: ["teddiursa", "cyndaquil", "voltorb", "bulbasaur"], legend: "giratina" }
];

const GLOSSARY_ENTRIES = [
  // 등급 · 기본 규칙
  { id: "고유 전설", cat: "rule", label: "레전더리 (고유 전설)", target: "등급 규칙", desc: "합성·제작·업그레이드·강등이 불가능하며, 보스 조우 등으로만 획득하는 고유 등급입니다." },
  { id: "출력 강화형", cat: "rule", label: "출력 강화형", target: "성장 방식", desc: "티어가 올라도 쿨타임은 고정되고 피해·방어막·회복·상태이상 수치가 크게 증가합니다." },
  { id: "쿨타임 단축형", cat: "rule", label: "쿨타임 단축형", target: "성장 방식", desc: "티어가 오를수록 쿨타임이 눈에 띄게 짧아져 발동 회전율이 빨라집니다." },
  { id: "테라스탈", cat: "rule", label: "테라스탈 (인챈트)", target: "기물 강화", desc: "기물에 추가 속성을 부여합니다. 해당 스탯이 없는 기물에도 화상·맹독·방어막·급소·혼란·쿨가속을 직접 추가합니다." },

  // 트레이너 본체 대상
  { id: "화상", cat: "trainer", label: "화상 (Burn)", target: "트레이너 본체", desc: "상대 트레이너 본체에 누적됩니다. 0.5초마다 현재 수치만큼 피해(방어막에는 50% 효율)를 입히고 스택이 1 감소합니다." },
  { id: "맹독", cat: "trainer", label: "맹독 (Poison)", target: "트레이너 본체", desc: "상대 트레이너 본체에 누적됩니다. 1.0초마다 방어막을 무시하고 현재 수치만큼 실제 HP 피해를 입히며 감소하지 않습니다." },
  { id: "방어막", cat: "trainer", label: "방어막 (Shield)", target: "트레이너 본체", desc: "트레이너 HP보다 먼저 피해를 흡수합니다. 일반·혼란 피해는 100%, 화상은 50% 효율로 막으며 맹독은 막지 못합니다." },
  { id: "회복", cat: "trainer", label: "회복 (Heal)", target: "트레이너 본체", desc: "아군 트레이너의 잃은 HP를 회복하며, 직접 회복 시 본체에 걸린 화상과 맹독을 각각 1씩 해독합니다." },
  { id: "자해", cat: "trainer", label: "자해 (Self-Harm)", target: "트레이너 본체", desc: "발동 시 아군 트레이너의 HP를 소모하거나 본체에 화상을 거는 대신 높은 화력이나 스탯 성장을 얻습니다." },

  // 기물 대상
  { id: "혼란", cat: "unit", label: "혼란 (Confusion)", target: "기물 · 조건부 반감", desc: "미적용 기물에는 1배, 이미 혼란 상태인 기물에는 0.5배로 누적됩니다. 기물 발동 시 소유자 본체에 현재 수치만큼 자해 피해(방어막 흡수)를 입힌 뒤 스택이 절반(⌊N/2⌋)으로 줄어듭니다." },
  { id: "빙결", cat: "unit", label: "빙결 (Freeze)", target: "기물 대상", desc: "지정 시간 동안 대상 기물의 쿨타임 진행을 완전히 정지시킵니다." },
  { id: "감속", cat: "unit", label: "감속 (Slow)", target: "기물 대상", desc: "지정 시간 동안 대상 기물의 쿨타임 진행 속도를 0.5배로 늦춥니다." },
  { id: "가속", cat: "unit", label: "가속 (Haste)", target: "기물 대상", desc: "지정 시간 동안 대상 기물의 쿨타임 진행 속도를 2배로 끌어올립니다." },
  { id: "충전", cat: "unit", label: "충전 (Charge)", target: "기물 대상", desc: "대상 기물의 쿨타임 진행도를 즉시 지정 초만큼 채워 발동을 앞당깁니다." },
  { id: "정화", cat: "unit", label: "정화 (Cleanse)", target: "본체 + 기물", desc: "아군 트레이너 본체의 화상·맹독을 모두 제거하고, 아군 기물의 빙결·감속·혼란을 해제합니다." },
  { id: "면역", cat: "unit", label: "상태이상 면역", target: "기물 대상", desc: "이 기물은 빙결·감속·혼란의 영향을 받지 않습니다." },
  { id: "파괴", cat: "unit", label: "파괴 (Destroy)", target: "기물 대상", desc: "해당 전투가 끝날 때까지 기물이 보드에서 이탈(비활성화)됩니다. 파괴 시 추가 효과는 각 기물의 고유 설명을 따릅니다." },
  { id: "파괴 면역", cat: "unit", label: "파괴 면역", target: "기물 대상", desc: "전투 중 아군·상대의 어떤 효과로도 이 기물은 [파괴]되지 않습니다." },
  { id: "재생", cat: "unit", label: "재생 (Revive)", target: "기물 대상", desc: "전투 중 [파괴]되어 이탈한 아군 기물을 보드로 복귀시킵니다. 기본 복귀 시 쿨타임은 0%이며, 칠색조가 보드에 있으면 모든 [재생] 기물의 쿨타임이 75% 충전됩니다." },
  { id: "탄약", cat: "unit", label: "탄약 (Ammo)", target: "기물 대상", desc: "정해진 횟수만큼만 발동할 수 있는 자원입니다. 잠만보의 보충이나 포인트업 도핑약으로 늘릴 수 있습니다." },

  // 고유 · 환경 규칙
  { id: "반전세계", cat: "special", label: "반전세계 (기라티나 고유)", target: "기물 효과 반전", desc: "기라티나 본인에게 들어오는 모든 기물 대상 효과(아군 버프 포함)의 방향이 뒤집힙니다. (빙결→충전 / 감속↔가속 / 혼란→트레이너 HP 회복 / 충전→역충전)" },
  { id: "날씨", cat: "special", label: "날씨 (Weather)", target: "공유 전장 환경", desc: "전장 전체에 1개의 날씨가 공유되며 새 날씨 전개 시 덮어씌워집니다. (☀ 쾌청: 피해·화상 +25% / 🌧 비: 물·전기 쿨속도 1.25배 / 🌪 모래바람: 방어막 +25% / ❄ 눈: 얼음 피해 +20% · 빙결 +0.4s)" },
  { id: "시공의 균열", cat: "special", label: "시공의 균열", target: "전투 시간 제한", desc: "전투 시작 20초에 예고되고 30초부터 개방됩니다. 0.25초마다 양측 트레이너에게 점점 커지는 피해(방어막 우선 흡수)를 입히며, 60초까지 생존 시 플레이어 승리로 종료됩니다." }
];

const GIMMICK_GLOSSARY = Object.fromEntries(GLOSSARY_ENTRIES.map(e => [e.id, e.desc]));
