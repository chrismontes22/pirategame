// What each creature is made of: drives impact debris, blood/ichor, ground stains and the
// hit/kill sound families (see render/effects.js impact() and kill()).
export const MATERIALS = {
  flesh: { blood: ['#b81e24', '#e03028', '#8a141c'], stain: '#5a0e12', chips: ['#9c3228', '#5e1a18'], hit: 'hitFlesh', kill: 'killFlesh', spark: '#ffd2a8' },
  rot:   { blood: ['#3c8a50', '#58c468', '#2a5a38'], stain: '#203a22', chips: ['#589460', '#88c488', '#466a44'], hit: 'hitFlesh', kill: 'killFlesh', mist: '#52ff88' },
  shell: { blood: ['#d4b880', '#a89058'], stain: '#5e5438', chips: ['#e85838', '#bf3424', '#f4a878'], hit: 'hitBone', kill: 'killBone', spark: '#fff0cc' },
  bone:  { dust: 'rgba(224,214,186,0.65)', chips: ['#f6eed8', '#dcd0b4', '#b8ac8e'], hit: 'hitBone', kill: 'killBone', spark: '#ffffff', mist: '#4eff8a' },
  ether: { mist: '#58ffd8', hit: 'hitEthereal', kill: 'killEthereal', glow: '#64ffe0' },
  goo:   { blood: ['#7a58d8', '#46a8e8', '#a888ff'], stain: '#3a2c70', hit: 'hitFlesh', kill: 'killFlesh', glow: '#8ae8ff' },
  stone: { dust: 'rgba(92,84,78,0.65)', chips: ['#706662', '#443e3c', '#90847e'], hit: 'hitStone', kill: 'killStone', spark: '#ffe098' },
  magma: { dust: 'rgba(72,56,48,0.6)', chips: ['#3e302c', '#6a483a'], embers: '#ff9a2e', hit: 'hitStone', kill: 'killStone', spark: '#ffc460', glow: '#ff8a28' },
  metal: { blood: ['#b81e24', '#e03028'], stain: '#5a0e12', chips: ['#a8b8cc', '#6a7888'], hit: 'hitMetal', kill: 'killFlesh', spark: '#fff4c8' },
  gold:  { chips: ['#ffd448', '#ffe880', '#c88c24'], dust: 'rgba(240,196,72,0.45)', hit: 'hitMetal', kill: 'killBone', spark: '#fff8c8', glow: '#ffe052' },
  wood:  { dust: 'rgba(168,140,98,0.55)', chips: ['#a47848', '#785430', '#c89a64'], hit: 'hitBone', kill: 'killBone', spark: '#ffe8b8' },
};

export const ENEMY_MATERIAL = {
  crab: 'shell', goldcrab: 'gold', rat: 'flesh', swab: 'bone', gull: 'bone', monkey: 'flesh', musketeer: 'bone',
  brute: 'rot', drowned: 'rot', wisp: 'ether', siren: 'rot', swordfish: 'metal', jelly: 'goo', ghost: 'ether',
  imp: 'magma', golem: 'stone', cultist: 'flesh', tentacle: 'flesh', barrel: 'wood', crate: 'wood',
  grogmaw: 'rot', barnacle: 'shell', matron: 'rot', admiral: 'ether', forgeheart: 'stone', kraken: 'magma',
};

export function materialOf(def) { return MATERIALS[ENEMY_MATERIAL[def.id]] || MATERIALS.flesh; }
