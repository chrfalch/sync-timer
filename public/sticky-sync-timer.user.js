// ==UserScript==
// @name         Sticky sync timer for Notion
// @namespace    https://sync-timer-app.expo.app/
// @version      0.3.0
// @description  Show the sync timer in a fixed corner of the window on Notion pages titled "Sync Meeting" or embedding the timer, so it stays visible while the page scrolls.
// @match        https://www.notion.so/*
// @match        https://app.notion.com/*
// @match        https://*.notion.site/*
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// @noframes
// @downloadURL  https://sync-timer-app.expo.app/sticky-sync-timer.user.js
// @updateURL    https://sync-timer-app.expo.app/sticky-sync-timer.user.js
// ==/UserScript==

(() => {
  const TIMER_HOST = 'sync-timer-app.expo.app';
  const TIMER_URL = `https://${TIMER_HOST}/`;
  const FLOAT_ID = 'sticky-sync-timer';
  const CONTAINER_ATTR = 'data-sticky-sync-timer-container';
  const HIDDEN_ATTR = 'data-sticky-sync-timer-hidden';
  const STORAGE_KEY = 'sticky-sync-timer';
  const CORNERS = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];
  const OFFSET = 16;
  const BAR_HEIGHT = 24;
  const DEFAULT_SIZE = { width: 300, height: 270 };
  const MIN_SIZE = { width: 200, height: 150 };
  const RADIUS = '12px';
  const CONTROL_COLOR = 'rgba(32, 32, 32, 0.72)';
  const SHADOW = '0 8px 24px rgba(0, 0, 0, 0.25)';
  const DRAG_END_EVENTS = ['pointerup', 'pointercancel', 'lostpointercapture'];
  // Notion re-renders blocks by removing and re-adding them. Removing the
  // floating timer at once would restart its countdown.
  const REMOVAL_GRACE_MS = 2000;
  const SYNC_MEETING_TITLE = /sync meeting/i;

  let state = loadState();
  let ui = null;
  let removalTimeout = null;
  // Notion opens other pages without a reload, so a timer shown from the menu
  // stays only on the page where it was asked for.
  let menuShownPath = null;

  // localStorage throws in some privacy settings; the timer must still work there.
  function loadState() {
    const defaults = { corner: CORNERS[0], hidden: false, ...DEFAULT_SIZE };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
      return {
        corner: CORNERS.includes(saved.corner) ? saved.corner : defaults.corner,
        hidden: saved.hidden === true,
        width: Number.isFinite(saved.width) ? saved.width : defaults.width,
        height: Number.isFinite(saved.height) ? saved.height : defaults.height,
      };
    } catch {
      return defaults;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  function setState(changes) {
    state = { ...state, ...changes };
    if (ui) render();
  }

  function clampSize({ width, height }) {
    const clamp = (value, min, viewport) =>
      Math.max(0, Math.min(Math.max(min, value), viewport - 2 * OFFSET));
    return {
      width: clamp(width, MIN_SIZE.width, window.innerWidth),
      height: clamp(height, MIN_SIZE.height, window.innerHeight),
    };
  }

  function element(tag, properties, style) {
    const node = Object.assign(document.createElement(tag), properties);
    Object.assign(node.style, style);
    return node;
  }

  function controlButton(glyph, label, title, onClick) {
    const button = element(
      'button',
      { type: 'button', textContent: glyph, title },
      {
        width: '22px',
        height: '20px',
        padding: '0',
        border: '0',
        borderRadius: '4px',
        background: 'transparent',
        color: '#fff',
        font: '14px/1 system-ui, sans-serif',
        cursor: 'pointer',
      },
    );
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
  }

  function isTimerUrl(src) {
    try {
      return new URL(src).hostname === TIMER_HOST;
    } catch {
      return false;
    }
  }

  // Copies of this script must skip each other's timers: hiding them loops forever.
  // A page element can share the id, so CONTAINER_ATTR marks each copy's container.
  function embeddedTimers() {
    return [...document.querySelectorAll('iframe')].filter(
      (frame) => !frame.closest(`[${CONTAINER_ATTR}]`) && isTimerUrl(frame.src),
    );
  }

  // A new container on <body> instead of the Notion iframe: a transformed ancestor
  // would make position: fixed scroll with the page, and Notion re-renders its own blocks.
  function createFloatingTimer() {
    const container = element(
      'div',
      { id: FLOAT_ID },
      {
        position: 'fixed',
        zIndex: '2147483647',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      },
    );
    container.setAttribute(CONTAINER_ATTR, '');

    const bar = element('div', {}, {
      flex: 'none',
      height: `${BAR_HEIGHT}px`,
      alignItems: 'center',
      gap: '2px',
      padding: '0 4px',
      background: CONTROL_COLOR,
    });
    bar.append(
      controlButton('↻', 'Move timer', 'Move to the next corner', () => {
        setState({ corner: CORNERS[(CORNERS.indexOf(state.corner) + 1) % CORNERS.length] });
        saveState();
      }),
      controlButton('−', 'Hide timer', 'Hide timer (it keeps running)', () => {
        setState({ hidden: true });
        saveState();
      }),
    );

    const frame = element(
      'iframe',
      { src: TIMER_URL, title: 'Sync timer', allow: 'autoplay' },
      { display: 'block', border: '0', minHeight: '0', background: 'transparent' },
    );

    const grip = element('div', { title: 'Drag to resize' }, {
      position: 'absolute',
      zIndex: '1',
      width: '16px',
      height: '16px',
      boxSizing: 'border-box',
      touchAction: 'none',
    });
    grip.addEventListener('pointerdown', startResize);

    const showButton = element(
      'button',
      { type: 'button', textContent: 'Show timer' },
      {
        padding: '6px 12px',
        border: '0',
        borderRadius: '999px',
        background: CONTROL_COLOR,
        color: '#fff',
        font: '500 12px/1.2 system-ui, sans-serif',
        boxShadow: SHADOW,
        cursor: 'pointer',
      },
    );
    showButton.addEventListener('click', () => {
      setState({ hidden: false });
      saveState();
    });

    container.append(bar, frame, grip, showButton);
    document.body.appendChild(container);
    return { container, bar, frame, grip, showButton };
  }

  // Hiding and moving only restyle the iframe. Moving it in the DOM or changing
  // its src would reload the timer, and a hidden timer must keep running and ring.
  function render() {
    const { container, bar, frame, grip, showButton } = ui;
    const { hidden } = state;
    const [vertical, horizontal] = state.corner.split('-');
    const { width, height } = clampSize(state);

    Object.assign(container.style, {
      top: '',
      right: '',
      bottom: '',
      left: '',
      [vertical]: `${OFFSET}px`,
      [horizontal]: `${OFFSET}px`,
      width: hidden ? '' : `${width}px`,
      height: hidden ? '' : `${height}px`,
      borderRadius: hidden ? '' : RADIUS,
      boxShadow: hidden ? '' : SHADOW,
    });

    bar.style.display = hidden ? 'none' : 'flex';
    bar.style.justifyContent = horizontal === 'right' ? 'flex-end' : 'flex-start';

    Object.assign(frame.style, hidden
      ? {
          visibility: 'hidden',
          position: 'absolute',
          width: `${width}px`,
          height: `${Math.max(0, height - BAR_HEIGHT)}px`,
          flex: '',
        }
      : { visibility: '', position: '', width: '100%', height: '', flex: '1 1 auto' });

    // The grip faces the page centre, so the anchored corner stays put while resizing.
    const gripVertical = vertical === 'bottom' ? 'top' : 'bottom';
    const gripHorizontal = horizontal === 'right' ? 'left' : 'right';
    const gripCorner = `${gripVertical}-${gripHorizontal}`;
    Object.assign(grip.style, {
      display: hidden ? 'none' : '',
      top: '',
      right: '',
      bottom: '',
      left: '',
      [gripVertical]: '0',
      [gripHorizontal]: '0',
      border: '0',
      borderRadius: '0',
      cursor: gripCorner === 'top-left' || gripCorner === 'bottom-right' ? 'nwse-resize' : 'nesw-resize',
    });
    grip.style.setProperty(`border-${gripVertical}`, '3px solid rgba(255, 255, 255, 0.8)');
    grip.style.setProperty(`border-${gripHorizontal}`, '3px solid rgba(255, 255, 255, 0.8)');
    grip.style.setProperty(`border-${gripCorner}-radius`, RADIUS);

    showButton.style.display = hidden ? '' : 'none';
  }

  function startResize(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    const [vertical, horizontal] = state.corner.split('-');
    const growX = horizontal === 'right' ? -1 : 1;
    const growY = vertical === 'bottom' ? -1 : 1;
    const start = { x: event.clientX, y: event.clientY, ...clampSize(state) };

    // The iframe swallows pointer events, so without this cover the drag stops
    // as soon as the pointer crosses it.
    const overlay = element('div', {}, {
      position: 'absolute',
      top: '0',
      right: '0',
      bottom: '0',
      left: '0',
      zIndex: '2',
      cursor: ui.grip.style.cursor,
    });
    ui.container.appendChild(overlay);

    function resize(move) {
      if (move.pointerId !== event.pointerId) return;
      setState(clampSize({
        width: start.width + growX * (move.clientX - start.x),
        height: start.height + growY * (move.clientY - start.y),
      }));
    }

    function stop(end) {
      if (end.pointerId !== event.pointerId) return;
      overlay.remove();
      window.removeEventListener('pointermove', resize);
      for (const type of DRAG_END_EVENTS) window.removeEventListener(type, stop);
      saveState();
    }

    // Captured pointer events still bubble to window, so these listeners serve
    // both with and without capture.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    window.addEventListener('pointermove', resize);
    for (const type of DRAG_END_EVENTS) window.addEventListener(type, stop);
  }

  // A sync meeting page gets the timer without an embed, so the Notion template
  // can stay as it is and only presenters with this script see a timer.
  function isWanted(timers) {
    return (
      timers.length > 0 ||
      SYNC_MEETING_TITLE.test(document.title) ||
      location.pathname === menuShownPath
    );
  }

  function removeFloatingTimer() {
    removalTimeout = null;
    if (isWanted(embeddedTimers())) return;
    ui.container.remove();
    ui = null;
  }

  function observeOnlyBody() {
    observer.disconnect();
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });
  }

  // The Notion embed stays in place but is hidden, so only one timer rings.
  // HIDDEN_ATTR holds the embed's own visibility, to restore if its src moves away.
  // Notion can reset the embed's style with no other change, so its style is observed;
  // writing only a changed value keeps the script's own write from triggering it again.
  function update() {
    const timers = embeddedTimers();
    const formerTimers = [...document.querySelectorAll(`iframe[${HIDDEN_ATTR}]`)].filter(
      (frame) => !timers.includes(frame),
    );
    for (const frame of formerTimers) {
      const visibility = frame.getAttribute(HIDDEN_ATTR);
      if (frame.style.visibility !== visibility) frame.style.visibility = visibility;
      frame.removeAttribute(HIDDEN_ATTR);
    }
    // A MutationObserver cannot stop observing a single node, so it starts over.
    if (formerTimers.length > 0) observeOnlyBody();
    for (const frame of timers) {
      if (!frame.hasAttribute(HIDDEN_ATTR)) frame.setAttribute(HIDDEN_ATTR, frame.style.visibility);
      if (frame.style.visibility !== 'hidden') frame.style.visibility = 'hidden';
      observer.observe(frame, { attributes: true, attributeFilter: ['style'] });
    }
    if (isWanted(timers)) {
      clearTimeout(removalTimeout);
      removalTimeout = null;
      if (!ui?.container.isConnected) {
        ui = createFloatingTimer();
        render();
      }
    } else if (ui && removalTimeout === null) {
      removalTimeout = setTimeout(removeFloatingTimer, REMOVAL_GRACE_MS);
    }
  }

  const observer = new MutationObserver(update);
  observeOnlyBody();
  // Notion changes the title without touching the body when it opens another page.
  // A separate observer, because observeOnlyBody disconnects the other one.
  new MutationObserver(update).observe(document.head, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  window.addEventListener('resize', () => {
    if (ui) render();
  });
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Show sync timer', () => {
      menuShownPath = location.pathname;
      setState({ hidden: false });
      saveState();
      update();
    });
  }
  update();
})();
