// Original background music, synthesised live with the Web Audio API.
// A chunky, upbeat shuffle in A: a trotting bass, clip-clop woodblocks,
// clavinet-style stabs, a bright pentatonic lead and chiptune drums.
// No audio files involved.

const BPM = 120;
const STEP = 60 / BPM / 4; // one sixteenth note in seconds
const SWING = 0.3; // shuffle: off-sixteenths land late, which gives the trot

const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Seconds from walking into the YOLO Bar to its result landing on screen.
// Matches YOLO_REVEAL in core.js (not imported, so this file stays standalone).
const YOLO_AT = 1.1;

// Two sections of 8 bars, chords change every 2 bars. MIDI numbers.
const SECTION_A = [
  { bass: 33, chord: [57, 61, 64, 67] }, // A7
  { bass: 38, chord: [62, 66, 69, 72] }, // D7
  { bass: 33, chord: [57, 61, 64, 67] }, // A7
  { bass: 40, chord: [64, 68, 71, 74] }, // E7
];
const SECTION_B = [
  { bass: 30, chord: [54, 57, 61, 64] }, // F#m7
  { bass: 38, chord: [62, 66, 69, 74] }, // D add9
  { bass: 40, chord: [64, 68, 71, 74] }, // E7
  { bass: 33, chord: [57, 61, 64, 69] }, // A
];

// Trotting bass over two bars (32 sixteenths): semitone offsets from the
// chord's bass note, null = rest. Short notes, lots of root and octave.
const BASS = [
  0, null, null, 0, 7, null, 0, null, 12, null, 10, null, 0, null, 7, null,
  0, null, null, 0, 7, null, 0, null, 12, null, 10, 12, null, 10, 7, 5,
];
// Clip-clop woodblocks: 1 = high block, 2 = low block.
const CLOP = [0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0];
// Clavinet stabs over one bar: 1 = short chank, 2 = held stab.
const STABS = [0, 1, 0, 1, 0, 0, 2, 0, 0, 1, 0, 1, 0, 0, 2, 1];
// Drums over one bar.
const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0];
const SNARE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const GHOST = [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const HAT = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 2, 0];

// Lead: A major pentatonic, rising cheerful phrases. [step, midi, length].
const LEAD_A = [
  [0, 69, 2], [2, 71, 2], [4, 73, 2], [6, 76, 4], [12, 73, 2], [14, 76, 2],
  [16, 78, 6], [24, 76, 2], [26, 73, 2], [28, 71, 4],
  [32, 74, 2], [34, 76, 2], [36, 78, 2], [38, 81, 4], [44, 78, 2], [46, 76, 2],
  [48, 74, 6], [56, 76, 2], [58, 78, 2], [60, 74, 4],
  [64, 69, 2], [66, 73, 2], [68, 76, 2], [70, 81, 4], [76, 78, 2], [78, 76, 2],
  [80, 73, 6], [88, 76, 2], [90, 78, 2], [92, 81, 4],
  [96, 83, 2], [98, 81, 2], [100, 78, 2], [102, 76, 4], [108, 78, 2], [110, 80, 2],
  [112, 81, 8], [122, 78, 2], [124, 76, 2], [126, 73, 2],
];
const LEAD_B = [
  [0, 81, 2], [2, 83, 2], [4, 85, 4], [10, 83, 2], [12, 81, 4],
  [16, 78, 2], [18, 81, 2], [20, 85, 6], [28, 83, 2], [30, 81, 2],
  [32, 78, 4], [36, 81, 2], [38, 83, 2], [40, 86, 6], [48, 85, 2], [50, 83, 2],
  [52, 81, 4], [58, 78, 2], [60, 76, 2], [62, 78, 2],
  [64, 80, 2], [66, 83, 2], [68, 88, 4], [74, 86, 2], [76, 83, 4],
  [80, 81, 2], [82, 83, 2], [84, 85, 6], [92, 83, 2], [94, 81, 2],
  [96, 85, 2], [98, 88, 2], [100, 90, 4], [106, 88, 2], [108, 85, 2], [110, 83, 2],
  [112, 81, 8], [122, 83, 2], [124, 85, 2], [126, 88, 2],
];

export class Music {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.playing = false;
    this.muted = false;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.intensity = 1;
    this.paused = false;
    this.ducked = false;
    this.custom = null; // an <audio> element playing a track the player supplied
  }

  // Play a track from a URL the player chose instead of the built-in loop.
  useTrack(url) {
    const el = new Audio(url);
    el.loop = true;
    el.volume = 0.5;
    el.preload = 'auto';
    // If the track cannot be fetched, fall back to the built-in loop.
    el.addEventListener('error', () => {
      if (this.custom !== el) return;
      this.custom = null;
      if (this.playing && this.ctx && !this.paused) {
        this.step = 0;
        this.nextTime = this.ctx.currentTime + 0.1;
        this.timer = setInterval(() => this.schedule(), 40);
      }
    });
    this.custom = el;
  }

  // Must be called from a user gesture the first time.
  start() {
    if (this.playing) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 4;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    // Some browsers load speech voices lazily; asking once now means the
    // YOLO Bar's shout has a voice ready by the time it is needed.
    try {
      if (window.speechSynthesis) window.speechSynthesis.getVoices();
    } catch (e) {
      // no speech: the shout falls back to a synthesised one
    }
    this.playing = true;
    if (this.custom) {
      this.custom.muted = this.muted;
      if (!this.paused) this.custom.play().catch(() => {});
      return;
    }
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    if (!this.paused) this.timer = setInterval(() => this.schedule(), 40);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    if (this.custom) this.custom.muted = this.muted;
    return this.muted;
  }

  // Lower the band a little during screens that need concentration.
  setIntensity(v) {
    this.intensity = v;
  }

  // Called every frame: if the streamed track is meant to be playing but the
  // browser has left it stopped (a dropped stream, a console suspending
  // audio), nudge it back; a retry every two seconds, never a tight loop.
  keepAlive(now) {
    if (!this.custom || !this.playing || this.paused) return;
    if (!this.custom.paused || this.custom.error) return;
    if (now - (this.retryAt || 0) < 2000) return;
    this.retryAt = now;
    this.custom.play().catch(() => {});
  }

  // Turn the music well down (not off) so the floor's pings and dings carry.
  setDucked(d) {
    if (this.ducked === d) return;
    this.ducked = d;
    if (this.custom) this.custom.volume = d ? 0.12 : 0.5;
  }

  // Pause the band (sound effects still play). Resumes where it left off.
  setPaused(p) {
    if (this.paused === p) return;
    this.paused = p;
    if (this.custom && this.playing) {
      if (p) this.custom.pause();
      else this.custom.play().catch(() => {});
    }
    if (!this.ctx || this.custom) return;
    if (p) {
      clearInterval(this.timer);
      this.timer = null;
    } else if (this.playing) {
      this.nextTime = this.ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.schedule(), 40);
    }
  }

  // Falling or rising slide used by the production chart.
  slide(up, dur = 1) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(up ? 220 : 880, t);
    o.frequency.exponentialRampToValueAtTime(up ? 880 : 220, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.03);
    g.gain.setValueAtTime(0.25, t + dur - 0.05);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // Short blip for a winning land bid.
  ding() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.2, t + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.3);
      o.connect(g);
      g.connect(this.master);
      o.start(t + i * 0.08);
      o.stop(t + i * 0.08 + 0.35);
    });
  }

  // One short, bright tick: a unit just changed hands on the trading floor.
  ping() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1760, t);
    o.frequency.exponentialRampToValueAtTime(1320, t + 0.12);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.18);
  }

  // The YOLO Bar: someone yells "YOLO!", a short burst of party music plays
  // (air horns, four-on-the-floor, a riser), and when the result lands at
  // YOLO_AT seconds a win gets a crash and a bright fanfare, a loss a record
  // scratch and a deflating slide. Original, synthesised here; the band (or
  // the streamed track) steps aside while it plays.
  yolo(won) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + 0.03;
    const reveal = t0 + YOLO_AT;
    const end = t0 + (won ? 2.7 : 2.2);
    this.stingUntil = end;
    if (this.custom) {
      this.custom.volume = 0.08;
      clearTimeout(this.stingTimer);
      this.stingTimer = setTimeout(() => {
        if (this.custom) this.custom.volume = this.ducked ? 0.12 : 0.5;
      }, (end - this.ctx.currentTime + 0.2) * 1000);
    }
    this.shout(t0);
    // Air horn: two short blasts and a long one.
    this.horn(t0 + 0.08, 0.12);
    this.horn(t0 + 0.26, 0.12);
    this.horn(t0 + 0.44, 0.5);
    // Party drums at 128 BPM up to the reveal, then on for a win.
    const beat = 60 / 128;
    const drumsTo = won ? end - 0.2 : reveal;
    for (let t = t0; t < drumsTo; t += beat) {
      this.kick(t);
      this.hat(t + beat / 2, 0.05, 1.4);
      if (t > reveal - 0.01) this.snare(t + beat / 2, 0.6);
    }
    // Riser into the reveal.
    this.sweep(t0 + 0.35, reveal - (t0 + 0.35));
    if (won) {
      this.noise(reveal, 1.2, 'highpass', 5000, 0.5); // crash
      [69, 73, 76, 81, 85, 88].forEach((n, i) => this.lead(hz(n), reveal + i * 0.07, 0.22));
      this.stab([69, 73, 76, 81], reveal + 0.5, 0.25);
      this.stab([71, 74, 78, 83], reveal + 0.8, 0.2);
      this.stab([69, 73, 76, 81], reveal + 1.05, 0.5);
      [2637, 3136, 3520].forEach((f, i) => this.coin(reveal + 0.15 + i * 0.11, f));
    } else {
      this.scratch(reveal);
      this.deflate(reveal + 0.2, 0.9);
    }
  }

  // "YOLO!" in a generic synthetic voice: the browser's speech voice when it
  // has one, else a rough two-syllable formant shout.
  shout(t) {
    const sp = typeof window !== 'undefined' ? window.speechSynthesis : null;
    const voices = sp && sp.getVoices ? sp.getVoices() : [];
    if (sp && voices.length && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        const u = new SpeechSynthesisUtterance('YOLO!');
        u.voice = voices.find((v) => /^en/i.test(v.lang)) || voices[0];
        u.rate = 1.15;
        u.pitch = 1.4;
        u.volume = 1;
        sp.cancel();
        sp.speak(u);
        return;
      } catch (e) {
        // fall through to the synthesised shout
      }
    }
    this.formantShout(t);
  }

  formantShout(t) {
    const c = this.ctx;
    const src = c.createOscillator();
    src.type = 'sawtooth';
    // "yo" rises, "lo" falls: a yell, not a word read out.
    src.frequency.setValueAtTime(260, t);
    src.frequency.linearRampToValueAtTime(380, t + 0.22);
    src.frequency.linearRampToValueAtTime(360, t + 0.3);
    src.frequency.linearRampToValueAtTime(330, t + 0.36);
    src.frequency.linearRampToValueAtTime(230, t + 0.7);
    const out = c.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.9, t + 0.04);
    out.gain.setValueAtTime(0.9, t + 0.27);
    out.gain.linearRampToValueAtTime(0.35, t + 0.33); // the "l"
    out.gain.linearRampToValueAtTime(0.9, t + 0.4);
    out.gain.setValueAtTime(0.9, t + 0.62);
    out.gain.linearRampToValueAtTime(0, t + 0.75);
    // Formants: y (i) to o, then l to o.
    const F = [
      [[300, 0], [520, 0.12], [520, 0.3], [380, 0.34], [500, 0.42]],
      [[2200, 0], [900, 0.14], [900, 0.3], [1100, 0.34], [850, 0.44]],
      [[2900, 0], [2400, 0.14], [2400, 0.3], [2500, 0.34], [2400, 0.44]],
    ];
    const amps = [1, 0.6, 0.25];
    F.forEach((pts, i) => {
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 9;
      pts.forEach(([v, at], k) => (k ? f.frequency.linearRampToValueAtTime(v, t + at) : f.frequency.setValueAtTime(v, t + at)));
      const g = c.createGain();
      g.gain.value = amps[i] * 3;
      src.connect(f);
      f.connect(g);
      g.connect(out);
    });
    out.connect(this.master);
    src.start(t);
    src.stop(t + 0.8);
  }

  // A synthetic air horn: detuned saws a fifth apart, a quick pitch scoop.
  horn(t, dur) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2600;
    const g = c.createGain();
    this.env(g, t, 0.01, 0.04, 0.28, 0.22, dur, 0.06);
    [415, 418, 622].forEach((fr) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(fr * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(fr, t + 0.05);
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
    f.connect(g);
    g.connect(this.master);
  }

  noiseSource(dur) {
    const c = this.ctx;
    const n = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    return src;
  }

  // Filtered noise rising into the reveal.
  sweep(t, dur) {
    const c = this.ctx;
    const src = this.noiseSource(dur);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.02, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  coin(t, freq) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(freq * 0.75, t);
    o.frequency.setValueAtTime(freq, t + 0.05);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  // Needle dragged across the record.
  scratch(t) {
    const c = this.ctx;
    const src = this.noiseSource(0.25);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.1);
    f.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
    const g = c.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.25);
  }

  // A long wobbling slide downward: the money is gone.
  deflate(t, dur) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(82, t + dur);
    const v = c.createOscillator();
    const vg = c.createGain();
    v.frequency.value = 7;
    vg.gain.value = 40;
    v.connect(vg);
    vg.connect(o.detune);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(300, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.02, 0.1, 0.32, 0.26, dur - 0.15, 0.15);
    o.connect(f);
    f.connect(g);
    g.connect(this.master);
    o.start(t);
    v.start(t);
    o.stop(t + dur + 0.1);
    v.stop(t + dur + 0.1);
  }

  schedule() {
    const ahead = this.ctx.currentTime + 0.2;
    while (this.nextTime < ahead) {
      // The band rests while the YOLO Bar's sting plays.
      if (this.nextTime < (this.stingUntil || 0)) {
        this.step = (this.step + 1) % 256;
        this.nextTime += STEP;
        continue;
      }
      this.playStep(this.step, this.nextTime + (this.step % 2 ? STEP * SWING : 0));
      this.step = (this.step + 1) % 256;
      this.nextTime += STEP;
    }
  }

  playStep(step, t) {
    const section = step < 128 ? SECTION_A : SECTION_B;
    const local = step % 128;
    const chord = section[Math.floor(local / 32)];
    const bar16 = step % 16;
    const two = step % 32;
    const quiet = this.intensity < 1;
    const lastBar = local >= 112;

    if (KICK[bar16]) this.kick(t);
    if (SNARE[bar16]) this.snare(t, 1);
    if (GHOST[bar16] && !quiet) this.snare(t, 0.3);
    if (HAT[bar16]) this.hat(t, HAT[bar16] === 2 ? 0.16 : 0.045, quiet ? 0.5 : 1);
    if (CLOP[bar16]) this.block(t, CLOP[bar16] === 1 ? 1760 : 1175, quiet ? 0.5 : 1);
    if (lastBar && bar16 >= 12) this.snare(t, 0.5); // little fill into the next section

    const b = BASS[two];
    if (b !== null) this.bass(hz(chord.bass + b), t, STEP * 0.9);

    const st = STABS[bar16];
    if (st && !quiet) this.stab(chord.chord, t, st === 2 ? STEP * 1.6 : STEP * 0.5);

    const lead = step < 128 ? LEAD_A : LEAD_B;
    lead.forEach(([s, n, len]) => {
      if (s === local) this.lead(hz(n), t, len * STEP * 0.8);
    });
  }

  env(gainNode, t, attack, decay, peak, sustain, dur, release) {
    const g = gainNode.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + attack);
    g.linearRampToValueAtTime(sustain, t + attack + decay);
    g.setValueAtTime(sustain, t + dur);
    g.linearRampToValueAtTime(0, t + dur + release);
  }

  kick(t) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.1);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  noise(t, dur, filterType, freq, vol) {
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  snare(t, vol) {
    this.noise(t, 0.16, 'bandpass', 2000, 0.5 * vol);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(230, t);
    o.frequency.exponentialRampToValueAtTime(130, t + 0.07);
    g.gain.setValueAtTime(0.4 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.15);
  }

  hat(t, dur, vol) {
    this.noise(t, dur, 'highpass', 7500, 0.2 * vol);
  }

  // Woodblock: a short, pitched knock. Two of them alternating is the trot.
  block(t, freq, vol) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.7, t + 0.05);
    g.gain.setValueAtTime(0.35 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.09);
  }

  bass(freq, t, dur) {
    const o = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o2.type = 'square';
    o.frequency.value = freq;
    o2.frequency.value = freq;
    o2.detune.value = -1200;
    f.type = 'lowpass';
    f.Q.value = 4;
    f.frequency.setValueAtTime(2200, t);
    f.frequency.exponentialRampToValueAtTime(260, t + 0.14);
    this.env(g, t, 0.004, 0.08, 0.75, 0.4, dur, 0.05);
    o.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(this.master);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.1);
    o2.stop(t + dur + 0.1);
  }

  // Clavinet-ish: thin, bright, very short.
  stab(notes, t, dur) {
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(2400, t);
    f.frequency.exponentialRampToValueAtTime(900, t + 0.12);
    this.env(g, t, 0.003, 0.05, 0.2, 0.08, dur, 0.04);
    notes.forEach((n, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = hz(n);
      o.detune.value = (i - 1.5) * 5;
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
    f.connect(g);
    g.connect(this.master);
  }

  lead(freq, t, dur) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const v = this.ctx.createOscillator();
    const vg = this.ctx.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    v.frequency.value = 6;
    vg.gain.value = 5;
    v.connect(vg);
    vg.connect(o.detune);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 3400;
    const peak = this.intensity < 1 ? 0.07 : 0.12;
    this.env(g, t, 0.008, 0.05, peak, peak * 0.75, dur, 0.07);
    o.connect(f);
    f.connect(g);
    g.connect(this.master);
    o.start(t);
    v.start(t);
    o.stop(t + dur + 0.1);
    v.stop(t + dur + 0.1);
  }
}
