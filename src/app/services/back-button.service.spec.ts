import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';

import { BackButtonService } from './back-button.service';

const native = vi.hoisted(() => ({
  platform: 'android',
  addListener: vi.fn(),
  minimizeApp: vi.fn()
}));

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => native.platform } }));
vi.mock('@capacitor/app', () => ({
  App: { addListener: native.addListener, minimizeApp: native.minimizeApp }
}));

describe('BackButtonService', () => {
  const back = vi.fn();
  let handlers: { priority: number; handler: () => void | Promise<void> }[];
  let added: EventListenerOrEventListenerObject[];

  beforeEach(async () => {
    vi.clearAllMocks();
    native.platform = 'android';
    handlers = [];
    added = [];
    const add = document.addEventListener.bind(document);
    vi.spyOn(document, 'addEventListener').mockImplementation(
      (type: string, listener: EventListenerOrEventListenerObject) => {
        added.push(listener);
        add(type, listener);
      }
    );
    TestBed.configureTestingModule({ providers: [{ provide: Location, useValue: { back } }] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    added.forEach((listener) => document.removeEventListener('ionBackButton', listener));
    document.querySelectorAll('ion-modal').forEach((modal) => modal.remove());
  });

  async function pressBack(canGoBack: boolean): Promise<void> {
    await TestBed.inject(BackButtonService).start();
    native.addListener.mock.calls[0][1]({ canGoBack });
    document.dispatchEvent(
      new CustomEvent('ionBackButton', {
        detail: {
          register: (priority: number, handler: () => void) => handlers.push({ priority, handler })
        }
      })
    );
    expect(handlers.map((entry) => entry.priority)).toEqual([1]);
    await handlers[0].handler();
  }

  it('returns to the previous screen when there is one', async () => {
    await pressBack(true);

    expect(back).toHaveBeenCalledTimes(1);
    expect(native.minimizeApp).not.toHaveBeenCalled();
  });

  it('minimizes the app on the first screen', async () => {
    await pressBack(false);

    expect(back).not.toHaveBeenCalled();
    expect(native.minimizeApp).toHaveBeenCalledTimes(1);
  });

  it('stays on the screen while a modal that cannot be dismissed is open', async () => {
    const modal = document.createElement('ion-modal');
    modal.className = 'show-modal';
    document.body.append(modal);

    await pressBack(true);

    expect(back).not.toHaveBeenCalled();
    expect(native.minimizeApp).not.toHaveBeenCalled();
  });

  it('does nothing outside Android', async () => {
    native.platform = 'web';

    await TestBed.inject(BackButtonService).start();

    expect(native.addListener).not.toHaveBeenCalled();
    expect(added).toEqual([]);
  });
});
