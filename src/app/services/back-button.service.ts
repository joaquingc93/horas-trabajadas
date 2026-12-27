import { Location } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

import { BackButtonEvent } from '../utils/back-button-event';

// Below Ionic overlays (100) and above its own page navigation (0), which does nothing in root tabs.
const NAVIGATION_PRIORITY = 1;

/** Android Back: open overlays close first, then the previous screen, then the app is minimized. */
@Injectable({ providedIn: 'root' })
export class BackButtonService {
  private readonly location = inject(Location);
  private canGoBack = false;

  async start(): Promise<void> {
    if (Capacitor.getPlatform() !== 'android') {
      return;
    }

    document.addEventListener('ionBackButton', (event) => {
      (event as BackButtonEvent).detail.register(NAVIGATION_PRIORITY, () => this.leaveScreen());
    });

    // The plugin notifies this listener right before it dispatches the DOM event Ionic uses.
    await NativeApp.addListener('backButton', ({ canGoBack }) => {
      this.canGoBack = canGoBack;
    });
  }

  private async leaveScreen(): Promise<void> {
    // Ionic skips overlays that cannot be dismissed right now, such as a modal that is saving.
    if (document.querySelector('ion-modal.show-modal:not(.overlay-hidden)')) {
      return;
    }

    if (this.canGoBack) {
      this.location.back();
      return;
    }

    await NativeApp.minimizeApp();
  }
}
