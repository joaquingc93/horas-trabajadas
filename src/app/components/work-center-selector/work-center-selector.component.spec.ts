import { ComponentFixture, TestBed } from '@angular/core/testing';

import { WorkCenter } from '../../models/work-center';
import { WorkCenterSelectorComponent } from './work-center-selector.component';

describe('WorkCenterSelectorComponent', () => {
  let fixture: ComponentFixture<WorkCenterSelectorComponent>;
  let component: WorkCenterSelectorComponent;

  const workCenters: WorkCenter[] = [
    { id: 'north', name: 'Centro Norte', createdAtIso: '2026-03-10T08:00:00.000Z' },
    { id: 'south', name: 'Centro Sur', createdAtIso: '2026-03-11T08:00:00.000Z' }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkCenterSelectorComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(WorkCenterSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('workCenters', workCenters);
    fixture.componentRef.setInput('selectedCenterId', 'north');
    fixture.componentRef.setInput('selectedCenterName', 'Centro Norte');
    fixture.detectChanges();
  });

  it('opens the custom sheet with available centers', () => {
    const trigger = fixture.nativeElement.querySelector('.selector-trigger') as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('.selector-option-copy strong') as NodeListOf<HTMLElement>
    ).map((element) => element.textContent?.trim());

    expect(options).toEqual(['Centro Norte', 'Centro Sur']);
  });

  it('emits a new center selection and closes the sheet', () => {
    const emittedCenters: string[] = [];
    component.selectionChange.subscribe((centerId) => emittedCenters.push(centerId));

    const trigger = fixture.nativeElement.querySelector('.selector-trigger') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const options = fixture.nativeElement.querySelectorAll('.selector-option') as NodeListOf<HTMLButtonElement>;
    options[1].click();
    fixture.detectChanges();

    expect(emittedCenters).toEqual(['south']);
    expect(fixture.nativeElement.querySelector('.selector-sheet')).toBeNull();
  });

  it('closes the open sheet with the Android Back button', () => {
    const handlers: (() => void)[] = [];
    const pressBack = (): boolean =>
      document.dispatchEvent(
        new CustomEvent('ionBackButton', {
          detail: { register: (_priority: number, handler: () => void) => handlers.push(handler) }
        })
      );

    pressBack();
    expect(handlers).toHaveLength(0);

    (fixture.nativeElement.querySelector('.selector-trigger') as HTMLButtonElement).click();
    pressBack();
    handlers[0]();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.selector-sheet')).toBeNull();
  });
});
