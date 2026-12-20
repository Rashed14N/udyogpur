/**
 * Keyboard + pointer-lock mouse + touch (virtual joystick / look pad).
 */
export class Input {
  private readonly keys = new Set<string>();
  private lookDX = 0;
  private lookDY = 0;
  private readonly pressed = new Set<string>();
  readonly touch: boolean;
  /** Touch joystick vector, x = strafe, y = forward, each −1…1. */
  readonly stick = { x: 0, y: 0 };
  touchSprint = false;
  /** Touch driving controls (used while inside a car). */
  readonly driveTouch = { throttle: 0, steer: 0, handbrake: false, boost: false };
  enabled = true;
  sensitivity = 1;

  constructor(private readonly canvas: HTMLElement) {
    this.touch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('mousemove', this.onMouseMove);
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  async lock(): Promise<void> {
    if (this.touch || this.locked) return;
    try {
      await this.canvas.requestPointerLock();
    } catch {
      /* browser refuses relock right after ESC — the pause menu stays up */
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
    if (!this.keys.has(e.code)) this.pressed.add(e.code);
    this.keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };
  private readonly onBlur = (): void => {
    this.keys.clear();
  };
  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.locked || !this.enabled) return;
    // Ignore the occasional huge spike some browsers emit on lock.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    this.lookDX += e.movementX;
    this.lookDY += e.movementY;
  };

  /** Add look delta from touch drag (pixels). */
  addLook(dx: number, dy: number): void {
    this.lookDX += dx;
    this.lookDY += dy;
  }

  /** Consume accumulated look delta in radians. */
  consumeLook(): { yaw: number; pitch: number } {
    const k = 0.0022 * this.sensitivity;
    const out = { yaw: -this.lookDX * k, pitch: -this.lookDY * k };
    this.lookDX = 0;
    this.lookDY = 0;
    return out;
  }

  /** True once per key press (edge-triggered). */
  wasPressed(code: string): boolean {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  /** True while the key is held. */
  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  clearPressed(): void {
    this.pressed.clear();
  }

  /** Movement intent: x = right, y = forward (−1…1), sprint flag. */
  move(): { x: number; y: number; sprint: boolean } {
    if (!this.enabled) return { x: 0, y: 0, sprint: false };
    const k = (c: string) => (this.keys.has(c) ? 1 : 0);
    let x = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    let y = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    if (this.touch) {
      x += this.stick.x;
      y += this.stick.y;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
    return { x, y, sprint };
  }

  /** Driving intent: throttle −1…1, steer −1 (left)…1 (right), handbrake, boost. */
  drive(): { throttle: number; steer: number; handbrake: boolean; boost: boolean } {
    if (!this.enabled) return { throttle: 0, steer: 0, handbrake: false, boost: false };
    const k = (c: string) => (this.keys.has(c) ? 1 : 0);
    let throttle = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    let steer = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    if (this.touch) {
      throttle += this.driveTouch.throttle;
      steer += this.driveTouch.steer;
    }
    throttle = Math.max(-1, Math.min(1, throttle));
    steer = Math.max(-1, Math.min(1, steer));
    const handbrake = this.keys.has('Space') || (this.touch && this.driveTouch.handbrake);
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || (this.touch && this.driveTouch.boost);
    return { throttle, steer, handbrake, boost };
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('mousemove', this.onMouseMove);
  }
}
