/**
 * STJ — enkel kundvagn
 *
 * Varukorgen sparas i localStorage (nyckel: stj-cart) så att den
 * överlever sidbyten. Endast slug/size/quantity skickas till servern
 * vid checkout — priserna hämtas alltid från products.json på
 * serversidan, så beloppen kan inte manipuleras i webbläsaren.
 */

import { API_BASE } from './config.js';

const STORAGE_KEY = 'stj-cart';

export function formatPrice(sek) {
  return new Intl.NumberFormat('sv-SE', {
    style: 'currency',
    currency: 'SEK',
    maximumFractionDigits: 0,
  }).format(sek);
}

export class Cart {
  constructor() {
    this.items = this.#load();

    // Drawer-element (finns på butik- och produktsidorna)
    this.drawer = document.getElementById('cart-drawer');
    this.overlay = document.getElementById('cart-overlay');
    this.itemsEl = document.getElementById('cart-items');
    this.totalEl = document.getElementById('cart-total');
    this.errorEl = document.getElementById('cart-error');
    this.checkoutBtn = document.getElementById('cart-checkout');

    document.querySelectorAll('[data-cart-open]').forEach((el) =>
      el.addEventListener('click', () => this.openDrawer())
    );
    document.querySelectorAll('[data-cart-close]').forEach((el) =>
      el.addEventListener('click', () => this.closeDrawer())
    );
    if (this.overlay) {
      this.overlay.addEventListener('click', () => this.closeDrawer());
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeDrawer();
    });
    if (this.checkoutBtn) {
      this.checkoutBtn.addEventListener('click', () => this.checkout());
    }

    this.render();
  }

  #load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch {
      /* privat läge etc. — varukorgen lever då bara i minnet */
    }
  }

  #key(slug, size) {
    return slug + '::' + (size || '');
  }

  /** item: { slug, name, price, image, size } */
  add(item, quantity = 1) {
    const key = this.#key(item.slug, item.size);
    const existing = this.items.find((i) => this.#key(i.slug, i.size) === key);
    if (existing) {
      existing.quantity = Math.min(10, existing.quantity + quantity);
    } else {
      this.items.push({ ...item, quantity: Math.min(10, quantity) });
    }
    this.#save();
    this.render();
  }

  setQuantity(index, quantity) {
    if (!this.items[index]) return;
    if (quantity < 1) {
      this.items.splice(index, 1);
    } else {
      this.items[index].quantity = Math.min(10, quantity);
    }
    this.#save();
    this.render();
  }

  remove(index) {
    this.items.splice(index, 1);
    this.#save();
    this.render();
  }

  clear() {
    this.items = [];
    this.#save();
    this.render();
  }

  total() {
    return this.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  }

  count() {
    return this.items.reduce((sum, i) => sum + i.quantity, 0);
  }

  openDrawer() {
    if (!this.drawer) return;
    this.drawer.classList.add('open');
    this.drawer.setAttribute('aria-hidden', 'false');
    this.overlay?.classList.add('open');
  }

  closeDrawer() {
    if (!this.drawer) return;
    this.drawer.classList.remove('open');
    this.drawer.setAttribute('aria-hidden', 'true');
    this.overlay?.classList.remove('open');
  }

  #showError(msg) {
    if (!this.errorEl) return;
    this.errorEl.textContent = msg;
    this.errorEl.classList.add('visible');
  }

  #clearError() {
    if (!this.errorEl) return;
    this.errorEl.textContent = '';
    this.errorEl.classList.remove('visible');
  }

  async checkout() {
    this.#clearError();
    if (this.items.length === 0) {
      this.#showError('Varukorgen är tom.');
      return;
    }

    this.checkoutBtn.disabled = true;
    this.checkoutBtn.textContent = 'Öppnar kassan …';

    try {
      const res = await fetch(API_BASE + '/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: this.items.map((i) => ({
            slug: i.slug,
            size: i.size,
            quantity: i.quantity,
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Kunde inte starta betalningen.');
      }

      // Vidare till Stripes hostade kassa
      window.location.href = data.url;
    } catch (err) {
      this.#showError(err.message || 'Något gick fel. Försök igen.');
      this.checkoutBtn.disabled = false;
      this.checkoutBtn.textContent = 'Till kassan';
    }
  }

  render() {
    // Räknare i headern
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = String(this.count());
    });

    if (!this.itemsEl) return;

    if (this.items.length === 0) {
      this.itemsEl.innerHTML = '<p class="cart-empty">Din varukorg är tom.</p>';
    } else {
      this.itemsEl.innerHTML = '';
      this.items.forEach((item, index) => {
        const row = document.createElement('div');
        row.className = 'cart-item';
        row.innerHTML = `
          <img src="${item.image}" alt="${item.name}" />
          <div>
            <p class="cart-item-name">${item.name}</p>
            ${item.size ? `<p class="cart-item-meta">Storlek ${item.size}</p>` : ''}
            <div class="cart-item-qty">
              <button class="qty-btn" type="button" data-dec aria-label="Minska antal">−</button>
              <span>${item.quantity}</span>
              <button class="qty-btn" type="button" data-inc aria-label="Öka antal">+</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;align-items:flex-end;">
            <span class="cart-item-price">${formatPrice(item.price * item.quantity)}</span>
            <button class="cart-item-remove" type="button" data-remove>Ta bort</button>
          </div>
        `;
        row.querySelector('[data-dec]').addEventListener('click', () =>
          this.setQuantity(index, item.quantity - 1)
        );
        row.querySelector('[data-inc]').addEventListener('click', () =>
          this.setQuantity(index, item.quantity + 1)
        );
        row.querySelector('[data-remove]').addEventListener('click', () =>
          this.remove(index)
        );
        this.itemsEl.appendChild(row);
      });
    }

    if (this.totalEl) {
      this.totalEl.textContent = formatPrice(this.total());
    }
    if (this.checkoutBtn) {
      this.checkoutBtn.disabled = this.items.length === 0;
    }
  }
}
