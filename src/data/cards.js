const TIERS = ["bronze", "silver", "gold", "diamond", "legendary"];
const TIER_LABEL = { bronze: "브론즈", silver: "실버", gold: "골드", diamond: "다이아", legendary: "레전더리" };
const ALL_TYPES = ["불꽃", "물", "풀", "전기", "바위", "얼음", "고스트", "격투", "에스퍼", "드래곤", "비행", "노말"];

const TRAINER_PRESETS = [
  { id: "red", name: "관동 레드", role: "3대 속성·가속 엔진", types: ["불꽃", "물", "풀", "전기"] },
  { id: "lance", name: "챔피언 목호", role: "고체급·선공 폭딜", types: ["드래곤", "비행", "불꽃", "물"] },
  { id: "agatha", name: "사천왕 국화", role: "맹독·방해·성장", types: ["고스트", "에스퍼", "격투"] },
  { id: "lorelei", name: "사천왕 칸나", role: "빙결·방어막 통제", types: ["얼음", "물", "에스퍼"] },
  { id: "bruno", name: "사천왕 시바", role: "모래바람·근성 반격", types: ["바위", "격투", "노말"] }
];

const TERA_TYPES = [
  { id: "none", label: "없음" },
  { id: "fire", label: "불꽃 (+20% 화상)" },
  { id: "poison", label: "독 (+15% 맹독)" },
  { id: "steel", label: "강철 (+40% 방어)" },
  { id: "fighting", label: "격투 (+50% 급소)" },
  { id: "ghost", label: "고스트 (방해 면역)" }
];

const PASSIVES = [
  { id: "heat_rock", name: "뜨거운바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/heat-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/heat-rock.png", desc: "내 보드 쾌청 8초 발동" },
  { id: "damp_rock", name: "축축한바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/damp-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/damp-rock.png", desc: "내 보드 비 8초 + 물/전기 가속" },
  { id: "smooth_rock", name: "보송보송바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/smooth-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/smooth-rock.png", desc: "내 보드 모래바람 + 방어막" },
  { id: "icy_rock", name: "차가운바위", cost: 4, img: "https://img.pokemondb.net/sprites/items/icy-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/icy-rock.png", desc: "내 보드 눈 8초 + 빙결 보조" },
  { id: "leftovers", name: "먹다남은음식", cost: 5, img: "https://img.pokemondb.net/sprites/items/leftovers.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/leftovers.png", desc: "4초마다 아군 HP +65 회복" },
  { id: "choice_band", name: "구애머리띠", cost: 5, img: "https://img.pokemondb.net/sprites/items/choice-band.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/choice-band.png", desc: "피해 +25%" },
  { id: "eviolite", name: "진화의휘석", cost: 5, img: "https://img.pokemondb.net/sprites/items/eviolite.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/eviolite.png", desc: "방어막 +35%" }
];

const VITAMINS = [
  { id: "protein", name: "타우린", cost: 3, itemSlug: "protein", stat: "dmg", val: 12, label: "피해 +12 영구" },
  { id: "iron", name: "사포닌", cost: 3, itemSlug: "iron", stat: "shield", val: 15, label: "방어막 +15 영구" },
  { id: "hp_up", name: "맥스업", cost: 3, itemSlug: "hp-up", stat: "heal", val: 15, label: "회복 +15 영구" },
  { id: "dire_hit", name: "크리티컬커터", cost: 3, itemSlug: "dire-hit", stat: "crit", val: 0.05, label: "급소 +5% 영구" }
];

const CARDS = [
  {
    id: "charmander", evoCount: 3, startTier: "bronze", type: "불꽃", size: 2, cd: 3.4, dmg: 65, burn: 16, crit: 0.14, rankType: "none", cond: "화상 부여 시 충전 +0.3s",
    stages: {
      bronze: { name: "파이리", dexId: 4, slug: "charmander" },
      silver: { name: "리자드", dexId: 5, slug: "charmeleon" },
      gold: { name: "리자몽", dexId: 6, slug: "charizard" },
      diamond: { name: "리자몽(이로치)", dexId: 6, slug: "charizard", shiny: true }
    }
  },
  {
    id: "squirtle", evoCount: 3, startTier: "bronze", type: "물", size: 2, cd: 3.2, dmg: 50, shield: 55, crit: 0.10, adjHaste: 1.8,
    stages: {
      bronze: { name: "꼬부기", dexId: 7, slug: "squirtle" },
      silver: { name: "어니부기", dexId: 8, slug: "wartortle" },
      gold: { name: "거북왕", dexId: 9, slug: "blastoise" },
      diamond: { name: "거북왕(이로치)", dexId: 9, slug: "blastoise", shiny: true }
    }
  },
  {
    id: "bulbasaur", evoCount: 3, startTier: "bronze", type: "풀", size: 2, cd: 3.8, heal: 72, poison: 14, crit: 0.10, rankType: "team", rankHeal: 12,
    stages: {
      bronze: { name: "이상해씨", dexId: 1, slug: "bulbasaur" },
      silver: { name: "이상해풀", dexId: 2, slug: "ivysaur" },
      gold: { name: "이상해꽃", dexId: 3, slug: "venusaur" },
      diamond: { name: "이상해꽃(이로치)", dexId: 3, slug: "venusaur", shiny: true }
    }
  },
  {
    id: "pidgey", evoCount: 3, startTier: "bronze", type: "비행", size: 2, cd: 3.3, dmg: 55, crit: 0.18, multicast: 1,
    stages: {
      bronze: { name: "구구", dexId: 16, slug: "pidgey" },
      silver: { name: "피죤", dexId: 17, slug: "pidgeotto" },
      gold: { name: "피죤투", dexId: 18, slug: "pidgeot" },
      diamond: { name: "피죤투(이로치)", dexId: 18, slug: "pidgeot", shiny: true }
    }
  },
  {
    id: "gastly", evoCount: 3, startTier: "bronze", type: "고스트", size: 2, cd: 3.7, dmg: 60, poison: 20, crit: 0.15, immuneCC: true,
    stages: {
      bronze: { name: "고오스", dexId: 92, slug: "gastly" },
      silver: { name: "고우스트", dexId: 93, slug: "haunter" },
      gold: { name: "팬텀", dexId: 94, slug: "gengar" },
      diamond: { name: "팬텀(이로치)", dexId: 94, slug: "gengar", shiny: true }
    }
  },
  {
    id: "machop", evoCount: 3, startTier: "bronze", type: "격투", size: 2, cd: 3.5, dmg: 85, crit: 0.22, rankType: "react_hit", rankDmg: 12, cond: "실제 HP 피격 시 충전 +0.4s",
    stages: {
      bronze: { name: "알통몬", dexId: 66, slug: "machop" },
      silver: { name: "근육몬", dexId: 67, slug: "machoke" },
      gold: { name: "괴력몬", dexId: 68, slug: "machamp" },
      diamond: { name: "괴력몬(이로치)", dexId: 68, slug: "machamp", shiny: true }
    }
  },
  {
    id: "abra", evoCount: 3, startTier: "bronze", type: "에스퍼", size: 2, cd: 3.6, dmg: 62, crit: 0.16, rankType: "adj", rankDmg: 10,
    stages: {
      bronze: { name: "캐이시", dexId: 63, slug: "abra" },
      silver: { name: "윤겔라", dexId: 64, slug: "kadabra" },
      gold: { name: "후딘", dexId: 65, slug: "alakazam" },
      diamond: { name: "후딘(이로치)", dexId: 65, slug: "alakazam", shiny: true }
    }
  },
  {
    id: "dratini", evoCount: 3, startTier: "bronze", type: "드래곤", size: 3, cd: 5.2, dmg: 125, crit: 0.20, rankType: "self", rankDmg: 22,
    stages: {
      bronze: { name: "미뇽", dexId: 147, slug: "dratini" },
      silver: { name: "신뇽", dexId: 148, slug: "dragonair" },
      gold: { name: "망나뇽", dexId: 149, slug: "dragonite" },
      diamond: { name: "망나뇽(이로치)", dexId: 149, slug: "dragonite", shiny: true }
    }
  },
  {
    id: "pikachu", evoCount: 2, startTier: "silver", type: "전기", size: 1, cd: 2.5, dmg: 52, crit: 0.18, cond: "인접 발동 시 충전 +0.5s",
    stages: {
      silver: { name: "피카츄", dexId: 25, slug: "pikachu" },
      gold: { name: "라이츄", dexId: 26, slug: "raichu" },
      diamond: { name: "라이츄(이로치)", dexId: 26, slug: "raichu", shiny: true }
    }
  },
  {
    id: "geodude", evoCount: 2, startTier: "silver", type: "바위", size: 1, cd: 3.0, dmg: 56, shield: 38, crit: 0.10, rankType: "self", rankDmg: 10, rankShield: 8,
    stages: {
      silver: { name: "데구리", dexId: 75, slug: "graveler" },
      gold: { name: "딱구리", dexId: 76, slug: "golem" },
      diamond: { name: "딱구리(이로치)", dexId: 76, slug: "golem", shiny: true }
    }
  },
  {
    id: "magikarp", evoCount: 2, startTier: "silver", type: "물", size: 2, cd: 3.9, dmg: 85, crit: 0.16, rankType: "react_haste", rankDmg: 16,
    stages: {
      silver: { name: "잉어킹", dexId: 129, slug: "magikarp" },
      gold: { name: "갸라도스", dexId: 130, slug: "gyarados" },
      diamond: { name: "갸라도스(이로치)", dexId: 130, slug: "gyarados", shiny: true }
    }
  },
  {
    id: "onix", evoCount: 2, startTier: "silver", type: "바위", size: 2, cd: 4.1, dmg: 48, shield: 90, crit: 0.08, cond: "방어막 획득 시 충전 +0.6s",
    stages: {
      silver: { name: "롱스톤", dexId: 95, slug: "onix" },
      gold: { name: "강철톤", dexId: 208, slug: "steelix" },
      diamond: { name: "강철톤(이로치)", dexId: 208, slug: "steelix", shiny: true }
    }
  },
  {
    id: "shellder", evoCount: 2, startTier: "silver", type: "얼음", size: 2, cd: 4.5, dmg: 54, shield: 45, crit: 0.16, multicast: 1,
    stages: {
      silver: { name: "셀러", dexId: 90, slug: "shellder" },
      gold: { name: "파르셀", dexId: 91, slug: "cloyster" },
      diamond: { name: "파르셀(이로치)", dexId: 91, slug: "cloyster", shiny: true }
    }
  },
  {
    id: "chansey", evoCount: 2, startTier: "silver", type: "노말", size: 2, cd: 4.4, heal: 120, shield: 60, crit: 0.08, cond: "회복 시 방어막 +25",
    stages: {
      silver: { name: "럭키", dexId: 113, slug: "chansey" },
      gold: { name: "해피너스", dexId: 242, slug: "blissey" },
      diamond: { name: "해피너스(이로치)", dexId: 242, slug: "blissey", shiny: true }
    }
  },
  {
    id: "lapras", evoCount: 1, startTier: "gold", type: "얼음", size: 2, cd: 4.0, dmg: 86, freeze: 1.1, crit: 0.12, cond: "빙결 유발 시 충전 +0.8s",
    stages: {
      gold: { name: "라프라스", dexId: 131, slug: "lapras" },
      diamond: { name: "라프라스(이로치)", dexId: 131, slug: "lapras", shiny: true }
    }
  },
  {
    id: "mewtwo", evoCount: 0, startTier: "legendary", type: "에스퍼", size: 3, cd: 4.8, dmg: 160, shield: 75, crit: 0.26, rankType: "self", rankDmg: 26,
    stages: { legendary: { name: "뮤츠", dexId: 150, slug: "mewtwo" } }
  },
  {
    id: "articuno", evoCount: 0, startTier: "legendary", type: "얼음", size: 2, cd: 4.2, dmg: 100, freeze: 1.4, crit: 0.15,
    stages: { legendary: { name: "프리져", dexId: 144, slug: "articuno" } }
  },
  {
    id: "sitrus_berry", evoCount: 2, startTier: "bronze", type: "열매", size: 1, cd: 5.0, heal: 180, ammo: 1, crit: 0.05, itemSlug: "sitrus-berry",
    stages: { bronze: { name: "자뭉열매" }, silver: { name: "자뭉열매+" }, gold: { name: "자뭉열매++" }, diamond: { name: "자뭉열매(특제)" } }
  },
  {
    id: "lum_berry", evoCount: 2, startTier: "bronze", type: "열매", size: 1, cd: 4.8, heal: 110, ammo: 1, crit: 0.05, cleanse: true, itemSlug: "lum-berry",
    stages: { bronze: { name: "리샘열매" }, silver: { name: "리샘열매+" }, gold: { name: "리샘열매++" }, diamond: { name: "리샘열매(특제)" } }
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
    return {
      primary: `https://img.pokemondb.net/sprites/items/${card.itemSlug}.png`,
      fallback: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${card.itemSlug}.png`
    };
  }
  const st = resolveStage(card, tier);
  const shiny = !!st.shiny || !!teraActive;
  const mode = shiny ? "shiny" : "normal";
  return {
    primary: `https://img.pokemondb.net/sprites/black-white/anim/${mode}/${st.slug}.gif`,
    fallback: shiny
      ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/shiny/${st.dexId}.png`
      : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/${st.dexId}.png`
  };
}
