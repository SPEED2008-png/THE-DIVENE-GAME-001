/**
 * SERVER-ONLY PUZZLE SOLUTION VALIDATOR
 * NEVER import this module into Source/Frontend or Source/GameClient.
 * Keeps all authoritative puzzle answers strictly on the server.
 */

export interface PuzzleValidationResult {
  solved: boolean;
  feedback: string;
}

const SERVER_PUZZLE_SOLUTIONS: Record<string, string | string[]> = {
  P01_1: '1084', // 10 cycles, 10-2=8, 4 pillars
  P02_1: ['CLOSE_NORTH', 'OPEN_WEST', 'OPEN_EAST'],
  P03_1: ['BASALT', 'GRANITE', 'QUARTZ'],
  P04_1: ['DUSK', 'THRESHOLD', 'BALANCE'],
  P05_1: ['CW', 'CCW', 'LOCK'],
  P06_1: '1410', // 2+3+4+5=14, decade=10
  P07_1: ['EAST', 'NORTH', 'WEST'],
  P08_1: ['TENSION_CABLE', 'RAISE_COUNTERWEIGHT', 'LOWER_BRIDGE', 'LOCK_ANCHOR'],
  P09_1: ['MATSYA', 'VARAHA', 'NARASIMHA', 'KURMA'],
  P10_1: '1010', // 10 years guarded + 10 trials conquered
};

export function validatePuzzleSubmission(
  puzzleId: string,
  submission: string | string[],
): PuzzleValidationResult {
  const expected = SERVER_PUZZLE_SOLUTIONS[puzzleId];
  if (!expected) {
    return { solved: false, feedback: 'Unknown puzzle mechanism.' };
  }

  if (typeof expected === 'string') {
    const normalized = String(submission).trim().toUpperCase();
    if (normalized === expected) {
      return { solved: true, feedback: 'Mechanism unlocked! The ancient seal responds.' };
    }
    return {
      solved: false,
      feedback: 'The stone seal does not yield. Re-examine the chamber inscriptions and check your reasoning.',
    };
  }

  if (!Array.isArray(submission)) {
    return { solved: false, feedback: 'Invalid sequence format.' };
  }

  const normalizedArr = submission.map((s) => String(s).trim().toUpperCase());
  const exactMatch =
    normalizedArr.length === expected.length &&
    normalizedArr.every((val, idx) => val === expected[idx]);

  if (exactMatch) {
    return { solved: true, feedback: 'Sequence verified! The ancient mechanism engages.' };
  }

  // Meaningful non-spoiling feedback (never reveals the answer)
  const correctPositions = normalizedArr.filter((v, i) => expected[i] === v).length;
  return {
    solved: false,
    feedback:
      correctPositions > 0
        ? `Partial resonance detected (${correctPositions} alignment${correctPositions > 1 ? 's' : ''} steady), but the mechanism reset. Review your clues.`
        : 'No resonance detected. The mechanism resets—revisit the environmental clues.',
  };
}
