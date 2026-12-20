import { DEFAULT_AVATAR, HAIR_COLORS, SHIRT_COLORS, SKIN_TONES, BUILD_OPTIONS, type AvatarLook, type BodyBuild } from '../life/config';
import { LifeError, type LifeBackend, type LifeState } from '../net/lifeTypes';

const STYLE_ID = 'city-life-login-styles';
function injectLoginStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    #cl-login {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(8px);
      display: grid; place-items: center; z-index: 120;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    #cl-login.hidden { display: none !important; }
    .cll-card {
      width: min(410px, calc(100vw - 32px)); background: #0f172a; color: #f8fafc;
      border: 1px solid rgba(255,255,255,0.12); border-radius: 20px; padding: 24px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.5); display: flex; flex-direction: column; gap: 12px;
    }
    .cll-title { margin: 0; font-size: 22px; font-weight: 800; }
    .cll-sub { margin: 0; font-size: 13px; color: #94a3b8; line-height: 1.4; }
    .cll-input {
      width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.18);
      background: #1e293b; color: #f8fafc; font-size: 13.5px; box-sizing: border-box;
    }
    .cll-btn {
      width: 100%; padding: 11px 14px; border: none; border-radius: 12px;
      background: #14b8a6; color: #042f2e; font-size: 13.5px; font-weight: 800; cursor: pointer;
    }
    .cll-btn.alt { background: #1e293b; color: #f8fafc; border: 1px solid rgba(255,255,255,0.14); }
    .cll-btn.ghost { background: transparent; color: #94a3b8; font-weight: 600; }
    .cll-swatches { display: flex; gap: 7px; flex-wrap: wrap; }
    .cll-sw { width: 26px; height: 26px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; }
    .cll-sw.on { border-color: #38bdf8; box-shadow: 0 0 0 2px #0f172a inset; }
    .cll-row { display: flex; gap: 6px; }
    .cll-err { font-size: 12px; color: #fca5a5; }
    .cll-ok { font-size: 12px; color: #5eead4; }
  `;
  document.head.appendChild(st);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export class LoginModal {
  private readonly root: HTMLDivElement;
  private look: AvatarLook = { ...DEFAULT_AVATAR };
  private state: LifeState | null = null;
  private note: { text: string; err: boolean } | null = null;

  onDone: () => void = () => {};

  constructor(private readonly backend: LifeBackend) {
    injectLoginStyles();
    this.root = document.createElement('div');
    this.root.id = 'cl-login';
    this.root.className = 'hidden';
    document.body.appendChild(this.root);
    this.root.addEventListener('click', (e) => void this.handleClick(e));
  }

  async open(): Promise<void> {
    this.note = null;
    this.state = await this.backend.state();
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.root.classList.add('hidden');
  }

  private async handleClick(e: MouseEvent): Promise<void> {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.dataset.act!;
    const arg = el.dataset.arg ?? '';

    try {
      if (act === 'close') { this.close(); return; }
      if (act === 'google') {
        await this.backend.signInWithGoogle();
        this.state = await this.backend.state();
        this.render();
      } else if (act === 'email') {
        const email = (this.root.querySelector('#cll-email') as HTMLInputElement | null)?.value.trim() ?? '';
        if (!email) throw new LifeError('bad_input', 'Enter your email address.');
        await this.backend.signInWithEmail(email);
        this.note = { text: 'Magic link sent! Check your email to finish signing in.', err: false };
        this.state = await this.backend.state();
        this.render();
      } else if (act === 'guest') {
        await this.backend.signInAsGuest();
        this.state = await this.backend.state();
        this.render();
      } else if (act === 'sw') {
        const [field, val] = arg.split(':');
        if (field === 'skin' || field === 'hair' || field === 'shirt') this.look[field] = val;
        else if (field === 'build') this.look.build = val as BodyBuild;
        this.render();
      } else if (act === 'create') {
        const name = (this.root.querySelector('#cll-name') as HTMLInputElement | null)?.value ?? '';
        const isGuest = !this.state?.email;
        await this.backend.createProfile(name, this.look, isGuest);
        this.close();
        this.onDone();
      }
    } catch (err) {
      this.note = { text: err instanceof LifeError ? err.message : 'Something went wrong.', err: true };
      this.render();
    }
  }

  private render(): void {
    const s = this.state;
    const needProfile = s?.signedIn && !s.profile;

    let inner = '';
    if (!needProfile) {
      inner = `
        <h2 class="cll-title">City Life</h2>
        <p class="cll-sub">Sign in to save your cash, bank balance, character, and progress. Start with <b>200 UC cash + 300 UC bank</b>.</p>
        <button class="cll-btn" data-act="google">Continue with Google</button>
        <input id="cll-email" class="cll-input" type="email" placeholder="Or enter email for magic link..." />
        <button class="cll-btn alt" data-act="email">Send Email Link</button>
        <button class="cll-btn alt" data-act="guest">Continue as Guest</button>
        <button class="cll-btn ghost" data-act="close">Close</button>`;
    } else {
      inner = `
        <h2 class="cll-title">Create Your Character</h2>
        <p class="cll-sub">Pick a unique display name (3–16 letters) and customize your look.</p>
        <input id="cll-name" class="cll-input" type="text" maxlength="16" placeholder="Display name (e.g. Rashed)" />
        <div style="font-size:11px;font-weight:700;color:#94a3b8">SKIN TONE</div>
        <div class="cll-swatches">${SKIN_TONES.map((c) => `<button class="cll-sw ${this.look.skin === c ? 'on' : ''}" style="background:${c}" data-act="sw" data-arg="skin:${c}"></button>`).join('')}</div>
        <div style="font-size:11px;font-weight:700;color:#94a3b8">HAIR COLOUR</div>
        <div class="cll-swatches">${HAIR_COLORS.map((c) => `<button class="cll-sw ${this.look.hair === c ? 'on' : ''}" style="background:${c}" data-act="sw" data-arg="hair:${c}"></button>`).join('')}</div>
        <div style="font-size:11px;font-weight:700;color:#94a3b8">SHIRT COLOUR</div>
        <div class="cll-swatches">${SHIRT_COLORS.map((c) => `<button class="cll-sw ${this.look.shirt === c ? 'on' : ''}" style="background:${c}" data-act="sw" data-arg="shirt:${c}"></button>`).join('')}</div>
        <div style="font-size:11px;font-weight:700;color:#94a3b8">BUILD</div>
        <div class="cll-row">${BUILD_OPTIONS.map((b) => `<button class="cll-btn ${this.look.build === b ? '' : 'alt'}" data-act="sw" data-arg="build:${b}">${b}</button>`).join('')}</div>
        <button class="cll-btn" data-act="create">Start City Life (500 UC)</button>`;
    }

    if (this.note) inner += `<div class="${this.note.err ? 'cll-err' : 'cll-ok'}">${esc(this.note.text)}</div>`;
    this.root.innerHTML = `<div class="cll-card">${inner}</div>`;
  }
}
