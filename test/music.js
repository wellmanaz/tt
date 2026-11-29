// Runs the music and the YOLO Bar's sting against a strict stand-in for the
// Web Audio API, so a typo in code that only runs in a browser fails here
// instead of going quiet on the TV. Run with: node test/music.js

import { Music } from '../js/music.js';

let failures = 0;
function check(name, ok, detail = '') {
  if (ok) console.log(`ok   ${name}`);
  else {
    failures++;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function fakeAudio() {
  const made = { started: 0 };
  const finite = (v, what) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${what} not a finite number: ${v}`);
  };
  const param = (v) => ({
    value: v,
    setValueAtTime(x, t) {
      finite(x, 'value');
      finite(t, 'time');
      return this;
    },
    linearRampToValueAtTime(x, t) {
      finite(x, 'value');
      finite(t, 'time');
      return this;
    },
    exponentialRampToValueAtTime(x, t) {
      finite(x, 'value');
      finite(t, 'time');
      if (x <= 0) throw new RangeError(`exponential ramp to ${x}`);
      return this;
    },
    setTargetAtTime(x, t, k) {
      finite(x, 'value');
      finite(t, 'time');
      finite(k, 'constant');
      return this;
    },
  });
  const node = (extra) =>
    Object.assign(
      {
        connect(n) {
          if (!n) throw new Error('connect to nothing');
          return n;
        },
      },
      extra
    );
  const source = (extra) => {
    let started = false;
    return node(
      Object.assign(
        {
          start(t) {
            if (started) throw new Error('started twice');
            finite(t, 'start');
            started = true;
            made.started++;
          },
          stop(t) {
            if (!started) throw new Error('stop before start');
            finite(t, 'stop');
          },
        },
        extra
      )
    );
  };
  class Ctx {
    constructor() {
      this.currentTime = 0;
      this.state = 'suspended';
      this.sampleRate = 8000;
      this.destination = node({});
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    createOscillator() {
      return source({ type: 'sine', frequency: param(440), detune: param(0) });
    }
    createGain() {
      return node({ gain: param(1) });
    }
    createBiquadFilter() {
      return node({ type: 'lowpass', frequency: param(350), Q: param(1) });
    }
    createDynamicsCompressor() {
      return node({ threshold: param(-24), ratio: param(12) });
    }
    createBuffer(ch, n) {
      const d = new Float32Array(n);
      return { getChannelData: () => d };
    }
    createBufferSource() {
      return source({ buffer: null });
    }
  }
  return { Ctx, made };
}

const said = [];
function fakeSpeech(voices) {
  return {
    getVoices: () => voices,
    cancel() {},
    speak(u) {
      said.push(u.text);
    },
  };
}
globalThis.SpeechSynthesisUtterance = class {
  constructor(text) {
    this.text = text;
  }
};

function run(label, speech) {
  const { Ctx, made } = fakeAudio();
  globalThis.window = { AudioContext: Ctx, speechSynthesis: speech };
  const m = new Music();
  let err = null;
  try {
    m.start();
    clearInterval(m.timer);
    for (let t = 0; t < 40; t += 0.04) {
      m.ctx.currentTime = t;
      m.schedule();
    }
    check(`${label}: the band plays`, made.started > 200, `${made.started} sounds`);

    // While the sting plays the band rests, then picks up again.
    m.ctx.currentTime = 40;
    const before = made.started;
    m.yolo(true);
    const sting = made.started - before;
    check(`${label}: a win builds its sting`, sting > 20, `${sting} sounds`);
    let during = 0;
    for (let t = 40; t < 42.4; t += 0.04) {
      m.ctx.currentTime = t;
      const n = made.started;
      m.schedule();
      if (t > 40.3) during += made.started - n;
    }
    check(`${label}: the band rests during it`, during === 0, `${during} band sounds during the sting`);
    const after = made.started;
    for (let t = 43; t < 46; t += 0.04) {
      m.ctx.currentTime = t;
      m.schedule();
    }
    check(`${label}: and comes back after`, made.started > after + 10);

    m.ctx.currentTime = 50;
    const b2 = made.started;
    m.yolo(false);
    check(`${label}: a loss builds its sting`, made.started - b2 > 10, `${made.started - b2} sounds`);

    m.toggleMute();
    const b3 = made.started;
    const s3 = said.length;
    m.yolo(true);
    check(`${label}: muted, the bar is silent`, made.started === b3 && said.length === s3);
  } catch (e) {
    err = e;
  }
  check(`${label}: no Web Audio errors`, !err, err && err.stack);
}

run('with a speech voice', fakeSpeech([{ lang: 'en-US', name: 'Generic' }]));
check('the speech voice yells YOLO', said.length === 2 && said[0] === 'YOLO!', JSON.stringify(said));
said.length = 0;
run('with no speech voices (synthesised shout)', fakeSpeech([]));
check('no voices: nothing is spoken', said.length === 0);
run('with no speech at all', undefined);

// Without Web Audio, the bar is a harmless no-op.
globalThis.window = {};
const quiet = new Music();
quiet.start();
let threw = false;
try {
  quiet.yolo(true);
} catch (e) {
  threw = true;
}
check('without Web Audio the bar does nothing', !threw);

console.log(failures ? `${failures} check(s) failed.` : 'All checks passed.');
process.exit(failures ? 1 : 0);
