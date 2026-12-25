export type GameMode = 'SOLO' | 'TEAM';

export type DifficultyTier = 'EASY' | 'EASY_MODERATE' | 'MODERATE' | 'MODERATE_HARD' | 'HARD' | 'VERY_HARD' | 'EXPERT' | 'LEGENDARY';

export type ClueTier = 'A_EASY' | 'B_MODERATE' | 'C_HARD' | 'D_EXPERT' | 'E_LEGENDARY';

export type TrapCategory =
  | 'PRESSURE_PLATE'
  | 'RISING_WATER'
  | 'SHRINKING_FLOOR'
  | 'SWAMP_HAZARD'
  | 'DANGEROUS_TILE'
  | 'CRUSHING_STONE'
  | 'ROTATING_MECHANISM'
  | 'MOVING_WALL'
  | 'LIGHT_TRIGGER'
  | 'COLLAPSING_BRIDGE'
  | 'MULTI_STAGE_HAZARD'
  | 'SANCTUARY_SEAL';

export type TrapState = 'IDLE' | 'ARMED' | 'WARNING' | 'ACTIVE' | 'COOLDOWN' | 'DISARMED';

export type PuzzleCategory =
  | 'INSCRIPTION_DECODING'
  | 'NUMERICAL_REASONING'
  | 'WATER_FLOW'
  | 'ENVIRONMENTAL_DEDUCTION'
  | 'PATTERN_RECOGNITION'
  | 'MECHANICAL_REASONING'
  | 'MEMORY_RECONSTRUCTION'
  | 'LIGHT_AND_SHADOW'
  | 'INTERCONNECTED_MECHANISM'
  | 'COMBINED_MASTERY'
  | 'FINAL_SANCTUARY';

export type PuzzleState = 'LOCKED' | 'AVAILABLE' | 'IN_PROGRESS' | 'SOLVED' | 'FAILED_COOLDOWN';

export type PlayerMovementState =
  | 'IDLE'
  | 'WALKING'
  | 'RUNNING'
  | 'SPRINTING'
  | 'JUMPING'
  | 'FALLING'
  | 'LANDING'
  | 'CROUCHING'
  | 'CLIMBING'
  | 'SWIMMING'
  | 'INTERACTING'
  | 'PUZZLE_INTERACTION'
  | 'TRAP_REACTION'
  | 'DISABLED'
  | 'RECOVERING';

export type AvatarGender = 'MALE_HERO' | 'FEMALE_HEROINE';

export type VoiceGender = 'MALE' | 'FEMALE';

export type LanguageCode =
  | 'en' | 'ta' | 'hi' | 'te' | 'ml' | 'kn' | 'bn' | 'mr'
  | 'ar' | 'zh' | 'ja' | 'ko' | 'fr' | 'de' | 'es' | 'pt' | 'ru';

export type ScreenRoute =
  | 'SPLASH'
  | 'LANGUAGE_SELECT'
  | 'LOGIN'
  | 'REGISTER'
  | 'OPENING_CINEMATIC'
  | 'MAIN_LOBBY'
  | 'AVATAR_CREATOR'
  | 'MODE_SELECT'
  | 'SOLO_LOBBY'
  | 'CREATE_TEAM'
  | 'JOIN_TEAM'
  | 'TEAM_LOBBY'
  | 'GLOBAL_DISCOVERY'
  | 'LEVEL_SELECT'
  | 'PLAYING'
  | 'RESULTS'
  | 'PROFILE'
  | 'ACHIEVEMENTS'
  | 'SETTINGS';
