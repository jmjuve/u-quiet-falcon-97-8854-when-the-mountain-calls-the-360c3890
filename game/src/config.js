// config.js — every fixed number and name in When the Mountain Calls.
// The pass is a 3x3 grid of regions; the route snakes through them in order
// 1..9 so the gear found in one region opens the next. Nothing here is read
// from the network; the seed in main.js is the only thing that varies a run.
export const MAP_W = 65;
export const MAP_H = 32;

// One cell of the map, in canvas pixels. 65*14 = 910 wide, 32*20 = 640 tall.
export const CELL_W = 14;
export const CELL_H = 20;

// Terrain glyphs. '#' rock, '.' floor, ',' scree, '~' rapids, 'D' gate,
// 'X' avalanche rubble, 'o' fresh crack, 'T' pine, '*' snowdrift.
export const T_WALL = '#';
export const T_FLOOR = '.';
export const T_SCREE = ',';
export const T_RAPIDS = '~';
export const T_GATE = 'D';
export const T_RUBBLE = 'X';
export const T_CRACK = 'o';
export const T_PINE = 'T';
export const T_SNOW = '*';
export const T_SHRINE = 'A';
export const T_STONE = '?'; // inscribed clue stone
export const T_EXIT = '<'; // trailhead exit, the way home

export const PLAYER_HP = 24;
export const PLAYER_DMG = 3;
export const START_STONES = 5;
export const START_RATIONS = 2;
export const RATION_HEAL = 6;
export const STONE_DMG = 2;

// Sight radius in tiles. Dark Hollow shrinks it unless the lantern is held.
export const SIGHT_NORMAL = 7;
export const SIGHT_DARK = 3;
export const SIGHT_LANTERN = 9;

// The nine regions, in route order. `gate` names the gear the gate demands;
// null means the region is open. `hazard` is the region's standing danger.
export const REGIONS = [
  { n: 1, name: 'Trailhead', gate: null, hazard: null,
    blurb: 'The last warm hearth behind you.' },
  { n: 2, name: 'Pinewood', gate: null, hazard: 'wolves',
    blurb: 'Wolves hunt between the pines.' },
  { n: 3, name: 'The Crossing', gate: 'rope', hazard: 'rapids',
    blurb: 'White water cuts the only path.' },
  { n: 4, name: 'Dark Hollow', gate: 'lantern', hazard: 'dark',
    blurb: 'No light reaches the hollow floor.' },
  { n: 5, name: 'White Ridge', gate: 'cloak', hazard: 'blizzard',
    blurb: 'The wind strips warmth from bone.' },
  { n: 6, name: 'Shrine of Echoes', gate: 'ward', hazard: 'curse',
    blurb: 'The dead here do not rest.' },
  { n: 7, name: 'The Den', gate: 'blade', hazard: 'pack',
    blurb: 'Something large nests in the dark.' },
  { n: 8, name: 'Switchbacks', gate: null, hazard: 'golems',
    blurb: 'Stone walks the high trail.' },
  { n: 9, name: 'The Summit', gate: null, hazard: 'summit',
    blurb: 'The mountain listens at the top.' },
];

// Gear, in the order the route hands it out. `foundIn` is the region whose
// floor holds it, so the chain can never strand the player.
export const GEAR = {
  torch:  { glyph: '!', name: 'Torch', foundIn: 2,
            text: 'Wolves keep their distance; its light steadies your hand.' },
  rope:   { glyph: '%', name: 'Climbing rope', foundIn: 2,
            text: 'Lets you cross the rapids at The Crossing unharmed.' },
  lantern:{ glyph: 'i', name: 'Storm lantern', foundIn: 3,
            text: 'Its light opens Dark Hollow to your eyes.' },
  cloak:  { glyph: 'C', name: 'Wool cloak', foundIn: 4,
            text: 'The blizzard on White Ridge cannot bite through it.' },
  ward:   { glyph: 'w', name: 'Ward charm', foundIn: 5,
            text: 'Wraiths strike half as hard; the shrine lets you in.' },
  blade:  { glyph: '/', name: 'Silver blade', foundIn: 6,
            text: 'The only edge the mountain beast fears.' },
};

// The seed picks exactly one quest. Each names its target and the gear the
// final danger answers to, so the clue can tell the truth about both.
export const QUESTS = {
  relic: { key: 'relic', verb: 'Recover the relic',
           title: 'Recover the Sunken Relic',
           target: 'Take the Sunken Relic from the summit shrine.',
           need: 'rope, lantern, cloak, ward and blade on the way up' },
  curse: { key: 'curse', verb: 'Break the curse',
           title: 'Break the Curse of Echoes',
           target: 'Stand at the summit shrine and break the curse (X).',
           need: 'the ward charm to face the shrine' },
  beast: { key: 'beast', verb: 'Drive out the beast',
           title: 'Drive Out the Beast',
           target: 'Slay the mountain beast at the summit with silver.',
           need: 'the silver blade — nothing else wounds it' },
};
export const QUEST_KEYS = ['relic', 'curse', 'beast'];

// Foes. `every` is the move cadence (1 = every turn, 2 = every other turn);
// `chase` is how close the player must come before the foe gives chase.
export const FOES = {
  wolf:   { glyph: 'w', name: 'Wolf', hp: 6, dmg: 2, every: 1, chase: 5, colour: '#e0a458' },
  bat:    { glyph: 'b', name: 'Cave bat', hp: 3, dmg: 1, every: 1, chase: 6, colour: '#b48ce0', erratic: true },
  wraith: { glyph: 'W', name: 'Wraith', hp: 8, dmg: 3, every: 1, chase: 7, colour: '#7fd4d4' },
  golem:  { glyph: 'G', name: 'Stone golem', hp: 9, dmg: 2, every: 2, chase: 6, colour: '#9aa3ad' },
  beast:  { glyph: 'B', name: 'Mountain beast', hp: 20, dmg: 2, every: 1, chase: 8, colour: '#e05a4e' },
};

// Colours for the ASCII palette: cold stone, snow light, pine green, gold.
export const COLOURS = {
  bg: '#0d1117', panel: '#11161d', line: '#2a3340', dim: '#5a6a7a',
  floor: '#8b98a5', floorSeen: '#4a5563', wall: '#6e7b8a', wallSeen: '#39434f',
  scree: '#7a6a55', rapids: '#4fa8c9', pine: '#5da864', snow: '#dfe9f2',
  gate: '#d4af37', rubble: '#8a6a4a', crack: '#c98a4b', shrine: '#ffd75e',
  stone: '#ffd75e', exit: '#7fd4a8', player: '#ffd75e', gear: '#ffd75e',
  hp: '#e05a4e', hpBack: '#33201f', gold: '#ffd75e', text: '#d7dee6',
  bright: '#f2f6fa', red: '#ff7a6e', green: '#7fd4a8', amber: '#e0a458',
  banner: '#ffcf5e',
};
