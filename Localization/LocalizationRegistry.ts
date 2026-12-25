import type { LanguageCode } from '../Shared/Enums/GameEnums.js';

export interface LanguageMeta {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  rtl?: boolean;
  voiceSupported: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', voiceSupported: true },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', voiceSupported: true },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', voiceSupported: true },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', voiceSupported: true },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', voiceSupported: true },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', voiceSupported: true },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', voiceSupported: true },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', voiceSupported: true },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', rtl: true, voiceSupported: true },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', voiceSupported: true },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', voiceSupported: true },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', voiceSupported: true },
  { code: 'fr', nativeName: 'Français', englishName: 'French', voiceSupported: true },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', voiceSupported: true },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', voiceSupported: true },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', voiceSupported: true },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', voiceSupported: true },
];

type TranslationKey =
  | 'gameTitle'
  | 'subtitle'
  | 'selectLanguage'
  | 'continueBtn'
  | 'loginTitle'
  | 'registerTitle'
  | 'soloMode'
  | 'teamMode'
  | 'createTeam'
  | 'joinTeam'
  | 'avatarCreator'
  | 'campaignLevels'
  | 'journal'
  | 'aiAssistant'
  | 'settings'
  | 'achievements'
  | 'globalDiscovery'
  | 'watchCinematic';

const BASE_EN: Record<TranslationKey, string> = {
  gameTitle: 'THE DIVINE LEGACY',
  subtitle: 'Quest for the Ancient Weapon',
  selectLanguage: 'Select Your Preferred Language',
  continueBtn: 'Continue',
  loginTitle: 'Explorer Sign In',
  registerTitle: 'Create Explorer Account',
  soloMode: 'Solo Mode',
  teamMode: 'Team Mode',
  createTeam: 'Create Team',
  joinTeam: 'Join Team',
  avatarCreator: '3D Avatar Creator',
  campaignLevels: '10-Level Campaign',
  journal: 'Journal',
  aiAssistant: 'AI Guide',
  settings: 'Settings',
  achievements: 'Achievements',
  globalDiscovery: 'Global Explorers',
  watchCinematic: 'Opening Cinematic',
};

const OVERRIDES: Partial<Record<LanguageCode, Partial<Record<TranslationKey, string>>>> = {
  ta: {
    gameTitle: 'தெய்வீக மரபு',
    subtitle: 'பண்டைய ஆயுதத்தைத் தேடும் பயணம்',
    selectLanguage: 'உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்',
    continueBtn: 'தொடரவும்',
    soloMode: 'தனிநபர் பயன்முறை',
    teamMode: 'குழு பயன்முறை',
    createTeam: 'குழு உருவாக்கு',
    joinTeam: 'குழுவில் சேர்',
    avatarCreator: '3D அவதார் உருவாக்கி',
    journal: 'குறிப்பேடு',
    settings: 'அமைப்புகள்',
  },
  hi: {
    gameTitle: 'दिव्य विरासत',
    subtitle: 'प्राचीन अस्त्र की खोज',
    selectLanguage: 'अपनी भाषा चुनें',
    continueBtn: 'जारी रखें',
    soloMode: 'सोलो मोड',
    teamMode: 'टीम मोड',
    createTeam: 'टीम बनाएं',
    joinTeam: 'टीम में शामिल हों',
    avatarCreator: '3D अवतार निर्माता',
    journal: 'जर्नल',
    settings: 'सेटिंग्स',
  },
  te: {
    selectLanguage: 'మీ భాషను ఎంచుకోండి',
    continueBtn: 'కొనసాగించు',
    soloMode: 'సోలో మోడ్',
    teamMode: 'టీమ్ మోడ్',
  },
  ar: {
    selectLanguage: 'اختر لغتك المفضلة',
    continueBtn: 'متابعة',
    soloMode: 'الوضع الفردي',
    teamMode: 'وضع الفريق',
    settings: 'الإعدادات',
  },
  fr: {
    selectLanguage: 'Choisissez votre langue',
    continueBtn: 'Continuer',
    soloMode: 'Mode Solo',
    teamMode: 'Mode Équipe',
    settings: 'Paramètres',
  },
  es: {
    selectLanguage: 'Selecciona tu idioma',
    continueBtn: 'Continuar',
    soloMode: 'Modo Solo',
    teamMode: 'Modo Equipo',
    settings: 'Ajustes',
  },
  ja: {
    selectLanguage: '言語を選択してください',
    continueBtn: '続ける',
    soloMode: 'ソロモード',
    teamMode: 'チームモード',
    settings: '設定',
  },
  zh: {
    selectLanguage: '选择您的语言',
    continueBtn: '继续',
    soloMode: '单人模式',
    teamMode: '团队模式',
    settings: '设置',
  },
  de: {
    selectLanguage: 'Sprache auswählen',
    continueBtn: 'Weiter',
    soloMode: 'Solo-Modus',
    teamMode: 'Team-Modus',
    settings: 'Einstellungen',
  },
  ru: {
    selectLanguage: 'Выберите язык',
    continueBtn: 'Продолжить',
    soloMode: 'Одиночный режим',
    teamMode: 'Командный режим',
    settings: 'Настройки',
  },
};

export function t(lang: LanguageCode, key: TranslationKey): string {
  return OVERRIDES[lang]?.[key] ?? BASE_EN[key];
}

export function isRtlLanguage(lang: LanguageCode): boolean {
  return Boolean(SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.rtl);
}
