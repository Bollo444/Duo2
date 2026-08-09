import { useEffect, useRef, useState } from 'react';

/**
 * useWelcomeVoiceNote - plays a soft, one-shot "welcome home" voice note via
 * the Web Speech API (no audio assets needed). No-op when TTS is unavailable,
 * plays exactly once per mount, and cancels if the screen unmounts mid-speech.
 * Returns `isSpeaking` so the UI can show a sound-wave indicator.
 */
export function useWelcomeVoiceNote(name?: string | null, enabled = true): boolean {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const playedRef = useRef(false);

  // Read the latest name through a ref so partner loading after mount
  // doesn't re-run the effect (which would cancel the in-flight note).
  const nameRef = useRef(name);
  nameRef.current = name;

  useEffect(() => {
    if (!enabled || playedRef.current) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    playedRef.current = true;

    const target = nameRef.current;
    const utterance = new SpeechSynthesisUtterance(
      target
        ? `Welcome home, ${target}! Your private world is ready.`
        : 'Welcome home! Your private world is ready.'
    );
    utterance.rate = 0.95;
    utterance.pitch = 1.05;
    utterance.volume = 0.75;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    // Pick a soft English voice when available (best-effort - voices load async)
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find((v) => /samantha|zira|female|google uk english/i.test(v.name)) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith('en')) ||
      null;
    if (voice) utterance.voice = voice;

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }

    return () => {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    };
  }, [enabled]);

  return isSpeaking;
}
