import React, { useEffect, useRef, useState } from 'react';
import {
  type ClueDefinition,
  type LevelDefinition,
  type PuzzleDefinition,
} from '../../Shared/Catalogs/CampaignCatalog.js';
import type { AvatarAppearance } from '../../Shared/Models/AvatarModels.js';
import type { GameMode, LanguageCode } from '../../Shared/Enums/GameEnums.js';
import {
  GameEngine3D,
  type EngineHudSnapshot,
  type NearbyInteraction,
  type RemotePlayerData,
} from '../../GameClient/Core/GameEngine3D.js';
import { audioEngine } from '../../GameClient/Audio/AudioEngine.js';
import { apiClient } from '../Services/ApiClient.js';

interface ChatMsg {
  id: string;
  senderName: string;
  content: string;
  translated?: boolean;
  createdAt: string;
}

interface Props {
  level: LevelDefinition;
  mode: GameMode;
  teamId: string | null;
  language: LanguageCode;
  username: string;
  avatar: AvatarAppearance;
  ws: WebSocket | null;
  chatMessages: ChatMsg[];
  remotePlayers: RemotePlayerData[];
  onSendChat: (channelType: 'TEAM' | 'GLOBAL', content: string) => void;
  onLevelComplete: (stats: {
    levelId: string;
    elapsedSec: number;
    cluesFound: number;
    trapsSurvived: number;
    nextLevelId: string | null;
  }) => void;
  onExitToLobby: () => void;
}

export const GamePlayScreen: React.FC<Props> = ({
  level,
  mode,
  teamId,
  language,
  username,
  avatar,
  ws,
  chatMessages,
  remotePlayers,
  onSendChat,
  onLevelComplete,
  onExitToLobby,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine3D | null>(null);

  const [hud, setHud] = useState<EngineHudSnapshot>({
    health: 100,
    stamina: 100,
    movementState: 'IDLE',
    nearby: null,
    activeTrapWarning: null,
    playerPos: { x: 0, y: 0, z: 14, rotY: 0 },
  });

  const [elapsedSec, setElapsedSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [discoveredClues, setDiscoveredClues] = useState<ClueDefinition[]>([]);
  const [activeClueModal, setActiveClueModal] = useState<ClueDefinition | null>(null);
  const [activePuzzle, setActivePuzzle] = useState<PuzzleDefinition | null>(null);
  const [puzzleCodeInput, setPuzzleCodeInput] = useState('');
  const [puzzleSeqInput, setPuzzleSeqInput] = useState<string[]>([]);
  const [puzzleFeedback, setPuzzleFeedback] = useState<string | null>(null);
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<string[]>([]);
  const [nextLevelId, setNextLevelId] = useState<string | null>(null);
  const [trapsSurvived, setTrapsSurvived] = useState(0);

  const [showJournal, setShowJournal] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [aiHintText, setAiHintText] = useState<string | null>(null);
  const [aiHintTier, setAiHintTier] = useState<1 | 2 | 3>(1);
  const [chatInput, setChatInput] = useState('');
  const [micActive, setMicActive] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000);
  };

  // Level countdown timer
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [paused]);

  // Narrate level intro on entry
  useEffect(() => {
    audioEngine.speakNarration(`${level.name}. ${level.mainObjective}`, language);
    return () => audioEngine.stopNarration();
  }, [level.id, level.name, level.mainObjective, language]);

  // Mount 3D GameEngine3D
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GameEngine3D(el, level, avatar, false, {
      onHudUpdate: (snap) => setHud(snap),
      onInteract: (interaction: NearbyInteraction) => {
        if (interaction.kind === 'CLUE') {
          const clue = level.clues.find((c) => c.id === interaction.id);
          if (clue) {
            setActiveClueModal(clue);
            setDiscoveredClues((prev) => (prev.some((x) => x.id === clue.id) ? prev : [...prev, clue]));
            engine.markClueDiscovered(clue.id);
            audioEngine.playClueDiscovered();
            apiClient
              .request('/api/game/clue/discover', {
                method: 'POST',
                body: JSON.stringify({ levelId: level.id, clueId: clue.id, mode }),
              })
              .catch(() => {});
          }
        } else if (interaction.kind === 'PUZZLE') {
          const pz = level.puzzles.find((p) => p.id === interaction.id);
          if (pz) {
            setActivePuzzle(pz);
            setPuzzleFeedback(null);
            setPuzzleCodeInput('');
            setPuzzleSeqInput([]);
          }
        } else if (interaction.kind === 'EXIT') {
          onLevelComplete({
            levelId: level.id,
            elapsedSec,
            cluesFound: discoveredClues.length,
            trapsSurvived,
            nextLevelId,
          });
        }
      },
      onTrapOutcome: (trapId, outcome) => {
        if (outcome === 'SURVIVED') {
          setTrapsSurvived((n) => n + 1);
          showToast('Trap survived! Stay alert.');
        } else {
          showToast('Trap triggered! Recovered at chamber entrance checkpoint.');
        }
        apiClient
          .request('/api/game/trap/event', {
            method: 'POST',
            body: JSON.stringify({ levelId: level.id, trapId, outcome, mode }),
          })
          .catch(() => {});
      },
      onMoveBroadcast:
        mode === 'TEAM' && ws && ws.readyState === WebSocket.OPEN
          ? (pos, state) => {
              ws.send(
                JSON.stringify({
                  type: 'PLAYER_MOVE',
                  levelId: level.id,
                  x: pos.x,
                  y: pos.y,
                  z: pos.z,
                  rotY: pos.rotY,
                  state,
                }),
              );
            }
          : undefined,
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [level.id, avatar, mode]);

  // Sync remote multiplayer teammates into 3D scene
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    for (const rp of remotePlayers) {
      engine.syncRemotePlayer(rp);
    }
  }, [remotePlayers]);

  const handleSubmitPuzzle = async () => {
    if (!activePuzzle) return;
    const submission = activePuzzle.inputType === 'CODE' ? puzzleCodeInput : puzzleSeqInput;
    try {
      const res = await apiClient.request<{
        solved: boolean;
        feedback: string;
        levelCompleted: boolean;
        nextLevelId: string | null;
      }>('/api/game/puzzle/submit', {
        method: 'POST',
        body: JSON.stringify({
          levelId: level.id,
          puzzleId: activePuzzle.id,
          mode,
          teamId,
          elapsedSec,
          submission,
        }),
      });

      setPuzzleFeedback(res.feedback);
      if (res.solved) {
        audioEngine.playPuzzleSolved();
        setSolvedPuzzleIds((prev) => (prev.includes(activePuzzle.id) ? prev : [...prev, activePuzzle.id]));
        if (res.levelCompleted) {
          setNextLevelId(res.nextLevelId);
          engineRef.current?.unlockExit();
          showToast('Exit Gate Unsealed! Walk to the northern gate to advance.');
        }
      } else {
        audioEngine.playError();
      }
    } catch (err) {
      setPuzzleFeedback(err instanceof Error ? err.message : 'Validation failed');
    }
  };

  const handleRequestAiHint = async (tier: 1 | 2 | 3) => {
    setAiHintTier(tier);
    const puzzle = level.puzzles[0];
    try {
      const res = await apiClient.request<{ text: string; provider: string }>('/api/ai/hint', {
        method: 'POST',
        body: JSON.stringify({
          levelId: level.id,
          puzzleId: puzzle.id,
          hintTier: tier,
          discoveredClueIds: discoveredClues.map((c) => c.id),
          language,
        }),
      });
      setAiHintText(res.text);
      audioEngine.speakNarration(res.text, language);
    } catch {
      setAiHintText('Explore the chamber pillars and tablets first; your Journal records every inscription.');
    }
  };

  const remaining = Math.max(0, level.levelTimerSec - elapsedSec);
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black select-none">
      {/* 3D WebGL Viewport */}
      <div ref={mountRef} className="w-full h-full" />

      {/* TOP-LEFT HUD: Level & Objective (NEVER reveals solution) */}
      <div className="absolute top-3 left-3 max-w-md bg-slate-950/80 backdrop-blur-md border border-amber-500/30 rounded-xl p-3 pointer-events-auto">
        <div className="flex items-center gap-2 text-xs text-amber-400 font-bold tracking-wider">
          <span>LEVEL {String(level.number).padStart(2, '0')}</span>
          <span>•</span>
          <span>{level.avatarInspiration.toUpperCase()}</span>
          <span className="ml-auto px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px]">{mode}</span>
        </div>
        <div className="text-base font-bold text-amber-50">{level.name}</div>
        <div className="text-xs text-slate-300 mt-1">{level.mainObjective}</div>
      </div>

      {/* TOP-CENTER HUD: Level Timer */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-slate-950/80 backdrop-blur-md border border-amber-500/30 rounded-xl px-5 py-2 text-center">
        <div className="text-[10px] uppercase tracking-widest text-slate-400">Sanctuary Timer</div>
        <div className="text-xl font-mono font-bold text-amber-300">
          {mm}:{ss}
        </div>
      </div>

      {/* TOP-RIGHT HUD: Profile, Voice, AI Guide, Chat, Pause */}
      <div className="absolute top-3 right-3 flex items-center gap-2">
        <button
          onClick={() => setMicActive((m) => !m)}
          className={`px-3 py-2 rounded-lg text-xs font-bold border ${
            micActive ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-slate-950/80 border-slate-700 text-slate-300'
          }`}
        >
          {micActive ? 'Mic ON' : 'Mic Muted'}
        </button>
        <button
          onClick={() => setShowAiPanel((v) => !v)}
          className="px-3 py-2 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-amber-500/40 text-xs font-bold text-amber-300"
        >
          AI Guide
        </button>
        <button
          onClick={() => setShowChat((v) => !v)}
          className="px-3 py-2 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-sky-500/40 text-xs font-bold text-sky-300"
        >
          Chat
        </button>
        <button
          onClick={() => setPaused(true)}
          className="px-3 py-2 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-600 text-xs font-bold"
        >
          Pause
        </button>
      </div>

      {/* TRAP WARNING BANNER */}
      {hud.activeTrapWarning && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 px-5 py-2.5 rounded-xl bg-red-950/90 border-2 border-red-500 text-red-200 font-bold text-sm animate-pulse shadow-xl">
          ⚠ {hud.activeTrapWarning}
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="absolute top-36 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-emerald-950/90 border border-emerald-400 text-emerald-200 text-xs font-semibold">
          {toast}
        </div>
      )}

      {/* BOTTOM-LEFT HUD: Health, Stamina & Controls */}
      <div className="absolute bottom-4 left-4 bg-slate-950/80 backdrop-blur-md border border-slate-700/80 rounded-xl p-3 w-64 space-y-2">
        <div className="flex justify-between text-xs">
          <span className="text-slate-300 font-semibold">{username}</span>
          <span className="text-amber-400 font-mono">{hud.movementState}</span>
        </div>
        <div>
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>Condition</span>
            <span>{hud.health}%</span>
          </div>
          <div className="h-2 rounded bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${hud.health}%` }} />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>Human Stamina</span>
            <span>{hud.stamina}%</span>
          </div>
          <div className="h-2 rounded bg-slate-800 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all" style={{ width: `${hud.stamina}%` }} />
          </div>
        </div>
        <div className="text-[10px] text-slate-400">WASD Move • Shift Sprint • Space Jump • C Crouch • Drag Mouse Camera • E Interact</div>
      </div>

      {/* BOTTOM-CENTER HUD: Context-Sensitive Interaction Prompt */}
      {hud.nearby && (
        <button
          onClick={() => engineRef.current?.triggerInteract()}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-2xl border-2 border-amber-200"
        >
          [E] {hud.nearby.label}
        </button>
      )}

      {/* BOTTOM-RIGHT HUD: Journal & Progress */}
      <div className="absolute bottom-4 right-4 flex gap-2">
        <button
          onClick={() => setShowJournal((v) => !v)}
          className="px-4 py-2.5 rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-amber-500/40 text-xs font-bold text-amber-200"
        >
          Journal ({discoveredClues.length}/{level.clues.length} Clues)
        </button>
        {solvedPuzzleIds.length === level.puzzles.length && (
          <button
            onClick={() =>
              onLevelComplete({
                levelId: level.id,
                elapsedSec,
                cluesFound: discoveredClues.length,
                trapsSurvived,
                nextLevelId,
              })
            }
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
          >
            Complete Chamber →
          </button>
        )}
      </div>

      {/* CLUE DISCOVERY MODAL */}
      {activeClueModal && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4 z-30">
          <div className="max-w-lg w-full bg-[#101726] border border-amber-500/50 rounded-2xl p-6 space-y-4">
            <div className="text-xs uppercase tracking-widest text-amber-400">
              Clue Discovered • Tier {activeClueModal.tier}
            </div>
            <h3 className="text-xl font-bold text-amber-50">{activeClueModal.title}</h3>
            <p className="text-sm leading-relaxed text-slate-200 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
              {activeClueModal.inscriptionText}
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => setActiveClueModal(null)}
                className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm"
              >
                Record in Journal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PUZZLE INTERACTION MODAL */}
      {activePuzzle && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-30">
          <div className="max-w-xl w-full bg-[#101726] border border-amber-500/50 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-xs uppercase tracking-widest text-amber-400">{activePuzzle.category}</div>
                <h3 className="text-xl font-bold">{activePuzzle.title}</h3>
              </div>
              <button onClick={() => setActivePuzzle(null)} className="text-slate-400 hover:text-white text-sm">
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-300">{activePuzzle.objective}</p>
            <div className="text-sm font-semibold text-amber-200">{activePuzzle.prompt}</div>

            {activePuzzle.inputType === 'CODE' ? (
              <input
                value={puzzleCodeInput}
                onChange={(e) => setPuzzleCodeInput(e.target.value)}
                placeholder="Enter deduced code..."
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-amber-500/40 text-lg font-mono tracking-widest text-center"
              />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {(activePuzzle.options || []).map((opt) => (
                    <button
                      key={opt}
                      onClick={() => setPuzzleSeqInput((prev) => [...prev, opt])}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-amber-500/20 border border-slate-600 text-xs font-bold"
                    >
                      + {opt}
                    </button>
                  ))}
                </div>
                <div className="min-h-[42px] p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-wrap gap-1.5 items-center">
                  {puzzleSeqInput.length === 0 ? (
                    <span className="text-xs text-slate-500">Select sequence steps in order...</span>
                  ) : (
                    puzzleSeqInput.map((item, idx) => (
                      <span key={idx} className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-xs font-mono">
                        {idx + 1}. {item}
                      </span>
                    ))
                  )}
                  {puzzleSeqInput.length > 0 && (
                    <button
                      onClick={() => setPuzzleSeqInput([])}
                      className="ml-auto text-xs text-red-400 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {puzzleFeedback && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  solvedPuzzleIds.includes(activePuzzle.id)
                    ? 'bg-emerald-950/70 border-emerald-500 text-emerald-200'
                    : 'bg-red-950/70 border-red-500 text-red-200'
                }`}
              >
                {puzzleFeedback}
              </div>
            )}

            <div className="flex justify-between items-center pt-2">
              <div className="text-[11px] text-slate-400">
                Clues found: {discoveredClues.length}/{level.clues.length}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setActivePuzzle(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  onClick={handleSubmitPuzzle}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
                >
                  Validate Mechanism
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* JOURNAL DRAWER */}
      {showJournal && (
        <div className="absolute right-4 bottom-16 w-96 max-h-[65vh] bg-slate-950/95 border border-amber-500/40 rounded-2xl p-4 overflow-y-auto z-20 space-y-3">
          <div className="flex justify-between items-center border-b border-slate-800 pb-2">
            <h3 className="font-bold text-amber-400 text-sm">EXPLORER JOURNAL</h3>
            <button onClick={() => setShowJournal(false)} className="text-xs text-slate-400">✕</button>
          </div>
          {discoveredClues.length === 0 ? (
            <p className="text-xs text-slate-400">No inscriptions recorded yet. Inspect stone tablets around the chamber.</p>
          ) : (
            discoveredClues.map((c) => (
              <div key={c.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1">
                <div className="text-xs font-bold text-amber-300">{c.title}</div>
                <div className="text-xs text-slate-300">{c.inscriptionText}</div>
              </div>
            ))
          )}
        </div>
      )}

      {/* AI ASSISTANT TIERED HINT PANEL */}
      {showAiPanel && (
        <div className="absolute right-4 top-16 w-96 bg-slate-950/95 border border-amber-500/40 rounded-2xl p-4 z-20 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-amber-400 text-sm">AI GUIDE (FAIRNESS GUARDED)</h3>
            <button onClick={() => setShowAiPanel(false)} className="text-xs text-slate-400">✕</button>
          </div>
          <p className="text-[11px] text-slate-400">
            Provides observation & concept guidance without revealing answers.
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {([1, 2, 3] as const).map((tier) => (
              <button
                key={tier}
                onClick={() => handleRequestAiHint(tier)}
                className={`py-1.5 rounded text-xs font-bold border ${
                  aiHintTier === tier ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-900 border-slate-700'
                }`}
              >
                Hint Tier {tier}
              </button>
            ))}
          </div>
          {aiHintText && (
            <div className="p-3 rounded-lg bg-slate-900 border border-amber-500/30 text-xs text-amber-100 leading-relaxed">
              {aiHintText}
            </div>
          )}
        </div>
      )}

      {/* REAL-TIME MULTILINGUAL CHAT PANEL */}
      {showChat && (
        <div className="absolute left-4 top-28 w-80 bg-slate-950/95 border border-sky-500/40 rounded-2xl p-3 z-20 flex flex-col gap-2">
          <div className="flex justify-between items-center text-xs font-bold text-sky-300">
            <span>{mode === 'TEAM' ? 'TEAM CHANNEL' : 'GLOBAL EXPLORERS'}</span>
            <button onClick={() => setShowChat(false)} className="text-slate-400">✕</button>
          </div>
          <div className="h-44 overflow-y-auto space-y-1.5 text-xs bg-slate-900/70 p-2 rounded-lg">
            {chatMessages.map((m) => (
              <div key={m.id}>
                <span className="font-bold text-amber-300">{m.senderName}: </span>
                <span className="text-slate-200">{m.content}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              onSendChat(mode === 'TEAM' ? 'TEAM' : 'GLOBAL', chatInput.trim());
              setChatInput('');
            }}
            className="flex gap-1.5"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Share observations..."
              className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
            />
            <button type="submit" className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-bold text-xs">
              Send
            </button>
          </form>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {paused && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-40">
          <div className="w-80 bg-[#101726] border border-amber-500/40 rounded-2xl p-6 text-center space-y-3">
            <h2 className="text-xl font-bold text-amber-400">ADVENTURE PAUSED</h2>
            <button
              onClick={() => setPaused(false)}
              className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm"
            >
              Resume Exploration
            </button>
            <button
              onClick={onExitToLobby}
              className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold border border-slate-600"
            >
              Return to Main Lobby
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
