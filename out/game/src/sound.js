const PATTERNS = {
  ping: [[710, 0, 0.125, 'sine']],
  survey: [[523, 0, 0.19, 'sine'], [659, 0.09, 0.22, 'sine'], [988, 0.19, 0.35, 'sine']],
  mine: [[1250, 0, 0.08, 'triangle'], [370, 0.04, 0.12, 'triangle']],
  purchase: [[450, 0, 0.1, 'triangle'], [690, 0.08, 0.15, 'sine']],
  warning: [[250, 0, 0.125, 'triangle'], [250, 0.19, 0.125, 'triangle']],
  alarm: [[410, 0, 0.18, 'triangle'], [280, 0.22, 0.21, 'triangle']],
  impact: [[85, 0, 0.23, 'triangle']],
  complete: [[392, 0, 0.35, 'sine'], [523, 0.14, 0.35, 'sine'], [659, 0.28, 0.35, 'sine'], [1047, 0.42, 0.62, 'sine']],
  failure: [[330, 0, 0.35, 'triangle'], [196, 0.2, 0.48, 'sine']],
};

export function createSound() {
  let audio;
  let bus;
  let engaged = false;
  let muted = false;

  return {
    get muted() { return !engaged || muted; },
    gesture() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!audio) {
        try {
          audio = new Audio();
          bus = audio.createGain();
          bus.connect(audio.destination);
        } catch {
          return;
        }
      }
      engaged = true;
      if (audio.state !== 'running') audio.resume().catch(() => {});
    },
    toggle() {
      muted = !muted;
      if (bus) bus.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, 0.015);
    },
    play(name) {
      if (!engaged || muted || !PATTERNS[name]) return;
      for (const [frequency, delay, duration, shape] of PATTERNS[name]) {
        const at = audio.currentTime + delay;
        const oscillator = audio.createOscillator();
        const envelope = audio.createGain();
        oscillator.type = shape;
        oscillator.frequency.setValueAtTime(frequency, at);
        envelope.gain.setValueAtTime(0.001, at);
        envelope.gain.exponentialRampToValueAtTime(0.085, at + 0.014);
        envelope.gain.exponentialRampToValueAtTime(0.001, at + duration);
        oscillator.connect(envelope);
        envelope.connect(bus);
        oscillator.start(at);
        oscillator.stop(at + duration + 0.02);
      }
    },
  };
}
