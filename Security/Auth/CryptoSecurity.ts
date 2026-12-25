import crypto from 'node:crypto';
import { z } from 'zod';
import {
  EYE_COLORS,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKIN_TONES,
} from '../../Shared/Models/AvatarModels.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateTeamJoinCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(5);
  for (let i = 0; i < 5; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `DIVINE-${suffix}`;
}

export function createId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export const AvatarAppearanceSchema = z.object({
  gender: z.enum(['MALE_HERO', 'FEMALE_HEROINE']),
  presetId: z.string().min(1).max(64),
  faceShape: z.enum(['oval', 'square', 'chiseled', 'heart', 'diamond']),
  skinTone: z.enum(SKIN_TONES),
  eyeShape: z.enum(['almond', 'sharp', 'wide', 'deep']),
  eyeColor: z.enum(EYE_COLORS),
  eyebrowStyle: z.enum(['arched', 'bold', 'natural', 'angled']),
  facialHair: z.enum(['none', 'stubble', 'trimmed_beard', 'goatee']),
  hairstyle: z.enum([
    'explorer_short',
    'swept_back',
    'braided_ponytail',
    'layered_wave',
    'tactical_bun',
    'windswept',
  ]),
  hairColor: z.enum(HAIR_COLORS),
  bodyType: z.enum(['athletic', 'slim', 'average', 'muscular']),
  heightScale: z.number().min(0.92).max(1.08),
  outfitId: z.enum([
    'expedition_tunic',
    'temple_researcher',
    'wilderness_jacket',
    'archaeologist_vest',
    'ancient_scout',
  ]),
  outfitPrimaryColor: z.enum(OUTFIT_COLORS),
  outfitSecondaryColor: z.enum(OUTFIT_COLORS),
  footwearId: z.enum(['leather_boots', 'trail_boots', 'climbing_shoes']),
  footwearColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accessoryId: z.enum([
    'none',
    'leather_gloves',
    'utility_belt',
    'expedition_backpack',
    'compass_wristband',
  ]),
});

// Simple in-memory sliding-window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count++;
  return true;
}
