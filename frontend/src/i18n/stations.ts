import type { LocaleCode } from "./types";

/**
 * Approved station display-name lookup:
 * - Real Indian stations map to their official local-script names.
 * - Fictional demo stations are transliterated (never translated).
 * - Custom user-entered stations pass through unchanged.
 */
const STATION_NAMES: Readonly<Record<string, Readonly<Partial<Record<LocaleCode, string>>>>> = {
  "Bengaluru City": {
    hi: "बेंगलुरु सिटी",
    kn: "ಬೆಂಗಳೂರು ಸಿಟಿ",
    ta: "பெங்களூரு சிட்டி",
    te: "బెంగళూరు సిటీ",
    ml: "ബെംഗളൂരു സിറ്റി",
    mr: "बेंगळुरू सिटी",
    bn: "বেঙ্গালুরু সিটি",
    gu: "બેંગલુરુ સિટી"
  },
  "Mysuru Junction": {
    hi: "मैसूरु जंक्शन",
    kn: "ಮೈಸೂರು ಜಂಕ್ಷನ್",
    ta: "மைசூரு சந்திப்பு",
    te: "మైసూరు జంక్షన్",
    ml: "മൈസൂരു ജംഗ്ഷൻ",
    mr: "म्हैसूर जंक्शन",
    bn: "মাইসুরু জংশন",
    gu: "મૈસુરુ જંક્શન"
  },
  "Mangaluru Central": {
    hi: "मंगलुरु सेंट्रल",
    kn: "ಮಂಗಳೂರು ಸೆಂಟ್ರಲ್",
    ta: "மங்களூரு சென்ட்ரல்",
    te: "మంగళూరు సెంట్రల్",
    ml: "മംഗളൂരു സെൻട്രൽ",
    mr: "मंगळुरू सेंट्रल",
    bn: "ম্যাঙ্গালুরু সেন্ট্রাল",
    gu: "મેંગલુરુ સેન્ટ્રલ"
  },
  "Harbor Central": {
    hi: "हार्बर सेंट्रल",
    kn: "ಹಾರ್ಬರ್ ಸೆಂಟ್ರಲ್",
    ta: "ஹார்பர் சென்ட்ரல்",
    te: "హార్బర్ సెంట్రల్",
    ml: "ഹാർബർ സെൻട്രൽ",
    mr: "हार्बर सेंट्रल",
    bn: "হারবার সেন্ট্রাল",
    gu: "હાર્બર સેન્ટ્રલ"
  },
  "Frostwick Junction": {
    hi: "फ़्रॉस्टविक जंक्शन",
    kn: "ಫ್ರಾಸ್ಟ್‌ವಿಕ್ ಜಂಕ್ಷನ್",
    ta: "ஃப்ராஸ்ட்விக் ஜங்ஷன்",
    te: "ఫ్రాస్ట్‌విక్ జంక్షన్",
    ml: "ഫ്രോസ്റ്റ്‌വിക്ക് ജംഗ്ഷൻ",
    mr: "फ्रॉस्टविक जंक्शन",
    bn: "ফ্রস্টউইক জংশন",
    gu: "ફ્રોસ્ટવિક જંક્શન"
  },
  "Northpine Terminal": {
    hi: "नॉर्थपाइन टर्मिनल",
    kn: "ನಾರ್ತ್‌ಪೈನ್ ಟರ್ಮಿನಲ್",
    ta: "நார்த்பைன் டெர்மினல்",
    te: "నార్త్‌పైన్ టెర్మినల్",
    ml: "നോർത്ത്‌പൈൻ ടെർമിനൽ",
    mr: "नॉर्थपाइन टर्मिनल",
    bn: "নর্থপাইন টার্মিনাল",
    gu: "નોર્થપાઇન ટર્મિનલ"
  },
  "Snowcap Ridge": {
    hi: "स्नोकैप रिज",
    kn: "ಸ್ನೋಕ್ಯಾಪ್ ರಿಡ್ಜ್",
    ta: "ஸ்னோகேப் ரிட்ஜ்",
    te: "స్నోక్యాప్ రిడ్జ్",
    ml: "സ്നോക്യാപ് റിഡ്ജ്",
    mr: "स्नोकॅप रिज",
    bn: "স্নোক্যাপ রিজ",
    gu: "સ્નોકેપ રિજ"
  }
};

export function localizeStationName(station: string, locale: LocaleCode): string {
  if (locale === "en") {
    return station;
  }
  const entry = STATION_NAMES[station.trim()];
  return entry?.[locale] ?? station;
}
