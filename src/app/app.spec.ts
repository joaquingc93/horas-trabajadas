import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { App } from './app';
import { routes } from './app.routes';
import { BackButtonService } from './services/back-button.service';
import { PreferencesService } from './services/preferences.service';

// The Ionic standalone bundle cannot be resolved by the test runner.
vi.mock('@ionic/angular/standalone', () => ({
  IonApp: class {},
  IonIcon: class {},
  IonLabel: class {},
  IonRouterOutlet: class {},
  IonTabBar: class {},
  IonTabButton: class {},
  IonTabs: class {}
}));

@Component({ template: '' })
class BlankPage {}

describe('App routes', () => {
  it('should expose the main tabs routes', () => {
    const paths = routes.map((route) => route.path);
    expect(paths).toContain('entry');
    expect(paths).toContain('history');
    expect(paths).toContain('settings');
  });
});

describe('App theme toggle', () => {
  it('is rendered only on the settings route', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'history', component: BlankPage },
          { path: 'settings', component: BlankPage },
          { path: 'usuario', redirectTo: 'settings' }
        ]),
        { provide: BackButtonService, useValue: { start: async () => undefined } },
        {
          provide: PreferencesService,
          useValue: { darkMode: signal(false), ensureLoaded: async () => undefined }
        }
      ]
    });
    TestBed.overrideComponent(App, { set: { imports: [], schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    async function toggleShownAt(url: string): Promise<boolean> {
      await router.navigateByUrl(url);
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelector('.global-theme-toggle') !== null;
    }

    expect(await toggleShownAt('/history')).toBe(false);
    expect(await toggleShownAt('/settings')).toBe(true);
    expect(await toggleShownAt('/history')).toBe(false);
    expect(await toggleShownAt('/usuario')).toBe(true);
    expect(await toggleShownAt('/settings?from=tab')).toBe(true);
  });
});
