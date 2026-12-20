import type * as THREE from 'three';

/**
 * Every sound in the city is synthesised with Web Audio: no audio files to
 * download, so it costs nothing on slow connections.
 *
 *   master ─┬─ sfx      footsteps, doors, UI
 *           ├─ street   traffic rumble, passing cars, birds → muffled indoors
 *           └─ music    one generative loop per store, crossfaded by zone
 *
 * The AudioContext is created on the first user gesture (browser autoplay rules).
 */

export type Surface = 'asphalt' | 'pavers' | 'wood' | 'concrete' | 'terrazzo' | 'stairs';
export type UiSound = 'hover' | 'click' | 'open' | 'close' | 'add' | 'order' | 'teleport' | 'walk' | 'blocked' | 'toggle';
export type MusicStyle = 'pad' | 'pluck';

interface StoreMusic {
  style: MusicStyle;
  out: GainNode;
  /** Chords as MIDI notes, one per bar. */
  chords: number[][];
  bar: number;
  beat: number;
  next: number;
  /** seconds per beat */
  spb: number;
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rand = (a: number, b: number) => a + Math.random() * (b - a);

// Footstep voicing per surface: noise band, decay, thump pitch/level.
const SURFACES: Record<Surface, { band: number; q: number; decay: number; noise: number; thump: number; thumpGain: number }> = {
  asphalt: { band: 1500, q: 0.8, decay: 0.07, noise: 0.32, thump: 85, thumpGain: 0.22 },
  pavers: { band: 2400, q: 1.1, decay: 0.05, noise: 0.38, thump: 105, thumpGain: 0.18 },
  wood: { band: 850, q: 1.4, decay: 0.09, noise: 0.26, thump: 140, thumpGain: 0.42 },
  concrete: { band: 3000, q: 0.9, decay: 0.05, noise: 0.28, thump: 80, thumpGain: 0.2 },
  terrazzo: { band: 3400, q: 1.0, decay: 0.045, noise: 0.3, thump: 95, thumpGain: 0.18 },
  stairs: { band: 1100, q: 1.2, decay: 0.08, noise: 0.3, thump: 165, thumpGain: 0.45 },
};

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private streetIn!: GainNode;
  private muffle!: BiquadFilterNode;
  private street!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private readonly stores: StoreMusic[] = [];
  private storeStyles: MusicStyle[] = [];
  private timer = 0;
  private nextCar = 0;
  private nextBird = 0;

  private volume = 0.7;
  private enabled = true;
  private ducked = false;
  private zone = -1; // −1 outside, else store index

  // Vehicle audio (continuous engine oscillator + tyre screech noise).
  private engineOsc: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private screechSrc: AudioBufferSourceNode | null = null;
  private screechGain: GainNode | null = null;

  /** Store music styles in store order (call before the first gesture). */
  configureStores(styles: MusicStyle[]): void {
    this.storeStyles = styles;
  }

  /** Call from a user gesture (click / key / tap). Safe to call many times. */
  unlock(): void {
    if (!this.ctx) this.init();
    else if (this.ctx.state === 'suspended' && document.visibilityState === 'visible') void this.ctx.resume();
  }

  get ready(): boolean {
    return !!this.ctx;
  }

  private init(): void {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    let ctx: AudioContext;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      return; // audio unavailable: the city stays silent
    }
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);

    this.street = ctx.createGain();
    this.street.gain.value = 1;
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 18000;
    this.streetIn = ctx.createGain();
    this.streetIn.connect(this.muffle).connect(this.street).connect(this.master);

    this.music = ctx.createGain();
    this.music.gain.value = 0.55;
    this.music.connect(this.master);

    // 2 s of white noise, reused by every noisy sound.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.startTraffic();
    this.buildStoreMusic();
    this.nextCar = ctx.currentTime + rand(3, 7);
    this.nextBird = ctx.currentTime + rand(1, 3);
    this.timer = window.setInterval(() => this.schedule(), 90);
    this.applyMaster(0.6);
    this.applyZone(0.1);
  }

  // ------------------------------------------------------------ settings ---
  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    this.applyMaster();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.applyMaster();
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Lower everything while a menu or overlay is open. */
  setDucked(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    this.applyMaster(0.25);
  }

  private applyMaster(time = 0.08): void {
    if (!this.ctx) return;
    const g = this.enabled ? this.volume * this.volume * (this.ducked ? 0.45 : 1) : 0; // squared = perceptual
    this.master.gain.setTargetAtTime(g, this.ctx.currentTime, time / 3);
  }

  /** −1 = outside on the street, 0…n = inside that store. */
  setZone(store: number): void {
    if (store === this.zone) return;
    this.zone = store;
    this.applyZone(0.6);
  }

  private applyZone(time: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const inside = this.zone >= 0;
    this.muffle.frequency.setTargetAtTime(inside ? 650 : 18000, now, time / 3);
    this.street.gain.setTargetAtTime(inside ? 0.35 : 1, now, time / 3);
    this.stores.forEach((m, i) => m.out.gain.setTargetAtTime(i === this.zone ? 1 : 0, now, time / 2));
  }

  /** Keep the listener on the camera so doors sound from where they are. */
  updateListener(camera: THREE.Camera): void {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const p = camera.position;
    const e = camera.matrixWorld.elements;
    const fx = -e[8];
    const fy = -e[9];
    const fz = -e[10];
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setTargetAtTime(p.x, t, 0.02);
      l.positionY.setTargetAtTime(p.y, t, 0.02);
      l.positionZ.setTargetAtTime(p.z, t, 0.02);
      l.forwardX.setTargetAtTime(fx, t, 0.02);
      l.forwardY.setTargetAtTime(fy, t, 0.02);
      l.forwardZ.setTargetAtTime(fz, t, 0.02);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  suspend(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  // --------------------------------------------------------- primitives ---
  private noiseSource(at: number, dur: number): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.start(at, Math.random() * 1.5, dur + 0.05);
    return src;
  }

  private env(g: GainNode, at: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }

  private tone(freq: number, at: number, dur: number, peak: number, type: OscillatorType = 'sine', dest: AudioNode = this.sfx, glide?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, at + dur);
    const g = ctx.createGain();
    this.env(g, at, peak, 0.006, dur);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private spatial(at: THREE.Vector3): PannerNode {
    const p = this.ctx!.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = 2;
    p.rolloffFactor = 1.3;
    p.maxDistance = 60;
    if (p.positionX) {
      p.positionX.value = at.x;
      p.positionY.value = at.y;
      p.positionZ.value = at.z;
    } else p.setPosition(at.x, at.y, at.z);
    p.connect(this.sfx);
    return p;
  }

  // -------------------------------------------------------------- sounds ---
  footstep(surface: Surface, sprinting: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const v = SURFACES[surface];
    const at = ctx.currentTime + 0.005;
    const loud = (sprinting ? 1.3 : 1) * rand(0.85, 1.1);
    const decay = v.decay * (sprinting ? 0.85 : 1);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = v.band * rand(0.85, 1.15);
    bp.Q.value = v.q;
    const ng = ctx.createGain();
    this.env(ng, at, v.noise * loud, 0.004, decay);
    this.noiseSource(at, decay + 0.02).connect(bp).connect(ng).connect(this.sfx);

    this.tone(v.thump * rand(0.9, 1.1), at, decay * 1.2, v.thumpGain * loud, 'sine', this.sfx, v.thump * 0.6);
  }

  /** Automatic sliding door: motor + air whoosh, and an entrance chime when it opens. */
  door(opening: boolean, at: THREE.Vector3): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + 0.01;
    const out = this.spatial(at);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(opening ? 350 : 1300, t);
    bp.frequency.exponentialRampToValueAtTime(opening ? 1300 : 350, t + 1.0);
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.0001, t);
    wg.gain.exponentialRampToValueAtTime(0.22, t + 0.25);
    wg.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
    this.noiseSource(t, 1.2).connect(bp).connect(wg).connect(out);

    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(52, t);
    motor.frequency.linearRampToValueAtTime(opening ? 64 : 46, t + 1.0);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, t);
    mg.gain.exponentialRampToValueAtTime(0.07, t + 0.15);
    mg.gain.setValueAtTime(0.07, t + 0.9);
    mg.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
    motor.connect(lp).connect(mg).connect(out);
    motor.start(t);
    motor.stop(t + 1.2);

    // End-stop clunk.
    this.tone(95, t + 1.08, 0.12, 0.12, 'sine', out, 60);
    if (opening) {
      // Ding-dong entrance chime.
      this.tone(midiHz(88), t + 0.1, 0.9, 0.06, 'sine', out);
      this.tone(midiHz(84), t + 0.42, 1.2, 0.06, 'sine', out);
    }
  }

  ui(kind: UiSound): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + 0.005;
    switch (kind) {
      case 'hover':
        this.tone(1650, t, 0.035, 0.035, 'sine');
        break;
      case 'click':
      case 'toggle':
        this.tone(kind === 'click' ? 900 : 660, t, 0.05, 0.08, 'triangle', this.sfx, kind === 'click' ? 600 : 990);
        break;
      case 'walk':
        this.tone(520, t, 0.08, 0.06, 'sine', this.sfx, 780);
        break;
      case 'blocked':
        this.tone(220, t, 0.12, 0.06, 'triangle', this.sfx, 160);
        break;
      case 'open':
      case 'close': {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 1.2;
        bp.frequency.setValueAtTime(kind === 'open' ? 500 : 2200, t);
        bp.frequency.exponentialRampToValueAtTime(kind === 'open' ? 2200 : 500, t + 0.22);
        const g = ctx.createGain();
        this.env(g, t, 0.09, 0.03, 0.22);
        this.noiseSource(t, 0.3).connect(bp).connect(g).connect(this.sfx);
        break;
      }
      case 'add':
        this.tone(midiHz(84), t, 0.18, 0.09, 'sine');
        this.tone(midiHz(91), t + 0.09, 0.35, 0.09, 'sine');
        break;
      case 'order':
        [72, 76, 79, 84].forEach((m, i) => this.tone(midiHz(m), t + i * 0.1, 0.5 + i * 0.1, 0.08, 'triangle'));
        this.tone(midiHz(96), t + 0.42, 0.9, 0.04, 'sine');
        break;
      case 'teleport': {
        this.tone(300, t, 0.45, 0.07, 'sine', this.sfx, 1800);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 3000;
        const g = ctx.createGain();
        this.env(g, t, 0.05, 0.1, 0.4);
        this.noiseSource(t, 0.6).connect(hp).connect(g).connect(this.sfx);
        break;
      }
    }
  }

  // ------------------------------------------------------------- ambience ---
  private startTraffic(): void {
    const ctx = this.ctx!;
    // Distant city rumble: low-passed noise, gently breathing.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.value = 0.11;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.035;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(lp).connect(g).connect(this.streetIn);
    src.start();
    lfo.start();
  }

  /** A car passing left→right or right→left over ~4 s. */
  private carPass(at: number): void {
    const ctx = this.ctx!;
    const dur = rand(3.2, 5);
    const dir = Math.random() < 0.5 ? -1 : 1;
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.9 * dir, at);
    pan.pan.linearRampToValueAtTime(0.9 * dir, at + dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.6;
    const peakF = rand(700, 1000);
    bp.frequency.setValueAtTime(peakF * 0.6, at);
    bp.frequency.linearRampToValueAtTime(peakF, at + dur / 2);
    bp.frequency.linearRampToValueAtTime(peakF * 0.5, at + dur); // Doppler-ish drop
    const g = ctx.createGain();
    const peak = rand(0.08, 0.16);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + dur / 2);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    this.noiseSource(at, dur).connect(bp).connect(g).connect(pan).connect(this.streetIn);
    // Engine hum.
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    const f = rand(55, 80);
    o.frequency.setValueAtTime(f, at);
    o.frequency.linearRampToValueAtTime(f * 1.06, at + dur / 2);
    o.frequency.linearRampToValueAtTime(f * 0.9, at + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, at);
    og.gain.exponentialRampToValueAtTime(peak * 0.5, at + dur / 2);
    og.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(lp).connect(og).connect(pan);
    o.start(at);
    o.stop(at + dur + 0.1);
  }

  /** A short bird phrase: 2–5 quick chirps. */
  private birdPhrase(at: number): void {
    const ctx = this.ctx!;
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.8, 0.8);
    pan.connect(this.streetIn);
    const base = rand(2600, 4200);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = at + i * rand(0.09, 0.16);
      const o = ctx.createOscillator();
      o.type = 'sine';
      const f = base * rand(0.9, 1.15);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * rand(1.2, 1.5), t + 0.04);
      o.frequency.exponentialRampToValueAtTime(f * 0.85, t + 0.08);
      const g = ctx.createGain();
      this.env(g, t, 0.035, 0.008, 0.075);
      o.connect(g).connect(pan);
      o.start(t);
      o.stop(t + 0.12);
    }
  }

  // ----------------------------------------------------------- store music ---
  private buildStoreMusic(): void {
    const ctx = this.ctx!;
    // Tech: airy minor-ninth pads. Boutique: warm major-seventh arpeggios.
    const progressions: Record<MusicStyle, number[][]> = {
      pad: [
        [57, 64, 67, 71], // Am(add9)
        [53, 60, 64, 69], // Fmaj7
        [48, 55, 64, 67], // C
        [55, 62, 66, 71], // G
      ],
      pluck: [
        [53, 57, 60, 64], // Fmaj7
        [55, 59, 62, 65], // G7
        [52, 55, 59, 62], // Em7
        [57, 60, 64, 67], // Am7
      ],
    };
    this.storeStyles.forEach((style) => {
      const out = ctx.createGain();
      out.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = style === 'pad' ? 1400 : 3200;
      out.connect(lp).connect(this.music);
      this.stores.push({
        style,
        out,
        chords: progressions[style],
        bar: 0,
        beat: 0,
        next: ctx.currentTime + 0.2,
        spb: style === 'pad' ? 60 / 70 : 60 / 84,
      });
    });
  }

  private playBeat(m: StoreMusic, at: number): void {
    const chord = m.chords[m.bar % m.chords.length];
    if (m.style === 'pad') {
      if (m.beat !== 0) return; // one chord per bar, 4 beats long
      const len = m.spb * 4;
      for (const note of chord) {
        for (const detune of [-6, 6]) {
          const o = this.ctx!.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = midiHz(note);
          o.detune.value = detune;
          const g = this.ctx!.createGain();
          g.gain.setValueAtTime(0.0001, at);
          g.gain.linearRampToValueAtTime(0.012, at + len * 0.35);
          g.gain.linearRampToValueAtTime(0.0001, at + len * 1.05);
          o.connect(g).connect(m.out);
          o.start(at);
          o.stop(at + len * 1.1);
        }
      }
      this.tone(midiHz(chord[0] - 12), at, len * 0.9, 0.05, 'sine', m.out);
      // Sparkle: a soft high note on some bars.
      if (Math.random() < 0.6) this.tone(midiHz(chord[3] + 12), at + m.spb * 2, m.spb * 2, 0.018, 'sine', m.out);
    } else {
      // Arpeggio up and down, eighth notes (two per beat).
      const order = [0, 1, 2, 3, 2, 1, 2, 3];
      for (let half = 0; half < 2; half++) {
        const idx = order[(m.beat * 2 + half) % order.length];
        const t = at + half * (m.spb / 2);
        const f = midiHz(chord[idx] + 12);
        this.tone(f, t, 1.1, 0.045, 'sine', m.out);
        this.tone(f * 2, t, 0.35, 0.012, 'triangle', m.out);
      }
      if (m.beat === 0) this.tone(midiHz(chord[0] - 12), at, m.spb * 3.5, 0.05, 'sine', m.out);
    }
  }

  /** Lookahead scheduler for music and street events. */
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const horizon = now + 0.25;
    this.stores.forEach((m, i) => {
      // Only spend CPU on music that can be heard (or is fading in).
      if (i !== this.zone) {
        m.next = Math.max(m.next, now + 0.05);
        return;
      }
      while (m.next < horizon) {
        this.playBeat(m, m.next);
        m.next += m.spb;
        if (++m.beat === 4) {
          m.beat = 0;
          m.bar++;
        }
      }
    });
    const outside = this.zone < 0;
    if (now > this.nextCar) {
      this.carPass(now + 0.05);
      this.nextCar = now + rand(5, 14);
    }
    if (now > this.nextBird) {
      if (outside || Math.random() < 0.3) this.birdPhrase(now + 0.05);
      this.nextBird = now + rand(3, 9);
    }
  }

  /** Continuous engine & tyre screech audio while driving. */
  setEngine(active: boolean, kind: 'petrol' | 'diesel' | 'sport' | 'ev' | 'cng', rpm: number, throttle: number, slip: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (active && !this.engineOsc) {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = kind === 'ev' ? 'sine' : kind === 'sport' ? 'sawtooth' : kind === 'cng' ? 'square' : 'sawtooth';
      sub.type = kind === 'ev' ? 'triangle' : 'triangle';
      filter.type = 'lowpass';
      filter.frequency.value = kind === 'ev' ? 900 : kind === 'sport' ? 680 : kind === 'cng' ? 520 : 420;
      filter.Q.value = kind === 'cng' ? 3 : 1.6;
      gain.gain.value = 0.0001;
      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain).connect(this.sfx);
      osc.start();
      sub.start();
      this.engineOsc = osc;
      this.engineSub = sub;
      this.engineFilter = filter;
      this.engineGain = gain;

      const screech = ctx.createBufferSource();
      screech.buffer = this.noise;
      screech.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 6;
      const sg = ctx.createGain();
      sg.gain.value = 0.0001;
      screech.connect(bp).connect(sg).connect(this.sfx);
      screech.start();
      this.screechSrc = screech;
      this.screechGain = sg;
    }
    if (!this.engineOsc || !this.engineSub || !this.engineFilter || !this.engineGain || !this.screechGain) return;
    const t = ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.0001, t, 0.08);
      this.screechGain.gain.setTargetAtTime(0.0001, t, 0.06);
      return;
    }
    const base = kind === 'diesel' ? 42 : kind === 'sport' ? 72 : kind === 'cng' ? 62 : kind === 'ev' ? 140 : 54;
    const span = kind === 'ev' ? 420 : kind === 'sport' ? 190 : kind === 'cng' ? 130 : 120;
    const freq = base + rpm * span;
    const load = Math.abs(throttle) > 0.1 ? 1 : 0.6;
    const oscType: OscillatorType = kind === 'ev' ? 'sine' : kind === 'cng' ? 'square' : 'sawtooth';
    if (this.engineOsc.type !== oscType) this.engineOsc.type = oscType;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.04);
    this.engineSub.frequency.setTargetAtTime(kind === 'ev' ? freq * 2.01 : freq * 0.5, t, 0.04);
    this.engineFilter.frequency.setTargetAtTime((kind === 'ev' ? 700 : kind === 'sport' ? 520 : 320) + rpm * 560 * load, t, 0.05);
    const vol = (kind === 'ev' ? 0.045 : kind === 'cng' ? 0.05 : kind === 'sport' ? 0.085 : 0.065) * load;
    this.engineGain.gain.setTargetAtTime(vol, t, 0.06);
    const screechAmt = slip > 3 ? Math.min(0.08, (slip - 3) * 0.012) : 0.0001;
    this.screechGain.gain.setTargetAtTime(screechAmt, t, 0.05);
  }

  /** Car horn (two-tone chord, short beep for CNG). */
  horn(kind: 'petrol' | 'diesel' | 'sport' | 'ev' | 'cng'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const [a, b, dur] =
      kind === 'cng' ? [680, 910, 0.16]
      : kind === 'diesel' ? [260, 325, 0.34]
      : kind === 'sport' ? [440, 554, 0.28]
      : kind === 'ev' ? [523, 659, 0.2]
      : [392, 494, 0.28];
    const peak = kind === 'ev' ? 0.08 : 0.11;
    const type: OscillatorType = kind === 'ev' ? 'sine' : 'sawtooth';
    for (const f of [a, b]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = kind === 'ev' ? 1600 : 1200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
      g.gain.setValueAtTime(peak, t + dur - 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
      o.connect(flt).connect(g).connect(this.sfx);
      o.start(t);
      o.stop(t + dur + 0.06);
    }
  }

  /** Low thud when the car bumps into a wall. */
  crash(strength: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const k = Math.min(1, strength / 16);
    this.tone(110, t, 0.18, 0.24 * k, 'triangle', this.sfx, 38);
    const src = this.noiseSource(t, 0.16);
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 500 + k * 700;
    const g = ctx.createGain();
    this.env(g, t, 0.2 * k, 0.004, 0.14);
    src.connect(flt).connect(g).connect(this.sfx);
  }

  dispose(): void {
    window.clearInterval(this.timer);
    this.engineOsc?.stop();
    this.engineSub?.stop();
    this.screechSrc?.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}
