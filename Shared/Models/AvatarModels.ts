import type { AvatarGender } from '../Enums/GameEnums.js';

export interface AvatarAppearance {
  gender: AvatarGender;
  presetId: string;
  faceShape: 'oval' | 'square' | 'chiseled' | 'heart' | 'diamond';
  skinTone: string;
  eyeShape: 'almond' | 'sharp' | 'wide' | 'deep';
  eyeColor: string;
  eyebrowStyle: 'arched' | 'bold' | 'natural' | 'angled';
  facialHair: 'none' | 'stubble' | 'trimmed_beard' | 'goatee';
  hairstyle: 'explorer_short' | 'swept_back' | 'braided_ponytail' | 'layered_wave' | 'tactical_bun' | 'windswept';
  hairColor: string;
  bodyType: 'athletic' | 'slim' | 'average' | 'muscular';
  heightScale: number; // validated human range 0.92 - 1.08
  outfitId: 'expedition_tunic' | 'temple_researcher' | 'wilderness_jacket' | 'archaeologist_vest' | 'ancient_scout';
  outfitPrimaryColor: string;
  outfitSecondaryColor: string;
  footwearId: 'leather_boots' | 'trail_boots' | 'climbing_shoes';
  footwearColor: string;
  accessoryId: 'none' | 'leather_gloves' | 'utility_belt' | 'expedition_backpack' | 'compass_wristband';
}

export interface PlayerAvatarRecord {
  id: string;
  playerId: string;
  name: string;
  isActive: boolean;
  appearance: AvatarAppearance;
  createdAt: string;
  updatedAt: string;
}

export interface AvatarPresetDefinition {
  id: string;
  name: string;
  gender: AvatarGender;
  tagline: string;
  appearance: AvatarAppearance;
}

export const SKIN_TONES = [
  '#f5d5be', '#e5b899', '#d29b74', '#b67d56', '#8d5938', '#623b24',
] as const;

export const EYE_COLORS = [
  '#2d1f14', '#4f3522', '#2f5d3a', '#2b4f7a', '#6d6f75', '#875a26',
] as const;

export const HAIR_COLORS = [
  '#151517', '#322219', '#5a3a24', '#8e673b', '#b8945e', '#4c1e1c', '#7a7d85',
] as const;

export const OUTFIT_COLORS = [
  '#1f2d3d', '#3e4c3a', '#5b3927', '#25262e', '#6f2626', '#214c54', '#c99b49', '#d6cfc2',
] as const;

export const AVATAR_PRESETS: AvatarPresetDefinition[] = [
  // 5 Original Male Hero Presets
  {
    id: 'male_brave_explorer',
    name: 'The Brave Explorer',
    gender: 'MALE_HERO',
    tagline: 'Balanced field explorer built for endurance and observation.',
    appearance: {
      gender: 'MALE_HERO',
      presetId: 'male_brave_explorer',
      faceShape: 'chiseled',
      skinTone: '#d29b74',
      eyeShape: 'sharp',
      eyeColor: '#2d1f14',
      eyebrowStyle: 'bold',
      facialHair: 'stubble',
      hairstyle: 'explorer_short',
      hairColor: '#151517',
      bodyType: 'athletic',
      heightScale: 1.02,
      outfitId: 'expedition_tunic',
      outfitPrimaryColor: '#1f2d3d',
      outfitSecondaryColor: '#c99b49',
      footwearId: 'leather_boots',
      footwearColor: '#322219',
      accessoryId: 'expedition_backpack',
    },
  },
  {
    id: 'male_intelligent_strategist',
    name: 'The Intelligent Strategist',
    gender: 'MALE_HERO',
    tagline: 'Analytical scholar of ancient scripts and geometric systems.',
    appearance: {
      gender: 'MALE_HERO',
      presetId: 'male_intelligent_strategist',
      faceShape: 'oval',
      skinTone: '#e5b899',
      eyeShape: 'deep',
      eyeColor: '#2b4f7a',
      eyebrowStyle: 'natural',
      facialHair: 'none',
      hairstyle: 'swept_back',
      hairColor: '#322219',
      bodyType: 'slim',
      heightScale: 1.0,
      outfitId: 'temple_researcher',
      outfitPrimaryColor: '#25262e',
      outfitSecondaryColor: '#d6cfc2',
      footwearId: 'trail_boots',
      footwearColor: '#25262e',
      accessoryId: 'compass_wristband',
    },
  },
  {
    id: 'male_fearless_adventurer',
    name: 'The Fearless Adventurer',
    gender: 'MALE_HERO',
    tagline: 'Agile mountaineer prepared for collapsing stone and narrow ledges.',
    appearance: {
      gender: 'MALE_HERO',
      presetId: 'male_fearless_adventurer',
      faceShape: 'square',
      skinTone: '#b67d56',
      eyeShape: 'sharp',
      eyeColor: '#4f3522',
      eyebrowStyle: 'angled',
      facialHair: 'trimmed_beard',
      hairstyle: 'windswept',
      hairColor: '#151517',
      bodyType: 'muscular',
      heightScale: 1.05,
      outfitId: 'wilderness_jacket',
      outfitPrimaryColor: '#5b3927',
      outfitSecondaryColor: '#c99b49',
      footwearId: 'climbing_shoes',
      footwearColor: '#322219',
      accessoryId: 'leather_gloves',
    },
  },
  {
    id: 'male_temple_researcher',
    name: 'The Temple Researcher',
    gender: 'MALE_HERO',
    tagline: 'Historian specializing in sacred architecture and inscriptions.',
    appearance: {
      gender: 'MALE_HERO',
      presetId: 'male_temple_researcher',
      faceShape: 'diamond',
      skinTone: '#8d5938',
      eyeShape: 'almond',
      eyeColor: '#2d1f14',
      eyebrowStyle: 'natural',
      facialHair: 'goatee',
      hairstyle: 'explorer_short',
      hairColor: '#151517',
      bodyType: 'average',
      heightScale: 0.99,
      outfitId: 'archaeologist_vest',
      outfitPrimaryColor: '#3e4c3a',
      outfitSecondaryColor: '#d6cfc2',
      footwearId: 'leather_boots',
      footwearColor: '#5b3927',
      accessoryId: 'utility_belt',
    },
  },
  {
    id: 'male_wilderness_survivor',
    name: 'The Wilderness Survivor',
    gender: 'MALE_HERO',
    tagline: 'Resourceful tracker trained for subterranean survival.',
    appearance: {
      gender: 'MALE_HERO',
      presetId: 'male_wilderness_survivor',
      faceShape: 'square',
      skinTone: '#623b24',
      eyeShape: 'deep',
      eyeColor: '#2d1f14',
      eyebrowStyle: 'bold',
      facialHair: 'trimmed_beard',
      hairstyle: 'explorer_short',
      hairColor: '#151517',
      bodyType: 'athletic',
      heightScale: 1.03,
      outfitId: 'ancient_scout',
      outfitPrimaryColor: '#214c54',
      outfitSecondaryColor: '#c99b49',
      footwearId: 'trail_boots',
      footwearColor: '#25262e',
      accessoryId: 'expedition_backpack',
    },
  },
  // 5 Original Female Heroine Presets
  {
    id: 'female_fearless_heroine',
    name: 'The Fearless Heroine',
    gender: 'FEMALE_HEROINE',
    tagline: 'Confident, decisive explorer who thrives under pressure.',
    appearance: {
      gender: 'FEMALE_HEROINE',
      presetId: 'female_fearless_heroine',
      faceShape: 'heart',
      skinTone: '#d29b74',
      eyeShape: 'almond',
      eyeColor: '#2d1f14',
      eyebrowStyle: 'arched',
      facialHair: 'none',
      hairstyle: 'braided_ponytail',
      hairColor: '#151517',
      bodyType: 'athletic',
      heightScale: 0.98,
      outfitId: 'expedition_tunic',
      outfitPrimaryColor: '#6f2626',
      outfitSecondaryColor: '#c99b49',
      footwearId: 'leather_boots',
      footwearColor: '#322219',
      accessoryId: 'expedition_backpack',
    },
  },
  {
    id: 'female_intelligent_explorer',
    name: 'The Intelligent Explorer',
    gender: 'FEMALE_HEROINE',
    tagline: 'Sharp-eyed cryptographer and ancient language specialist.',
    appearance: {
      gender: 'FEMALE_HEROINE',
      presetId: 'female_intelligent_explorer',
      faceShape: 'oval',
      skinTone: '#e5b899',
      eyeShape: 'wide',
      eyeColor: '#2f5d3a',
      eyebrowStyle: 'natural',
      facialHair: 'none',
      hairstyle: 'layered_wave',
      hairColor: '#322219',
      bodyType: 'slim',
      heightScale: 0.97,
      outfitId: 'temple_researcher',
      outfitPrimaryColor: '#214c54',
      outfitSecondaryColor: '#d6cfc2',
      footwearId: 'trail_boots',
      footwearColor: '#25262e',
      accessoryId: 'compass_wristband',
    },
  },
  {
    id: 'female_adventurous_leader',
    name: 'The Adventurous Leader',
    gender: 'FEMALE_HEROINE',
    tagline: 'Coordinated expedition captain built for team trials.',
    appearance: {
      gender: 'FEMALE_HEROINE',
      presetId: 'female_adventurous_leader',
      faceShape: 'diamond',
      skinTone: '#b67d56',
      eyeShape: 'sharp',
      eyeColor: '#4f3522',
      eyebrowStyle: 'arched',
      facialHair: 'none',
      hairstyle: 'tactical_bun',
      hairColor: '#151517',
      bodyType: 'athletic',
      heightScale: 1.0,
      outfitId: 'wilderness_jacket',
      outfitPrimaryColor: '#1f2d3d',
      outfitSecondaryColor: '#c99b49',
      footwearId: 'climbing_shoes',
      footwearColor: '#322219',
      accessoryId: 'leather_gloves',
    },
  },
  {
    id: 'female_temple_researcher',
    name: 'The Temple Researcher',
    gender: 'FEMALE_HEROINE',
    tagline: 'Dedicated archaeologist decoding subterranean mechanisms.',
    appearance: {
      gender: 'FEMALE_HEROINE',
      presetId: 'female_temple_researcher',
      faceShape: 'oval',
      skinTone: '#8d5938',
      eyeShape: 'almond',
      eyeColor: '#2d1f14',
      eyebrowStyle: 'natural',
      facialHair: 'none',
      hairstyle: 'braided_ponytail',
      hairColor: '#151517',
      bodyType: 'average',
      heightScale: 0.96,
      outfitId: 'archaeologist_vest',
      outfitPrimaryColor: '#5b3927',
      outfitSecondaryColor: '#d6cfc2',
      footwearId: 'leather_boots',
      footwearColor: '#322219',
      accessoryId: 'utility_belt',
    },
  },
  {
    id: 'female_wilderness_survivor',
    name: 'The Wilderness Survivor',
    gender: 'FEMALE_HEROINE',
    tagline: 'Resilient navigator trained for flooded caves and labyrinths.',
    appearance: {
      gender: 'FEMALE_HEROINE',
      presetId: 'female_wilderness_survivor',
      faceShape: 'heart',
      skinTone: '#623b24',
      eyeShape: 'sharp',
      eyeColor: '#2d1f14',
      eyebrowStyle: 'angled',
      facialHair: 'none',
      hairstyle: 'tactical_bun',
      hairColor: '#151517',
      bodyType: 'athletic',
      heightScale: 0.99,
      outfitId: 'ancient_scout',
      outfitPrimaryColor: '#3e4c3a',
      outfitSecondaryColor: '#c99b49',
      footwearId: 'trail_boots',
      footwearColor: '#25262e',
      accessoryId: 'expedition_backpack',
    },
  },
];
