"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MEDLEY, createOutput, createShaker, playNote } from "../lib/christmas-tune";
import { useSeason } from "./christmas";

/** Starts the looping medley. Returns a function that fades it out. */
function startMusic() {
  const ctx = new AudioContext();
  const out = createOutput(ctx);
  const shaker = createShaker(ctx);
  let loopAt = ctx.currentTime + 0.08;
  let next = 0;

  // Queue notes just ahead of time, so stopping takes effect at once.
  const queue = () => {
    while (loopAt + MEDLEY.notes[next].at < ctx.currentTime + 0.8) {
      const note = MEDLEY.notes[next];
      playNote(ctx, out, shaker, note, Math.max(loopAt + note.at, ctx.currentTime));
      next += 1;
      if (next === MEDLEY.notes.length) {
        next = 0;
        loopAt += MEDLEY.duration;
      }
    }
  };

  void ctx.resume();
  queue();
  const timer = window.setInterval(queue, 200);

  return () => {
    window.clearInterval(timer);
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    window.setTimeout(() => void ctx.close(), 700);
  };
}

/** Christmas music button. Silent until the visitor clicks it. */
export function MusicToggle() {
  const season = useSeason();
  const [playing, setPlaying] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setPlaying(false);
  }, []);

  useEffect(() => {
    // Never keep playing from a tab the visitor has left.
    const onHide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stopRef.current?.();
      stopRef.current = null;
    };
  }, [stop]);

  if (!season) return null;

  const toggle = () => {
    if (stopRef.current) {
      stop();
      return;
    }
    try {
      stopRef.current = startMusic();
      setPlaying(true);
    } catch {
      // No Web Audio in this browser: the button simply does nothing.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={playing}
      aria-label="Christmas music"
      title={playing ? "Stop music" : "Play Christmas music"}
      className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-lg transition ${
        playing ? "border-[#b92d26] bg-[#b92d26] text-white hover:bg-[#9f241e]" : "border-[#dbe3ee] bg-white text-[#b92d26] hover:bg-[#eef3f8]"
      }`}
    >
      <svg viewBox="0 0 24 24" className={`h-5 w-5 ${playing ? "xmas-note" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 17.5V5.5l10-2v12M9 9l10-2" />
        <circle cx="6.5" cy="17.5" r="2.5" fill="currentColor" />
        <circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" />
      </svg>
    </button>
  );
}
