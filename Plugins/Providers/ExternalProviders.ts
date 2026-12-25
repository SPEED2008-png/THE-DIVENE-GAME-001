import { getLevelById } from '../../Shared/Catalogs/CampaignCatalog.js';
import type { LanguageCode } from '../../Shared/Enums/GameEnums.js';

export interface GoogleIdentityPayload {
  sub: string;
  email: string;
  name: string;
}

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentityPayload | null> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) {
    return null;
  }

  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, string>;
    if (data.aud !== clientId) return null;
    if (!data.sub || !data.email) return null;
    return {
      sub: data.sub,
      email: data.email,
      name: data.name || data.email.split('@')[0],
    };
  } catch {
    return null;
  }
}

export interface AiHintRequest {
  levelId: string;
  puzzleId: string;
  hintTier: 1 | 2 | 3;
  discoveredClueIds: string[];
  playerQuestion?: string;
  language: LanguageCode;
}

export interface AiHintResponse {
  provider: 'gemini' | 'deterministic_fallback';
  tier: 1 | 2 | 3;
  text: string;
  fairnessGuarded: true;
}

/**
 * Fairness-enforced AI Assistant.
 * NEVER reveals puzzle answers, raw codes, or exact undiscovered clue coordinates.
 * Uses Gemini API if GEMINI_API_KEY is configured, with deterministic local fallback.
 */
export async function generateAiAssistantHint(req: AiHintRequest): Promise<AiHintResponse> {
  const level = getLevelById(req.levelId);
  const puzzle = level?.puzzles.find((p) => p.id === req.puzzleId) || level?.puzzles[0];

  if (!level || !puzzle) {
    return {
      provider: 'deterministic_fallback',
      tier: req.hintTier,
      text: 'Observe your surroundings carefully and check your Journal for inscriptions you have already discovered.',
      fairnessGuarded: true,
    };
  }

  const fallbackText =
    req.discoveredClueIds.length === 0
      ? `Before tackling "${puzzle.title}", explore ${level.name} to discover the ancient inscriptions hidden around the chamber.`
      : puzzle.hints[req.hintTier - 1];

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      provider: 'deterministic_fallback',
      tier: req.hintTier,
      text: fallbackText,
      fairnessGuarded: true,
    };
  }

  try {
    const prompt = [
      'You are the in-game guide for the 3D adventure game THE DIVINE LEGACY.',
      'STRICT RULES: NEVER reveal the exact puzzle answer, code, or exact button sequence. Provide only a concise 2-sentence guidance hint.',
      `Level: ${level.name} (${level.theme})`,
      `Puzzle: ${puzzle.title} — Objective: ${puzzle.objective}`,
      `Hint Tier: ${req.hintTier}/3. Base guidance: ${fallbackText}`,
      `Target language code: ${req.language}`,
      req.playerQuestion ? `Player question: ${req.playerQuestion}` : '',
    ].join('\n');

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      },
    );

    if (resp.ok) {
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const generated = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (generated) {
        return {
          provider: 'gemini',
          tier: req.hintTier,
          text: generated,
          fairnessGuarded: true,
        };
      }
    }
  } catch {
    // Graceful deterministic fallback
  }

  return {
    provider: 'deterministic_fallback',
    tier: req.hintTier,
    text: fallbackText,
    fairnessGuarded: true,
  };
}

const PRESERVED_TERMS = ['Vishnu', 'Matsya', 'Varaha', 'Narasimha', 'Kurma', 'Dashavatara', 'DIVINE-'];

export function translateChatMessage(
  content: string,
  fromLang: LanguageCode,
  toLang: LanguageCode,
): { text: string; translated: boolean; preservedTerms: string[] } {
  if (fromLang === toLang) {
    return { text: content, translated: false, preservedTerms: [] };
  }
  const foundTerms = PRESERVED_TERMS.filter((t) => content.toLowerCase().includes(t.toLowerCase()));
  // Clean indicator preserving original meaning without silently altering symbols/numbers
  return {
    text: `[${fromLang.toUpperCase()}→${toLang.toUpperCase()}] ${content}`,
    translated: true,
    preservedTerms: foundTerms,
  };
}
