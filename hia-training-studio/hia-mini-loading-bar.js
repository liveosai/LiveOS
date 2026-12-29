/* LiveOS HIA · tiny loading bars for visible status messages.
   This helper only observes status text. It does not touch workers, network calls,
   checkpoint data, or training state. */
(() => {
  'use strict';
  if (window.__HIA_MINI_LOADING_BAR__) return;
  window.__HIA_MINI_LOADING_BAR__ = true;

  const loadingText = /\\b(?:wird|werden)\\s+(?:gerade\\s+)?(?:geladen|eingelesen|importiert|verarbeitet|initialisiert|vorbereitet|entpackt|übertragen|abgerufen)\\b|\\b(?:lade|lädt|laden|loading|initialisiere|initialisiert|entpacke|entpacken|importiere|verarbeite|verarbeitet|lese|suche|prüfe)\\b/i;
  const barClass = 'hia-mini-loading-bar';
  let scheduled = false;

  function addStyles() {
    if (document.getElementById('hia-mini-loading-style')) return;
    const style = document.createElement('style');
    style.id = 'hia-mini-loading-style';
    style.textContent = [
      '.hia-mini-loading-bar{display:block;width:min(176px,100%);height:3px;margin:5px 0 2px;border-radius:99px;background:rgba(95,125,160,.18);overflow:hidden;pointer-events:none}',
      '.hia-mini-loading-bar>span{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#477fc0,#75b5ff);animation:hia-mini-loading-fill 1.35s ease-in-out infinite}',
      '@keyframes hia-mini-loading-fill{0%{width:0;opacity:.65}78%{width:100%;opacity:1}100%{width:100%;opacity:.8}}',
      '@media(prefers-reduced-motion:reduce){.hia-mini-loading-bar>span{animation:none;width:65%}}'
    ].join('');
    (document.head || document.documentElement).appendChild(style);
  }

  function isStatusElement(el) {
    if (!el || el.nodeType !== 1 || el.classList.contains(barClass)) return false;
    if (el.children.length !== 0) return false;
    const text = (el.textContent || '').trim();
    return text.length > 0 && text.length <= 240 && loadingText.test(text);
  }

  function syncBar(el, shouldShow) {
    const next = el.nextElementSibling;
    if (shouldShow) {
      if (next && next.classList.contains(barClass)) return;
      const bar = document.createElement('span');
      bar.className = barClass;
      bar.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      bar.appendChild(fill);
      el.insertAdjacentElement('afterend', bar);
    } else if (next && next.classList.contains(barClass)) {
      next.remove();
    }
  }

  function scan() {
    scheduled = false;
    if (!document.body) return;
    addStyles();
    const nodes = document.querySelectorAll('[id$="Status"],[role="status"],p,small,output,span,div');
    for (const el of nodes) {
      if (el.classList.contains(barClass)) continue;
      if (el.children.length !== 0) continue;
      const text = (el.textContent || '').trim();
      if (!text || text.length > 240) continue;
      syncBar(el, loadingText.test(text));
    }
  }

  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(scan);
    else setTimeout(scan, 30);
  }

  function start() {
    scan();
    if (!document.body || typeof MutationObserver !== 'function') return;
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, {subtree:true, childList:true, characterData:true});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {once:true});
  } else {
    start();
  }
})();