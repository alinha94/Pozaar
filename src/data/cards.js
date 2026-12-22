const TIERS = ["bronze", "silver", "gold", "diamond", "legendary"];
const TIER_LABEL = { bronze: "브론즈", silver: "실버", gold: "골드", diamond: "다이아", legendary: "레전더리" };
const TERA_TYPES = [
  { id: "none", label: "없음" },
  { id: "fire", label: "불꽃 (+20% 화상)" },
  { id: "poison", label: "독 (+15% 맹독)" },
  { id: "steel", label: "강철 (+40% 방어)" },
  { id: "fighting", label: "격투 (+50% 급소)" },
  { id: "ghost", label: "고스트 (방해 면역)" },
  { id: "stellar", label: "스텔라 (+1 연속발동)" }
];

const PASSIVES = [
  { id: "heat_rock", name: "뜨거운바위", img: "https://img.pokemondb.net/sprites/items/heat-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/heat-rock.png", desc: "내 보드 쾌청 8초 발동" },
  { id: "damp_rock", name: "축축한바위", img: "https://img.pokemondb.net/sprites/items/damp-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/damp-rock.png", desc: "내 보드 비 8초 + 물/전기 가속" },
  { id: "smooth_rock", name: "보송보송바위", img: "https://img.pokemondb.net/sprites/items/smooth-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/smooth-rock.png", desc: "내 보드 모래바람 + 방어막" },
  { id: "icy_rock", name: "차가운바위", img: "https://img.pokemondb.net/sprites/items/icy-rock.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/icy-rock.png", desc: "내 보드 눈 8초 + 빙결 보조" },
  { id: "leftovers", name: "먹다남은음식", img: "https://img.pokemondb.net/sprites/items/leftovers.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/leftovers.png", desc: "4초마다 아군 HP +65 회복" },
  { id: "choice_band", name: "구애머리띠", img: "https://img.pokemondb.net/sprites/items/choice-band.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/choice-band.png", desc: "피해 +25%" },
  { id: "eviolite", name: "진화의휘석", img: "https://img.pokemondb.net/sprites/items/eviolite.png", fallback: "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/eviolite.png", desc: "방어막 +35%" }
];

const CARDS = [
  { id: "charmander", dexId: 6, slug: "charizard", name: "리자몽", type: "불꽃", size: 2, cost: 4, cd: 3.4, dmg: 70, burn: 16, crit: 0.14, rankType: "none", cond: "화상 시 추가타격", desc: "불꽃 화상과 직격 피해를 누적합니다." },
  { id: "squirtle", dexId: 9, slug: "blastoise", name: "거북왕", type: "물", size: 2, cost: 4, cd: 3.2, dmg: 52, shield: 55, crit: 0.10, adjHaste: 1.8, desc: "양옆 아군에게 가속을 부여합니다." },
  { id: "pikachu", dexId: 25, slug: "pikachu", name: "피카츄", type: "전기", size: 1, cost: 3, cd: 2.5, dmg: 44, crit: 0.18, cond: "인접 발동 시 충전 0.5s", desc: "비 날씨에서 연속 발동이 강화됩니다." },
  { id: "onix", dexId: 208, slug: "steelix", name: "강철톤", type: "바위", size: 2, cost: 4, cd: 4.1, dmg: 48, shield: 90, crit: 0.08, cond: "방어막 획득 시 충전 0.6s", desc: "모래바람과 궁합이 좋은 수비 기물." },
  { id: "geodude", dexId: 76, slug: "golem", name: "딱구리", type: "바위", size: 1, cost: 3, cd: 3.0, dmg: 50, shield: 30, crit: 0.10, rankType: "self", rankDmg: 10, rankShield: 8, desc: "자기 성장형: 발동마다 스탯 누적." },
  { id: "alakazam", dexId: 65, slug: "alakazam", name: "후딘", type: "에스퍼", size: 2, cost: 4, cd: 3.6, dmg: 65, crit: 0.16, rankType: "adj", rankDmg: 10, desc: "팀 버퍼: 양옆 아군 피해 랭크업." },
  { id: "venusaur", dexId: 3, slug: "venusaur", name: "이상해꽃", type: "풀", size: 2, cost: 4, cd: 3.8, heal: 75, poison: 14, crit: 0.10, rankType: "team", rankHeal: 12, desc: "팀 버퍼: 아군 전체 회복·맹독 성장." },
  { id: "gyarados", dexId: 130, slug: "gyarados", name: "갸라도스", type: "물", size: 2, cost: 5, cd: 3.9, dmg: 85, crit: 0.16, rankType: "react_haste", rankDmg: 16, desc: "반응형 성장: 아군 가속 시 피해 증가." },
  { id: "machamp", dexId: 68, slug: "machamp", name: "괴력몬", type: "격투", size: 2, cost: 4, cd: 3.5, dmg: 90, crit: 0.22, rankType: "react_hit", rankDmg: 12, cond: "실제 HP 피격 시 충전 0.4s", desc: "근성 판정: 실피해 시 반격 템포." },
  { id: "dragonite", dexId: 149, slug: "dragonite", name: "망나뇽", type: "드래곤", size: 3, cost: 6, cd: 5.2, dmg: 140, crit: 0.20, rankType: "self", rankDmg: 22, desc: "대형 왕귀형: 용의춤 랭크업." },
  { id: "mewtwo", dexId: 150, slug: "mewtwo", name: "뮤츠", type: "에스퍼", size: 3, cost: 8, cd: 4.8, dmg: 155, shield: 70, crit: 0.26, tier: "legendary", rankType: "self", rankDmg: 26, desc: "레전더리 스노우볼 에이스." },
  { id: "articuno", dexId: 144, slug: "articuno", name: "프리져", type: "얼음", size: 2, cost: 7, cd: 4.2, dmg: 95, freeze: 1.4, crit: 0.15, tier: "legendary", desc: "레전더리: 광역 빙결 제어." },
  { id: "lapras", dexId: 131, slug: "lapras", name: "라프라스", type: "얼음", size: 2, cost: 5, cd: 4.0, dmg: 72, freeze: 1.1, crit: 0.12, cond: "빙결 유발 시 충전 0.8s", desc: "눈 날씨 시너지 엔진." },
  { id: "gengar", dexId: 94, slug: "gengar", name: "팬텀", type: "고스트", size: 2, cost: 5, cd: 3.7, dmg: 62, poison: 22, crit: 0.15, immuneCC: true, desc: "방해 면역 + 맹독." },
  { id: "chansey", dexId: 113, slug: "chansey", name: "럭키", type: "노말", size: 2, cost: 4, cd: 4.4, heal: 120, shield: 60, crit: 0.08, cond: "회복 시 방어막 +25", desc: "먹다남은음식 회복과 연동." },
  { id: "cloyster", dexId: 91, slug: "cloyster", name: "파르셀", type: "얼음", size: 2, cost: 5, cd: 4.5, dmg: 54, shield: 45, crit: 0.16, multicast: 1, desc: "연속 발동 2연타 (0.25s 간격)." },
  { id: "pidgeot", dexId: 18, slug: "pidgeot", name: "피죤투", type: "비행", size: 2, cost: 4, cd: 3.3, dmg: 58, crit: 0.18, multicast: 1, desc: "선공 템포 + 2연타." },
  { id: "sitrus_berry", dexId: 0, itemSlug: "sitrus-berry", name: "자뭉열매", type: "열매", size: 1, cost: 2, cd: 5.0, heal: 180, ammo: 1, crit: 0.05, desc: "1칸 PP(1) 회복 열매." },
  { id: "lum_berry", dexId: 0, itemSlug: "lum-berry", name: "리샘열매", type: "열매", size: 1, cost: 2, cd: 4.8, heal: 110, ammo: 1, crit: 0.05, cleanse: true, desc: "1칸 PP(1) 정화·회복 열매." }
];

function spriteUrls(card, shiny) {
  if (card.itemSlug) {
    return {
      primary: `https://img.pokemondb.net/sprites/items/${card.itemSlug}.png`,
      fallback: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${card.itemSlug}.png`
    };
  }
  const mode = shiny ? "shiny" : "normal";
  return {
    primary: `https://img.pokemondb.net/sprites/black-white/anim/${mode}/${card.slug}.gif`,
    fallback: shiny
      ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/shiny/${card.dexId}.png`
      : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/${card.dexId}.png`
  };
}
