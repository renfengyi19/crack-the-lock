/** Short mechanical sounds, made from filtered noise so there are no audio files to load. */

const SOUNDS = {
  // [start in seconds, filter frequency in Hz, length in seconds, volume]
  click: [[0, 3200, 0.025, 0.5]],
  jam: [
    [0, 300, 0.09, 1],
    [0.13, 260, 0.09, 0.8],
  ],
  open: [
    [0, 2400, 0.04, 0.7],
    [0.09, 420, 0.16, 1],
    [0.12, 4200, 0.3, 0.25],
  ],
};

let context = null;

/** Browsers only allow sound after a click, so call this from one. */
export function enableSound(on) {
  if (on) context ??= new AudioContext();
  if (on) context.resume();
  else context?.suspend();
}

export function play(name) {
  if (context?.state !== 'running') return;
  for (const [delay, frequency, length, volume] of SOUNDS[name]) {
    const noise = context.createBuffer(1, context.sampleRate * length, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
    }
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency, Q: 1.5 });
    const gain = new GainNode(context, { gain: volume });
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(context.currentTime + delay);
  }
}
