export type AppLanguage =
  | 'English'
  | 'Hindi'
  | 'Telugu'
  | 'Marathi'
  | 'Gujarati'
  | 'Bengali'
  | 'Tamil'
  | 'Kannada';

export const APP_LANGUAGES: AppLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Marathi',
  'Gujarati',
  'Bengali',
  'Tamil',
  'Kannada',
];

export function normalizeAppLanguage(lang?: string | null): AppLanguage {
  const raw = (lang || '').trim();
  const lower = raw.toLowerCase();
  if (lower.startsWith('hi') || raw === 'हिन्दी') return 'Hindi';
  if (lower.startsWith('te') || raw === 'తెలుగు') return 'Telugu';
  if (lower.startsWith('mr') || raw === 'मराठी') return 'Marathi';
  if (lower.startsWith('gu') || raw === 'ગુજરાતી') return 'Gujarati';
  if (lower.startsWith('bn') || raw === 'বাংলা') return 'Bengali';
  if (lower.startsWith('ta') || raw === 'தமிழ்') return 'Tamil';
  if (lower.startsWith('kn') || raw === 'ಕನ್ನಡ') return 'Kannada';
  return 'English';
}

export interface UiLanguageBundle {
  nav: {
    home: string;
    documentsDesktop: string;
    documentsMobile: string;
    healthHelpDesktop: string;
    healthHelpMobile: string;
    sevak: string;
    profile: string;
  };
  home: {
    greeting: string;
    subtitle: string;
    getHelpBtn: string;
    servicesHeading: string;
    dailyCareHeading: string;
    sevakIntro: string;
    sevakPlaceholder: string;
    sevakSend: string;
    sevakFullBtn: string;
    urgentTitle: string;
    urgentBody: string;
    urgentBadge: string;
    cards: {
      understandReportTitle: string;
      understandReportDesc: string;
      understandReportCta: string;
      translateDocTitle: string;
      translateDocDesc: string;
      translateDocCta: string;
      symptomsTitle: string;
      symptomsDesc: string;
      symptomsCta: string;
      healthInfoTitle: string;
      healthInfoDesc: string;
      healthInfoCta: string;
      voiceHelpTitle: string;
      voiceHelpDesc: string;
      voiceHelpCta: string;
    };
  };
  common: {
    simpleModeOn: string;
    simpleModeOff: string;
    offlineTitle: string;
    offlineDesc: string;
    back: string;
    listen: string;
    stopAudio: string;
    voiceUnsupported: string;
    loading: string;
    untranslatedNotice: string;
  };
  disclaimer: string;
}

export const UI_COPY: Record<AppLanguage, UiLanguageBundle> = {
  English: {
    nav: {
      home: 'Home',
      documentsDesktop: 'My Documents',
      documentsMobile: 'Documents',
      healthHelpDesktop: 'Health Help',
      healthHelpMobile: 'Health Help',
      sevak: 'Sevak',
      profile: 'Profile',
    },
    home: {
      greeting: 'Namaste',
      subtitle: 'Understand prescriptions, lab reports, and health guidance in plain words.',
      getHelpBtn: 'Get Healthcare Help',
      servicesHeading: 'How can AarogyaSeva help you today?',
      dailyCareHeading: 'Daily Care, Family & Verified Facilities',
      sevakIntro: 'Namaste! I’m Sevak. How can I help you today?',
      sevakPlaceholder: 'Ask a health question…',
      sevakSend: 'Send',
      sevakFullBtn: 'Chat with Sevak',
      urgentTitle: 'Need urgent medical help?',
      urgentBody:
        'If someone has trouble breathing, severe chest pain, or heavy bleeding, visit the nearest Primary Health Centre (PHC) or ask someone nearby to dial 108 from a phone.',
      urgentBadge: 'Dial 108 on a phone • Nearest PHC',
      cards: {
        understandReportTitle: 'Understand My Report',
        understandReportDesc: 'Read lab test values, medicine doses, and clinic instructions in plain words.',
        understandReportCta: 'Understand Report',
        translateDocTitle: 'Translate Medical Document',
        translateDocDesc: 'Upload a prescription photo or PDF and read it in your preferred language.',
        translateDocCta: 'Translate Document',
        symptomsTitle: 'Ask About Symptoms',
        symptomsDesc: 'Learn what a symptom may mean, safe home care, and when to visit a clinic.',
        symptomsCta: 'Check Symptoms',
        healthInfoTitle: 'Health Information',
        healthInfoDesc: 'Browse clear guides on common illnesses, prevention, and nutrition.',
        healthInfoCta: 'Read Health Info',
        voiceHelpTitle: 'Voice-Based Help',
        voiceHelpDesc: 'Speak or listen to health explanations with Sevak in your language.',
        voiceHelpCta: 'Open Voice Help',
      },
    },
    common: {
      simpleModeOn: 'Simple Mode: ON (Large Text)',
      simpleModeOff: 'Simple Mode (Larger Text)',
      offlineTitle: 'You are offline right now',
      offlineDesc: 'Saved guides and documents stay readable. Live AI and searches need internet.',
      back: 'Back',
      listen: 'Listen',
      stopAudio: 'Stop Audio',
      voiceUnsupported: 'Voice input is not supported on this browser — please type above.',
      loading: 'Loading...',
      untranslatedNotice: 'Original text shown (live translation unavailable or pending).',
    },
    disclaimer:
      'This explanation is for general understanding and does not replace a doctor or health worker.',
  },
  Hindi: {
    nav: {
      home: 'होम',
      documentsDesktop: 'मेरे दस्तावेज़',
      documentsMobile: 'दस्तावेज़',
      healthHelpDesktop: 'स्वास्थ्य मदद',
      healthHelpMobile: 'मदद',
      sevak: 'सेवक',
      profile: 'प्रोफ़ाइल',
    },
    home: {
      greeting: 'नमस्ते',
      subtitle: 'अपनी पसंदीदा भाषा में पर्चे, जांच रिपोर्ट और स्वास्थ्य जानकारी सरल शब्दों में समझें।',
      getHelpBtn: 'स्वास्थ्य सहायता प्राप्त करें',
      servicesHeading: 'आज आरोग्यसेवा आपकी क्या मदद कर सकता है?',
      dailyCareHeading: 'दैनिक देखभाल, परिवार और नज़दीकी केंद्र',
      sevakIntro: 'नमस्ते! मैं सेवक हूँ। आज मैं आपकी क्या मदद कर सकता हूँ?',
      sevakPlaceholder: 'स्वास्थ्य से जुड़ा सवाल पूछें…',
      sevakSend: 'भेजें',
      sevakFullBtn: 'सेवक से बात करें',
      urgentTitle: 'क्या तुरंत चिकित्सा सहायता चाहिए?',
      urgentBody:
        'सांस लेने में तकलीफ, सीने में तेज़ दर्द या अधिक रक्तस्राव होने पर तुरंत नज़दीकी प्राथमिक स्वास्थ्य केंद्र (PHC) जाएं या किसी फोन से 108 नंबर पर कॉल करें।',
      urgentBadge: 'फोन से 108 मिलाएं • नज़दीकी PHC',
      cards: {
        understandReportTitle: 'मेरी रिपोर्ट समझें',
        understandReportDesc: 'जांच के नंबर, दवा की खुराक और निर्देश आसान शब्दों में पढ़ें।',
        understandReportCta: 'रिपोर्ट समझें',
        translateDocTitle: 'दस्तावेज़ अनुवाद करें',
        translateDocDesc: 'पर्चे की फोटो या PDF अपलोड करें और अपनी भाषा में पढ़ें।',
        translateDocCta: 'दस्तावेज़ अनुवाद',
        symptomsTitle: 'लक्षणों के बारे में पूछें',
        symptomsDesc: 'लक्षण के संभावित कारण, घरेलू देखभाल और डॉक्टर को दिखाने का समय जानें।',
        symptomsCta: 'लक्षण देखें',
        healthInfoTitle: 'स्वास्थ्य जानकारी',
        healthInfoDesc: 'आम बीमारियों, बचाव और पोषण से जुड़ी भरोसेमंद जानकारी पढ़ें।',
        healthInfoCta: 'जानकारी पढ़ें',
        voiceHelpTitle: 'आवाज़ से मदद',
        voiceHelpDesc: 'सेवक के साथ बोलकर सवाल पूछें और जवाब सुनें।',
        voiceHelpCta: 'आवाज़ मदद खोलें',
      },
    },
    common: {
      simpleModeOn: 'सरल मोड: चालू (बड़ा अक्षर)',
      simpleModeOff: 'सरल मोड (बड़ा अक्षर)',
      offlineTitle: 'अभी इंटरनेट बंद है',
      offlineDesc: 'सहेजे गए दस्तावेज़ और गाइड अभी भी पढ़े जा सकते हैं। लाइव AI के लिए इंटरनेट ज़रूरी है।',
      back: 'वापस',
      listen: 'सुनें',
      stopAudio: 'रोकें',
      voiceUnsupported: 'इस ब्राउज़र में आवाज़ टाइपिंग उपलब्ध नहीं है — कृपया लिखकर पूछें।',
      loading: 'लोड हो रहा है...',
      untranslatedNotice: 'मूल पाठ दिखाया जा रहा है (अनुवाद उपलब्ध नहीं था)।',
    },
    disclaimer:
      'यह जानकारी केवल सामान्य समझ के लिए है और डॉक्टर या स्वास्थ्य कार्यकर्ता की सलाह का स्थान नहीं लेती है।',
  },
  Telugu: {
    nav: {
      home: 'హోమ్',
      documentsDesktop: 'నా పత్రాలు',
      documentsMobile: 'పత్రాలు',
      healthHelpDesktop: 'ఆరోగ్య సహాయం',
      healthHelpMobile: 'సహాయం',
      sevak: 'సేవక్',
      profile: 'ప్రొఫైల్',
    },
    home: {
      greeting: 'నమస్తే',
      subtitle: 'మీకు సౌకర్యవంతమైన భాషలో ఆరోగ్య సమాచారాన్ని సులభంగా అర్థం చేసుకోండి.',
      getHelpBtn: 'ఆరోగ్య సహాయం పొందండి',
      servicesHeading: 'ఈ రోజు ఆరోగ్యసేవ మీకు ఎలా సహాయపడుతుంది?',
      dailyCareHeading: 'రోజువారీ సంరక్షణ, కుటుంబం మరియు క్లినిక్‌లు',
      sevakIntro: 'నమస్తే! నేను సేవక్‌ని. ఈ రోజు మీకు ఎలా సహాయం చేయగలను?',
      sevakPlaceholder: 'ఆరోగ్య ప్రశ్న అడగండి…',
      sevakSend: 'పంపండి',
      sevakFullBtn: 'సేవక్‌తో చాట్ చేయండి',
      urgentTitle: 'వెంటనే వైద్య సహాయం కావాలా?',
      urgentBody:
        'శ్వాస తీసుకోవడంలో ఇబ్బంది, ఛాతీ నొప్పి లేదా తీవ్రమైన సమస్య ఉంటే, వెంటనే సమీపంలోని ప్రాథమిక ఆరోగ్య కేంద్రం (PHC) కు వెళ్లండి లేదా ఫోన్ నుండి 108 కు కాల్ చేయండి.',
      urgentBadge: 'ఫోన్ ద్వారా 108 • సమీప PHC',
      cards: {
        understandReportTitle: 'నా రిపోర్ట్ అర్థం చేసుకోండి',
        understandReportDesc: 'ల్యాబ్ విలువలు మరియు మందుల సూచనలను సులభమైన మాటల్లో చూడండి.',
        understandReportCta: 'రిపోర్ట్ చూడండి',
        translateDocTitle: 'వైద్య పత్రం అనువాదం',
        translateDocDesc: 'మందుల చీటీ ఫోటో లేదా PDF అప్‌లోడ్ చేసి మీ భాషలో చదవండి.',
        translateDocCta: 'అనువదించండి',
        symptomsTitle: 'లక్షణాల గురించి అడగండి',
        symptomsDesc: 'లక్షణాల కారణాలు, ఇంటి జాగ్రత్తలు మరియు డాక్టర్‌ను ఎప్పుడు కలవాలో తెలుసుకోండి.',
        symptomsCta: 'లక్షణాలు చూడండి',
        healthInfoTitle: 'ఆరోగ్య సమాచారం',
        healthInfoDesc: 'సాధారణ వ్యాధులు, నివారణ మరియు పోషకాహార మార్గదర్శకాలు చదవండి.',
        healthInfoCta: 'సమాచారం చదవండి',
        voiceHelpTitle: 'వాయిస్ సహాయం',
        voiceHelpDesc: 'సేవక్‌తో మాట్లాడి ఆరోగ్య వివరణలను వినండి.',
        voiceHelpCta: 'వాయిస్ సహాయం',
      },
    },
    common: {
      simpleModeOn: 'సింపుల్ మోడ్: ఆన్ (పెద్ద అక్షరాలు)',
      simpleModeOff: 'సింపుల్ మోడ్ (పెద్ద అక్షరాలు)',
      offlineTitle: 'ఇంటర్నెట్ అందుబాటులో లేదు',
      offlineDesc: 'సేవ్ చేసిన గైడ్‌లు మరియు పత్రాలు ఆఫ్‌లైన్‌లో చదవగలరు.',
      back: 'వెనుకకు',
      listen: 'వినండి',
      stopAudio: 'ఆపండి',
      voiceUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ అందుబాటులో లేదు — దయచేసి టైప్ చేయండి.',
      loading: 'లోడ్ అవుతోంది...',
      untranslatedNotice: 'మూల పాఠం చూపబడింది (అనువాదం అందుబాటులో లేదు).',
    },
    disclaimer:
      'ఈ వివరణ సాధారణ అవగాహన కోసం మాత్రమే. ఇది డాక్టర్ లేదా ఆరోగ్య కార్యకర్త సలహాకు ప్రత్యామ్నాయం కాదు.',
  },
  Marathi: {
    nav: {
      home: 'मुख्यपृष्ठ',
      documentsDesktop: 'माझी कागदपत्रे',
      documentsMobile: 'कागदपत्रे',
      healthHelpDesktop: 'आरोग्य मदत',
      healthHelpMobile: 'मदत',
      sevak: 'सेवक',
      profile: 'प्रोफाइल',
    },
    home: {
      greeting: 'नमस्कार',
      subtitle: 'तुमच्या सोयीच्या भाषेत औषधांची चिठ्ठी, अहवाल आणि आरोग्य माहिती सोप्या शब्दांत समजून घ्या.',
      getHelpBtn: 'आरोग्य मदत मिळवा',
      servicesHeading: 'आज आरोग्यसेवा तुम्हाला कशी मदत करू शकते?',
      dailyCareHeading: 'दैनंदिन काळजी, कुटुंब आणि जवळची केंद्रे',
      sevakIntro: 'नमस्कार! मी सेवक आहे. आज मी तुम्हाला कशी मदत करू शकतो?',
      sevakPlaceholder: 'आरोग्याबाबत प्रश्न विचारा…',
      sevakSend: 'पाठवा',
      sevakFullBtn: 'सेवकशी बोला',
      urgentTitle: 'तातडीची वैद्यकीय मदत हवी आहे का?',
      urgentBody:
        'श्वास घेण्यास त्रास, छातीत तीव्र दुखणे किंवा जास्त रक्तस्राव होत असल्यास जवळच्या प्राथमिक आरोग्य केंद्रात (PHC) जा किंवा फोनवरून 108 वर कॉल करा.',
      urgentBadge: 'फोनवरून 108 करा • जवळचे PHC',
      cards: {
        understandReportTitle: 'माझा अहवाल समजून घ्या',
        understandReportDesc: 'तपासणीचे आकडे आणि औषधांच्या सूचना सोप्या भाषेत वाचा.',
        understandReportCta: 'अहवाल पहा',
        translateDocTitle: 'वैद्यकीय कागदपत्र भाषांतर',
        translateDocDesc: 'चिठ्ठीचा फोटो किंवा PDF अपलोड करा आणि तुमच्या भाषेत वाचा.',
        translateDocCta: 'भाषांतर करा',
        symptomsTitle: 'लक्षणांबद्दल विचारा',
        symptomsDesc: 'लक्षणांची कारणे, घरगुती काळजी आणि डॉक्टरांना कधी भेटावे ते जाणून घ्या.',
        symptomsCta: 'लक्षणे पहा',
        healthInfoTitle: 'आरोग्य माहिती',
        healthInfoDesc: 'सामान्य आजार, प्रतिबंध आणि आहाराविषयी विश्वासार्ह माहिती वाचा.',
        healthInfoCta: 'माहिती वाचा',
        voiceHelpTitle: 'आवाजातून मदत',
        voiceHelpDesc: 'सेवकसोबत बोलून किंवा ऐकून आरोग्य माहिती मिळवा.',
        voiceHelpCta: 'आवाज मदत उघडा',
      },
    },
    common: {
      simpleModeOn: 'सोपा मोड: चालू (मोठे अक्षर)',
      simpleModeOff: 'सोपा मोड (मोठे अक्षर)',
      offlineTitle: 'सध्या इंटरनेट बंद आहे',
      offlineDesc: 'जतन केलेली कागदपत्रे व माहिती ऑफलाइन वाचता येईल.',
      back: 'मागे',
      listen: 'ऐका',
      stopAudio: 'थांबवा',
      voiceUnsupported: 'या ब्राउझरमध्ये आवाज इनपुट उपलब्ध नाही — कृपया टाइप करा.',
      loading: 'लोड होत आहे...',
      untranslatedNotice: 'मूळ मजकूर दाखवला आहे (भाषांतर उपलब्ध नाही).',
    },
    disclaimer:
      'ही माहिती केवळ सामान्य समजुतीसाठी आहे; ती डॉक्टर किंवा आरोग्य कार्यकर्त्यांचा सल्ला बदलू शकत नाही.',
  },
  Gujarati: {
    nav: {
      home: 'હોમ',
      documentsDesktop: 'મારા દસ્તાવેજો',
      documentsMobile: 'દસ્તાવેજો',
      healthHelpDesktop: 'આરોગ્ય મદદ',
      healthHelpMobile: 'મદદ',
      sevak: 'સેવક',
      profile: 'પ્રોફાઇલ',
    },
    home: {
      greeting: 'નમસ્તે',
      subtitle: 'તમારી ભાષામાં દવાની ચિઠ્ઠી, રિપોર્ટ અને આરોગ્ય માહિતી સરળ શબ્દોમાં સમજો.',
      getHelpBtn: 'આરોગ્ય મદદ મેળવો',
      servicesHeading: 'આજે આરોગ્યસેવા તમને કેવી રીતે મદદ કરી શકે છે?',
      dailyCareHeading: 'દૈનિક સંભાળ, પરિવાર અને નજીકના કેન્દ્રો',
      sevakIntro: 'નમસ્તે! હું સેવક છું. આજે હું તમને કેવી મદદ કરી શકું?',
      sevakPlaceholder: 'આરોગ્ય વિશે પ્રશ્ન પૂછો…',
      sevakSend: 'મોકલો',
      sevakFullBtn: 'સેવક સાથે વાત કરો',
      urgentTitle: 'તાત્કાલિક તબીબી મદદની જરૂર છે?',
      urgentBody:
        'શ્વાસ લેવામાં તકલીફ, છાતીમાં દુખાવો કે વધુ રક્તસ્રાવ હોય તો નજીકના પ્રાથમિક આરોગ્ય કેન્દ્ર (PHC) પર જાઓ અથવા 108 પર કૉલ કરો.',
      urgentBadge: 'ફોનથી 108 ડાયલ કરો • નજીકનું PHC',
      cards: {
        understandReportTitle: 'મારો રિપોર્ટ સમજો',
        understandReportDesc: 'લેબ ટેસ્ટના આંકડા અને દવાની સૂચનાઓ સરળ ભાષામાં વાંચો.',
        understandReportCta: 'રિપોર્ટ સમજો',
        translateDocTitle: 'દસ્તાવેજ અનુવાદ કરો',
        translateDocDesc: 'પ્રિસ્ક્રિપ્શનનો ફોટો અથવા PDF અપલોડ કરી તમારી ભાષામાં વાંચો.',
        translateDocCta: 'અનુવાદ કરો',
        symptomsTitle: 'લક્ષણો વિશે પૂછો',
        symptomsDesc: 'લક્ષણોના કારણો, ઘરેલું સંભાળ અને ડૉક્ટરને ક્યારે મળવું તે જાણો.',
        symptomsCta: 'લક્ષણો જુઓ',
        healthInfoTitle: 'આરોગ્ય માહિતી',
        healthInfoDesc: 'સામાન્ય રોગો, બચાવ અને પોષણ વિશે વિશ્વસનીય માર્ગદર્શન વાંચો.',
        healthInfoCta: 'માહિતી વાંચો',
        voiceHelpTitle: 'અવાજ દ્વારા મદદ',
        voiceHelpDesc: 'સેવક સાથે બોલીને અથવા સાંભળીને આરોગ્ય માહિતી મેળવો.',
        voiceHelpCta: 'અવાજ મદદ ખોલો',
      },
    },
    common: {
      simpleModeOn: 'સરળ મોડ: ચાલુ (મોટા અક્ષર)',
      simpleModeOff: 'સરળ મોડ (મોટા અક્ષર)',
      offlineTitle: 'અત્યારે ઇન્ટરનેટ બંધ છે',
      offlineDesc: 'સેવ કરેલા દસ્તાવેજો અને માર્ગદર્શિકા ઓફલાઇન વાંચી શકાય છે.',
      back: 'પાછા જાઓ',
      listen: 'સાંભળો',
      stopAudio: 'રોકો',
      voiceUnsupported: 'આ બ્રાઉઝરમાં વૉઇસ ઇનપુટ ઉપલબ્ધ નથી — કૃપા કરીને ટાઇપ કરો.',
      loading: 'લોડ થઈ રહ્યું છે...',
      untranslatedNotice: 'મૂળ લખાણ બતાવેલ છે (અનુવાદ ઉપલબ્ધ નથી).',
    },
    disclaimer:
      'આ સમજૂતી માત્ર સામાન્ય જાણકારી માટે છે અને ડૉક્ટર કે આરોગ્ય કાર્યકરની સલાહનું સ્થાન લેતી નથી.',
  },
  Bengali: {
    nav: {
      home: 'হোম',
      documentsDesktop: 'আমার নথিপত্র',
      documentsMobile: 'নথিপত্র',
      healthHelpDesktop: 'স্বাস্থ্য সহায়তা',
      healthHelpMobile: 'সহায়তা',
      sevak: 'সেবক',
      profile: 'প্রোফাইল',
    },
    home: {
      greeting: 'নমস্কার',
      subtitle: 'আপনার পছন্দের ভাষায় প্রেসক্রিপশন, পরীক্ষার রিপোর্ট ও স্বাস্থ্য তথ্য সহজ ভাষায় বুঝুন।',
      getHelpBtn: 'স্বাস্থ্য সহায়তা পান',
      servicesHeading: 'আজ আরোগ্যসেবা আপনাকে কীভাবে সাহায্য করতে পারে?',
      dailyCareHeading: 'দৈনন্দিন যত্ন, পরিবার এবং যাচাইকৃত কেন্দ্র',
      sevakIntro: 'নমস্কার! আমি সেবক। আজ আপনাকে কীভাবে সাহায্য করতে পারি?',
      sevakPlaceholder: 'স্বাস্থ্য সংক্রান্ত প্রশ্ন লিখুন…',
      sevakSend: 'পাঠান',
      sevakFullBtn: 'সেবকের সাথে কথা বলুন',
      urgentTitle: 'জরুরি চিকিৎসা প্রয়োজন?',
      urgentBody:
        'শ্বাসকষ্ট, বুকে তীব্র ব্যথা বা অতিরিক্ত রক্তক্ষরণ হলে দ্রুত নিকটস্থ প্রাথমিক স্বাস্থ্যকেন্দ্রে (PHC) যান অথবা ফোন থেকে ১০৮ নম্বরে কল করুন।',
      urgentBadge: 'ফোনে ১০৮ কল করুন • নিকটস্থ PHC',
      cards: {
        understandReportTitle: 'আমার রিপোর্ট বুঝুন',
        understandReportDesc: 'ল্যাব পরীক্ষার ফল এবং ওষুধের নিয়ম সহজ ভাষায় পড়ুন।',
        understandReportCta: 'রিপোর্ট বুঝুন',
        translateDocTitle: 'মেডিকেল নথি অনুবাদ',
        translateDocDesc: 'প্রেসক্রিপশনের ছবি বা PDF আপলোড করে আপনার ভাষায় পড়ুন।',
        translateDocCta: 'অনুবাদ করুন',
        symptomsTitle: 'উপসর্গ সম্পর্কে জানুন',
        symptomsDesc: 'উপসর্গের কারণ, ঘরোয়া যত্ন ও কখন ডাক্তার দেখাবেন তা জানুন।',
        symptomsCta: 'উপসর্গ দেখুন',
        healthInfoTitle: 'স্বাস্থ্য তথ্য',
        healthInfoDesc: 'সাধারণ রোগ, প্রতিরোধ ও পুষ্টি বিষয়ক নির্ভরযোগ্য তথ্য পড়ুন।',
        healthInfoCta: 'তথ্য পড়ুন',
        voiceHelpTitle: 'ভয়েস সহায়তা',
        voiceHelpDesc: 'সেবকের সাথে কথা বলে বা শুনে স্বাস্থ্য নির্দেশিকা পান।',
        voiceHelpCta: 'ভয়েস সহায়তা খুলুন',
      },
    },
    common: {
      simpleModeOn: 'সহজ মোড: চালু (বড় লেখা)',
      simpleModeOff: 'সহজ মোড (বড় লেখা)',
      offlineTitle: 'আপনি এখন অফলাইনে আছেন',
      offlineDesc: 'সংরক্ষিত নির্দেশিকা ও নথি অফলাইনেও পড়া যাবে।',
      back: 'ফিরে যান',
      listen: 'শুনুন',
      stopAudio: 'থামান',
      voiceUnsupported: 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয় — অনুগ্রহ করে টাইপ করুন।',
      loading: 'লোড হচ্ছে...',
      untranslatedNotice: 'মূল লেখা দেখানো হয়েছে (অনুবাদ উপলব্ধ নয়)।',
    },
    disclaimer:
      'এই ব্যাখ্যা শুধুমাত্র সাধারণ বোঝার জন্য; এটি ডাক্তার বা স্বাস্থ্যকর্মীর পরামর্শের বিকল্প নয়।',
  },
  Tamil: {
    nav: {
      home: 'முகப்பு',
      documentsDesktop: 'என் ஆவணங்கள்',
      documentsMobile: 'ஆவணங்கள்',
      healthHelpDesktop: 'மருத்துவ உதவி',
      healthHelpMobile: 'உதவி',
      sevak: 'சேவக்',
      profile: 'சுயவிவரம்',
    },
    home: {
      greeting: 'வணக்கம்',
      subtitle: 'உங்களுக்குப் புரிந்த மொழியில் மருந்து சீட்டு, பரிசோதனை அறிக்கை மற்றும் சுகாதாரத் தகவலை எளிமையாக அறிந்துகொள்ளுங்கள்.',
      getHelpBtn: 'சுகாதார உதவி பெறுங்கள்',
      servicesHeading: 'இன்று ஆரோக்கியசேவா உங்களுக்கு எவ்வாறு உதவலாம்?',
      dailyCareHeading: 'தினசரி பராமரிப்பு, குடும்பம் மற்றும் மையங்கள்',
      sevakIntro: 'வணக்கம்! நான் சேவக். இன்று உங்களுக்கு எவ்வாறு உதவ முடியும்?',
      sevakPlaceholder: 'சுகாதார கேள்வியை கேளுங்கள்…',
      sevakSend: 'அனுப்பு',
      sevakFullBtn: 'சேவக்குடன் உரையாடுங்கள்',
      urgentTitle: 'அவசர மருத்துவ உதவி தேவையா?',
      urgentBody:
        'மூச்சுத் திணறல், மார்பு வலி அல்லது அதிக இரத்தப்போக்கு இருந்தால் உடனே அருகிலுள்ள ஆரம்ப சுகாதார நிலையத்திற்கு (PHC) செல்லுங்கள் அல்லது 108-ஐ அழையுங்கள்.',
      urgentBadge: 'தொலைபேசியில் 108 • அருகிலுள்ள PHC',
      cards: {
        understandReportTitle: 'என் அறிக்கையைப் புரிந்துகொள்',
        understandReportDesc: 'பரிசோதனை அளவுகள் மற்றும் மருந்து விவரங்களை எளிய வார்த்தைகளில் படியுங்கள்.',
        understandReportCta: 'அறிக்கை பார்',
        translateDocTitle: 'மருத்துவ ஆவணம் மொழிபெயர்',
        translateDocDesc: 'மருந்து சீட்டு படம் அல்லது PDF பதிவேற்றி உங்கள் மொழியில் படியுங்கள்.',
        translateDocCta: 'மொழிபெயர்',
        symptomsTitle: 'அறிகுறிகள் பற்றி கேளுங்கள்',
        symptomsDesc: 'அறிகுறியின் காரணங்கள், பாதுகாப்பான வீட்டு பராமரிப்பு மற்றும் மருத்துவரை அணுகும் நேரம் அறியுங்கள்.',
        symptomsCta: 'அறிகுறிகள் பார்',
        healthInfoTitle: 'சுகாதார தகவல்',
        healthInfoDesc: 'பொதுவான நோய்கள், தடுப்பு மற்றும் ஊட்டச்சத்து வழிகாட்டிகளைப் படியுங்கள்.',
        healthInfoCta: 'தகவல் படி',
        voiceHelpTitle: 'குரல் வழி உதவி',
        voiceHelpDesc: 'சேவக்குடன் பேசி அல்லது கேட்டு சுகாதார விளக்கங்களைப் பெறுங்கள்.',
        voiceHelpCta: 'குரல் உதவி திற',
      },
    },
    common: {
      simpleModeOn: 'எளிய முறை: இயக்கம் (பெரிய எழுத்து)',
      simpleModeOff: 'எளிய முறை (பெரிய எழுத்து)',
      offlineTitle: 'இணைய இணைப்பு இல்லை',
      offlineDesc: 'சேமிக்கப்பட்ட வழிகாட்டிகள் மற்றும் ஆவணங்களை ஆஃப்லைனில் படிக்கலாம்.',
      back: 'பின்செல்',
      listen: 'கேளுங்கள்',
      stopAudio: 'நிறுத்து',
      voiceUnsupported: 'இந்த உலாவியில் குரல் உள்ளீடு இல்லை — தயவுசெய்து தட்டச்சு செய்யவும்.',
      loading: 'ஏற்றுகிறது...',
      untranslatedNotice: 'அசல் உரை காட்டப்படுகிறது (மொழிபெயர்ப்பு கிடைக்கவில்லை).',
    },
    disclaimer:
      'இந்த விளக்கம் பொதுவான புரிதலுக்கானது மட்டுமே; இது மருத்துவர் அல்லது சுகாதாரப் பணியாளரின் ஆலோசனைக்கு மாற்றாகாது.',
  },
  Kannada: {
    nav: {
      home: 'ಮುಖಪುಟ',
      documentsDesktop: 'ನನ್ನ ದಾಖಲೆಗಳು',
      documentsMobile: 'ದಾಖಲೆಗಳು',
      healthHelpDesktop: 'ಆರೋಗ್ಯ ಸಹಾಯ',
      healthHelpMobile: 'ಸಹಾಯ',
      sevak: 'ಸೇವಕ್',
      profile: 'ಪ್ರೊಫೈಲ್',
    },
    home: {
      greeting: 'ನಮಸ್ಕಾರ',
      subtitle: 'ನಿಮಗೆ ಸುಲಭವಾಗುವ ಭಾಷೆಯಲ್ಲಿ ಔಷಧಿ ಚೀಟಿ, ವರದಿ ಮತ್ತು ಆರೋಗ್ಯ ಮಾಹಿತಿಯನ್ನು ಸರಳವಾಗಿ ತಿಳಿಯಿರಿ.',
      getHelpBtn: 'ಆರೋಗ್ಯ ಸಹಾಯ ಪಡೆಯಿರಿ',
      servicesHeading: 'ಇಂದು ಆರೋಗ್ಯಸೇವಾ ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
      dailyCareHeading: 'ದೈನಂದಿನ ಆರೈಕೆ, ಕುಟುಂಬ ಮತ್ತು ಕೇಂದ್ರಗಳು',
      sevakIntro: 'ನಮಸ್ಕಾರ! ನಾನು ಸೇವಕ್. ಇಂದು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
      sevakPlaceholder: 'ಆರೋಗ್ಯ ಪ್ರಶ್ನೆ ಕೇಳಿ…',
      sevakSend: 'ಕಳುಹಿಸಿ',
      sevakFullBtn: 'ಸೇವಕ್ ಜೊತೆ ಮಾತನಾಡಿ',
      urgentTitle: 'ತುರ್ತು ವೈದ್ಯಕೀಯ ಸಹಾಯ ಬೇಕೇ?',
      urgentBody:
        'ಉಸಿರಾಟದ ತೊಂದರೆ, ಎದೆ ನೋವು ಅಥವಾ ತೀವ್ರ ರಕ್ತಸ್ರಾವ ಇದ್ದರೆ ತಕ್ಷಣ ಹತ್ತಿರದ ಪ್ರಾಥಮಿಕ ಆರೋಗ್ಯ ಕೇಂದ್ರಕ್ಕೆ (PHC) ಭೇಟಿ ನೀಡಿ ಅಥವಾ 108 ಕ್ಕೆ ಕರೆ ಮಾಡಿ.',
      urgentBadge: 'ಫೋನ್‌ನಿಂದ 108 • ಹತ್ತಿರದ PHC',
      cards: {
        understandReportTitle: 'ನನ್ನ ವರದಿ ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ',
        understandReportDesc: 'ಲ್ಯಾಬ್ ಫಲಿತಾಂಶಗಳು ಮತ್ತು ಔಷಧಿ ಸೂಚನೆಗಳನ್ನು ಸರಳ ಪದಗಳಲ್ಲಿ ಓದಿ.',
        understandReportCta: 'ವರದಿ ನೋಡಿ',
        translateDocTitle: 'ವೈದ್ಯಕೀಯ ದಾಖಲೆ ಅನುವಾದ',
        translateDocDesc: 'ಔಷಧಿ ಚೀಟಿ ಫೋಟೋ ಅಥವಾ PDF ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಓದಿ.',
        translateDocCta: 'ಅನುವಾದಿಸಿ',
        symptomsTitle: 'ರೋಗಲಕ್ಷಣಗಳ ಬಗ್ಗೆ ಕೇಳಿ',
        symptomsDesc: 'ಲಕ್ಷಣಗಳ ಕಾರಣಗಳು, ಮನೆ ಆರೈಕೆ ಮತ್ತು ವೈದ್ಯರನ್ನು ಭೇಟಿಯಾಗುವ ಸಮಯ ತಿಳಿಯಿರಿ.',
        symptomsCta: 'ಲಕ್ಷಣಗಳನ್ನು ನೋಡಿ',
        healthInfoTitle: 'ಆರೋಗ್ಯ ಮಾಹಿತಿ',
        healthInfoDesc: 'ಸಾಮಾನ್ಯ ಕಾಯಿಲೆಗಳು, ತಡೆಗಟ್ಟುವಿಕೆ ಮತ್ತು ಪೌಷ್ಟಿಕಾಂಶದ ಮಾರ್ಗದರ್ಶಿ ಓದಿ.',
        healthInfoCta: 'ಮಾಹಿತಿ ಓದಿ',
        voiceHelpTitle: 'ಧ್ವನಿ ಸಹಾಯ',
        voiceHelpDesc: 'ಸೇವಕ್‌ನೊಂದಿಗೆ ಮಾತನಾಡಿ ಅಥವಾ ಕೇಳಿ ಆರೋಗ್ಯ ವಿವರಣೆ ಪಡೆಯಿರಿ.',
        voiceHelpCta: 'ಧ್ವನಿ ಸಹಾಯ ತೆರೆಯಿರಿ',
      },
    },
    common: {
      simpleModeOn: 'ಸರಳ ಮೋಡ್: ಆನ್ (ದೊಡ್ಡ ಅಕ್ಷರ)',
      simpleModeOff: 'ಸರಳ ಮೋಡ್ (ದೊಡ್ಡ ಅಕ್ಷರ)',
      offlineTitle: 'ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕವಿಲ್ಲ',
      offlineDesc: 'ಉಳಿಸಿದ ಮಾರ್ಗದರ್ಶಿಗಳು ಮತ್ತು ದಾಖಲೆಗಳನ್ನು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಓದಬಹುದು.',
      back: 'ಹಿಂದಕ್ಕೆ',
      listen: 'ಕೇಳಿ',
      stopAudio: 'ನಿಲ್ಲಿಸಿ',
      voiceUnsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಬೆಂಬಲವಿಲ್ಲ — ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ.',
      loading: 'ಲೋಡ್ ಆಗುತ್ತಿದೆ...',
      untranslatedNotice: 'ಮೂಲ ಪಠ್ಯ ತೋರಿಸಲಾಗಿದೆ (ಅನುವಾದ ಲಭ್ಯವಿಲ್ಲ).',
    },
    disclaimer:
      'ಈ ವಿವರಣೆ ಸಾಮಾನ್ಯ ತಿಳುವಳಿಕೆಗಾಗಿ ಮಾತ್ರ; ಇದು ವೈದ್ಯರು ಅಥವಾ ಆರೋಗ್ಯ ಕಾರ್ಯಕರ್ತರ ಸಲಹೆಗೆ ಬದಲಿಯಲ್ಲ.',
  },
};

export interface PatientHubCopy {
  vaultTitle: string;
  vaultDesc: string;
  uploadDocBtn: string;
  analyzeCompareBtn: string;
  timelineTitle: string;
  timelineDesc: string;
  applyFiltersBtn: string;
  reportCompareTitle: string;
  reportCompareDesc: string;
  extractLabHeading: string;
  journalTab: string;
  calendarTab: string;
  emergencyTab: string;
  cards: {
    vaultTitle: string;
    vaultDesc: string;
    timelineTitle: string;
    timelineDesc: string;
    reportCompareTitle: string;
    reportCompareDesc: string;
    journalCardTitle: string;
    journalCardDesc: string;
    medsTitle: string;
    medsDesc: string;
    familyTitle: string;
    familyDesc: string;
    resourcesTitle: string;
    resourcesDesc: string;
    myDocsTitle: string;
    myDocsDesc: string;
  };
}

export const PATIENT_HUB_COPY: Record<AppLanguage, PatientHubCopy> = {
  English: {
    vaultTitle: 'Personal Health Vault',
    vaultDesc: 'Encrypted document vault, allergies, vaccinations, prescriptions, and controlled record sharing.',
    uploadDocBtn: 'Upload Document',
    analyzeCompareBtn: 'Analyze & Compare Reports',
    timelineTitle: 'Smart Health Timeline',
    timelineDesc: 'Chronological history distinguishing patient-entered notes, AI-extracted lab reports, and clinician records.',
    applyFiltersBtn: 'Apply Filters',
    reportCompareTitle: 'Lab Report Intelligence & Comparison',
    reportCompareDesc: 'Extracts printed lab values & reference ranges without inventing missing data, and compares historical reports safely.',
    extractLabHeading: '1. Extract Lab Observations from Report',
    journalTab: 'Health Journal',
    calendarTab: 'Care Calendar',
    emergencyTab: 'Emergency Card',
    cards: {
      vaultTitle: 'Health Vault',
      vaultDesc: 'Documents, allergies, vaccines & secure sharing.',
      timelineTitle: 'Health Timeline',
      timelineDesc: 'Chronological visits, reports, meds & observations.',
      reportCompareTitle: 'Report Comparison',
      reportCompareDesc: 'Compare past and current lab values side by side.',
      journalCardTitle: 'Journal & Care Card',
      journalCardDesc: 'Health journal, preventive calendar & emergency card.',
      medsTitle: 'Medicine & Visits',
      medsDesc: 'Track daily tablets and clinic follow-up dates.',
      familyTitle: 'Family Profiles',
      familyDesc: 'Separate records for children and elders.',
      resourcesTitle: 'Verified Facilities',
      resourcesDesc: 'Search PHCs, hospitals, and 108 / 104 helplines.',
      myDocsTitle: 'My Documents',
      myDocsDesc: 'Upload prescriptions and keep key guides offline.',
    },
  },
  Hindi: {
    vaultTitle: 'पर्सनल हेल्थ वॉल्ट',
    vaultDesc: 'दस्तावेज़, एलर्जी, टीकाकरण, पर्चे और सुरक्षित रिकॉर्ड शेयरिंग।',
    uploadDocBtn: 'दस्तावेज़ अपलोड करें',
    analyzeCompareBtn: 'रिपोर्ट जांचें और तुलना करें',
    timelineTitle: 'स्मार्ट स्वास्थ्य टाइमलाइन',
    timelineDesc: 'रोगी नोट्स, AI द्वारा निकाले गए रिपोर्ट और डॉक्टर रिकॉर्ड की क्रमबद्ध जानकारी।',
    applyFiltersBtn: 'फ़िल्टर लगाएं',
    reportCompareTitle: 'लैब रिपोर्ट विश्लेषण और तुलना',
    reportCompareDesc: 'छपी हुई लैब रिपोर्ट के मान निकालता है और पुरानी रिपोर्ट से सुरक्षित तुलना करता है।',
    extractLabHeading: '1. रिपोर्ट से लैब जांच मान निकालें',
    journalTab: 'स्वास्थ्य डायरी',
    calendarTab: 'देखभाल कैलेंडर',
    emergencyTab: 'आपातकालीन कार्ड',
    cards: {
      vaultTitle: 'हेल्थ वॉल्ट',
      vaultDesc: 'दस्तावेज़, एलर्जी, टीके और सुरक्षित शेयरिंग।',
      timelineTitle: 'हेल्थ टाइमलाइन',
      timelineDesc: 'जांच रिपोर्ट, दवाइयां और क्लिनिक विज़िट का क्रम।',
      reportCompareTitle: 'रिपोर्ट तुलना',
      reportCompareDesc: 'पुरानी और नई लैब रिपोर्ट एक साथ देखें।',
      journalCardTitle: 'डायरी और केयर कार्ड',
      journalCardDesc: 'स्वास्थ्य डायरी, कैलेंडर और इमरजेंसी कार्ड।',
      medsTitle: 'दवा और विज़िट',
      medsDesc: 'रोज़ की दवा और फॉलो-अप तारीख याद रखें।',
      familyTitle: 'परिवार प्रोफ़ाइल',
      familyDesc: 'बच्चों और बुजुर्गों के अलग रिकॉर्ड।',
      resourcesTitle: 'सत्यापित केंद्र',
      resourcesDesc: 'नज़दीकी PHC, अस्पताल और 108 / 104 हेल्पलाइन।',
      myDocsTitle: 'मेरे दस्तावेज़',
      myDocsDesc: 'पर्चे अपलोड करें और ज़रूरी गाइड ऑफ़लाइन रखें।',
    },
  },
  Telugu: {
    vaultTitle: 'వ్యక్తిగత ఆరోగ్య వాల్ట్',
    vaultDesc: 'వైద్య పత్రాలు, అలెర్జీలు, టీకాలు, ప్రిస్క్రిప్షన్లు మరియు సురక్షిత భాగస్వామ్యం.',
    uploadDocBtn: 'పత్రం అప్‌లోడ్ చేయండి',
    analyzeCompareBtn: 'రిపోర్టులు విశ్లేషించి పోల్చండి',
    timelineTitle: 'స్మార్ట్ ఆరోగ్య టైమ్‌లైన్',
    timelineDesc: 'రోగి గమనికలు, AI ల్యాబ్ రిపోర్టులు మరియు డాక్టర్ రికార్డుల కాలక్రమం.',
    applyFiltersBtn: 'ఫిల్టర్ వర్తించండి',
    reportCompareTitle: 'ల్యాబ్ రిపోర్ట్ విశ్లేషణ & పోలిక',
    reportCompareDesc: 'ముద్రించిన ల్యాబ్ విలువలను సేకరించి పాత రిపోర్టులతో సురక్షితంగా పోల్చుతుంది.',
    extractLabHeading: '1. రిపోర్ట్ నుండి ల్యాబ్ విలువలు తీయండి',
    journalTab: 'ఆరోగ్య డైరీ',
    calendarTab: 'సంరక్షణ క్యాలెండర్',
    emergencyTab: 'అత్యవసర కార్డ్',
    cards: {
      vaultTitle: 'హెల్త్ వాల్ట్',
      vaultDesc: 'పత్రాలు, అలెర్జీలు, టీకాలు & సురక్షిత షేరింగ్.',
      timelineTitle: 'ఆరోగ్య టైమ్‌లైన్',
      timelineDesc: 'సందర్శనలు, రిపోర్టులు & మందుల చరిత్ర.',
      reportCompareTitle: 'రిపోర్ట్ పోలిక',
      reportCompareDesc: 'పాత మరియు కొత్త ల్యాబ్ విలువలను పక్కపక్కన చూడండి.',
      journalCardTitle: 'డైరీ & కేర్ కార్డ్',
      journalCardDesc: 'ఆరోగ్య డైరీ, క్యాలెండర్ & అత్యవసర కార్డ్.',
      medsTitle: 'మందులు & సందర్శనలు',
      medsDesc: 'రోజువారీ మందులు మరియు ఫాలో-అప్ తేదీలు.',
      familyTitle: 'కుటుంబ ప్రొఫైల్స్',
      familyDesc: 'పిల్లలు మరియు పెద్దలకు వేరు వేరు రికార్డులు.',
      resourcesTitle: 'ధృవీకరించిన కేంద్రాలు',
      resourcesDesc: 'PHCలు, ఆసుపత్రులు మరియు 108 / 104 హెల్ప్‌లైన్.',
      myDocsTitle: 'నా పత్రాలు',
      myDocsDesc: 'మందుల చీటీలు అప్‌లోడ్ చేసి ఆఫ్‌లైన్‌లో ఉంచండి.',
    },
  },
  Marathi: {
    vaultTitle: 'वैयक्तिक आरोग्य वॉल्ट',
    vaultDesc: 'सुरक्षित कागदपत्रे, ॲलर्जी, लसीकरण, प्रिस्क्रिप्शन आणि नियंत्रित शेअरिंग.',
    uploadDocBtn: 'कागदपत्र अपलोड करा',
    analyzeCompareBtn: 'अहवाल तपासा आणि तुलना करा',
    timelineTitle: 'स्मार्ट आरोग्य टाइमलाइन',
    timelineDesc: 'रुग्ण नोंदी, AI अहवाल आणि डॉक्टरांच्या नोंदींचा कालक्रमानुसार इतिहास.',
    applyFiltersBtn: 'फिल्टर लावा',
    reportCompareTitle: 'लॅब अहवाल विश्लेषण आणि तुलना',
    reportCompareDesc: 'मुद्रित लॅब मूल्ये काढते आणि जुन्या अहवालांशी सुरक्षित तुलना करते.',
    extractLabHeading: '1. अहवालातून लॅब तपासणी मूल्ये काढा',
    journalTab: 'आरोग्य डायरी',
    calendarTab: 'काळजी दिनदर्शिका',
    emergencyTab: 'तातडीचे कार्ड',
    cards: {
      vaultTitle: 'हेल्थ वॉल्ट',
      vaultDesc: 'कागदपत्रे, ॲलर्जी, लस आणि सुरक्षित शेअरिंग.',
      timelineTitle: 'आरोग्य टाइमलाइन',
      timelineDesc: 'भेटी, अहवाल आणि औषधांचा क्रम.',
      reportCompareTitle: 'अहवाल तुलना',
      reportCompareDesc: 'जुने आणि नवे लॅब अहवाल शेजारी पहा.',
      journalCardTitle: 'डायरी आणि केअर कार्ड',
      journalCardDesc: 'आरोग्य डायरी, दिनदर्शिका आणि तातडीचे कार्ड.',
      medsTitle: 'औषधे आणि भेटी',
      medsDesc: 'दररोजची औषधे आणि फॉलो-अप तारखा.',
      familyTitle: 'कुटुंब प्रोफाइल',
      familyDesc: 'मुले आणि ज्येष्ठांसाठी स्वतंत्र नोंदी.',
      resourcesTitle: 'सत्यापित केंद्रे',
      resourcesDesc: 'जवळचे PHC, रुग्णालये आणि 108 / 104 मदत.',
      myDocsTitle: 'माझी कागदपत्रे',
      myDocsDesc: 'चिठ्ठ्या अपलोड करा आणि मार्गदर्शक ऑफलाइन ठेवा.',
    },
  },
  Gujarati: {
    vaultTitle: 'વ્યક્તિગત આરોગ્ય વૉલ્ટ',
    vaultDesc: 'સુરક્ષિત દસ્તાવેજો, એલર્જી, રસીકરણ, પ્રિસ્ક્રિપ્શન અને નિયંત્રિત શેરિંગ.',
    uploadDocBtn: 'દસ્તાવેજ અપલોડ કરો',
    analyzeCompareBtn: 'રિપોર્ટ તપાસો અને સરખાવો',
    timelineTitle: 'સ્માર્ટ આરોગ્ય ટાઇમલાઇન',
    timelineDesc: 'દર્દીની નોંધો, AI રિપોર્ટ અને ડૉક્ટરના રેકોર્ડનો કાળક્રમ.',
    applyFiltersBtn: 'ફિલ્ટર લાગુ કરો',
    reportCompareTitle: 'લૅબ રિપોર્ટ વિશ્લેષણ અને સરખામણી',
    reportCompareDesc: 'છાપેલા લૅબ મૂલ્યો કાઢે છે અને જૂના રિપોર્ટ સાથે સુરક્ષિત સરખામણી કરે છે.',
    extractLabHeading: '1. રિપોર્ટમાંથી લૅબ મૂલ્યો કાઢો',
    journalTab: 'આરોગ્ય ડાયરી',
    calendarTab: 'સંભાળ કેલેન્ડર',
    emergencyTab: 'કટોકટી કાર્ડ',
    cards: {
      vaultTitle: 'હેલ્થ વૉલ્ટ',
      vaultDesc: 'દસ્તાવેજો, એલર્જી, રસી અને સુરક્ષિત શેરિંગ.',
      timelineTitle: 'આરોગ્ય ટાઇમલાઇન',
      timelineDesc: 'મુલાકાતો, રિપોર્ટ અને દવાઓનો ક્રમ.',
      reportCompareTitle: 'રિપોર્ટ સરખામણી',
      reportCompareDesc: 'જૂના અને નવા લૅબ મૂલ્યો બાજુ-બાજુમાં જુઓ.',
      journalCardTitle: 'ડાયરી અને કેર કાર્ડ',
      journalCardDesc: 'આરોગ્ય ડાયરી, કેલેન્ડર અને કટોકટી કાર્ડ.',
      medsTitle: 'દવાઓ અને મુલાકાત',
      medsDesc: 'રોજની ગોળીઓ અને ફોલો-અપ તારીખો.',
      familyTitle: 'પરિવાર પ્રોફાઇલ',
      familyDesc: 'બાળકો અને વડીલો માટે અલગ રેકોર્ડ.',
      resourcesTitle: 'ચકાસાયેલ કેન્દ્રો',
      resourcesDesc: 'PHC, હોસ્પિટલો અને 108 / 104 હેલ્પલાઇન.',
      myDocsTitle: 'મારા દસ્તાવેજો',
      myDocsDesc: 'પ્રિસ્ક્રિપ્શન અપલોડ કરો અને માર્ગદર્શિકા ઓફલાઇન રાખો.',
    },
  },
  Bengali: {
    vaultTitle: 'ব্যক্তিগত স্বাস্থ্য ভল্ট',
    vaultDesc: 'সুরক্ষিত নথি, অ্যালার্জি, টিকা, প্রেসক্রিপশন এবং নিয়ন্ত্রিত শেয়ারিং।',
    uploadDocBtn: 'নথি আপলোড করুন',
    analyzeCompareBtn: 'রিপোর্ট বিশ্লেষণ ও তুলনা করুন',
    timelineTitle: 'স্মার্ট স্বাস্থ্য টাইমলাইন',
    timelineDesc: 'রোগীর নোট, AI ল্যাব রিপোর্ট এবং ডাক্তারের রেকর্ডের কালানুক্রমিক ইতিহাস।',
    applyFiltersBtn: 'ফিল্টার প্রয়োগ করুন',
    reportCompareTitle: 'ল্যাব রিপোর্ট বিশ্লেষণ ও তুলনা',
    reportCompareDesc: 'মুদ্রিত ল্যাব মান সংগ্রহ করে এবং পুরনো রিপোর্টের সাথে নিরাপদে তুলনা করে।',
    extractLabHeading: '1. রিপোর্ট থেকে ল্যাব পরীক্ষার মান বের করুন',
    journalTab: 'স্বাস্থ্য ডায়েরি',
    calendarTab: 'যত্ন ক্যালেন্ডার',
    emergencyTab: 'জরুরি কার্ড',
    cards: {
      vaultTitle: 'হেলথ ভল্ট',
      vaultDesc: 'নথি, অ্যালার্জি, টিকা ও নিরাপদ শেয়ারিং।',
      timelineTitle: 'হেলথ টাইমলাইন',
      timelineDesc: 'পরিদর্শন, রিপোর্ট ও ওষুধের তালিকা।',
      reportCompareTitle: 'রিপোর্ট তুলনা',
      reportCompareDesc: 'পুরনো ও নতুন ল্যাব মান পাশাপাশি দেখুন।',
      journalCardTitle: 'ডায়েরি ও কেয়ার কার্ড',
      journalCardDesc: 'স্বাস্থ্য ডায়েরি, ক্যালেন্ডার ও জরুরি কার্ড।',
      medsTitle: 'ওষুধ ও পরিদর্শন',
      medsDesc: 'দৈনিক ওষুধ এবং ফলো-আপের তারিখ।',
      familyTitle: 'পরিবারের প্রোফাইল',
      familyDesc: 'শিশু ও বয়স্কদের আলাদা রেকর্ড।',
      resourcesTitle: 'যাচাইকৃত কেন্দ্র',
      resourcesDesc: 'PHC, হাসপাতাল এবং 108 / 104 হেল্পলাইন।',
      myDocsTitle: 'আমার নথি',
      myDocsDesc: 'প্রেসক্রিপশন আপলোড করে গাইড অফলাইনে রাখুন।',
    },
  },
  Tamil: {
    vaultTitle: 'தனிப்பட்ட சுகாதார பெட்டகம்',
    vaultDesc: 'பாதுகாக்கப்பட்ட ஆவணங்கள், ஒவ்வாமை, தடுப்பூசிகள், மருந்துச் சீட்டுகள் மற்றும் பகிர்வு.',
    uploadDocBtn: 'ஆவணம் பதிவேற்றவும்',
    analyzeCompareBtn: 'அறிக்கைகளை பகுப்பாய்வு செய்து ஒப்பிடவும்',
    timelineTitle: 'ஸ்மார்ட் சுகாதார காலவரிசை',
    timelineDesc: 'நோயாளி குறிப்புகள், AI ஆய்வக அறிக்கைகள் மற்றும் மருத்துவர் பதிவுகளின் வரிசை.',
    applyFiltersBtn: 'வடிகட்டியைப் பயன்படுத்து',
    reportCompareTitle: 'ஆய்வக அறிக்கை பகுப்பாய்வு & ஒப்பீடு',
    reportCompareDesc: 'அச்சிடப்பட்ட ஆய்வக மதிப்புகளைப் பிரித்தெடுத்து பழைய அறிக்கைகளுடன் ஒப்பிடுகிறது.',
    extractLabHeading: '1. அறிக்கையிலிருந்து ஆய்வக மதிப்புகளை எடுக்கவும்',
    journalTab: 'சுகாதார நாட்குறிப்பு',
    calendarTab: 'பராமரிப்பு நாட்காட்டி',
    emergencyTab: 'அவசர அட்டை',
    cards: {
      vaultTitle: 'ஹெல்த் வால்ட்',
      vaultDesc: 'ஆவணங்கள், ஒவ்வாமை, தடுப்பூசி & பாதுகாப்பான பகிர்வு.',
      timelineTitle: 'சுகாதார காலவரிசை',
      timelineDesc: 'மருத்துவ வருகைகள், அறிக்கைகள் & மருந்துகள்.',
      reportCompareTitle: 'அறிக்கை ஒப்பீடு',
      reportCompareDesc: 'பழைய மற்றும் புதிய ஆய்வக மதிப்புகளை அருகருகே காண்க.',
      journalCardTitle: 'நாட்குறிப்பு & கேர் அட்டை',
      journalCardDesc: 'சுகாதார நாட்குறிப்பு, நாட்காட்டி & அவசர அட்டை.',
      medsTitle: 'மருந்து & வருகைகள்',
      medsDesc: 'தினசரி மாத்திரைகள் மற்றும் பின்தொடர்தல் தேதிகள்.',
      familyTitle: 'குடும்ப சுயவிவரங்கள்',
      familyDesc: 'குழந்தைகள் மற்றும் பெரியவர்களுக்கு தனி பதிவுகள்.',
      resourcesTitle: 'சரிபார்க்கப்பட்ட மையங்கள்',
      resourcesDesc: 'PHCகள், மருத்துவமனைகள் மற்றும் 108 / 104 உதவி.',
      myDocsTitle: 'என் ஆவணங்கள்',
      myDocsDesc: 'மருந்துச் சீட்டுகளை பதிவேற்றி ஆஃப்லைனில் வைக்கவும்.',
    },
  },
  Kannada: {
    vaultTitle: 'ವೈಯಕ್ತಿಕ ಆರೋಗ್ಯ ವಾಲ್ಟ್',
    vaultDesc: 'ಸುರಕ್ಷಿತ ದಾಖಲೆಗಳು, ಅಲರ್ಜಿಗಳು, ಲಸಿಕೆಗಳು, ಚೀಟಿಗಳು ಮತ್ತು ನಿಯಂತ್ರಿತ ಹಂಚಿಕೆ.',
    uploadDocBtn: 'ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    analyzeCompareBtn: 'ವರದಿಗಳನ್ನು ವಿಶ್ಲೇಷಿಸಿ ಮತ್ತು ಹೋಲಿಸಿ',
    timelineTitle: 'ಸ್ಮಾರ್ಟ್ ಆರೋಗ್ಯ ಟೈಮ್‌ಲೈನ್',
    timelineDesc: 'ರೋಗಿ ಟಿಪ್ಪಣಿಗಳು, AI ಲ್ಯಾಬ್ ವರದಿಗಳು ಮತ್ತು ವೈದ್ಯರ ದಾಖಲೆಗಳ ಕಾಲಾನುಕ್ರಮ.',
    applyFiltersBtn: 'ಫಿಲ್ಟರ್ ಅನ್ವಯಿಸಿ',
    reportCompareTitle: 'ಲ್ಯಾಬ್ ವರದಿ ವಿಶ್ಲೇಷಣೆ ಮತ್ತು ಹೋಲಿಕೆ',
    reportCompareDesc: 'ಮುದ್ರಿತ ಲ್ಯಾಬ್ ಮೌಲ್ಯಗಳನ್ನು ತೆಗೆದು ಹಳೆಯ ವರದಿಗಳೊಂದಿಗೆ ಸುರಕ್ಷಿತವಾಗಿ ಹೋಲಿಸುತ್ತದೆ.',
    extractLabHeading: '1. ವರದಿಯಿಂದ ಲ್ಯಾಬ್ ಮೌಲ್ಯಗಳನ್ನು ಪಡೆಯಿರಿ',
    journalTab: 'ಆರೋಗ್ಯ ಡೈರಿ',
    calendarTab: 'ಆರೈಕೆ ಕ್ಯಾಲೆಂಡರ್',
    emergencyTab: 'ತುರ್ತು ಕಾರ್ಡ್',
    cards: {
      vaultTitle: 'ಹೆಲ್ತ್ ವಾಲ್ಟ್',
      vaultDesc: 'ದಾಖಲೆಗಳು, ಅಲರ್ಜಿ, ಲಸಿಕೆ ಮತ್ತು ಸುರಕ್ಷಿತ ಹಂಚಿಕೆ.',
      timelineTitle: 'ಆರೋಗ್ಯ ಟೈಮ್‌ಲೈನ್',
      timelineDesc: 'ಭೇಟಿಗಳು, ವರದಿಗಳು ಮತ್ತು ಔಷಧಿಗಳ ಕ್ರಮ.',
      reportCompareTitle: 'ವರದಿ ಹೋಲಿಕೆ',
      reportCompareDesc: 'ಹಳೆಯ ಮತ್ತು ಹೊಸ ಲ್ಯಾಬ್ ಮೌಲ್ಯಗಳನ್ನು ಅಕ್ಕಪಕ್ಕ ನೋಡಿ.',
      journalCardTitle: 'ಡೈರಿ ಮತ್ತು ಕೇರ್ ಕಾರ್ಡ್',
      journalCardDesc: 'ಆರೋಗ್ಯ ಡೈರಿ, ಕ್ಯಾಲೆಂಡರ್ ಮತ್ತು ತುರ್ತು ಕಾರ್ಡ್.',
      medsTitle: 'ಔಷಧಿ ಮತ್ತು ಭೇಟಿಗಳು',
      medsDesc: 'ದೈನಂದಿನ ಮಾತ್ರೆಗಳು ಮತ್ತು ಫಾಲೋ-ಅಪ್ ದಿನಾಂಕಗಳು.',
      familyTitle: 'ಕುಟುಂಬ ಪ್ರೊಫೈಲ್‌ಗಳು',
      familyDesc: 'ಮಕ್ಕಳು ಮತ್ತು ಹಿರಿಯರಿಗೆ ಪ್ರತ್ಯೇಕ ದಾಖಲೆಗಳು.',
      resourcesTitle: 'ದೃಢೀಕೃತ ಕೇಂದ್ರಗಳು',
      resourcesDesc: 'PHCಗಳು, ಆಸ್ಪತ್ರೆಗಳು ಮತ್ತು 108 / 104 ಸಹಾಯವಾಣಿ.',
      myDocsTitle: 'ನನ್ನ ದಾಖಲೆಗಳು',
      myDocsDesc: 'ಚೀಟಿಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಮಾರ್ಗದರ್ಶಿ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿಡಿ.',
    },
  },
};
