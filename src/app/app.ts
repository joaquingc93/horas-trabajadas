import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';

import {
  IonApp,
  IonIcon,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  documentTextOutline,
  moonOutline,
  settingsOutline,
  sunnyOutline,
  timeOutline
} from 'ionicons/icons';
import { filter, map } from 'rxjs';

import { BackButtonService } from './services/back-button.service';
import { PreferencesService } from './services/preferences.service';

function isSettingsUrl(url: string): boolean {
  return url.split(/[?#]/)[0] === '/settings';
}

@Component({
  selector: 'app-root',
  imports: [
    IonApp,
    IonTabs,
    IonRouterOutlet,
    IonTabBar,
    IonTabButton,
    IonIcon,
    IonLabel,
    RouterLink,
    RouterLinkActive
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class App {
  private readonly preferences = inject(PreferencesService);

  protected readonly darkMode = computed(() => this.preferences.darkMode());
  private readonly router = inject(Router);
  protected readonly showThemeToggle = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => isSettingsUrl(event.urlAfterRedirects))
    ),
    { initialValue: isSettingsUrl(this.router.url) }
  );

  constructor() {
    addIcons({
      'document-text-outline': documentTextOutline,
      'time-outline': timeOutline,
      'settings-outline': settingsOutline,
      'moon-outline': moonOutline,
      'sunny-outline': sunnyOutline
    });

    inject(BackButtonService)
      .start()
      .catch((error: unknown) => {
        console.error('No se pudo configurar el botón Atrás', error);
      });

    // Pages retry the load and show the error in their own message area.
    this.preferences.ensureLoaded().catch((error: unknown) => {
      console.error('No se pudieron cargar las preferencias', error);
    });
  }

  protected async toggleDarkMode(): Promise<void> {
    try {
      await this.preferences.setDarkMode(!this.darkMode());
    } catch (error) {
      console.error('No se pudo cambiar el tema', error);
    }
  }
}
