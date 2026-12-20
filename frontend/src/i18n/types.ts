export const SUPPORTED_LOCALES = [
  { code: "en", nativeName: "English", englishName: "English" },
  { code: "hi", nativeName: "हिन्दी", englishName: "Hindi" },
  { code: "kn", nativeName: "ಕನ್ನಡ", englishName: "Kannada" },
  { code: "ta", nativeName: "தமிழ்", englishName: "Tamil" },
  { code: "te", nativeName: "తెలుగు", englishName: "Telugu" },
  { code: "ml", nativeName: "മലയാളം", englishName: "Malayalam" },
  { code: "mr", nativeName: "मराठी", englishName: "Marathi" },
  { code: "bn", nativeName: "বাংলা", englishName: "Bengali" },
  { code: "gu", nativeName: "ગુજરાતી", englishName: "Gujarati" }
] as const;

export type LocaleCode = (typeof SUPPORTED_LOCALES)[number]["code"];

export type TranslationParams = Readonly<Record<string, string | number>>;
