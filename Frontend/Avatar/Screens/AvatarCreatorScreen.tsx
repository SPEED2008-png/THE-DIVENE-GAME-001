import React, { useState } from 'react';
import {
  AVATAR_PRESETS,
  EYE_COLORS,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKIN_TONES,
  type AvatarAppearance,
  type PlayerAvatarRecord,
} from '../../../Shared/Models/AvatarModels.js';
import { Avatar3DPreview } from '../Components/Avatar3DPreview.js';

interface Props {
  savedAvatars: PlayerAvatarRecord[];
  activeAppearance: AvatarAppearance;
  onSaveAvatar: (name: string, appearance: AvatarAppearance) => Promise<void>;
  onSelectSaved: (avatarId: string, appearance: AvatarAppearance) => Promise<void>;
  onBack: () => void;
}

export const AvatarCreatorScreen: React.FC<Props> = ({
  savedAvatars,
  activeAppearance,
  onSaveAvatar,
  onSelectSaved,
  onBack,
}) => {
  const [appearance, setAppearance] = useState<AvatarAppearance>(activeAppearance);
  const [avatarName, setAvatarName] = useState('Ancient Seeker');
  const [anim, setAnim] = useState<'IDLE' | 'WALKING' | 'RUNNING' | 'JUMPING' | 'VICTORY'>('IDLE');
  const [angle, setAngle] = useState<'FRONT' | 'SIDE' | 'BACK'>('FRONT');
  const [zoom, setZoom] = useState(0.35);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const filteredPresets = AVATAR_PRESETS.filter((p) => p.gender === appearance.gender);

  const update = <K extends keyof AvatarAppearance>(key: K, value: AvatarAppearance[K]) => {
    setAppearance((prev) => ({ ...prev, [key]: value }));
  };

  const handleGenderSwitch = (gender: 'MALE_HERO' | 'FEMALE_HEROINE') => {
    const preset = AVATAR_PRESETS.find((p) => p.gender === gender)!;
    setAppearance({ ...preset.appearance });
  };

  const handleRandomize = () => {
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const presets = AVATAR_PRESETS.filter((p) => p.gender === appearance.gender);
    const base = pick(presets).appearance;
    setAppearance({
      ...base,
      skinTone: pick(SKIN_TONES),
      eyeColor: pick(EYE_COLORS),
      hairColor: pick(HAIR_COLORS),
      outfitPrimaryColor: pick(OUTFIT_COLORS),
      outfitSecondaryColor: pick(OUTFIT_COLORS),
      heightScale: Number((0.95 + Math.random() * 0.1).toFixed(2)),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setStatus(null);
    try {
      await onSaveAvatar(avatarName.trim() || 'Explorer', appearance);
      setStatus('Avatar saved and equipped for Solo & Multiplayer!');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to save avatar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070a12] text-[#f4efe6] p-4 flex flex-col gap-4 overflow-y-auto">
      <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
        <div>
          <h1 className="text-xl font-bold tracking-wider text-amber-400">HUMAN AVATAR CREATOR</h1>
          <p className="text-xs text-slate-400">
            Design your original Male Hero or Female Heroine. Pure human realism — zero superpowers.
          </p>
        </div>
        <button
          onClick={onBack}
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold border border-slate-600"
        >
          Back to Lobby
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
        {/* LEFT PANEL: Category, Presets, Saved Avatars */}
        <div className="lg:col-span-3 bg-[#0f1624] border border-amber-500/20 rounded-xl p-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleGenderSwitch('MALE_HERO')}
              className={`py-2 rounded-lg text-sm font-bold border ${
                appearance.gender === 'MALE_HERO'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900 text-slate-300 border-slate-700'
              }`}
            >
              Male Hero
            </button>
            <button
              onClick={() => handleGenderSwitch('FEMALE_HEROINE')}
              className={`py-2 rounded-lg text-sm font-bold border ${
                appearance.gender === 'FEMALE_HEROINE'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900 text-slate-300 border-slate-700'
              }`}
            >
              Female Heroine
            </button>
          </div>

          <div>
            <h2 className="text-xs uppercase tracking-widest text-amber-400/90 mb-2">Original Presets</h2>
            <div className="flex flex-col gap-2">
              {filteredPresets.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => setAppearance({ ...preset.appearance })}
                  className={`text-left p-2.5 rounded-lg border transition ${
                    appearance.presetId === preset.id
                      ? 'bg-amber-500/15 border-amber-400'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-sm font-semibold">{preset.name}</div>
                  <div className="text-[11px] text-slate-400">{preset.tagline}</div>
                </button>
              ))}
            </div>
          </div>

          {savedAvatars.length > 0 && (
            <div>
              <h2 className="text-xs uppercase tracking-widest text-amber-400/90 mb-2">Saved Avatars</h2>
              <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
                {savedAvatars.map((av) => (
                  <button
                    key={av.id}
                    onClick={() => {
                      setAppearance(av.appearance);
                      setAvatarName(av.name);
                      onSelectSaved(av.id, av.appearance);
                    }}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border ${
                      av.isActive ? 'bg-emerald-900/30 border-emerald-500/60' : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <span>{av.name}</span>
                    {av.isActive && <span className="text-emerald-400 font-bold">ACTIVE</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* CENTER PANEL: Interactive 3D Preview */}
        <div className="lg:col-span-5 bg-[#0f1624] border border-amber-500/20 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex-1 min-h-[380px]">
            <Avatar3DPreview appearance={appearance} animationState={anim} cameraAngle={angle} zoom={zoom} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex gap-1">
              {(['FRONT', 'SIDE', 'BACK'] as const).map((a) => (
                <button
                  key={a}
                  onClick={() => setAngle(a)}
                  className={`px-2.5 py-1 rounded border ${
                    angle === a ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold' : 'bg-slate-900 border-slate-700'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-400">Zoom</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-24 accent-amber-500"
              />
            </div>

            <div className="flex gap-1 flex-wrap">
              {(['IDLE', 'WALKING', 'RUNNING', 'JUMPING', 'VICTORY'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setAnim(st)}
                  className={`px-2 py-1 rounded border ${
                    anim === st ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold' : 'bg-slate-900 border-slate-700'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Customization Controls */}
        <div className="lg:col-span-4 bg-[#0f1624] border border-amber-500/20 rounded-xl p-4 flex flex-col gap-3 overflow-y-auto max-h-[580px]">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Avatar Name</label>
            <input
              value={avatarName}
              onChange={(e) => setAvatarName(e.target.value)}
              maxLength={32}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Hairstyle</label>
              <select
                value={appearance.hairstyle}
                onChange={(e) => update('hairstyle', e.target.value as AvatarAppearance['hairstyle'])}
                className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="explorer_short">Explorer Short</option>
                <option value="swept_back">Swept Back</option>
                <option value="braided_ponytail">Braided Ponytail</option>
                <option value="layered_wave">Layered Wave</option>
                <option value="tactical_bun">Tactical Bun</option>
                <option value="windswept">Windswept</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Body Type</label>
              <select
                value={appearance.bodyType}
                onChange={(e) => update('bodyType', e.target.value as AvatarAppearance['bodyType'])}
                className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="athletic">Athletic</option>
                <option value="slim">Slim</option>
                <option value="average">Average</option>
                <option value="muscular">Muscular</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Outfit</label>
              <select
                value={appearance.outfitId}
                onChange={(e) => update('outfitId', e.target.value as AvatarAppearance['outfitId'])}
                className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="expedition_tunic">Expedition Tunic</option>
                <option value="temple_researcher">Temple Researcher</option>
                <option value="wilderness_jacket">Wilderness Jacket</option>
                <option value="archaeologist_vest">Archaeologist Vest</option>
                <option value="ancient_scout">Ancient Scout</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Accessories</label>
              <select
                value={appearance.accessoryId}
                onChange={(e) => update('accessoryId', e.target.value as AvatarAppearance['accessoryId'])}
                className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="expedition_backpack">Expedition Backpack</option>
                <option value="leather_gloves">Leather Gloves</option>
                <option value="utility_belt">Utility Belt</option>
                <option value="compass_wristband">Compass Wristband</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Skin Tone</label>
            <div className="flex gap-2">
              {SKIN_TONES.map((c) => (
                <button
                  key={c}
                  onClick={() => update('skinTone', c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full border-2 ${appearance.skinTone === c ? 'border-amber-400 scale-110' : 'border-slate-700'}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Hair Color</label>
            <div className="flex gap-2">
              {HAIR_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => update('hairColor', c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full border-2 ${appearance.hairColor === c ? 'border-amber-400 scale-110' : 'border-slate-700'}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Outfit Primary Color</label>
            <div className="flex gap-2 flex-wrap">
              {OUTFIT_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => update('outfitPrimaryColor', c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-md border-2 ${appearance.outfitPrimaryColor === c ? 'border-amber-400 scale-110' : 'border-slate-700'}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Outfit Accent Color</label>
            <div className="flex gap-2 flex-wrap">
              {OUTFIT_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => update('outfitSecondaryColor', c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-md border-2 ${appearance.outfitSecondaryColor === c ? 'border-amber-400 scale-110' : 'border-slate-700'}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 flex justify-between mb-1">
              <span>Height Scale</span>
              <span>{appearance.heightScale.toFixed(2)}x</span>
            </label>
            <input
              type="range"
              min={0.92}
              max={1.08}
              step={0.01}
              value={appearance.heightScale}
              onChange={(e) => update('heightScale', Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          {status && <div className="text-xs p-2 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300">{status}</div>}

          <div className="grid grid-cols-2 gap-2 mt-auto pt-2">
            <button
              onClick={handleRandomize}
              className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold border border-slate-600"
            >
              Randomize
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
            >
              {saving ? 'Saving...' : 'Save & Equip Avatar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
