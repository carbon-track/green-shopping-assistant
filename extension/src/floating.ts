const margin = 10;
const clamp = (value: number, max: number) => Math.max(margin, Math.min(value, max));

export function floatingCard(host: HTMLElement, root: ShadowRoot, dock: HTMLElement, badge: HTMLButtonElement,
  grip: HTMLButtonElement, card: HTMLElement, close: HTMLButtonElement, side: HTMLButtonElement,
  sideError: HTMLElement, onOpen: () => void) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  let asin = '';
  // Leave the upper right free for other shopping widgets until the user places the leaf.
  let draggedTop: number | undefined;
  const preferredTop = () => draggedTop ?? Math.min(innerHeight * .32, 252);
  const open = () => card.matches(':popover-open');

  function position() {
    const height = badge.offsetHeight;
    let y = clamp(preferredTop(), innerHeight - height - margin);
    dock.style.top = y + 'px';
    if (overPurchase(dock)) {
      y = margin;
      dock.style.top = y + 'px';
    }
    if (!open()) return;
    const below = innerHeight - y - height - 18;
    const above = y - 18;
    const up = below < Math.min(card.scrollHeight, 350) && above > below;
    const space = up ? above : below;
    card.style.transformOrigin = up ? 'right bottom' : 'right top';
    card.style.maxHeight = Math.max(0, space < 180 ? innerHeight - 20 : Math.min(520, space)) + 'px';
    card.style.top = space < 180 ? '10px' : up ? 'auto' : (y + height + 8) + 'px';
    card.style.bottom = up && space >= 180 ? (innerHeight - y + 8) + 'px' : 'auto';
  }

  function overPurchase(node: HTMLElement) {
    const r = node.getBoundingClientRect();
    return [...document.querySelectorAll('#add-to-cart-button,#buy-now-button,#submit\\.add-to-cart,#buyNow')].some(b => {
      const box = b.getBoundingClientRect();
      return box.width && box.height && box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top;
    });
  }

  let attempt = 0;
  let timer: number | undefined;
  function cancelRequest() {
    attempt++;
    clearTimeout(timer);
    side.removeAttribute('aria-busy');
    side.disabled = false;
  }

  function hide(focus = false) {
    cancelRequest();
    sideError.textContent = '';
    if (!open()) return;
    card.hidePopover();
    badge.setAttribute('aria-expanded', 'false');
    if (focus && !host.hidden) badge.focus({preventScroll:true});
  }

  // Keep the preview available until the side document actually connects.
  side.onclick = () => {
    if (!open() || side.disabled) return;
    const id = ++attempt;
    side.setAttribute('aria-busy','true');
    side.disabled = true;
    sideError.textContent = '';
    function failed(message: string) {
      if (id !== attempt) return;
      cancelRequest();
      sideError.textContent = message;
      sideError.scrollIntoView({block:'nearest'});
    }
    const unavailable = 'Could not open the side panel. Try again or use the EcoPick toolbar icon.';
    timer = window.setTimeout(() => failed('Side panel not connected. Reload this tab or try again.'), 1800);
    try {
      void chrome.runtime.sendMessage('ecopick.openSide').then(ok => {
        if (!ok) failed(unavailable);
      }).catch(() => failed(unavailable));
    } catch {
      failed('EcoPick could not connect. Reload the Amazon tab and try again.');
    }
  };

  // Keep a quick press on the leaf targeted there while the grip slides into view.
  badge.onpointerdown = event => {
    if (event.isPrimary && event.button === 0) badge.setPointerCapture(event.pointerId);
  };
  badge.onclick = event => {
    if (open()) return hide(true);
    card.showPopover();
    card.scrollTop = 0;
    badge.setAttribute('aria-expanded','true');
    position();
    if (event.detail === 0) close.focus({preventScroll:true});
    onOpen();
  };

  let offset = 0;
  let startY = 0;
  let dragged = false;
  function move(y: number) {
    hide();
    draggedTop = clamp(y, innerHeight - badge.offsetHeight - margin);
    position();
  }
  grip.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    startY = event.clientY;
    offset = startY - dock.getBoundingClientRect().top;
    grip.setPointerCapture(event.pointerId);
  };
  grip.onpointermove = event => {
    if (!grip.hasPointerCapture(event.pointerId)) return;
    if (!dragged && Math.abs(event.clientY - startY) < 4) return;
    dragged = true;
    move(event.clientY - offset);
  };
  grip.onkeydown = event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    move(dock.getBoundingClientRect().top + (event.key === 'ArrowUp' ? -20 : 20));
  };
  // Hover expands the dock under the pointer. A click on its new edge still works.
  grip.onclick = event => {
    if (!event.detail || !dragged) badge.click();
  };
  close.onclick = () => hide(true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && open()) {
      const focused = !!root.activeElement;
      if (focused) { e.preventDefault(); e.stopPropagation(); }
      hide(focused);
    }
  }, {capture:true, signal});
  // Other widgets may consume bubbling events. Observe outside presses without
  // cancelling them, including focus moving into a separate shopping iframe.
  window.addEventListener('pointerdown', e => {
    if (open() && !e.composedPath().includes(host)) hide();
  }, {capture:true, signal});
  window.addEventListener('blur', () => {
    if (open() && document.activeElement instanceof HTMLIFrameElement) hide();
  }, {signal});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hide();
  }, {signal});
  function avoidPurchase() {
    if (!host.hidden) position();
  }
  window.addEventListener('resize', avoidPurchase, {signal});
  let frame = 0;
  window.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      avoidPurchase();
    });
  }, {passive:true, signal});
  function attach() {
    if (!host.isConnected) document.body.append(host);
    if (!host.hidden && !dock.matches(':popover-open')) {
      badge.setAttribute('aria-expanded','false');
      dock.showPopover();
      position();
    }
  }
  return {
    open, hide, attach,
    refresh(id: string) {
      if (asin !== id) hide();
      asin = id;
      avoidPurchase();
    },
    setSideOpen(active: boolean) {
      host.hidden = active;
      if (active) {
        hide();
        if (dock.matches(':popover-open')) dock.hidePopover();
      } else attach();
    },
    dispose() {
      hide();
      lifecycle.abort();
      cancelAnimationFrame(frame);
      host.remove();
    },
  };
}
