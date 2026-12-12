/* MotorLab universal info sheet: large, readable detail view for parts and experiments. */
(function (ML) {
  class InfoSheet {
    constructor() {
      this.dom = {
        sheet: document.getElementById('infoSheet'),
        kicker: document.getElementById('infoKicker'),
        title: document.getElementById('infoTitle'),
        lead: document.getElementById('infoLead'),
        body: document.getElementById('infoBody'),
        actions: document.getElementById('infoActions'),
        close: document.getElementById('infoClose')
      };
      this.previousFocus = null;
      this.bind();
    }

    bind() {
      if (this.dom.close) this.dom.close.addEventListener('click', () => this.close());
      if (this.dom.sheet) {
        this.dom.sheet.querySelectorAll('[data-info-close]').forEach((item) => {
          item.addEventListener('click', () => this.close());
        });
      }
      document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !this.isOpen()) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this.close();
      }, true);
    }

    isOpen() {
      return !!(this.dom.sheet && this.dom.sheet.classList.contains('is-open'));
    }

    open(options) {
      if (!this.dom.sheet) return;
      const opts = options || {};
      this.previousFocus = document.activeElement;
      if (this.dom.kicker) this.dom.kicker.textContent = opts.kicker || 'MOTORLAB / DETAIL';
      if (this.dom.title) this.dom.title.textContent = opts.title || '详情';
      if (this.dom.lead) {
        this.dom.lead.textContent = opts.lead || '';
        this.dom.lead.hidden = !opts.lead;
      }
      if (this.dom.body) {
        this.dom.body.innerHTML = opts.body || '';
        this.dom.body.scrollTop = 0;
      }
      if (this.dom.actions) {
        this.dom.actions.innerHTML = '';
        (opts.actions || []).forEach((action) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'info-action' + (action.primary ? ' info-action-primary' : '');
          button.textContent = action.label || '关闭';
          button.addEventListener('click', () => {
            if (typeof action.onClick === 'function') action.onClick();
            else this.close();
          });
          this.dom.actions.appendChild(button);
        });
      }
      this.dom.sheet.classList.add('is-open');
      this.dom.sheet.setAttribute('aria-hidden', 'false');
      if (this.dom.close) this.dom.close.focus();
    }

    close() {
      if (!this.dom.sheet) return;
      this.dom.sheet.classList.remove('is-open');
      this.dom.sheet.setAttribute('aria-hidden', 'true');
      if (this.previousFocus && typeof this.previousFocus.focus === 'function') {
        try { this.previousFocus.focus(); } catch (error) { /* ignore */ }
      }
      this.previousFocus = null;
    }
  }

  ML.Info = new InfoSheet();
})(window.MotorLab);
