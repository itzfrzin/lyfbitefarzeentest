document.addEventListener('DOMContentLoaded', () => {
  const form          = document.getElementById('billing-form');
  const cardFields    = document.getElementById('card-fields');
  const paymentRadios = document.querySelectorAll('input[name="payment"]');

  // ── Payment card toggle ─────────────────────────────────────────────────
  function syncCardVisibility() {
    const selected = document.querySelector('input[name="payment"]:checked')?.value;
    if (cardFields) cardFields.style.display = selected === 'card' ? 'block' : 'none';
  }
  paymentRadios.forEach(r => r.addEventListener('change', () => {
    syncCardVisibility();
    renderCart();
  }));
  syncCardVisibility();

  // Form placeholder — handled at bottom

  // ── Cart logic ──────────────────────────────────────────────────────────
  function getCart() {
    try {
      const raw = JSON.parse(localStorage.getItem('lyfbite_cart') || '[]');
      return raw.filter(item => item && item.name && typeof item.price === 'number' && item.price > 0 && (item.price < 500 || item.type === 'subscription'));
    }
    catch { return []; }
  }

  function saveCart(cart) {
    localStorage.setItem('lyfbite_cart', JSON.stringify(cart));
  }

  // Discount rates, order multipliers, delivery fee
  const DISCOUNTS   = { 'one-time': 0,  'weekly': 0.15, 'monthly': 0.25 };
  const MULTIPLIERS = { 'one-time': 1,  'weekly': 7,    'monthly': 30   };
  const DELIVERY    = 1.00; // $1 per order period

  // Promo codes: type = 'percent' | 'free_delivery' | 'snack'
  const PROMO_CODES = {
    'FIRST30':   { label: '30% off – First Order',       type: 'percent',       value: 0.30, minOrder: 0  },
    'PLUS15':    { label: '15% off – Plus Member Perk',  type: 'percent',       value: 0.15, minOrder: 0  },
    'FREESHIP':  { label: 'Free Delivery',                type: 'free_delivery', value: 0,    minOrder: 0  },
    'SNACKFREE': { label: 'Free Snack Pack (>$55)',       type: 'snack',         value: 5.00, minOrder: 55 }
  };
  let appliedPromo = null;

  function getSubscriptionFrequency() {
    const el = document.getElementById('subscription-frequency');
    return el ? el.value : 'one-time';
  }

  // ── Qty button style (dark mode safe) ──────────────────────────────────
  const QTY_BTN_STYLE = [
    'width:28px', 'height:28px', 'border-radius:50%',
    'border:2px solid var(--ds-primary)', 'background:var(--ds-surface)',
    'color:var(--ds-text-primary)', 'cursor:pointer', 'font-size:1.1rem',
    'font-weight:700', 'line-height:1', 'display:flex', 'align-items:center',
    'justify-content:center', 'flex-shrink:0'
  ].join(';');

  function renderCart() {
    const cart       = getCart();
    const orderLines = document.querySelector('.order-lines');
    if (!orderLines) return;

    const freq       = getSubscriptionFrequency();
    const discount   = DISCOUNTS[freq]   || 0;
    const multiplier = MULTIPLIERS[freq] || 1;

    let html = '';
    let subtotal = 0;

    if (cart.length === 0) {
      html = `<p class="muted" style="margin:1rem 0;">Your cart is empty. <a href="personalization.html">Generate a meal plan</a> to get started.</p>`;
    } else {
      cart.forEach((item, idx) => {
        const qty   = item.quantity || 1;
        const price = Number(item.price) || 0;
        const line  = price * qty;
        subtotal   += line;

        html += `
          <div class="cart-item-row" style="margin-bottom:0.85rem;border-bottom:1px solid var(--ds-border);padding-bottom:0.85rem;">
            <div style="font-size:0.88rem;font-weight:500;color:var(--ds-text-primary);word-break:break-word;margin-bottom:0.4rem;">${item.name}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
              <div style="display:flex;align-items:center;gap:0.4rem;">
                <button class="qty-btn" data-action="dec" data-idx="${idx}" style="${QTY_BTN_STYLE}">−</button>
                <span style="min-width:20px;text-align:center;font-weight:700;font-size:0.95rem;color:var(--ds-text-primary);">${qty}</span>
                <button class="qty-btn" data-action="inc" data-idx="${idx}" style="${QTY_BTN_STYLE}">+</button>
              </div>
              <span style="font-weight:600;font-size:0.92rem;color:var(--ds-text-primary);white-space:nowrap;">$${line.toFixed(2)}</span>
            </div>
          </div>
        `;
      });

      // ── Add Free Snack Pack line if eligible ────────────────────────────
      const isSnackEligible = (appliedPromo?.type === 'snack' && subtotal >= appliedPromo.minOrder);
      if (isSnackEligible) {
        html += `
          <div class="cart-item-row" style="margin-bottom:0.85rem;border-bottom:1px solid var(--ds-border);padding-bottom:0.85rem;">
            <div style="font-size:0.88rem;font-weight:600;color:#16a34a;margin-bottom:0.4rem;">🎁 Free Snack Pack (Bonus)</div>
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:0.85rem;color:var(--ds-text-secondary);">Included with SNACKFREE</span>
              <span style="font-weight:700;font-size:0.92rem;color:#16a34a;">FREE</span>
            </div>
          </div>
        `;
      }
    }

    // ── Calculations ──────────────────────────────────────────────────────
    const baseSubtotal       = subtotal; // Single day sum
    const periodSubtotal     = baseSubtotal * multiplier; // x7 or x30
    const planDiscountAmount = periodSubtotal * discount; // 15% or 25% of period cost
    const discountedBase     = periodSubtotal - planDiscountAmount;

    const hasPlus            = cart.some(i => i.id === 'lyfbite_plus');
    const deliveryFee        = cart.length > 0 ? DELIVERY * multiplier : 0;
    const freeDelivery       = appliedPromo?.type === 'free_delivery' || hasPlus;
    const isSnackEligible    = (appliedPromo?.type === 'snack' && subtotal >= appliedPromo.minOrder);
    const snackCredit        = 0;

    const promoDiscount      = appliedPromo?.type === 'percent'
                                 ? discountedBase * appliedPromo.value : 0;
    
    // ── Points Redemption ────────────────────────────────────────────────
    let pointsDiscount = 0;
    const pointsToggle = document.getElementById('points-redeem-toggle');

    if (pointsToggle && pointsToggle.checked && !hasPlus) {
      const userPoints = parseInt(localStorage.getItem('lyfbite_points') || '1450');
      if (userPoints >= 100) pointsDiscount = 10;
    }

    const isCod               = document.querySelector('input[name="payment"]:checked')?.value === 'cod';
    const codCharge           = isCod ? 2.00 : 0;
    const effectiveDelivery  = freeDelivery ? 0 : deliveryFee;
    const finalTotal         = Math.max(0, discountedBase - promoDiscount - pointsDiscount + effectiveDelivery + codCharge);

    // ── Points Toggle HTML ───────────────────────────────────────────────
    let pointsHtml = '';
    const currentPoints = parseInt(localStorage.getItem('lyfbite_points') || '1450');
    if (currentPoints >= 100 && !hasPlus) {
      pointsHtml = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem;background:rgba(104,121,72,0.05);border-radius:var(--radius-md);margin:1rem 0;border:1px solid var(--ds-border);">
          <div style="font-size:0.82rem;">
            <div style="font-weight:600;color:var(--ds-text-primary);">Redeem 100 Points</div>
            <div style="color:var(--ds-text-secondary);">Balance: ${currentPoints}</div>
          </div>
          <label class="toggle-switch" style="transform: scale(0.8);">
            <input type="checkbox" id="points-redeem-toggle" ${pointsDiscount > 0 ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
      `;
    }
    html += pointsHtml;

    if (pointsDiscount > 0) {
      html += `
        <div class="summary-line" style="color:#16a34a;font-size:0.82rem;margin-bottom:0.5rem;">
          <span>Points Discount</span><strong>−$${pointsDiscount.toFixed(2)}</strong>
        </div>
      `;
    }

    // ── COD Charge line ───────────────────────────────────────────────────
    if (isCod) {
      html += `
        <div class="summary-line" style="color:var(--ds-text-secondary);font-size:0.82rem;margin-bottom:0.5rem;">
          <span>COD Handling Fee</span><strong>+$${codCharge.toFixed(2)}</strong>
        </div>
      `;
    }

    // ── Summary lines ─────────────────────────────────────────────────────
    const freqLabels = {
      'one-time': '',
      'weekly':   'Weekly (−15%, ×7 days)',
      'monthly':  'Monthly (−25%, ×30 days)'
    };

    // Delivery line
    // Delivery line (hidden for Plus subscriptions as requested)
    if (cart.length > 0 && !hasPlus) {
      const deliveryLabel = freq === 'one-time' ? 'Delivery' :
                            freq === 'weekly'   ? 'Delivery (×7 days)' : 'Delivery (×30 days)';
      if (freeDelivery) {
        const freeReason = hasPlus ? '(Plus Benefit)' : '🎉';
        html += `
          <div class="summary-line" style="margin-top:0.5rem;color:#16a34a;font-size:0.82rem;">
            <span>${deliveryLabel}</span><strong>FREE ${freeReason}</strong>
          </div>
        `;
      } else {
        html += `
          <div class="summary-line" style="margin-top:0.5rem;color:var(--ds-text-secondary);font-size:0.82rem;">
            <span>${deliveryLabel}</span><strong>$${effectiveDelivery.toFixed(2)}</strong>
          </div>
        `;
      }
    }

    // Frequency discount
    if (discount > 0 && subtotal > 0) {
      html += `
        <div class="summary-line" style="color:#16a34a;font-size:0.82rem;">
          <span>${freqLabels[freq]}</span><strong>−$${planDiscountAmount.toFixed(2)}</strong>
        </div>
      `;
    }

    // Promo discount / snack credit
    if (appliedPromo && promoDiscount > 0) {
      html += `
        <div class="summary-line" style="color:#16a34a;font-size:0.82rem;">
          <span>Promo: ${appliedPromo.label}</span><strong>−$${promoDiscount.toFixed(2)}</strong>
        </div>
      `;
    }
    if (appliedPromo?.type === 'snack') {
      if (subtotal >= appliedPromo.minOrder) {
        html += `
          <div class="summary-line" style="color:#16a34a;font-size:0.82rem;">
            <span>Promo: ${appliedPromo.label}</span><strong>FREE GIFT 🎁</strong>
          </div>
        `;
      } else {
        html += `
          <div class="summary-line" style="color:#b91c1c;font-size:0.8rem;">
            <span>⚠️ SNACKFREE needs $${appliedPromo.minOrder}+ subtotal</span><strong>—</strong>
          </div>
        `;
      }
    }

    // Total
    if (cart.length > 0) {
      const totalLabel = freq === 'one-time' ? 'Total Due Today' :
                         freq === 'weekly'   ? 'Total (7 days)' : 'Total (30 days)';
      html += `
        <div class="summary-line" style="margin-top:1rem;border-top:1px solid var(--ds-border);padding-top:1rem;font-size:1.05rem;color:var(--ds-text-primary);">
          <span><strong>${totalLabel}</strong></span>
          <strong>$${finalTotal.toFixed(2)}</strong>
        </div>
      `;
    }

    orderLines.innerHTML = html;
 
    // Qty btn listeners
    orderLines.querySelectorAll('.qty-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cart2 = getCart();
        const idx   = parseInt(btn.dataset.idx);
        if (btn.dataset.action === 'inc') {
          cart2[idx].quantity = (cart2[idx].quantity || 1) + 1;
        } else {
          cart2[idx].quantity = (cart2[idx].quantity || 1) - 1;
          if (cart2[idx].quantity <= 0) cart2.splice(idx, 1);
        }
        saveCart(cart2);
        renderCart();
      });
    });

    // Re-attach listener for points toggle
    document.getElementById('points-redeem-toggle')?.addEventListener('change', () => renderCart());
  }

  // ── Subscription panel + promo code injection ───────────────────────────
  const aside = document.querySelector('.billing-aside');
  if (aside) {
    const summaryCard = aside.querySelector('.order-summary');
    if (summaryCard) {
      const orderLines = summaryCard.querySelector('.order-lines');

      // Subscription selector
      const subSelector = document.createElement('div');
      subSelector.style.cssText = 'margin-bottom:1.25rem;';
      subSelector.innerHTML = `
        <label for="subscription-frequency" style="font-size:0.85rem;font-weight:600;display:block;margin-bottom:0.5rem;color:var(--ds-text-secondary);">Delivery Frequency</label>
        <select id="subscription-frequency" style="width:100%;padding:0.65rem 0.75rem;border-radius:var(--radius-md);border:1px solid var(--ds-border);background:var(--ds-bg);color:var(--ds-text-primary);font-size:0.9rem;">
          <option value="one-time">One-time order</option>
          <option value="weekly">Weekly — 15% off × 7 days</option>
          <option value="monthly">Monthly — 25% off × 30 days</option>
        </select>
        <p style="font-size:0.78rem;color:var(--ds-text-secondary);margin-top:0.4rem;">Weekly/Monthly meals are freshly prepared &amp; delivered repeatedly.</p>
      `;
      if (orderLines) summaryCard.insertBefore(subSelector, orderLines);
      document.getElementById('subscription-frequency')?.addEventListener('change', renderCart);

      // Promo code input (after order-lines)
      const promoBlock = document.createElement('div');
      promoBlock.style.cssText = 'margin-top:1rem;';
      promoBlock.innerHTML = `
        <label style="font-size:0.82rem;font-weight:600;color:var(--ds-text-secondary);display:block;margin-bottom:0.4rem;">Promo Code</label>
        <div style="display:flex;gap:0.5rem;">
          <input type="text" id="promo-input" placeholder="e.g. FIRST30"
            style="flex:1;padding:0.55rem 0.75rem;border-radius:var(--radius-md);border:1px solid var(--ds-border);background:var(--ds-bg);color:var(--ds-text-primary);font-size:0.88rem;text-transform:uppercase;">
          <button id="promo-apply-btn" style="padding:0.55rem 1rem;border-radius:var(--radius-md);border:none;background:var(--ds-primary);color:#fff;font-weight:600;font-size:0.88rem;cursor:pointer;">Apply</button>
        </div>
        <p id="promo-msg" style="font-size:0.78rem;margin-top:0.35rem;min-height:1rem;"></p>
      `;
      summaryCard.appendChild(promoBlock);
 
      // NEW: Check for LyfBite Plus to disable promo
      const cart = getCart();
      const hasPlus = cart.some(item => item.id === 'lyfbite_plus');
      if (hasPlus) {
        const pi = document.getElementById('promo-input');
        const pb = document.getElementById('promo-apply-btn');
        const pm = document.getElementById('promo-msg');
        if (pi) {
          pi.disabled = true;
          pi.placeholder = 'Enter promo code';
          if (pb) pb.disabled = true;
        }
        if (pm) {
          pm.style.color = '#b45309';
          pm.textContent = 'ℹ️ No promo code applicable for Plus subscription.';
        }
      }

      // Promo apply logic
      document.getElementById('promo-apply-btn')?.addEventListener('click', () => {
        const code = (document.getElementById('promo-input')?.value || '').toUpperCase().trim();
        const msg  = document.getElementById('promo-msg');
        if (PROMO_CODES[code]) {
          appliedPromo = PROMO_CODES[code];
          msg.style.color = '#16a34a';
          msg.textContent = `✅ "${code}" applied — ${appliedPromo.label}!`;
        } else {
          appliedPromo = null;
          msg.style.color = '#b91c1c';
          msg.textContent = '❌ Invalid promo code.';
        }
        renderCart();
      });
    }
  }

  // ── Final Order Submission ─────────────────────────────────────────────
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const cart = getCart();
      if (cart.length === 0) return alert("Your cart is empty.");

      // Calculate final total for storage
      const freq = getSubscriptionFrequency();
      const multiplier = MULTIPLIERS[freq] || 1;
      const discount = DISCOUNTS[freq] || 0;
      let subtotal = 0;
      cart.forEach(i => subtotal += i.price * (i.quantity || 1));
      
      const periodSubtotal = subtotal * multiplier;
      const planDiscount = periodSubtotal * discount;
      const freeShip = appliedPromo?.type === 'free_delivery' || cart.some(i => i.id === 'lyfbite_plus');
      const delivery = freeShip ? 0 : (DELIVERY * multiplier);
      
      let promoDisc = (appliedPromo?.type === 'percent') ? (periodSubtotal - planDiscount) * appliedPromo.value : 0;
      
      let pointsDisc = 0;
      const pt = document.getElementById('points-redeem-toggle');
      if (pt && pt.checked) {
        pointsDisc = 10;
        let p = parseInt(localStorage.getItem('lyfbite_points') || '1450');
        localStorage.setItem('lyfbite_points', Math.max(0, p - 100));
      }

      const isCod = document.querySelector('input[name="payment"]:checked')?.value === 'cod';
      const codCharge = isCod ? 2.00 : 0;
      const totalValue = Math.max(0, periodSubtotal - planDiscount - promoDisc - pointsDisc + delivery + codCharge);

      // Create Order
      const order = {
        id: Math.floor(Math.random() * 9000000) + 1000000,
        timestamp: Date.now(),
        items: cart,
        total: totalValue,
        deliveryFee: delivery,
        codCharge: codCharge,
        discount: planDiscount + promoDisc + pointsDisc,
        frequency: freq
      };

      const orders = JSON.parse(localStorage.getItem('lyfbite_orders') || '[]');
      orders.push(order);
      localStorage.setItem('lyfbite_orders', JSON.stringify(orders));

      // Add points
      let curPoints = parseInt(localStorage.getItem('lyfbite_points') || '1450');
      localStorage.setItem('lyfbite_points', curPoints + Math.round(totalValue));

      // Success flow
      const modal = document.createElement('div');
      modal.style.cssText = `position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;z-index:99999;backdrop-filter:blur(10px);`;
      modal.innerHTML = `
        <div style="background:var(--ds-surface);padding:3rem;border-radius:var(--radius-lg);text-align:center;max-width:400px;border:1px solid var(--ds-border);">
          <div style="font-size:4rem;margin-bottom:1rem;">🥗 SUCCESS</div>
          <h2 style="color:var(--ds-primary);margin-bottom:1rem;">Order Placed!</h2>
          <p style="color:var(--ds-text-secondary);margin-bottom:2rem;">Your personalized meals are on the way.</p>
          <button id="ok-btn" class="btn-primary" style="width:100%;">View My Orders</button>
        </div>
      `;
      document.body.appendChild(modal);
      document.getElementById('ok-btn').onclick = () => {
        localStorage.removeItem('lyfbite_cart');
        window.location.href = 'orders.html';
      };
    });
  }

  // Initial render
  renderCart();
});
