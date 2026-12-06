// ===================================================
// REAL ESTATE CRM - MAIN JAVASCRIPT
// ===================================================

// Sidebar Toggle
function toggleSidebar() {
  const body = document.body;
  if (window.innerWidth <= 768) {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.toggle('show');
    if (overlay) overlay.style.display = overlay.style.display === 'block' ? 'none' : 'block';
  } else {
    body.classList.toggle('sidebar-collapsed');
    localStorage.setItem('sidebarCollapsed', body.classList.contains('sidebar-collapsed'));
  }
}

// Restore sidebar state
document.addEventListener('DOMContentLoaded', function () {
  if (localStorage.getItem('sidebarCollapsed') === 'true' && window.innerWidth > 768) {
    document.body.classList.add('sidebar-collapsed');
  }

  // Create overlay for mobile
  if (!document.getElementById('sidebarOverlay')) {
    const overlay = document.createElement('div');
    overlay.id = 'sidebarOverlay';
    overlay.onclick = () => {
      document.getElementById('sidebar')?.classList.remove('show');
      overlay.style.display = 'none';
    };
    document.body.appendChild(overlay);
  }

  // Auto-dismiss alerts after 5s
  setTimeout(() => {
    document.querySelectorAll('.alert.alert-success, .alert.alert-info').forEach(el => {
      const alert = bootstrap.Alert.getOrCreateInstance(el);
      if (alert) alert.close();
    });
  }, 5000);

  // Confirm delete buttons
  document.querySelectorAll('[data-confirm]').forEach(el => {
    el.addEventListener('click', function (e) {
      if (!confirm(this.dataset.confirm || 'Are you sure you want to delete this record?')) {
        e.preventDefault();
      }
    });
  });

  // Status update via AJAX
  document.querySelectorAll('[data-status-update]').forEach(btn => {
    btn.addEventListener('click', function () {
      const url = this.dataset.statusUpdate;
      const status = this.dataset.status;
      const row = this.closest('[data-id]');

      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      })
        .then(r => r.json())
        .then(data => {
          if (data.success) {
            showToast('Status updated successfully', 'success');
            setTimeout(() => location.reload(), 800);
          }
        })
        .catch(() => showToast('Failed to update status', 'error'));
    });
  });

  // Image delete buttons
  document.querySelectorAll('[data-img-delete]').forEach(btn => {
    btn.addEventListener('click', function () {
      if (!confirm('Delete this image?')) return;
      const url = this.dataset.imgDelete;
      fetch(url, { method: 'POST' })
        .then(r => r.json())
        .then(d => {
          if (d.success) {
            this.closest('.img-gallery-item')?.remove();
            showToast('Image deleted', 'success');
          }
        });
    });
  });
});

// Toast notification
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer') || createToastContainer();
  const id = 'toast-' + Date.now();
  const bg = type === 'success' ? 'bg-success' : type === 'error' ? 'bg-danger' : 'bg-info';
  const icon = type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle';

  const toastEl = document.createElement('div');
  toastEl.id = id;
  toastEl.className = `toast align-items-center text-white ${bg} border-0`;
  toastEl.setAttribute('role', 'alert');
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">
        <i class="fas fa-${icon} me-2"></i>${message}
      </div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>`;

  container.appendChild(toastEl);
  const toast = new bootstrap.Toast(toastEl, { delay: 3000 });
  toast.show();
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
}

function createToastContainer() {
  const div = document.createElement('div');
  div.id = 'toastContainer';
  div.className = 'toast-container position-fixed bottom-0 end-0 p-3';
  div.style.zIndex = '9999';
  document.body.appendChild(div);
  return div;
}

// Form validation helpers
function validateRequired(formId) {
  const form = document.getElementById(formId);
  if (!form) return true;
  let valid = true;
  form.querySelectorAll('[required]').forEach(input => {
    if (!input.value.trim()) {
      input.classList.add('is-invalid');
      valid = false;
    } else {
      input.classList.remove('is-invalid');
    }
  });
  return valid;
}

// Format currency
function formatCurrency(amount) {
  return 'PKR ' + Number(amount).toLocaleString('en-PK');
}

// Calculate deal remaining
function calcDealRemaining() {
  const negotiated = parseFloat(document.getElementById('negotiated_price')?.value) || 0;
  const booking = parseFloat(document.getElementById('booking_amount')?.value) || 0;
  const remaining = negotiated - booking;
  const display = document.getElementById('remaining_display');
  if (display) display.textContent = 'PKR ' + Math.max(0, remaining).toLocaleString();
}

// Auto-fill sale price on property select
document.addEventListener('change', function (e) {
  if (e.target.id === 'property_id' && e.target.dataset.prices) {
    try {
      const prices = JSON.parse(e.target.dataset.prices);
      const propId = e.target.value;
      const price = prices[propId];
      if (price) {
        const sp = document.getElementById('sale_price');
        const np = document.getElementById('negotiated_price');
        if (sp) sp.value = price;
        if (np) np.value = price;
        calcDealRemaining();
      }
    } catch {}
  }
});

// Live search filter for tables
function filterTable(inputId, tableId) {
  const val = document.getElementById(inputId)?.value?.toLowerCase();
  const rows = document.querySelectorAll(`#${tableId} tbody tr`);
  rows.forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(val) ? '' : 'none';
  });
}
