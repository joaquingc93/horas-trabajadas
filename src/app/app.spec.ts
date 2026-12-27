import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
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

describe('App shell', () => {
  it('leaves the theme control to the settings page', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'settings', component: BlankPage }]),
        { provide: BackButtonService, useValue: { start: async () => undefined } },
        { provide: PreferencesService, useValue: { ensureLoaded: async () => undefined } }
      ]
    });
    TestBed.overrideComponent(App, { set: { imports: [], schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    const fixture = TestBed.createComponent(App);

    await TestBed.inject(Router).navigateByUrl('/settings');
    fixture.detectChanges();

    const shell = fixture.nativeElement as HTMLElement;
    expect(shell.querySelector('[role="switch"], .global-theme-toggle, button')).toBeNull();
  });
});
