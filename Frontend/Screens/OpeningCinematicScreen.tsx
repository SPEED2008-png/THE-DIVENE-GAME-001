import React, { useEffect, useState } from 'react';
import { audioEngine } from '../../GameClient/Audio/AudioEngine.js';
import type { LanguageCode } from '../../Shared/Enums/GameEnums.js';

interface Props {
  language: LanguageCode;
  onComplete: () => void;
}

const CINEMATIC_BEATS = [
  {
    title: 'I. THE APPROACHING CATASTROPHE',
    text: 'Across the continents, seismic fractures widen and the sky darkens. Humanity faces an unprecedented global catastrophe.',
    bg: 'from-red-950/80 via-[#0b0e18] to-black',
  },
  {
    title: 'II. THE ANCIENT HISTORICAL RECORD',
    text: 'Deep in a forgotten archive, historians uncover a weathered chronicle speaking of a legendary protective weapon capable of shielding the world.',
    bg: 'from-amber-950/80 via-[#0e1018] to-black',
  },
  {
    title: 'III. TEN YEARS OF DIVINE SAFEGUARDING',
    text: 'According to the ancient legend, Lord Vishnu safeguarded this protective weapon for approximately ten years inside a hidden subterranean sanctuary.',
    bg: 'from-indigo-950/80 via-[#0a0f1f] to-black',
  },
  {
    title: 'IV. TRIALS OF THE DIVINE AVATARS',
    text: 'No seeker may claim the weapon by force. Ten interconnected chambers—inspired by Matsya, Varaha, Narasimha, Kurma, and the Ages—guard the path.',
    bg: 'from-teal-950/80 via-[#0a141c] to-black',
  },
  {
    title: 'V. HUMAN INTELLIGENCE ALONE',
    text: 'You possess no superpowers. Only observation, memory, logic, courage, and teamwork will carry you through the ancient traps before time runs out.',
    bg: 'from-amber-900/70 via-[#0b0d14] to-black',
  },
];

export const OpeningCinematicScreen: React.FC<Props> = ({ language, onComplete }) => {
  const [beatIndex, setBeatIndex] = useState(0);
  const beat = CINEMATIC_BEATS[beatIndex];

  useEffect(() => {
    audioEngine.speakNarration(beat.text, language);
    const timer = setTimeout(() => {
      if (beatIndex < CINEMATIC_BEATS.length - 1) {
        setBeatIndex((i) => i + 1);
      }
    }, 6500);
    return () => {
      clearTimeout(timer);
    };
  }, [beatIndex, beat.text, language]);

  const handleFinish = () => {
    audioEngine.stopNarration();
    onComplete();
  };

  return (
    <div className={`min-h-screen w-full bg-gradient-to-b ${beat.bg} text-[#f4efe6] flex flex-col justify-between p-8 transition-all duration-1000`}>
      <div className="flex justify-between items-center">
        <div className="text-xs tracking-[0.35em] text-amber-400/90 uppercase">THE DIVINE LEGACY — OPENING CINEMATIC</div>
        <button
          onClick={handleFinish}
          className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs tracking-wider border border-white/20"
        >
          Skip Cinematic →
        </button>
      </div>

      <div className="max-w-3xl mx-auto text-center space-y-6 my-auto">
        <div className="w-24 h-24 mx-auto rounded-full border-2 border-amber-400/60 flex items-center justify-center animate-pulse shadow-[0_0_50px_rgba(217,152,74,0.35)]">
          <div className="w-12 h-12 rotate-45 border-2 border-amber-300/90" />
        </div>
        <h2 className="text-sm tracking-[0.3em] text-amber-400 font-semibold">{beat.title}</h2>
        <p className="text-2xl md:text-3xl font-serif leading-relaxed text-amber-50/95">{beat.text}</p>
        <div className="text-xs text-slate-400">
          Subtitles: [{language.toUpperCase()}] • Narrator Voice: {audioEngine.voiceGender}
        </div>
      </div>

      <div className="flex items-center justify-between max-w-3xl w-full mx-auto">
        <div className="flex gap-2">
          {CINEMATIC_BEATS.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setBeatIndex(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === beatIndex ? 'w-10 bg-amber-400' : 'w-4 bg-slate-600'
              }`}
            />
          ))}
        </div>

        {beatIndex < CINEMATIC_BEATS.length - 1 ? (
          <button
            onClick={() => setBeatIndex((i) => i + 1)}
            className="px-5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-sm font-semibold"
          >
            Next Scene →
          </button>
        ) : (
          <button
            onClick={handleFinish}
            className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold shadow-lg"
          >
            Enter Mode Selection →
          </button>
        )}
      </div>
    </div>
  );
};
