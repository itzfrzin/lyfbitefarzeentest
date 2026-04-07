document.addEventListener('DOMContentLoaded', () => {
  const ordersContainer = document.getElementById('orders-container');

  function getOrders() {
    try {
      return JSON.parse(localStorage.getItem('lyfbite_orders') || '[]');
    } catch {
      return [];
    }
  }

  function renderOrders() {
    const orders = getOrders();
    // Sort by date descending
    orders.sort((a,b) => b.timestamp - a.timestamp);

    if (orders.length === 0) {
      ordersContainer.innerHTML = `
        <div class="empty-orders">
          <h3>No orders yet.</h3>
          <p style="color: var(--ds-text-secondary); margin-bottom: 1.5rem;">Create your first meal plan to see it here!</p>
          <a href="personalization.html" class="btn-primary">Get Started</a>
        </div>
      `;
      return;
    }

    ordersContainer.innerHTML = orders.map(order => {
      const dateStr = new Date(order.timestamp).toLocaleString();
      
      const itemsHtml = order.items.map(item => {
        // Clean up "Weight" prefix for existing old orders if present
        let displayName = item.name;
        if (displayName.startsWith('Weight ')) {
          displayName = 'Lean ' + displayName.slice(7);
        }
        
        return `
          <div class="order-item">
            <span>${displayName} × ${item.quantity}</span>
            <span>$${(item.price * item.quantity).toFixed(2)}</span>
          </div>
        `;
      }).join('');

      const phoneSuffix = (order.timestamp % 900000) + 100000;
      const prefixes = ['50', '52', '55', '56', '58'];
      const prefix = prefixes[order.timestamp % prefixes.length];
      const phone = `+971 ${prefix} ${Math.floor(phoneSuffix/1000)} ${phoneSuffix%1000}`;
      const profilePic = `https://ui-avatars.com/api/?name=Driver&background=B5C99A&color=fff&rounded=true`;

      return `
        <div class="order-card">
          <div class="order-header">
            <div>
              <div class="order-id">Order #${order.id}</div>
              <div class="order-date">${dateStr}</div>
            </div>
            <div class="order-status">Confirmed</div>
          </div>
          <div class="order-items">
            ${itemsHtml}
            ${order.deliveryFee > 0 ? `
              <div class="order-item" style="border-top: 1px dashed var(--ds-border); margin-top: 0.5rem; padding-top: 0.5rem;">
                <span>Delivery Fee</span>
                <span>$${order.deliveryFee.toFixed(2)}</span>
              </div>
            ` : ''}
            ${order.discount > 0 ? `
              <div class="order-item" style="color: var(--ds-primary);">
                <span>Discount</span>
                <span>-$${order.discount.toFixed(2)}</span>
              </div>
            ` : ''}
          </div>
          <div class="order-footer">
            <div class="order-total">Total: $${order.total.toFixed(2)}</div>
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <img src="${profilePic}" alt="Driver" style="width: 32px; height: 32px; border-radius: 50%;">
              <button class="contact-driver-btn" data-phone="${phone}" style="background: var(--ds-primary); color: #fff; border: none; padding: 0.5rem 1rem; border-radius: var(--radius-sm); font-size: 0.85rem; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 0.4rem;">
                📞 Contact Driver
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Add popup listeners
    document.querySelectorAll('.contact-driver-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const phone = btn.getAttribute('data-phone');
        showDriverModal(phone);
      });
    });
  }

  function showDriverModal(phone) {
    let overlay = document.getElementById('driver-modal-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'driver-modal-overlay';
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="driver-modal">
          <h3>🚖 Contacting Driver</h3>
          <p>Your driver is currently on their way with your fresh LyfBite meals.</p>
          <span class="phone-number" id="modal-phone"></span>
          <p style="font-size: 0.85rem; margin-bottom: 1.5rem;">Estimated Arrival: 15-20 mins</p>
          <button class="btn-primary" id="close-modal" style="width: 100%;">Got it</button>
        </div>
      `;
      document.body.appendChild(overlay);
      
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.remove('active');
      });
      document.getElementById('close-modal').addEventListener('click', () => {
        overlay.classList.remove('active');
      });
    }

    document.getElementById('modal-phone').textContent = phone;
    // Small delay to allow visibility transition if style was just added
    setTimeout(() => overlay.classList.add('active'), 10);
  }

  renderOrders();
});
