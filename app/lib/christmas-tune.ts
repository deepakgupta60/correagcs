/**
 * Music-box medley of "Jingle Bells" (1857) and "We Wish You a Merry Christmas"
 * (traditional), both public domain. Played with Web Audio, so there is no
 * audio file to download or license.
 */

/** One note or chord: start and length in seconds, pitch as a MIDI number. */
type Note = { at: number; length: number; pitch: number; part: "bell" | "bass" | "chord" | "shaker" };

const PITCH: Record<string, number> = { G: 67, A: 69, B: 71, c: 72, d: 74, e: 76, f: 77, g: 79, a: 81 };

const CHORDS: Record<string, number[]> = {
  C: [48, 60, 64, 67],
  F: [41, 60, 65, 69],
  G: [43, 59, 62, 67],
  D: [50, 60, 66, 69],
  E: [40, 59, 64, 68],
  Am: [45, 60, 64, 69],
  Dm: [50, 57, 62, 65],
};

type Song = { beat: number; perBar: number; pickup: number; melody: string; chords: string };

/** Melody is "note:beats". Each chord lasts one bar; "X/Y" splits the bar. */
const SONGS: Song[] = [
  {
    beat: 0.34,
    perBar: 4,
    pickup: 0,
    melody:
      "e:1 e:1 e:2 e:1 e:1 e:2 e:1 g:1 c:1.5 d:.5 e:4 f:1 f:1 f:1.5 f:.5 f:1 e:1 e:1 e:.5 e:.5 e:1 d:1 d:1 e:1 d:2 g:2 " +
      "e:1 e:1 e:2 e:1 e:1 e:2 e:1 g:1 c:1.5 d:.5 e:4 f:1 f:1 f:1.5 f:.5 f:1 e:1 e:1 e:.5 e:.5 g:1 g:1 f:1 d:1 c:4",
    chords: "C C C C F C D G C C C C F C G C",
  },
  {
    beat: 0.4,
    perBar: 3,
    pickup: 1,
    melody:
      "G:1 c:1 c:.5 d:.5 c:.5 B:.5 A:1 A:1 A:1 d:1 d:.5 e:.5 d:.5 c:.5 B:1 G:1 G:1 e:1 e:.5 f:.5 e:.5 d:.5 c:1 A:1 G:.5 G:.5 A:1 d:1 B:1 c:2 " +
      "G:1 c:1 c:1 c:1 B:2 B:1 c:1 B:1 A:1 G:2 d:1 e:1 d:1 c:1 g:1 G:1 G:.5 G:.5 A:1 d:1 B:1 c:3",
    chords: "C F D G E Am Dm/G C C G F G C C Dm/G C",
  },
];

function buildMedley() {
  const notes: Note[] = [];
  let start = 0;
  for (const { beat, perBar, pickup, melody, chords } of SONGS) {
    let at = 0;
    for (const token of melody.split(" ")) {
      const [name, beats] = token.split(":");
      notes.push({ at: start + at * beat, length: Number(beats) * beat, pitch: PITCH[name], part: "bell" });
      at += Number(beats);
    }
    chords.split(" ").forEach((bar, index) => {
      const barAt = pickup + index * perBar;
      const [first, second] = bar.split("/");
      for (let step = 0; step < perBar; step += 1) {
        const [bass, ...upper] = CHORDS[second && step === perBar - 1 ? second : first];
        const time = start + (barAt + step) * beat;
        if (step === 0 || (perBar === 4 && step === 2) || (second && step === perBar - 1)) {
          notes.push({ at: time, length: beat * 1.6, pitch: bass, part: "bass" });
        } else {
          upper.forEach((pitch) => notes.push({ at: time, length: beat * 0.9, pitch, part: "chord" }));
        }
        notes.push({ at: time, length: 0.07, pitch: 0, part: "shaker" });
      }
    });
    start += (at + 1) * beat;
  }
  return { notes: notes.sort((a, b) => a.at - b.at), duration: start };
}

export const MEDLEY = buildMedley();

/** Soft master volume plus a light echo. Returns the node that notes play into. */
export function createOutput(ctx: BaseAudioContext) {
  const input = ctx.createGain();
  const echo = ctx.createDelay(1);
  const feedback = ctx.createGain();
  const wet = ctx.createGain();
  input.gain.value = 0.5;
  echo.delayTime.value = 0.23;
  feedback.gain.value = 0.26;
  wet.gain.value = 0.22;
  input.connect(ctx.destination);
  input.connect(echo);
  echo.connect(feedback).connect(echo);
  echo.connect(wet).connect(ctx.destination);
  return input;
}

export function createShaker(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.08), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function tone(ctx: BaseAudioContext, out: AudioNode, frequency: number, time: number, volume: number, decay: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
  osc.connect(gain).connect(out);
  osc.start(time);
  osc.stop(time + decay + 0.02);
}

export function playNote(ctx: BaseAudioContext, out: AudioNode, shaker: AudioBuffer, note: Note, time: number) {
  if (note.part === "shaker") {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = shaker;
    filter.type = "highpass";
    filter.frequency.value = 7000;
    gain.gain.setValueAtTime(0.07, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + note.length);
    source.connect(filter).connect(gain).connect(out);
    source.start(time);
    return;
  }
  const frequency = 440 * 2 ** ((note.pitch - 69) / 12);
  if (note.part === "bell") {
    const ring = Math.max(0.9, note.length * 1.5);
    tone(ctx, out, frequency, time, 0.34, ring);
    tone(ctx, out, frequency * 2, time, 0.13, ring * 0.6);
    tone(ctx, out, frequency * 4, time, 0.05, ring * 0.25);
  } else if (note.part === "bass") {
    tone(ctx, out, frequency, time, 0.26, note.length + 0.25);
    tone(ctx, out, frequency * 2, time, 0.07, note.length);
  } else {
    tone(ctx, out, frequency, time, 0.055, note.length + 0.15);
  }
}
