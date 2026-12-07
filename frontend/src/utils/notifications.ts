// Browser capability checks and helpers for Notifications, Multilingual Voice Recognition (STT), and Read-Aloud (TTS).

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as any;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function getBcp47Language(language: string): string {
  switch ((language || '').toLowerCase()) {
    case 'hindi':
    case 'हिन्दी':
      return 'hi-IN';
    case 'telugu':
    case 'తెలుగు':
      return 'te-IN';
    case 'marathi':
    case 'मराठी':
      return 'mr-IN';
    case 'gujarati':
    case 'ગુજરાતી':
      return 'gu-IN';
    case 'bengali':
    case 'বাংলা':
      return 'bn-IN';
    case 'tamil':
    case 'தமிழ்':
      return 'ta-IN';
    case 'kannada':
    case 'ಕನ್ನಡ':
      return 'kn-IN';
    default:
      return 'en-IN';
  }
}

export function hasMatchingTtsVoice(language: string): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  const targetLang = getBcp47Language(language).toLowerCase();
  const baseCode = targetLang.split('-')[0];
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return true; // Voices load async on first load; allow attempt
  return voices.some(
    (v) => v.lang.toLowerCase() === targetLang || v.lang.toLowerCase().startsWith(`${baseCode}-`) || v.lang.toLowerCase() === baseCode
  );
}

export function speakText(
  text: string,
  language: string = 'English',
  onEnd?: () => void,
  onError?: (reason: string) => void
): boolean {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    onError?.('Voice playback is not supported on this browser.');
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = getBcp47Language(language);
    utterance.lang = targetLang;
    utterance.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const baseCode = targetLang.split('-')[0];
    const match = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase())
      || voices.find((v) => v.lang.toLowerCase().startsWith(baseCode));
    if (match) {
      utterance.voice = match;
    } else if (voices.length > 0 && baseCode !== 'en') {
      onError?.(`Your device browser does not have a ${language} voice installed yet. Reading with default voice may not pronounce ${language} accurately.`);
      return false;
    }
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onError?.(`Voice playback for ${language} is unavailable on this device.`);
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onError?.('Voice playback failed on this browser.');
    return false;
  }
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function triggerLocalNotification(title: string, body: string): boolean {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }
  try {
    new window.Notification(title, {
      body,
      icon: '/favicon.svg',
      tag: `aarogyaseva-${title.slice(0, 20)}`,
    });
    return true;
  } catch {
    return false;
  }
}
