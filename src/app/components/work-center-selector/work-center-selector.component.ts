import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { WorkCenter } from '../../models/work-center';
import { BackButtonEvent, OVERLAY_BACK_PRIORITY } from '../../utils/back-button-event';

let nextSelectorId = 0;

@Component({
  selector: 'app-work-center-selector',
  imports: [CommonModule],
  templateUrl: './work-center-selector.component.html',
  styleUrl: './work-center-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.compact]': 'compact()', '(document:ionBackButton)': 'onBackButton($event)' }
})
export class WorkCenterSelectorComponent {
  readonly label = input('Centro activo');
  readonly selectedCenterId = input('');
  readonly selectedCenterName = input('Sin centro activo');
  readonly workCenters = input<readonly WorkCenter[]>([]);
  readonly disabled = input(false);
  readonly missing = input(false);
  /** Plain text trigger, for pages that show the center as a secondary line. */
  readonly compact = input(false);
  readonly selectionChange = output<string>();

  protected readonly isOpen = signal(false);
  protected readonly dialogId = `work-center-selector-dialog-${nextSelectorId++}`;
  protected readonly titleId = `${this.dialogId}-title`;
  protected readonly selectedSummary = computed(() => {
    const activeCenter = this.workCenters().find((center) => center.id === this.selectedCenterId());
    return activeCenter?.name ?? this.selectedCenterName();
  });

  protected toggle(): void {
    if (this.disabled() || this.workCenters().length < 2) {
      return;
    }

    this.isOpen.update((value) => !value);
  }

  protected close(): void {
    this.isOpen.set(false);
  }

  protected onBackButton(event: Event): void {
    if (this.isOpen()) {
      (event as BackButtonEvent).detail.register(OVERLAY_BACK_PRIORITY, () => this.close());
    }
  }

  protected onOverlayKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      return;
    }

    event.preventDefault();
    this.close();
  }

  protected selectCenter(centerId: string): void {
    this.close();

    if (!centerId || centerId === this.selectedCenterId()) {
      return;
    }

    this.selectionChange.emit(centerId);
  }

  protected isSelected(centerId: string): boolean {
    return this.selectedCenterId() === centerId;
  }
}
