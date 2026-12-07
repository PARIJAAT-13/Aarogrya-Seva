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
