import { useEffect, useRef } from "react";

import peerJoinSoundUrl from "../assets/sounds/peer-join.wav";

const PLAY_COOLDOWN_MS = 2000;

/**
 * Plays a short chime when the peer joins after the local user is already in session.
 * Skips the first known presence value so joining an occupied room does not play a sound.
 */
export const usePeerJoinSound = (isPeerPresent) => {
  const previousPresentRef = useRef(undefined);
  const lastPlayedAtRef = useRef(0);
  const audioRef = useRef(null);

  useEffect(() => {
    audioRef.current = new Audio(peerJoinSoundUrl);
    audioRef.current.volume = 0.6;

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (isPeerPresent === null) return;

    const previous = previousPresentRef.current;
    previousPresentRef.current = isPeerPresent;

    if (previous === undefined) return;
    if (previous !== false || isPeerPresent !== true) return;

    const now = Date.now();
    if (now - lastPlayedAtRef.current < PLAY_COOLDOWN_MS) return;
    lastPlayedAtRef.current = now;

    const audio = audioRef.current;
    if (!audio) return;

    audio.currentTime = 0;
    void audio.play().catch(() => {});
  }, [isPeerPresent]);
};
