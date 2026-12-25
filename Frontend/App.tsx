import React, { useEffect, useRef, useState } from 'react';
import type { GameMode, LanguageCode, ScreenRoute, VoiceGender } from '../Shared/Enums/GameEnums.js';
import {
  AVATAR_PRESETS,
  type AvatarAppearance,
  type PlayerAvatarRecord,
} from '../Shared/Models/AvatarModels.js';
import { CAMPAIGN_LEVELS, getLevelById } from '../Shared/Catalogs/CampaignCatalog.js';
import { isRtlLanguage, SUPPORTED_LANGUAGES, t } from '../Localization/LocalizationRegistry.js';
import { apiClient } from './Services/ApiClient.js';
import { OpeningCinematicScreen } from './Screens/OpeningCinematicScreen.js';
import { AvatarCreatorScreen } from './Avatar/Screens/AvatarCreatorScreen.js';
import { Avatar3DPreview } from './Avatar/Components/Avatar3DPreview.js';
import { GamePlayScreen } from './Screens/GamePlayScreen.js';
import { audioEngine } from '../GameClient/Audio/AudioEngine.js';
import type { RemotePlayerData } from '../GameClient/Core/GameEngine3D.js';

interface UserProfile {
  id: string;
  username: string;
  email: string;
  language: LanguageCode;
  voiceGender: VoiceGender;
  playerLevel: number;
}

interface TeamState {
  id: string;
  name: string;
  joinCode: string;
  leaderId: string;
  maxCapacity: number;
  currentLevelId: string;
  status: string;
  members: Array<{
    userId: string;
    username: string;
    language: string;
    playerLevel: number;
    isReady: boolean;
  }>;
}

interface LevelWithProgress {
  id: string;
  number: number;
  name: string;
  theme: string;
  avatarInspiration: string;
  difficulty: string;
  status: string;
  bestTimeSec: number | null;
}

export const App: React.FC = () => {
  const [screen, setScreen] = useState<ScreenRoute>('LANGUAGE_SELECT');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [langSearch, setLangSearch] = useState('');
  const [voiceGender, setVoiceGender] = useState<VoiceGender>('FEMALE');

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [identifier, setIdentifier] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [guestLoading, setGuestLoading] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState(false);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { googleOAuthConfigured?: boolean }) => setGoogleConfigured(Boolean(d.googleOAuthConfigured)))
      .catch(() => {});
  }, []);

  const [savedAvatars, setSavedAvatars] = useState<PlayerAvatarRecord[]>([]);
  const [activeAppearance, setActiveAppearance] = useState<AvatarAppearance>(AVATAR_PRESETS[0].appearance);

  const [gameMode, setGameMode] = useState<GameMode>('SOLO');
  const [levels, setLevels] = useState<LevelWithProgress[]>([]);
  const [activeLevelId, setActiveLevelId] = useState<string>('L01');
  const [team, setTeam] = useState<TeamState | null>(null);
  const [teamNameInput, setTeamNameInput] = useState('Vishnu Seekers');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [teamError, setTeamError] = useState<string | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const [chatMessages, setChatMessages] = useState<Array<{ id: string; senderName: string; content: string; createdAt: string }>>([]);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerData[]>([]);
  const [onlineExplorers, setOnlineExplorers] = useState<Array<{ userId: string; username: string; language: string; inTeam: boolean }>>([]);
  const [achievements, setAchievements] = useState<Array<{ id: string; title: string; description: string; unlocked_at: string }>>([]);
  const [lastResult, setLastResult] = useState<{
    levelId: string;
    elapsedSec: number;
    cluesFound: number;
    trapsSurvived: number;
    nextLevelId: string | null;
  } | null>(null);

  useEffect(() => {
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
  }, [language]);

  useEffect(() => {
    audioEngine.voiceGender = voiceGender;
  }, [voiceGender]);

  const hydrateUserData = async () => {
    const [avRes, lvlRes, tmRes, achRes] = await Promise.all([
      apiClient.request<{ avatars: PlayerAvatarRecord[] }>('/api/avatars'),
      apiClient.request<{ levels: LevelWithProgress[] }>(`/api/campaign/levels?mode=${gameMode}`),
      apiClient.request<{ team: TeamState | null }>('/api/teams/current'),
      apiClient.request<{ achievements: Array<{ id: string; title: string; description: string; unlocked_at: string }> }>('/api/game/achievements'),
    ]);
    setSavedAvatars(avRes.avatars);
    const active = avRes.avatars.find((a) => a.isActive) || avRes.avatars[0];
    if (active) setActiveAppearance(active.appearance);
    setLevels(lvlRes.levels);
    setTeam(tmRes.team);
    setAchievements(achRes.achievements);
  };

  const connectRealtime = () => {
    wsRef.current?.close();
    const ws = apiClient.openWebSocket(
      (msg) => {
        if (msg.type === 'CHAT_MESSAGE') {
          setChatMessages((prev) => [
            ...prev.slice(-60),
            {
              id: String(msg.id),
              senderName: String(msg.senderName),
              content: String(msg.content),
              createdAt: String(msg.createdAt),
            },
          ]);
        } else if (msg.type === 'TEAM_UPDATED' && msg.team) {
          setTeam(msg.team as TeamState);
        } else if (msg.type === 'TEAM_STARTED' && msg.levelId) {
          setGameMode('TEAM');
          setActiveLevelId(String(msg.levelId));
          setScreen('PLAYING');
        } else if (msg.type === 'REMOTE_PLAYER_STATE') {
          const rp: RemotePlayerData = {
            userId: String(msg.userId),
            username: String(msg.username),
            position: msg.position as RemotePlayerData['position'],
            state: String(msg.state || 'IDLE'),
            avatar: (msg.avatar as AvatarAppearance) || AVATAR_PRESETS[0].appearance,
          };
          setRemotePlayers((prev) => [...prev.filter((p) => p.userId !== rp.userId), rp]);
        } else if (msg.type === 'PLAYER_DISCONNECTED') {
          setRemotePlayers((prev) => prev.filter((p) => p.userId !== String(msg.userId)));
        }
      },
      (connected) => setWsConnected(connected),
    );
    wsRef.current = ws;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      if (authMode === 'REGISTER') {
        const res = await apiClient.request<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            username: usernameInput.trim(),
            email: emailInput.trim(),
            password: passwordInput,
            language,
          }),
        });
        apiClient.setToken(res.token);
        setUser(res.user);
      } else {
        const res = await apiClient.request<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier: identifier.trim(), password: passwordInput }),
        });
        apiClient.setToken(res.token);
        setUser(res.user);
      }
      await hydrateUserData();
      connectRealtime();
      setScreen('OPENING_CINEMATIC');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const handleGuestLogin = async () => {
    setAuthError(null);
    setGuestLoading(true);
    try {
      const res = await apiClient.request<{ token: string; user: UserProfile }>('/api/auth/guest', {
        method: 'POST',
        body: JSON.stringify({ language }),
      });
      apiClient.setToken(res.token);
      setUser(res.user);
      await hydrateUserData();
      connectRealtime();
      setScreen('OPENING_CINEMATIC');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Guest login failed');
    } finally {
      setGuestLoading(false);
    }
  };

  const handleSendChat = (channelType: 'TEAM' | 'GLOBAL', content: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'CHAT_SEND', channelType, content }));
    }
  };

  // --- SCREEN 1: LANGUAGE SELECTION (17 WORLD LANGUAGES) ---
  if (screen === 'LANGUAGE_SELECT') {
    const filtered = SUPPORTED_LANGUAGES.filter(
      (l) =>
        l.nativeName.toLowerCase().includes(langSearch.toLowerCase()) ||
        l.englishName.toLowerCase().includes(langSearch.toLowerCase()),
    );
    return (
      <div className="min-h-screen bg-[#070a12] text-[#f4efe6] flex items-center justify-center p-6">
        <div className="max-w-3xl w-full bg-[#0f1624] border border-amber-500/30 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="text-center space-y-1">
            <div className="text-xs tracking-[0.35em] text-amber-400">THE DIVINE LEGACY</div>
            <h1 className="text-2xl font-bold">{t(language, 'selectLanguage')}</h1>
            <p className="text-xs text-slate-400">
              17 international languages supported. Each multiplayer teammate can play in their own language.
            </p>
          </div>
          <input
            value={langSearch}
            onChange={(e) => setLangSearch(e.target.value)}
            placeholder="Search language (English, தமிழ், हिन्दी, العربية, 日本語...)"
            className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-72 overflow-y-auto">
            {filtered.map((lang) => (
              <button
                key={lang.code}
                onClick={() => setLanguage(lang.code)}
                className={`p-3 rounded-xl border text-left transition ${
                  language === lang.code
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="font-bold text-sm">{lang.nativeName}</div>
                <div className="text-[11px] text-slate-400">{lang.englishName}</div>
              </button>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => setScreen('LOGIN')}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
            >
              {t(language, 'continueBtn')} →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- SCREEN 2: AUTHENTICATION (LOGIN / REGISTER / GOOGLE ADAPTER) ---
  if (screen === 'LOGIN' || screen === 'REGISTER') {
    return (
      <div className="min-h-screen bg-[#070a12] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#0f1624] border border-amber-500/30 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="text-center space-y-1">
            <div className="text-xs tracking-[0.35em] text-amber-400">{t(language, 'gameTitle')}</div>
            <h1 className="text-2xl font-bold">
              {authMode === 'LOGIN' ? t(language, 'loginTitle') : t(language, 'registerTitle')}
            </h1>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setAuthMode('LOGIN');
                setAuthError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold ${
                authMode === 'LOGIN' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => {
                setAuthMode('REGISTER');
                setAuthError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold ${
                authMode === 'REGISTER' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === 'REGISTER' ? (
              <>
                <input
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Explorer Username (letters, numbers, _)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                />
                <input
                  required
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Email Address"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                />
              </>
            ) : (
              <input
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Username or Email"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
              />
            )}

            <input
              required
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
            />

            {authError && (
              <div className="p-2.5 rounded-lg bg-red-950/70 border border-red-500/50 text-red-200 text-xs">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
            >
              {authMode === 'LOGIN' ? 'Enter Sanctuary' : 'Create Account & Begin'}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <button
              type="button"
              onClick={handleGuestLogin}
              disabled={guestLoading}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg"
            >
              {guestLoading ? 'Creating Guest Explorer...' : 'Continue as Guest (Instant Play) →'}
            </button>

            {googleConfigured ? (
              <button
                type="button"
                onClick={() =>
                  setAuthError('Google OAuth is enabled. Complete sign-in with your configured Google OAuth popup.')
                }
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-semibold"
              >
                Continue with Google (OAuth 2.0)
              </button>
            ) : (
              <div className="text-[11px] text-slate-400 text-center px-2">
                Google Sign-In is optional (set <code className="text-amber-300">GOOGLE_OAUTH_CLIENT_ID</code> in <code className="text-amber-300">.env</code> to enable). Use <strong>Continue as Guest</strong> above to play right away.
              </div>
            )}

            <button
              type="button"
              onClick={() => setScreen('LANGUAGE_SELECT')}
              className="w-full py-1.5 text-xs text-slate-400 hover:text-amber-300"
            >
              ← Change Language ({language.toUpperCase()})
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- SCREEN 3: OPENING CINEMATIC ---
  if (screen === 'OPENING_CINEMATIC') {
    return <OpeningCinematicScreen language={language} onComplete={() => setScreen('MAIN_LOBBY')} />;
  }

  // --- SCREEN 4: STANDALONE 3D AVATAR CREATOR ---
  if (screen === 'AVATAR_CREATOR') {
    return (
      <AvatarCreatorScreen
        savedAvatars={savedAvatars}
        activeAppearance={activeAppearance}
        onSaveAvatar={async (name, appearance) => {
          const res = await apiClient.request<{ avatar: PlayerAvatarRecord }>('/api/avatars', {
            method: 'POST',
            body: JSON.stringify({ name, appearance }),
          });
          setActiveAppearance(res.avatar.appearance);
          await hydrateUserData();
        }}
        onSelectSaved={async (avatarId, appearance) => {
          await apiClient.request(`/api/avatars/${avatarId}/activate`, { method: 'PUT' });
          setActiveAppearance(appearance);
          await hydrateUserData();
        }}
        onBack={() => setScreen('MAIN_LOBBY')}
      />
    );
  }

  // --- SCREEN 5: 3D GAMEPLAY WORLD ---
  if (screen === 'PLAYING' && user) {
    const levelDef = getLevelById(activeLevelId) || CAMPAIGN_LEVELS[0];
    return (
      <GamePlayScreen
        level={levelDef}
        mode={gameMode}
        teamId={team?.id || null}
        language={language}
        username={user.username}
        avatar={activeAppearance}
        ws={wsRef.current}
        chatMessages={chatMessages}
        remotePlayers={remotePlayers}
        onSendChat={handleSendChat}
        onLevelComplete={async (stats) => {
          setLastResult(stats);
          await hydrateUserData();
          setScreen('RESULTS');
        }}
        onExitToLobby={() => setScreen('MAIN_LOBBY')}
      />
    );
  }

  // --- SCREEN 6: LEVEL COMPLETION RESULTS ---
  if (screen === 'RESULTS' && lastResult) {
    const lvl = getLevelById(lastResult.levelId);
    const isFinalVictory = lastResult.levelId === 'L10';
    return (
      <div className="min-h-screen bg-[#070a12] flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-[#0f1624] border border-amber-500/40 rounded-2xl p-8 text-center space-y-5 shadow-2xl">
          <div className="text-xs tracking-[0.35em] text-amber-400">
            {isFinalVictory ? 'CAMPAIGN COMPLETE — ANCIENT WEAPON DISCOVERED' : 'CHAMBER CONQUERED'}
          </div>
          <h1 className="text-3xl font-bold text-amber-100">{lvl?.name}</h1>
          {isFinalVictory && (
            <p className="text-sm text-amber-200/90 leading-relaxed">
              Through pure human intellect, observation, and resolve, you have unsealed the Ancient Protective Weapon safeguarded by Lord Vishnu and averted the global catastrophe.
            </p>
          )}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-xs text-slate-400">Time</div>
              <div className="text-lg font-bold text-amber-300">{lastResult.elapsedSec}s</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-xs text-slate-400">Clues</div>
              <div className="text-lg font-bold text-emerald-400">{lastResult.cluesFound}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-xs text-slate-400">Traps Survived</div>
              <div className="text-lg font-bold text-sky-400">{lastResult.trapsSurvived}</div>
            </div>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <button
              onClick={() => setScreen('MAIN_LOBBY')}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold"
            >
              Main Lobby
            </button>
            {lastResult.nextLevelId && (
              <button
                onClick={() => {
                  setActiveLevelId(lastResult.nextLevelId!);
                  setScreen('PLAYING');
                }}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                Enter Next Chamber →
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- MAIN LOBBY & SUB-SCREENS (Modern Competitive-Style 3D Lobby) ---
  return (
    <div className="min-h-screen w-full bg-[#070a12] text-[#f4efe6] flex flex-col">
      {/* Top Bar */}
      <header className="px-5 py-3 bg-[#0c1220] border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400 flex items-center justify-center font-bold text-amber-300">
            DL
          </div>
          <div>
            <div className="font-bold tracking-wider text-sm text-amber-300">{t(language, 'gameTitle')}</div>
            <div className="text-[11px] text-slate-400">
              {user?.username} • Lv.{user?.playerLevel || 1} •{' '}
              <span className={wsConnected ? 'text-emerald-400' : 'text-amber-400'}>
                {wsConnected ? 'Online' : 'Connecting...'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setScreen('AVATAR_CREATOR')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-xs font-semibold text-amber-200"
          >
            {t(language, 'avatarCreator')}
          </button>
          <button
            onClick={() => setScreen('OPENING_CINEMATIC')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs"
          >
            {t(language, 'watchCinematic')}
          </button>
          <button
            onClick={async () => {
              const res = await apiClient.request<{ players: typeof onlineExplorers }>('/api/social/discovery');
              setOnlineExplorers(res.players);
              setScreen('GLOBAL_DISCOVERY');
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs"
          >
            {t(language, 'globalDiscovery')}
          </button>
          <button
            onClick={() => setScreen('ACHIEVEMENTS')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs"
          >
            {t(language, 'achievements')} ({achievements.length})
          </button>
          <button
            onClick={() => setScreen('SETTINGS')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs"
          >
            {t(language, 'settings')}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 max-w-7xl w-full mx-auto">
        {/* LEFT: Navigation & Mode Controls */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#0f1624] border border-amber-500/20 rounded-2xl p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-widest text-amber-400 font-bold">Game Mode</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  setGameMode('SOLO');
                  const lvlRes = await apiClient.request<{ levels: LevelWithProgress[] }>('/api/campaign/levels?mode=SOLO');
                  setLevels(lvlRes.levels);
                  setScreen('MAIN_LOBBY');
                }}
                className={`py-3 rounded-xl font-bold text-sm border ${
                  gameMode === 'SOLO'
                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                {t(language, 'soloMode')}
              </button>
              <button
                onClick={() => {
                  setGameMode('TEAM');
                  setScreen('TEAM_LOBBY');
                }}
                className={`py-3 rounded-xl font-bold text-sm border ${
                  gameMode === 'TEAM'
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                {t(language, 'teamMode')}
              </button>
            </div>
            <p className="text-xs text-slate-400">
              {gameMode === 'SOLO'
                ? 'Independent progression across all 10 chambers with global explorer social channels.'
                : 'Create a team with a unique DIVINE-XXXXX code or join friends for synchronized cooperative trials.'}
            </p>
          </div>

          {/* 10-Level Campaign List */}
          <div className="bg-[#0f1624] border border-amber-500/20 rounded-2xl p-4 space-y-2.5 max-h-[430px] overflow-y-auto">
            <h2 className="text-xs uppercase tracking-widest text-amber-400 font-bold">
              {t(language, 'campaignLevels')} (10 Hours)
            </h2>
            {(levels.length > 0 ? levels : CAMPAIGN_LEVELS.map((l, idx) => ({ ...l, status: idx === 0 ? 'UNLOCKED' : 'LOCKED', bestTimeSec: null }))).map(
              (lvl) => {
                const unlocked = lvl.status !== 'LOCKED';
                return (
                  <button
                    key={lvl.id}
                    disabled={!unlocked}
                    onClick={() => setActiveLevelId(lvl.id)}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      activeLevelId === lvl.id
                        ? 'bg-amber-500/20 border-amber-400'
                        : unlocked
                          ? 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                          : 'bg-slate-950/50 border-slate-900 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-amber-200">
                        L{String(lvl.number).padStart(2, '0')}: {lvl.name}
                      </span>
                      <span className="text-[10px] uppercase text-slate-400">{lvl.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {lvl.avatarInspiration} • {lvl.difficulty}
                    </div>
                  </button>
                );
              },
            )}
          </div>
        </div>

        {/* CENTER / RIGHT: Live 3D Avatar Lobby Showcase OR Contextual Sub-Panel */}
        <div className="lg:col-span-8 bg-[#0f1624] border border-amber-500/20 rounded-2xl p-5 flex flex-col gap-4">
          {screen === 'TEAM_LOBBY' ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-sky-300">COOPERATIVE TEAM LOBBY</h2>
                <button onClick={() => setScreen('MAIN_LOBBY')} className="text-xs text-slate-400 hover:text-white">
                  Back to Showcase
                </button>
              </div>
              {teamError && <div className="p-2.5 rounded bg-red-950/70 border border-red-500 text-xs text-red-200">{teamError}</div>}

              {!team ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                    <h3 className="font-bold text-sm text-amber-300">{t(language, 'createTeam')}</h3>
                    <input
                      value={teamNameInput}
                      onChange={(e) => setTeamNameInput(e.target.value)}
                      placeholder="Team Name"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm"
                    />
                    <button
                      onClick={async () => {
                        setTeamError(null);
                        try {
                          const res = await apiClient.request<{ team: TeamState }>('/api/teams/create', {
                            method: 'POST',
                            body: JSON.stringify({ name: teamNameInput, maxCapacity: 4 }),
                          });
                          setTeam(res.team);
                          wsRef.current?.send(JSON.stringify({ type: 'JOIN_TEAM_CHANNEL', teamId: res.team.id }));
                        } catch (err) {
                          setTeamError(err instanceof Error ? err.message : 'Failed to create team');
                        }
                      }}
                      className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm"
                    >
                      Generate Secure Team Code
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                    <h3 className="font-bold text-sm text-sky-300">{t(language, 'joinTeam')}</h3>
                    <input
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter Code (e.g. DIVINE-7K29X)"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono tracking-widest"
                    />
                    <button
                      onClick={async () => {
                        setTeamError(null);
                        try {
                          const res = await apiClient.request<{ team: TeamState }>('/api/teams/join', {
                            method: 'POST',
                            body: JSON.stringify({ joinCode: joinCodeInput }),
                          });
                          setTeam(res.team);
                          wsRef.current?.send(JSON.stringify({ type: 'JOIN_TEAM_CHANNEL', teamId: res.team.id }));
                        } catch (err) {
                          setTeamError(err instanceof Error ? err.message : 'Failed to join team');
                        }
                      }}
                      className="w-full py-2 rounded-lg bg-sky-500 text-slate-950 font-bold text-sm"
                    >
                      Join Team Lobby
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/40 flex flex-wrap justify-between items-center gap-3">
                    <div>
                      <div className="text-xs text-slate-400">TEAM NAME</div>
                      <div className="text-lg font-bold">{team.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-400">SHAREABLE JOIN CODE</div>
                      <div className="text-xl font-mono font-bold text-amber-400 tracking-widest">{team.joinCode}</div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs text-slate-400 uppercase">
                      Team Members ({team.members.length}/{team.maxCapacity})
                    </div>
                    {team.members.map((m) => (
                      <div
                        key={m.userId}
                        className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between text-sm"
                      >
                        <div>
                          <span className="font-bold">{m.username}</span>{' '}
                          {m.userId === team.leaderId && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">LEADER</span>
                          )}
                          <span className="text-xs text-slate-400 ml-2">[{m.language.toUpperCase()}]</span>
                        </div>
                        <span className={m.isReady ? 'text-emerald-400 font-bold text-xs' : 'text-slate-400 text-xs'}>
                          {m.isReady ? 'READY' : 'NOT READY'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={async () => {
                        const res = await apiClient.request<{ team: TeamState }>('/api/teams/ready', {
                          method: 'POST',
                          body: JSON.stringify({ isReady: true }),
                        });
                        setTeam(res.team);
                      }}
                      className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold text-xs"
                    >
                      Mark Ready
                    </button>
                    {team.leaderId === user?.id && (
                      <button
                        onClick={async () => {
                          await apiClient.request('/api/teams/start', {
                            method: 'POST',
                            body: JSON.stringify({ levelId: activeLevelId }),
                          });
                          setGameMode('TEAM');
                          setScreen('PLAYING');
                        }}
                        className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
                      >
                        Start Synchronized Team Adventure →
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        await apiClient.request('/api/teams/leave', { method: 'POST' });
                        setTeam(null);
                      }}
                      className="ml-auto px-4 py-2 rounded-lg bg-red-950 border border-red-500/50 text-red-200 text-xs"
                    >
                      Leave Team
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : screen === 'GLOBAL_DISCOVERY' ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-amber-300">GLOBAL SOLO EXPLORERS</h2>
                <button onClick={() => setScreen('MAIN_LOBBY')} className="text-xs text-slate-400">Close</button>
              </div>
              <p className="text-xs text-slate-400">
                Communicate and exchange theories with explorers worldwide while keeping your Solo campaign progression independent.
              </p>
              {onlineExplorers.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                  No other explorers online right now. Open a second browser tab with another account to test live global discovery & Team Mode!
                </div>
              ) : (
                <div className="space-y-2">
                  {onlineExplorers.map((p) => (
                    <div key={p.userId} className="p-3 rounded-lg bg-slate-900 flex justify-between text-sm">
                      <span>{p.username}</span>
                      <span className="text-xs text-amber-300">{p.language.toUpperCase()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : screen === 'ACHIEVEMENTS' ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-amber-300">EXPLORER ACHIEVEMENTS</h2>
                <button onClick={() => setScreen('MAIN_LOBBY')} className="text-xs text-slate-400">Close</button>
              </div>
              {achievements.length === 0 ? (
                <p className="text-xs text-slate-400">Complete chambers and discover ancient clues to earn achievements.</p>
              ) : (
                achievements.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-950 border border-amber-500/30">
                    <div className="font-bold text-sm text-amber-300">{a.title}</div>
                    <div className="text-xs text-slate-400">{a.description}</div>
                  </div>
                ))
              )}
            </div>
          ) : screen === 'SETTINGS' ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-amber-300">SETTINGS & AI VOICE NARRATOR</h2>
                <button onClick={() => setScreen('MAIN_LOBBY')} className="text-xs text-slate-400">Close</button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="text-xs text-slate-400">AI Narrator Voice</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['FEMALE', 'MALE'] as const).map((vg) => (
                      <button
                        key={vg}
                        onClick={async () => {
                          setVoiceGender(vg);
                          await apiClient.request('/api/player/preferences', {
                            method: 'PATCH',
                            body: JSON.stringify({ language, voiceGender: vg }),
                          });
                        }}
                        className={`py-2 rounded-lg text-xs font-bold border ${
                          voiceGender === vg ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-slate-900 border-slate-700'
                        }`}
                      >
                        {vg} Voice
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="text-xs text-slate-400">Display & Subtitle Language</div>
                  <button
                    onClick={() => setScreen('LANGUAGE_SELECT')}
                    className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
                  >
                    Change Language ({language.toUpperCase()})
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-[380px]">
                <Avatar3DPreview appearance={activeAppearance} animationState="IDLE" cameraAngle="FRONT" zoom={0.25} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                <div>
                  <div className="text-xs text-amber-400 font-bold">SELECTED CHAMBER</div>
                  <div className="text-base font-bold">
                    {getLevelById(activeLevelId)?.name} ({gameMode})
                  </div>
                </div>
                <button
                  onClick={() => setScreen('PLAYING')}
                  className="px-8 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm tracking-wide shadow-[0_0_25px_rgba(245,158,11,0.4)]"
                >
                  START 3D ADVENTURE →
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
