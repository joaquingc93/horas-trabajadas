import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DateSelection, HistoryDatesSheetComponent } from './history-dates-sheet.component';

describe('HistoryDatesSheetComponent', () => {
  let fixture: ComponentFixture<HistoryDatesSheetComponent>;
  let applied: DateSelection[];
  let dismissals: number;

  beforeEach(() => {
    TestBed.resetTestingModule();
    fixture = TestBed.createComponent(HistoryDatesSheetComponent);
    applied = [];
    dismissals = 0;
    fixture.componentInstance.applied.subscribe((value) => applied.push(value));
    fixture.componentInstance.dismissed.subscribe(() => dismissals++);
    fixture.componentRef.setInput('initial', { mode: 'range', days: ['2026-12-01', '2026-12-02'] });
    fixture.componentRef.setInput('workedDays', new Set(['2026-12-22']));
    fixture.detectChanges();
  });

  const element = (selector: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(selector)!;

  function click(selector: string): void {
    element(selector).click();
    fixture.detectChanges();
  }

  it('applies one tapped day as a single-day range', () => {
    click('[data-date="2026-12-15"]');
    click('[data-action="apply"]');

    expect(applied).toEqual([{ mode: 'range', days: ['2026-12-15', '2026-12-15'] }]);
  });

  it('orders the range and highlights the days in between', () => {
    click('[data-date="2026-12-22"]');
    click('[data-date="2026-12-15"]');

    expect(element('[data-date="2026-12-18"]').classList).toContain('between');
    expect(element('[data-date="2026-12-15"]').getAttribute('aria-pressed')).toBe('true');
    expect(element('[data-date="2026-12-22"]').getAttribute('aria-label')).toBe(
      '22 de diciembre, con jornada'
    );

    click('[data-action="apply"]');
    expect(applied).toEqual([{ mode: 'range', days: ['2026-12-15', '2026-12-22'] }]);
  });

  it('starts loose days empty and applies each chosen one', () => {
    click('.sheet-segment button:nth-child(2)');
    click('[data-date="2026-12-22"]');
    click('[data-date="2026-12-03"]');
    click('[data-action="apply"]');

    expect(applied).toEqual([{ mode: 'days', days: ['2026-12-03', '2026-12-22'] }]);
  });

  it('only closes when applying an empty selection', () => {
    click('.sheet-segment button:nth-child(2)');
    click('[data-action="apply"]');

    expect(applied).toEqual([]);
    expect(dismissals).toBe(1);
  });

  it('moves between months across the year end', () => {
    click('[aria-label="Mes siguiente"]');

    expect(element('[data-date="2027-01-01"]')).not.toBeNull();
  });
});
