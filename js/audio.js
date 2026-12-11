const MELODIES = {
  silent: [
    [392.0, 0.55], [440.0, 0.25], [392.0, 0.35], [329.63, 0.9],
    [392.0, 0.55], [440.0, 0.25], [392.0, 0.35], [329.63, 0.9],
    [587.33, 0.6], [587.33, 0.35], [493.88, 0.9],
    [523.25, 0.6], [523.25, 0.35], [392.0, 0.9]
  ],
  jingle: [
    [329.63, 0.3], [329.63, 0.3], [329.63, 0.6],
    [329.63, 0.3], [329.63, 0.3], [329.63, 0.6],
    [329.63, 0.3], [392.0, 0.3], [261.63, 0.45], [293.66, 0.25], [329.63, 0.9],
    [349.23, 0.3], [349.23, 0.3], [349.23, 0.45], [349.23, 0.25],
    [349.23, 0.3], [329.63, 0.3], [329.63, 0.3], [329.63, 0.3],
    [392.0, 0.3], [392.0, 0.3], [349.23, 0.3], [293.66, 0.3], [261.63, 0.9]
  ],
  wishes: [
    [392.0, 0.35], [523.25, 0.35], [523.25, 0.2], [587.33, 0.2], [523.25, 0.2], [493.88, 0.2], [440.0, 0.4], [440.0, 0.4],
    [440.0, 0.35], [587.33, 0.35], [587.33, 0.2], [659.25, 0.2], [587.33, 0.2], [523.25, 0.2], [493.88, 0.4], [392.0, 0.4],
    [392.0, 0.35], [659.25, 0.35], [659.25, 0.2], [698.46, 0.2], [659.25, 0.2], [587.33, 0.2], [523.25, 0.4], [440.0, 0.4]
  ]
};

export class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.timer = null;
    this.idx = 0;
    this.song = "silent";
  }

  setSong(song) {
    this.song = song || "silent";
    if (this.playing) {
      this.stop();
      if (this.song !== "none") this.start();
    }
  }

  playNote(freq, duration) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const harmonicGain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.55);
    harmonicGain.gain.value = 0.18;

    osc.connect(gain);
    osc2.connect(harmonicGain);
    harmonicGain.connect(gain);
    gain.connect(this.ctx.destination);

    osc.onended = () => {
      osc.disconnect();
      osc2.disconnect();
      harmonicGain.disconnect();
      gain.disconnect();
    };

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.6);
    osc2.stop(now + duration + 0.6);
  }

  playOpenChime() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      setTimeout(() => this.playNote(freq, 0.5), i * 85);
    });
  }

  scheduleNext() {
    if (!this.playing || this.song === "none") return;
    const melody = MELODIES[this.song] || MELODIES.silent;
    const [freq, dur] = melody[this.idx % melody.length];
    this.playNote(freq, dur);
    this.idx++;
    this.timer = setTimeout(() => this.scheduleNext(), dur * 1000);
  }

  start() {
    if (this.song === "none") return false;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    if (!this.ctx) this.ctx = new Ctx();
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.playing = true;
    this.idx = 0;
    clearTimeout(this.timer);
    this.scheduleNext();
    return true;
  }

  stop() {
    this.playing = false;
    clearTimeout(this.timer);
  }
}
