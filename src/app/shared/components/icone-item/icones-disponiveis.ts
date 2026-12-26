/**
 * Ícones que existem em `public/itens-icones`, como "autor/nome". Gerada junto com os arquivos:
 * fora dela vale o ícone da categoria, e nunca aparece um quadrado cheio por arquivo que falta.
 */
const POR_AUTOR = {
  'carl-olsen':
    'crossbow',
  'caro-asercion':
    'mountain-climbing round-potion',
  'darkzaitzev':
    'smoke-bomb',
  'delapouite':
    'abdominal-armor ample-dress backpack barracks-tent blanket bo bottled-shadow bow-arrow ' +
    'bow-string brass-knuckles caltrops camp-cooking-pot camping-tent cape carnival-mask ' +
    'chalk-outline-murder chest-armor crescent-staff crowbar dart diamond-ring first-aid-kit ' +
    'fishing-pole flail flanged-mace flint-spark fur-shirt gloves griffin-shield hand-bandage ' +
    'hand-wing health-potion heart-armor heart-necklace herbs-bundle holy-water honey-jar ' +
    'hunting-bolas jewel-crown leather-armor light-backpack lockpicks lunar-wand magic-potion ' +
    'mortar ninja-armor oil-can old-lantern plain-arrow power-ring prayer-beads ring ring-mould ' +
    'robber-mask roman-shield rope-coil saddle sharp-axe sleeping-bag sling spell-book ' +
    'stone-pile sword-brandish thor-hammer toolbox torch travel-dress two-handed-sword ' +
    'vampire-cape viking-shield war-axe warhammer waterskin whistle winged-scepter wood-club',
  'lorc':
    'armor-vest arrow-flights bandage-roll battle-axe boots broadhead-arrow broadsword ' +
    'bubbling-flask campfire candle-light checked-shield compass crown crystal-shine ' +
    'curvy-knife dripping-knife dripping-sword evil-book fairy-wand fire-axe fire-bottle ' +
    'fire-ring flaming-arrow flat-hammer gem-pendant grapple halberd hammer-drop heart-bottle ' +
    'heavy-arrow holy-symbol lantern lightning-bow lyre mail-shirt mailed-fist meat ' +
    'mirror-mirror nails open-book plain-dagger pocket-bow pointy-sword poison-bottle ' +
    'potion-ball quill-ink reaper-scythe robe sacrificial-dagger scale-mail scales scythe ' +
    'shining-sword skull-mask smoking-orb spears spiked-armor spyglass square-bottle ' +
    'standing-potion trident visored-helm walking-boot whip wing-cloak winged-arrow wingfoot ' +
    'wizard-staff wolf-trap wood-axe',
  'lucasms':
    'cloak',
  'sbed':
    'shield vial',
  'willdabeast':
    'chain-mail orb-wand round-shield',
};

export const ICONES_DISPONIVEIS = new Set<string>(
  Object.entries(POR_AUTOR).flatMap(([autor, nomes]) => nomes.split(' ').map((nome) => `${autor}/${nome}`)),
);
