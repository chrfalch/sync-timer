import { readFileSync } from 'fs';
import { DOMWindow, JSDOM } from 'jsdom';
import { join } from 'path';

const SCRIPT = readFileSync(join(__dirname, '..', 'public', 'sticky-sync-timer.user.js'), 'utf8');
const TIMER_URL = 'https://sync-timer-app.expo.app/';

// A JSDOM instance rather than the jsdom test environment: the React Native
// preset's setup file redefines `window`, which the jsdom environment forbids.
let page: DOMWindow;
let doc: Document;

beforeEach(() => {
  page = new JSDOM('<!doctype html><body></body>', {
    url: 'https://www.notion.so/page',
    runScripts: 'outside-only',
  }).window;
  doc = page.document;
});

// Let the script's pending observer calls finish, then give the page a new body.
// Otherwise the script reacts while close() empties the page, and throws.
afterEach(async () => {
  jest.useRealTimers();
  await tick();
  reloadPage();
  jest.restoreAllMocks();
  page.close();
});

const tick = () => new Promise((resolve) => page.setTimeout(resolve, 0));

// jsdom delivers MutationObserver records in a promise callback, which runs before this one.
const flushMutations = () => Promise.resolve();

const REMOVAL_GRACE_MS = 2000;

const useFakeTimeouts = () => jest.useFakeTimers();

function runScript() {
  page.eval(SCRIPT);
}

// A new <body> detaches the previous run's MutationObserver along with the old one.
function reloadPage() {
  doc.documentElement.replaceChild(doc.createElement('body'), doc.body);
}

function addNotionEmbed() {
  const frame = doc.createElement('iframe');
  frame.src = TIMER_URL;
  const block = doc.createElement('div');
  block.appendChild(frame);
  doc.body.appendChild(block);
  return frame;
}

function floatingTimer() {
  return doc.getElementById('sticky-sync-timer');
}

function timerFrame() {
  return floatingTimer()?.querySelector('iframe') ?? null;
}

// getElementById finds only the first element with an id, and a page element can share it.
function timerFrameBesides(pageElement: Element) {
  const container = [...doc.querySelectorAll('#sticky-sync-timer')].find((element) => element !== pageElement);
  return container?.querySelector('iframe') ?? null;
}

function button(label: string) {
  const match = [...doc.querySelectorAll('button')].find(
    (candidate) =>
      candidate.getAttribute('aria-label') === label || candidate.textContent?.trim() === label,
  );
  if (!match) throw new Error(`No button labelled "${label}"`);
  return match;
}

function grip() {
  const match = floatingTimer()?.querySelector<HTMLElement>('[title="Drag to resize"]');
  if (!match) throw new Error('No resize grip');
  return match;
}

function isShown(element: HTMLElement) {
  return element.style.display !== 'none' && element.style.visibility !== 'hidden';
}

function corner() {
  const { top, right, bottom, left } = floatingTimer()!.style;
  return { top, right, bottom, left };
}

function size() {
  const { width, height } = floatingTimer()!.style;
  return { width, height };
}

// jsdom reports an exception thrown in an event listener as an error event on the window.
function collectUncaughtErrors() {
  const errors: unknown[] = [];
  page.addEventListener('error', (event) => {
    errors.push(event.error);
    event.preventDefault();
  });
  return errors;
}

// Calls past the limit do not reach the script, so an endless observer loop ends and the test can fail.
function spyOnObserverCallback(limit = Infinity) {
  const calls = jest.fn();
  const NativeObserver = page.MutationObserver;
  jest.spyOn(page, 'MutationObserver').mockImplementation(
    (callback) =>
      new NativeObserver((records, observer) => {
        calls();
        if (calls.mock.calls.length <= limit) callback(records, observer);
      }),
  );
  return calls;
}

// jsdom has no PointerEvent; a MouseEvent with a pointer event type carries the same coordinates.
function pointer(type: string, pointerId: number, init: MouseEventInit = {}) {
  const event = new page.MouseEvent(type, { ...init, bubbles: true });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  return event;
}

function drag(dx: number, dy: number) {
  const start = { clientX: 500, clientY: 400 };
  grip().dispatchEvent(new page.MouseEvent('pointerdown', { ...start, bubbles: true }));
  const end = { clientX: start.clientX + dx, clientY: start.clientY + dy };
  page.dispatchEvent(new page.MouseEvent('pointermove', { ...end, bubbles: true }));
  page.dispatchEvent(new page.MouseEvent('pointerup', { ...end, bubbles: true }));
}

const BOTTOM_RIGHT = { top: '', right: '16px', bottom: '16px', left: '' };
const BOTTOM_LEFT = { top: '', right: '', bottom: '16px', left: '16px' };
const TOP_LEFT = { top: '16px', right: '', bottom: '', left: '16px' };
const TOP_RIGHT = { top: '16px', right: '16px', bottom: '', left: '' };

describe('sticky sync timer userscript', () => {
  it('floats the timer on the body and hides the Notion embed', () => {
    const embed = addNotionEmbed();
    runScript();

    expect(floatingTimer()?.parentElement).toBe(doc.body);
    expect(floatingTimer()!.style.position).toBe('fixed');
    expect(timerFrame()?.src).toBe(TIMER_URL);
    expect(embed.style.visibility).toBe('hidden');
  });

  it('does nothing on a page without the timer embed', () => {
    runScript();
    expect(floatingTimer()).toBeNull();
  });

  it('ignores an iframe that only mentions the timer URL outside its host', () => {
    const embed = doc.createElement('iframe');
    embed.src = `https://example.org/preview?ref=${TIMER_URL}`;
    doc.body.appendChild(embed);
    runScript();

    expect(floatingTimer()).toBeNull();
    expect(embed.style.visibility).toBe('');
  });

  it('never removes a page element that happens to share the floating timer id', async () => {
    useFakeTimeouts();
    const unrelated = doc.createElement('div');
    unrelated.id = 'sticky-sync-timer';
    doc.body.appendChild(unrelated);
    const embed = addNotionEmbed();
    runScript();
    expect(timerFrameBesides(unrelated)?.src).toBe(TIMER_URL);
    embed.parentElement!.remove();
    await flushMutations();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS);

    expect(unrelated.isConnected).toBe(true);
    expect(doc.querySelectorAll('#sticky-sync-timer')).toHaveLength(1);
  });

  it('leaves a page element with the floating timer id alone when there is no timer', async () => {
    useFakeTimeouts();
    const unrelated = doc.createElement('div');
    unrelated.id = 'sticky-sync-timer';
    doc.body.appendChild(unrelated);
    runScript();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS);

    expect(unrelated.isConnected).toBe(true);
  });

  it('floats the timer for an embed inside a page element that shares its id', () => {
    const pageElement = doc.createElement('div');
    pageElement.id = 'sticky-sync-timer';
    doc.body.appendChild(pageElement);
    const embed = addNotionEmbed();
    pageElement.appendChild(embed.parentElement!);
    runScript();

    expect(timerFrameBesides(pageElement)?.src).toBe(TIMER_URL);
    expect(embed.style.visibility).toBe('hidden');
  });

  it('settles when the script runs twice on one page', async () => {
    const callLimit = 100;
    const observerCallback = spyOnObserverCallback(callLimit);
    const embed = addNotionEmbed();
    runScript();
    runScript();
    await tick();

    expect(observerCallback.mock.calls.length).toBeLessThan(callLimit);
    expect(embed.style.visibility).toBe('hidden');
    const containers = [...doc.querySelectorAll('[data-sticky-sync-timer-container]')];
    expect(containers).toHaveLength(2);
    for (const container of containers) {
      expect(container.querySelector('iframe')?.style.visibility).not.toBe('hidden');
    }
  });

  it('removes the floating timer when the Notion embed goes away', async () => {
    useFakeTimeouts();
    const embed = addNotionEmbed();
    runScript();
    embed.parentElement!.remove();
    await flushMutations();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS);

    expect(floatingTimer()).toBeNull();
  });

  it('keeps the floating timer for a grace period after the embed goes away', async () => {
    useFakeTimeouts();
    const embed = addNotionEmbed();
    runScript();
    embed.parentElement!.remove();
    await flushMutations();

    jest.advanceTimersByTime(REMOVAL_GRACE_MS - 1);
    expect(timerFrame()?.src).toBe(TIMER_URL);

    jest.advanceTimersByTime(1);
    expect(floatingTimer()).toBeNull();
  });

  it('keeps the same timer when Notion re-renders the embed within the grace period', async () => {
    useFakeTimeouts();
    const embed = addNotionEmbed();
    runScript();
    const frame = timerFrame();
    expect(frame).not.toBeNull();

    embed.parentElement!.remove();
    await flushMutations();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS / 2);
    const rerendered = addNotionEmbed();
    await flushMutations();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS * 2);

    expect(timerFrame()).toBe(frame);
    expect(rerendered.style.visibility).toBe('hidden');
  });

  it('removes the floating timer only after the grace period of the last removal', async () => {
    useFakeTimeouts();
    const embed = addNotionEmbed();
    runScript();
    const frame = timerFrame();
    expect(frame).not.toBeNull();

    embed.parentElement!.remove();
    await flushMutations();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS / 2);
    const rerendered = addNotionEmbed();
    await flushMutations();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS / 4);
    rerendered.parentElement!.remove();
    await flushMutations();

    jest.advanceTimersByTime(REMOVAL_GRACE_MS - 1);
    expect(timerFrame()).toBe(frame);
    jest.advanceTimersByTime(1);
    expect(floatingTimer()).toBeNull();
  });

  it('can hide the timer during the grace period, and still removes it afterwards', async () => {
    useFakeTimeouts();
    const embed = addNotionEmbed();
    runScript();
    const frame = timerFrame();
    expect(frame).not.toBeNull();
    embed.parentElement!.remove();
    await flushMutations();
    jest.advanceTimersByTime(REMOVAL_GRACE_MS / 2);

    button('Hide timer').click();
    expect(isShown(button('Show timer'))).toBe(true);
    expect(timerFrame()).toBe(frame);

    jest.advanceTimersByTime(REMOVAL_GRACE_MS / 2);
    expect(floatingTimer()).toBeNull();
  });

  it('adds the floating timer when the embed appears after the script runs', async () => {
    runScript();
    addNotionEmbed();
    await tick();

    expect(timerFrame()?.src).toBe(TIMER_URL);
  });

  it('adds the floating timer when an iframe gets the timer src after it is added', async () => {
    runScript();
    const embed = doc.createElement('iframe');
    doc.body.appendChild(embed);
    await tick();
    expect(floatingTimer()).toBeNull();

    embed.src = TIMER_URL;
    await tick();

    expect(timerFrame()?.src).toBe(TIMER_URL);
    expect(embed.style.visibility).toBe('hidden');
  });

  it('adds the floating timer when an iframe changes its src to the timer', async () => {
    runScript();
    const embed = doc.createElement('iframe');
    embed.src = 'https://example.com/';
    doc.body.appendChild(embed);
    await tick();

    embed.src = TIMER_URL;
    await tick();

    expect(timerFrame()?.src).toBe(TIMER_URL);
    expect(embed.style.visibility).toBe('hidden');
  });

  it('shows an iframe again when its src changes away from the timer, and removes the floating timer after the grace period', async () => {
    useFakeTimeouts();
    const embed = addNotionEmbed();
    runScript();

    embed.src = 'https://example.com/';
    await flushMutations();

    expect(embed.style.visibility).toBe('');
    jest.advanceTimersByTime(REMOVAL_GRACE_MS - 1);
    expect(floatingTimer()).not.toBeNull();
    jest.advanceTimersByTime(1);
    expect(floatingTimer()).toBeNull();
  });

  it('hides the embed again when Notion makes it visible', async () => {
    const embed = addNotionEmbed();
    runScript();
    await tick();

    embed.style.visibility = '';
    await tick();

    expect(embed.style.visibility).toBe('hidden');
  });

  it('floats the timer again when the page removes it', async () => {
    const embed = addNotionEmbed();
    runScript();
    const removed = floatingTimer()!;
    removed.remove();
    await tick();

    expect(floatingTimer()).not.toBe(removed);
    expect(floatingTimer()?.parentElement).toBe(doc.body);
    expect(timerFrame()?.src).toBe(TIMER_URL);
    expect(embed.style.visibility).toBe('hidden');
  });

  it('writes the visibility of a hidden embed only when it changes', async () => {
    const embed = addNotionEmbed();
    const setVisibility = jest.spyOn(embed.style, 'visibility', 'set');
    runScript();
    embed.style.height = '200px';
    await tick();

    expect(setVisibility.mock.calls).toEqual([['hidden']]);
  });

  it('restores a former embed without rewriting a visibility it already has', async () => {
    const embed = addNotionEmbed();
    runScript();
    await tick();
    embed.style.visibility = '';
    embed.src = 'https://example.com/';
    const setVisibility = jest.spyOn(embed.style, 'visibility', 'set');
    await tick();

    expect(embed.style.visibility).toBe('');
    expect(setVisibility).not.toHaveBeenCalled();
  });

  it('stops observing the style of an iframe that is no longer the timer', async () => {
    const observerCallback = spyOnObserverCallback();
    const embed = addNotionEmbed();
    runScript();
    embed.src = 'https://example.com/';
    await tick();
    expect(observerCallback).toHaveBeenCalled();
    observerCallback.mockClear();

    embed.style.height = '200px';
    await tick();

    expect(observerCallback).not.toHaveBeenCalled();
  });

  it('runs only in the top window', () => {
    expect(SCRIPT).toMatch(/^\/\/ @noframes$/m);
  });

  it('has a control bar with Hide and Move buttons', () => {
    addNotionEmbed();
    runScript();

    for (const label of ['Hide timer', 'Move timer']) {
      const control = button(label);
      expect(floatingTimer()!.contains(control)).toBe(true);
      expect(control.title).not.toBe('');
      expect(isShown(control)).toBe(true);
      expect(isShown(control.parentElement!)).toBe(true);
    }
  });

  it('hides the timer behind a Show button without unloading it, and shows it again', () => {
    addNotionEmbed();
    runScript();
    const frame = timerFrame()!;
    const bar = button('Hide timer').parentElement!;
    // jsdom gives an iframe a new window each time it is attached, as a browser reload does.
    const timerWindow = frame.contentWindow;
    expect(timerWindow).not.toBeNull();

    button('Hide timer').click();

    expect(isShown(button('Show timer'))).toBe(true);
    expect(isShown(bar)).toBe(false);
    expect(timerFrame()).toBe(frame);
    expect(frame.contentWindow).toBe(timerWindow);
    expect(frame.src).toBe(TIMER_URL);
    expect(frame.style.visibility).toBe('hidden');

    button('Show timer').click();

    expect(timerFrame()).toBe(frame);
    expect(frame.contentWindow).toBe(timerWindow);
    expect(frame.src).toBe(TIMER_URL);
    expect(isShown(frame)).toBe(true);
    expect(isShown(button('Show timer'))).toBe(false);
    expect(isShown(bar)).toBe(true);
  });

  it('moves the timer through the corners in order', () => {
    addNotionEmbed();
    runScript();

    expect(corner()).toEqual(BOTTOM_RIGHT);
    for (const expected of [BOTTOM_LEFT, TOP_LEFT, TOP_RIGHT, BOTTOM_RIGHT]) {
      button('Move timer').click();
      expect(corner()).toEqual(expected);
    }
  });

  it('restores the saved corner and hidden state on the next run', () => {
    addNotionEmbed();
    runScript();
    button('Move timer').click();
    button('Hide timer').click();

    reloadPage();
    addNotionEmbed();
    runScript();

    expect(corner()).toEqual(BOTTOM_LEFT);
    expect(isShown(button('Show timer'))).toBe(true);
    expect(timerFrame()!.style.visibility).toBe('hidden');
  });

  it('works when localStorage throws', () => {
    jest.spyOn(page.Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    jest.spyOn(page.Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const errors = collectUncaughtErrors();
    addNotionEmbed();
    runScript();

    expect(corner()).toEqual(BOTTOM_RIGHT);
    button('Move timer').click();
    expect(corner()).toEqual(BOTTOM_LEFT);
    drag(40, -30);
    expect(size()).toEqual({ width: '340px', height: '300px' });
    button('Hide timer').click();
    expect(isShown(button('Show timer'))).toBe(true);
    button('Show timer').click();
    expect(errors).toEqual([]);
  });

  describe('resizing', () => {
    it('starts at 300 × 270 with the grip in the corner facing the page centre', () => {
      addNotionEmbed();
      runScript();

      expect(size()).toEqual({ width: '300px', height: '270px' });
      expect(grip().style.top).toBe('0px');
      expect(grip().style.left).toBe('0px');
    });

    it('grows towards the page centre from the bottom-right corner', () => {
      addNotionEmbed();
      runScript();
      drag(-40, -30);

      expect(size()).toEqual({ width: '340px', height: '300px' });
      expect(corner()).toEqual(BOTTOM_RIGHT);
    });

    it('grows towards the page centre from the top-left corner', () => {
      addNotionEmbed();
      runScript();
      button('Move timer').click();
      button('Move timer').click();

      expect(grip().style.bottom).toBe('0px');
      expect(grip().style.right).toBe('0px');
      drag(40, 30);

      expect(size()).toEqual({ width: '340px', height: '300px' });
      expect(corner()).toEqual(TOP_LEFT);
    });

    it('keeps the size between 200 × 150 and the viewport minus 32 px', () => {
      addNotionEmbed();
      runScript();

      drag(500, 500);
      expect(size()).toEqual({ width: '200px', height: '150px' });

      drag(-5000, -5000);
      expect(size()).toEqual({
        width: `${page.innerWidth - 32}px`,
        height: `${page.innerHeight - 32}px`,
      });
    });

    it('fits the timer into a window smaller than the minimum size', () => {
      addNotionEmbed();
      runScript();

      Object.assign(page, { innerWidth: 150, innerHeight: 120 });
      page.dispatchEvent(new page.Event('resize'));

      expect(size()).toEqual({ width: '118px', height: '88px' });
    });

    it('never gives the timer a negative size in a window smaller than 32 px', () => {
      addNotionEmbed();
      runScript();

      Object.assign(page, { innerWidth: 20, innerHeight: 20 });
      page.dispatchEvent(new page.Event('resize'));
      expect(size()).toEqual({ width: '0px', height: '0px' });

      button('Hide timer').click();
      expect(timerFrame()!.style.width).toBe('0px');
      expect(timerFrame()!.style.height).toBe('0px');
    });

    it('keeps the saved size when the window shrinks and grows again', () => {
      addNotionEmbed();
      runScript();
      drag(-40, -30);

      Object.assign(page, { innerWidth: 300, innerHeight: 250 });
      page.dispatchEvent(new page.Event('resize'));
      expect(size()).toEqual({ width: '268px', height: '218px' });

      Object.assign(page, { innerWidth: 1024, innerHeight: 768 });
      page.dispatchEvent(new page.Event('resize'));
      expect(size()).toEqual({ width: '340px', height: '300px' });

      reloadPage();
      addNotionEmbed();
      runScript();
      expect(size()).toEqual({ width: '340px', height: '300px' });
    });

    it('stops following the pointer after pointerup', () => {
      addNotionEmbed();
      runScript();
      drag(-40, -30);

      const setItem = jest.spyOn(page.Storage.prototype, 'setItem');
      page.dispatchEvent(new page.MouseEvent('pointermove', { clientX: 0, clientY: 0, bubbles: true }));
      page.dispatchEvent(new page.MouseEvent('pointerup', { bubbles: true }));

      expect(size()).toEqual({ width: '340px', height: '300px' });
      expect(setItem).not.toHaveBeenCalled();
    });

    it('follows only the pointer that started the drag', () => {
      addNotionEmbed();
      runScript();

      grip().dispatchEvent(pointer('pointerdown', 1, { clientX: 500, clientY: 400 }));
      page.dispatchEvent(pointer('pointermove', 2, { clientX: 0, clientY: 0 }));
      expect(size()).toEqual({ width: '300px', height: '270px' });

      page.dispatchEvent(pointer('pointerup', 2));
      page.dispatchEvent(pointer('pointermove', 1, { clientX: 460, clientY: 370 }));
      expect(size()).toEqual({ width: '340px', height: '300px' });

      page.dispatchEvent(pointer('pointerup', 1));
      page.dispatchEvent(pointer('pointermove', 1, { clientX: 0, clientY: 0 }));
      expect(size()).toEqual({ width: '340px', height: '300px' });
    });

    it('covers the iframe while dragging so the drag survives the pointer crossing it', () => {
      addNotionEmbed();
      runScript();
      const childCount = floatingTimer()!.children.length;

      grip().dispatchEvent(new page.MouseEvent('pointerdown', { bubbles: true }));
      expect(floatingTimer()!.children.length).toBe(childCount + 1);

      page.dispatchEvent(new page.MouseEvent('pointerup', { bubbles: true }));
      expect(floatingTimer()!.children.length).toBe(childCount);
    });

    it('fits the timer into a smaller window, and grows back when the window does', () => {
      addNotionEmbed();
      runScript();

      Object.assign(page, { innerWidth: 300, innerHeight: 250 });
      page.dispatchEvent(new page.Event('resize'));
      expect(size()).toEqual({ width: '268px', height: '218px' });

      Object.assign(page, { innerWidth: 1024, innerHeight: 768 });
      page.dispatchEvent(new page.Event('resize'));
      expect(size()).toEqual({ width: '300px', height: '270px' });
    });

    it('captures the pointer on the grip when the browser supports it', () => {
      addNotionEmbed();
      runScript();
      const setPointerCapture = jest.fn();
      Object.assign(grip(), { setPointerCapture });
      const down = new page.MouseEvent('pointerdown', { bubbles: true });
      Object.defineProperty(down, 'pointerId', { value: 7 });

      grip().dispatchEvent(down);

      expect(setPointerCapture).toHaveBeenCalledWith(7);
    });

    it.each(['pointercancel', 'lostpointercapture'])(
      'ends the drag on %s and stops listening',
      (type) => {
        addNotionEmbed();
        runScript();
        const childCount = floatingTimer()!.children.length;

        grip().dispatchEvent(new page.MouseEvent('pointerdown', { clientX: 500, clientY: 400, bubbles: true }));
        grip().dispatchEvent(new page.MouseEvent(type, { bubbles: true }));
        expect(floatingTimer()!.children.length).toBe(childCount);

        page.dispatchEvent(new page.MouseEvent('pointermove', { clientX: 400, clientY: 300, bubbles: true }));
        expect(size()).toEqual({ width: '300px', height: '270px' });
      },
    );

    it('restores the saved size on the next run', () => {
      addNotionEmbed();
      runScript();
      drag(-40, -30);

      reloadPage();
      addNotionEmbed();
      runScript();

      expect(size()).toEqual({ width: '340px', height: '300px' });
    });
  });

  describe('without an embed', () => {
    const SYNC_MEETING = '2026-12-03 Sync Meeting | Notion';
    const OTHER_PAGE = 'Weekly planning | Notion';

    type MenuCommandArgs = [label: string, onClick: () => void];

    // Tampermonkey provides GM_registerMenuCommand as a global when the script grants it.
    function provideMenu() {
      const register = jest.fn<void, MenuCommandArgs>();
      Object.assign(page, { GM_registerMenuCommand: register });
      return register;
    }

    function chooseShowSyncTimer(register: jest.Mock<void, MenuCommandArgs>) {
      const [, onClick] = register.mock.calls[0];
      onClick();
    }

    function floatingFrames() {
      return [...doc.querySelectorAll<HTMLIFrameElement>('[data-sticky-sync-timer-container] iframe')];
    }

    it('grants the menu command it uses', () => {
      expect(SCRIPT).toMatch(/^\/\/ @grant\s+GM_registerMenuCommand$/m);
      expect(SCRIPT).not.toMatch(/^\/\/ @grant\s+none$/m);
    });

    it.each([SYNC_MEETING, 'sync meeting'])('floats the timer on a page titled "%s"', (title) => {
      doc.title = title;
      runScript();

      expect(floatingTimer()?.parentElement).toBe(doc.body);
      expect(timerFrame()?.src).toBe(TIMER_URL);
    });

    it('does nothing on a page with another title', () => {
      doc.title = OTHER_PAGE;
      runScript();

      expect(floatingTimer()).toBeNull();
    });

    it('floats the timer when the title changes to a sync meeting', async () => {
      doc.title = OTHER_PAGE;
      runScript();
      doc.title = SYNC_MEETING;
      await flushMutations();

      expect(timerFrame()?.src).toBe(TIMER_URL);
    });

    it('floats the timer when the text of the title changes to a sync meeting', async () => {
      doc.title = OTHER_PAGE;
      runScript();
      (doc.querySelector('title')!.firstChild as Text).data = SYNC_MEETING;
      await flushMutations();

      expect(timerFrame()?.src).toBe(TIMER_URL);
    });

    it('removes the floating timer after the grace period when the title changes away', async () => {
      useFakeTimeouts();
      doc.title = SYNC_MEETING;
      runScript();
      doc.title = OTHER_PAGE;
      await flushMutations();

      jest.advanceTimersByTime(REMOVAL_GRACE_MS - 1);
      expect(timerFrame()?.src).toBe(TIMER_URL);

      jest.advanceTimersByTime(1);
      expect(floatingTimer()).toBeNull();
    });

    it('keeps the same timer when the title changes back within the grace period', async () => {
      useFakeTimeouts();
      doc.title = SYNC_MEETING;
      runScript();
      const frame = timerFrame();
      expect(frame).not.toBeNull();
      doc.title = OTHER_PAGE;
      await flushMutations();
      jest.advanceTimersByTime(REMOVAL_GRACE_MS - 1);
      doc.title = SYNC_MEETING;
      await flushMutations();
      jest.advanceTimersByTime(REMOVAL_GRACE_MS);

      expect(timerFrame()).toBe(frame);
    });

    it('still notices title changes after an iframe stops being the timer', async () => {
      useFakeTimeouts();
      doc.title = OTHER_PAGE;
      const embed = addNotionEmbed();
      runScript();
      embed.src = 'https://example.org/';
      await flushMutations();
      doc.title = SYNC_MEETING;
      await flushMutations();
      jest.advanceTimersByTime(REMOVAL_GRACE_MS);

      expect(timerFrame()?.src).toBe(TIMER_URL);
    });

    it('floats one timer on a sync meeting page that also embeds it', () => {
      doc.title = SYNC_MEETING;
      const embed = addNotionEmbed();
      runScript();

      expect(floatingFrames().map((frame) => frame.src)).toEqual([TIMER_URL]);
      expect(embed.style.visibility).toBe('hidden');
    });

    it('keeps the timer on a sync meeting page when its embed goes away', async () => {
      useFakeTimeouts();
      doc.title = SYNC_MEETING;
      const embed = addNotionEmbed();
      runScript();
      const frame = timerFrame();
      embed.parentElement!.remove();
      await flushMutations();
      jest.advanceTimersByTime(REMOVAL_GRACE_MS);

      expect(timerFrame()).toBe(frame);
    });

    it('has working Hide and Move buttons', () => {
      doc.title = SYNC_MEETING;
      runScript();

      button('Move timer').click();
      expect(corner()).toEqual(BOTTOM_LEFT);
      button('Hide timer').click();
      expect(isShown(button('Show timer'))).toBe(true);
      expect(timerFrame()!.style.visibility).toBe('hidden');
    });

    it('adds a "Show sync timer" menu command once', () => {
      const register = provideMenu();
      runScript();

      expect(register).toHaveBeenCalledTimes(1);
      expect(register).toHaveBeenCalledWith('Show sync timer', expect.any(Function));
    });

    it('shows the timer from the menu on a page with another title', () => {
      const register = provideMenu();
      doc.title = OTHER_PAGE;
      runScript();
      expect(floatingTimer()).toBeNull();

      chooseShowSyncTimer(register);

      expect(timerFrame()?.src).toBe(TIMER_URL);
    });

    it('removes a timer shown from the menu after the grace period once Notion opens another page', async () => {
      useFakeTimeouts();
      const register = provideMenu();
      doc.title = OTHER_PAGE;
      runScript();
      chooseShowSyncTimer(register);
      page.history.pushState(null, '', '/another-page');
      doc.body.appendChild(doc.createElement('div'));
      await flushMutations();

      jest.advanceTimersByTime(REMOVAL_GRACE_MS - 1);
      expect(timerFrame()?.src).toBe(TIMER_URL);

      jest.advanceTimersByTime(1);
      expect(floatingTimer()).toBeNull();
    });

    it('shows a hidden timer from the menu and remembers it', () => {
      page.localStorage.setItem('sticky-sync-timer', JSON.stringify({ hidden: true }));
      const register = provideMenu();
      doc.title = OTHER_PAGE;
      runScript();

      chooseShowSyncTimer(register);

      expect(isShown(timerFrame()!)).toBe(true);
      expect(isShown(button('Show timer'))).toBe(false);
      expect(JSON.parse(page.localStorage.getItem('sticky-sync-timer')!).hidden).toBe(false);
    });

    it('shows the timer from the menu when it is already floating but hidden', () => {
      const register = provideMenu();
      doc.title = SYNC_MEETING;
      runScript();
      button('Hide timer').click();

      chooseShowSyncTimer(register);

      expect(isShown(timerFrame()!)).toBe(true);
      expect(isShown(button('Show timer'))).toBe(false);
    });

    it('runs without the menu command', () => {
      const embed = addNotionEmbed();

      expect(() => runScript()).not.toThrow();
      expect(timerFrame()?.src).toBe(TIMER_URL);
      expect(embed.style.visibility).toBe('hidden');
    });
  });
});
