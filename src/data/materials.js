// What each creature is made of: drives impact debris, blood/ichor, ground stains and the
// hit/kill sound families (see render/effects.js impact() and kill()).
export const MATERIALS = {
  flesh: { blood: ['#5a0e0e', '#741612', '#8a2318'], stain: '#4a0a0a', chips: ['#5e241e', '#3e1412'], hit: 'hitFlesh', kill: 'killFlesh' },
  rot:   { blood: ['#2c3620', '#3b4628', '#232c19'], stain: '#232c18', chips: ['#3a4630', '#5a6248', '#4b4a3a'], hit: 'hitFlesh', kill: 'killFlesh' },
  shell: { blood: ['#8a8668', '#6e6a4c'], stain: '#4c4830', chips: ['#7e4428', '#5e301e', '#94583a'], hit: 'hitBone', kill: 'killBone', spark: '#e6d8bc' },
  bone:  { dust: 'rgba(196,186,160,0.5)', chips: ['#cdc4ab', '#a69d86', '#857d6a'], hit: 'hitBone', kill: 'killBone', spark: '#efe6cf' },
  ether: { mist: '#7fd6c2', hit: 'hitEthereal', kill: 'killEthereal' },
  goo:   { blood: ['#4e3f7c', '#33607a', '#6a5a9a'], stain: '#2e2850', hit: 'hitFlesh', kill: 'killFlesh', glow: '#8ad0ff' },
  stone: { dust: 'rgba(66,60,56,0.55)', chips: ['#4a4442', '#2e2a28', '#625a54'], hit: 'hitStone', kill: 'killStone', spark: '#ffd6a0' },
  magma: { dust: 'rgba(52,42,38,0.55)', chips: ['#2a2321', '#46362f'], embers: '#ff8a3a', hit: 'hitStone', kill: 'killStone', spark: '#ffb060' },
  metal: { blood: ['#5a0e0e', '#741612'], stain: '#4a0a0a', chips: ['#7a828c', '#4a5058'], hit: 'hitMetal', kill: 'killFlesh', spark: '#fff0c4' },
  gold:  { chips: ['#a8843a', '#c8a050', '#6a5228'], dust: 'rgba(168,132,58,0.35)', hit: 'hitMetal', kill: 'killBone', spark: '#fff0c4' },
  wood:  { dust: 'rgba(120,100,72,0.45)', chips: ['#6a5034', '#4a3824', '#8a6a44'], hit: 'hitBone', kill: 'killBone' },
};

export const ENEMY_MATERIAL = {
  crab: 'shell', goldcrab: 'gold', rat: 'flesh', swab: 'bone', gull: 'bone', monkey: 'flesh', musketeer: 'bone',
  brute: 'rot', drowned: 'rot', wisp: 'ether', siren: 'rot', swordfish: 'metal', jelly: 'goo', ghost: 'ether',
  imp: 'magma', golem: 'stone', cultist: 'flesh', tentacle: 'flesh', barrel: 'wood', crate: 'wood',
  grogmaw: 'rot', barnacle: 'shell', matron: 'rot', admiral: 'ether', forgeheart: 'stone', kraken: 'magma',
};

export function materialOf(def) { return MATERIALS[ENEMY_MATERIAL[def.id]] || MATERIALS.flesh; }
