import { formatPrice, type Cart, type Order, type OrderDetails } from '../commerce/cart';
import { itemsText, num, onLang, t } from '../i18n/i18n';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

type Step = 'bag' | 'form' | 'done';

/** Bag overlay: line items with quantity controls, then a short checkout form. */
export class CartPanel {
  private readonly root = $<HTMLDivElement>('cart');
  private readonly form = $<HTMLFormElement>('cart-step-form');
  private openFlag = false;
  private step: Step = 'bag';
  private lastOrder: { order: Order; items: number } | null = null;
  onClose: (viaEscape: boolean) => void = () => {};
  onOrder: (order: Order) => void = () => {};
  onCheckout: () => void = () => {};

  constructor(private readonly cart: Cart) {
    $('cart-close').addEventListener('click', () => this.close(false));
    $('cart-continue').addEventListener('click', () => this.close(false));
    $('cart-checkout').addEventListener('click', () => this.show('form'));
    $('cart-back').addEventListener('click', () => this.show('bag'));
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.cart.count) return this.show('bag');
      const data = new FormData(this.form);
      const details: OrderDetails = {
        name: String(data.get('name') ?? '').trim(),
        phone: String(data.get('phone') ?? '').trim(),
        address: String(data.get('address') ?? '').trim(),
        payment: (data.get('payment') as OrderDetails['payment']) ?? 'cod',
      };
      const items = this.cart.count;
      const order = this.cart.placeOrder(details);
      $('cart-order-id').textContent = order.id;
      this.lastOrder = { order, items };
      this.renderSummary();
      this.show('done');
      this.onOrder(order);
    });
    window.addEventListener('keydown', (e) => {
      if (this.openFlag && e.code === 'Escape') this.close(true);
    });
    cart.onChange(() => this.render());
    onLang(() => {
      this.render();
      this.renderSummary();
      this.renderTitle();
    });
    this.render();
  }

  private renderSummary(): void {
    if (!this.lastOrder) return;
    const { order, items } = this.lastOrder;
    const pay = t(order.payment === 'cod' ? 'pay.cod' : order.payment === 'bkash' ? 'pay.bkashShort' : 'pay.nagadShort');
    $('cart-order-summary').textContent = t('cart.summary', {
      items: itemsText(items),
      total: num(formatPrice(order.subtotal)),
      pay,
      phone: num(order.phone),
    });
  }

  private renderTitle(): void {
    $('cart-title').textContent = t(this.step === 'form' ? 'cart.checkoutTitle' : this.step === 'done' ? 'cart.doneTitle' : 'cart.title');
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  open(): void {
    this.openFlag = true;
    this.root.classList.remove('hidden');
    this.show('bag');
  }

  close(viaEscape: boolean): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.root.classList.add('hidden');
    this.onClose(viaEscape);
  }

  private show(step: Step): void {
    $('cart-step-bag').classList.toggle('hidden', step !== 'bag');
    this.form.classList.toggle('hidden', step !== 'form');
    $('cart-step-done').classList.toggle('hidden', step !== 'done');
    this.step = step;
    this.renderTitle();
    if (step === 'form') {
      (this.form.elements.namedItem('name') as HTMLInputElement).focus();
      this.onCheckout();
    }
  }

  private render(): void {
    const lines = this.cart.items();
    const list = $('cart-lines');
    list.replaceChildren(
      ...lines.map((l) => {
        const li = document.createElement('li');
        li.className = 'cart-line';
        li.style.setProperty('--accent', l.store.accentColor);

        const info = document.createElement('div');
        const name = document.createElement('div');
        name.className = 'name';
        name.textContent = l.product.name;
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = `${l.store.brandName} · ${num(l.product.price)}${l.product.cta === 'Pre-order' ? ` · ${t('cart.preorder')}` : ''}`;
        info.append(name, meta);

        const qty = document.createElement('div');
        qty.className = 'qty';
        const btn = (label: string, aria: string, delta: number) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = label;
          b.setAttribute('aria-label', `${t(aria === 'Remove one' ? 'cart.removeOne' : 'cart.addOne')} ${l.product.name}`);
          b.addEventListener('click', () => this.cart.setQty(l.productId, l.qty + delta));
          return b;
        };
        const n = document.createElement('span');
        n.textContent = num(l.qty);
        qty.append(btn('−', 'Remove one', -1), n, btn('+', 'Add one', 1));

        const total = document.createElement('div');
        total.className = 'line-total';
        total.textContent = num(formatPrice(l.total));
        li.append(info, qty, total);
        return li;
      }),
    );
    const empty = lines.length === 0;
    $('cart-empty').classList.toggle('hidden', !empty);
    $<HTMLButtonElement>('cart-checkout').disabled = empty;
    const sub = num(formatPrice(this.cart.subtotal));
    $('cart-subtotal').textContent = sub;
    $('cart-form-total').textContent = sub;
    for (const el of document.querySelectorAll('.bag-count')) el.textContent = num(this.cart.count);
  }
}
