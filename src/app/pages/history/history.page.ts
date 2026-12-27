import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  IonContent,
  IonDatetime,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  chevronDownOutline,
  chevronForwardOutline,
  closeOutline,
  shareOutline
} from 'ionicons/icons';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

import { WorkCenterSelectorComponent } from '../../components/work-center-selector/work-center-selector.component';
import { buildExportSheet } from './history-export-sheet.util';
import { parseFilterDateTime } from './history-filter-datetime.util';
import { filterSessionsByStartDateRange } from './history-range-filter.util';
import {
  extractLocalDateKey,
  filterSessionsBySpecificDates,
  formatSelectedSpecificDates
} from './history-specific-date-filter.util';
import { DateSelection, HistoryDatesSheetComponent } from './history-dates-sheet.component';
import { HistorySortDirection, sortSessionsByStartDate } from './history-session-sort.util';
import {
  MONTH_NAMES,
  MonthPeriod,
  formatDuration,
  formatShortDay,
  groupSessionsByMonth,
  monthPeriodRange,
  toMinutes
} from './history-view.util';
import { WorkSession } from '../../models/work-session';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import {
  countLocalDaysBetween,
  localDateTimeToIso,
  toLocalDateTimeString
} from '../../utils/local-datetime.util';

// Rejection message used by @capacitor/share on Android and iOS when the sheet is dismissed.
const SHARE_CANCELED_MESSAGE = 'Share canceled';

const WEEKDAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

type HistoryFilter =
  | { kind: 'all' }
  | { kind: MonthPeriod | 'range'; from: string; to: string }
  | { kind: 'days'; days: string[] };
type PeriodChip = 'all' | MonthPeriod;

type EditFormGroup = FormGroup<{
  start: FormControl<string>;
  end: FormControl<string>;
  hourlyRate: FormControl<string>;
}>;

@Component({
  selector: 'app-history-page',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    WorkCenterSelectorComponent,
    HistoryDatesSheetComponent,
    IonContent,
    IonDatetime,
    IonHeader,
    IonIcon,
    IonModal,
    IonTitle,
    IonToolbar
  ],
  templateUrl: './history.page.html',
  styleUrl: './history.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HistoryPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly preferences = inject(PreferencesService);
  private readonly sessionsStore = inject(SessionsStoreService);
  private actionMessageTimeoutId: ReturnType<typeof setTimeout> | null = null;

  protected readonly periodChips: readonly { id: PeriodChip; label: string }[] = [
    { id: 'all', label: 'Todo' },
    { id: 'this-month', label: 'Este mes' },
    { id: 'last-month', label: 'Mes pasado' }
  ];
  protected readonly filter = signal<HistoryFilter>({ kind: 'all' });
  protected readonly sortDirection = signal<HistorySortDirection>('desc');
  protected readonly datesSheetOpen = signal(false);
  protected readonly exportSheetOpen = signal(false);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly actionMessage = signal<string | null>(null);
  protected readonly exportingPdf = signal(false);
  protected readonly exportingExcel = signal(false);
  protected readonly confirmingDelete = signal(false);
  protected readonly deleteError = signal<string | null>(null);
  protected readonly editModalOpen = signal(false);
  protected readonly editingSessionId = signal<string | null>(null);
  protected readonly editStartModalOpen = signal(false);
  protected readonly editEndModalOpen = signal(false);
  protected readonly editStartDraft = signal<string | null>(null);
  protected readonly editEndDraft = signal<string | null>(null);
  protected readonly savingEdit = signal(false);
  protected readonly editModalError = signal<string | null>(null);

  protected readonly editBusy = computed(() => this.savingEdit() || this.deletingId() !== null);
  private readonly cancelDeleteButton = viewChild<ElementRef<HTMLButtonElement>>('cancelDeleteButton');

  protected readonly editForm: EditFormGroup = this.fb.group({
    start: this.fb.control('', Validators.required),
    end: this.fb.control('', Validators.required),
    hourlyRate: this.fb.control('0.00', {
      validators: [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]
    })
  });

  protected readonly sessions = computed(() => this.sessionsStore.sessions());
  protected readonly workCenters = computed(() => this.preferences.workCenters());
  protected readonly hasMultipleWorkCenters = computed(() => this.workCenters().length > 1);
  protected readonly activeWorkCenterId = computed(() => this.preferences.activeWorkCenterId());
  protected readonly activeWorkCenterName = computed(
    () => this.preferences.activeWorkCenter()?.name ?? 'Sin centro activo'
  );
  protected readonly sessionsByActiveCenter = computed(() =>
    this.sessions().filter((session) => session.workCenterId === this.activeWorkCenterId())
  );
  protected readonly workedDays = computed<ReadonlySet<string>>(
    () =>
      new Set(
        this.sessionsByActiveCenter()
          .map((session) => extractLocalDateKey(session.startIso))
          .filter((key): key is string => key !== null)
      )
  );
  protected readonly filteredSessions = computed(() => {
    const sessions = this.sessionsByActiveCenter();
    const filter = this.filter();
    const matches =
      filter.kind === 'days'
        ? filterSessionsBySpecificDates(sessions, filter.days)
        : filter.kind === 'all'
          ? filterSessionsByStartDateRange(sessions, '', '')
          : filterSessionsByStartDateRange(sessions, filter.from, filter.to);

    return sortSessionsByStartDate(matches, this.sortDirection());
  });
  protected readonly hasSessions = computed(() => this.filteredSessions().length > 0);
  protected readonly totalHours = computed(() =>
    this.round2(this.filteredSessions().reduce((sum, session) => sum + session.durationHours, 0))
  );
  protected readonly totalIncome = computed(() =>
    this.round2(this.filteredSessions().reduce((sum, session) => sum + session.totalIncome, 0))
  );
  // Summed in whole minutes so two-decimal hours do not drift (3 × 8.33 h is 25 h, not 24 h 59 min).
  protected readonly totalDuration = computed(() =>
    formatDuration(
      this.filteredSessions().reduce((sum, session) => sum + toMinutes(session.durationHours), 0) /
        60
    )
  );
  protected readonly countLabel = computed(() => {
    const count = this.filteredSessions().length;
    return count === 1 ? '1 jornada' : `${count} jornadas`;
  });
  protected readonly monthGroups = computed(() =>
    groupSessionsByMonth(this.filteredSessions()).map((group) => ({
      key: group.key,
      name: group.name,
      summary: `${formatDuration(group.minutes / 60)} · ${this.formatCurrency(group.income)}`,
      rows: group.sessions.map((session) => this.toRow(session))
    }))
  );
  protected readonly dateSelection = computed<DateSelection | null>(() => {
    const filter = this.filter();
    if (filter.kind === 'days') {
      return { mode: 'days', days: filter.days };
    }

    return filter.kind === 'range' ? { mode: 'range', days: [filter.from, filter.to] } : null;
  });
  protected readonly datesChipLabel = computed(() => {
    const selection = this.dateSelection();
    if (!selection) {
      return 'Fechas';
    }

    const [first, last] = selection.days;
    if (selection.mode === 'days') {
      return selection.days.length === 1 ? '1 día' : `${selection.days.length} días`;
    }

    return first === last
      ? formatShortDay(first)
      : `${formatShortDay(first)} – ${formatShortDay(last)}`;
  });

  private readonly timeFormatter = new Intl.DateTimeFormat('es', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  constructor() {
    addIcons({
      'chevron-down-outline': chevronDownOutline,
      'chevron-forward-outline': chevronForwardOutline,
      'close-outline': closeOutline,
      'share-outline': shareOutline
    });

    // The confirmation replaces the button that had focus.
    effect(() => this.cancelDeleteButton()?.nativeElement.focus());

    void this.loadData();

    this.destroyRef.onDestroy(() => {
      this.clearActionMessageTimer();
    });
  }

  protected selectPeriod(period: PeriodChip): void {
    this.filter.set(
      period === 'all'
        ? { kind: 'all' }
        : { kind: period, ...monthPeriodRange(period, new Date()) }
    );
  }

  protected applyDates(selection: DateSelection): void {
    this.filter.set(
      selection.mode === 'days'
        ? { kind: 'days', days: selection.days }
        : { kind: 'range', from: selection.days[0], to: selection.days[1] }
    );
    this.datesSheetOpen.set(false);
  }

  protected clearDates(): void {
    this.selectPeriod('all');
    this.datesSheetOpen.set(false);
  }

  protected toggleSortDirection(): void {
    this.sortDirection.update((direction) => (direction === 'desc' ? 'asc' : 'desc'));
  }

  protected formatTimeRange(session: WorkSession): string {
    const start = this.timeFormatter.format(new Date(session.startIso));
    const end = this.timeFormatter.format(new Date(session.endIso));
    return `${start} – ${end}`;
  }

  protected dayChangeNote(session: WorkSession): string {
    const extraDays = this.extraDays(session);
    if (extraDays <= 0) {
      return '';
    }

    return extraDays === 1 ? 'Termina al día siguiente' : `Termina ${extraDays} días después`;
  }

  protected formatCurrency(value: number): string {
    return `$${value.toFixed(2)}`;
  }

  protected currentFilterSummary(): string {
    const filter = this.filter();
    if (filter.kind === 'days') {
      return `Fechas específicas: ${formatSelectedSpecificDates(filter.days)}`;
    }

    const from = filter.kind === 'all' ? '' : filter.from;
    const to = filter.kind === 'all' ? '' : filter.to;
    return `${this.formatFilterBound(from)} - ${this.formatFilterBound(to)}`;
  }

  protected exportFromSheet(kind: 'pdf' | 'excel'): void {
    this.exportSheetOpen.set(false);
    void (kind === 'pdf' ? this.exportPdf() : this.exportExcel());
  }

  protected async onWorkCenterSelectionChange(selectedCenterId: string): Promise<void> {
    const trimmedCenterId = selectedCenterId.trim();
    if (!trimmedCenterId || trimmedCenterId === this.activeWorkCenterId()) {
      return;
    }

    try {
      await this.preferences.setActiveWorkCenter(trimmedCenterId);
      this.setActionMessage(null);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo cambiar el centro activo.';
      this.setActionMessage(fallback);
    }
  }

  protected openEditModal(session: WorkSession): void {
    const start = toLocalDateTimeString(session.startIso) ?? '';
    const end = toLocalDateTimeString(session.endIso) ?? '';

    if (this.editBusy()) {
      return;
    }

    this.editModalError.set(null);
    this.confirmingDelete.set(false);
    this.deleteError.set(null);
    this.editingSessionId.set(session.id);
    this.editStartDraft.set(start);
    this.editEndDraft.set(end);
    this.editForm.reset({
      start,
      end,
      hourlyRate: session.hourlyRate.toFixed(2)
    });
    this.editForm.markAsPristine();
    this.editForm.markAsUntouched();
    this.editModalOpen.set(true);
  }

  protected closeEditModal(): void {
    if (!this.editBusy()) {
      this.resetEditModal();
    }
  }

  /** Blocks backdrop, gesture and back button dismissal while a write is in progress. */
  protected readonly canDismissEdit = async (): Promise<boolean> => !this.editBusy();

  protected askDelete(): void {
    if (this.editBusy()) {
      return;
    }

    this.deleteError.set(null);
    this.confirmingDelete.set(true);
  }

  protected cancelDelete(): void {
    if (this.editBusy()) {
      return;
    }

    this.deleteError.set(null);
    this.confirmingDelete.set(false);
  }

  protected async confirmDelete(): Promise<void> {
    const id = this.editingSessionId();
    if (!id || this.editBusy()) {
      return;
    }

    this.deletingId.set(id);
    this.deleteError.set(null);
    this.setActionMessage(null);

    try {
      await this.sessionsStore.remove(id);
      this.setActionMessage('Sesión eliminada.', 3200);
      this.resetEditModal();
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo eliminar la sesión.';
      this.deleteError.set(fallback);
    } finally {
      this.deletingId.set(null);
    }
  }

  private resetEditModal(): void {
    this.editModalError.set(null);
    this.confirmingDelete.set(false);
    this.deleteError.set(null);
    this.editModalOpen.set(false);
    this.editingSessionId.set(null);
    this.editStartModalOpen.set(false);
    this.editEndModalOpen.set(false);
    this.editStartDraft.set(null);
    this.editEndDraft.set(null);
    this.editForm.reset({ start: '', end: '', hourlyRate: '0.00' });
  }

  protected openEditDateModal(field: 'start' | 'end'): void {
    if (field === 'start') {
      this.editStartDraft.set(
        this.editForm.controls.start.value || toLocalDateTimeString(new Date()) || ''
      );
      this.editStartModalOpen.set(true);
      return;
    }

    this.editEndDraft.set(
      this.editForm.controls.end.value ||
        toLocalDateTimeString(new Date(Date.now() + 2 * 60 * 60 * 1000)) ||
        ''
    );
    this.editEndModalOpen.set(true);
  }

  protected closeEditDateModal(field: 'start' | 'end'): void {
    if (field === 'start') {
      this.editStartModalOpen.set(false);
      return;
    }

    this.editEndModalOpen.set(false);
  }

  protected onEditDateSelection(field: 'start' | 'end', value: string | string[] | null | undefined): void {
    if (typeof value !== 'string' || !value) {
      return;
    }

    if (field === 'start') {
      this.editStartDraft.set(value);
      return;
    }

    this.editEndDraft.set(value);
  }

  protected applyEditDateSelection(field: 'start' | 'end'): void {
    const value = toLocalDateTimeString(
      (field === 'start' ? this.editStartDraft() : this.editEndDraft()) ?? ''
    );
    if (!value) {
      return;
    }

    this.editForm.controls[field].setValue(value);
    this.editForm.controls[field].markAsTouched();
    this.editForm.controls[field].markAsDirty();
    this.closeEditDateModal(field);
  }

  protected editDateButtonLabel(field: 'start' | 'end'): string {
    const date = new Date(this.editForm.controls[field].value);
    if (!Number.isFinite(date.getTime())) {
      return 'Seleccionar';
    }

    const month = MONTH_NAMES[date.getMonth()].slice(0, 3);
    return `${date.getDate()} ${month} ${date.getFullYear()}, ${this.timeFormatter.format(date)}`;
  }

  protected editTotal(): string {
    const { start, end, hourlyRate } = this.editForm.getRawValue();
    const hours = (new Date(end).getTime() - new Date(start).getTime()) / 3_600_000;
    const rate = Number(hourlyRate);
    if (!(hours > 0) || !(rate >= 0)) {
      return '—';
    }

    return `${formatDuration(hours)} · ${this.formatCurrency(this.round2(this.round2(hours) * rate))}`;
  }

  protected async saveEdition(): Promise<void> {
    if (this.editBusy()) {
      return;
    }

    this.editModalError.set(null);

    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      this.editModalError.set('Revisa los datos de la sesión: las fechas y una tarifa válida son obligatorias.');
      return;
    }

    const id = this.editingSessionId();
    if (!id) {
      return;
    }

    const formValue = this.editForm.getRawValue();
    const startIso = localDateTimeToIso(formValue.start);
    const endIso = localDateTimeToIso(formValue.end);
    const hourlyRate = Number(formValue.hourlyRate);

    if (!startIso || !endIso || !Number.isFinite(hourlyRate) || hourlyRate < 0) {
      this.editModalError.set('No se pudo guardar. Revisa los datos de la sesión.');
      return;
    }

    const startTime = new Date(startIso).getTime();
    const endTime = new Date(endIso).getTime();
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
      this.editModalError.set('La fecha y hora de salida debe ser posterior a la de entrada.');
      return;
    }

    this.savingEdit.set(true);
    this.setActionMessage(null);

    try {
      await this.sessionsStore.update(id, startIso, endIso, hourlyRate);
      this.setActionMessage('Sesión actualizada correctamente.', 3200);
      this.resetEditModal();
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo actualizar la sesión.';
      this.editModalError.set(fallback);
    } finally {
      this.savingEdit.set(false);
    }
  }

  protected async exportPdf(): Promise<void> {
    const rows = this.filteredSessions();
    if (!rows.length || this.exportingPdf()) {
      return;
    }

    this.exportingPdf.set(true);
    this.setActionMessage(null);

    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const filterSummary = this.currentFilterSummary();

      doc.setFillColor(20, 96, 125);
      doc.rect(32, 34, 531, 18, 'F');

      doc.setTextColor(15, 23, 42);
      doc.setFontSize(34);
      doc.setFont('helvetica', 'bold');
      doc.text('Reporte de Jornadas Laborales', 32, 96);

      doc.setFontSize(18);
      doc.setFont('helvetica', 'normal');
      doc.text(`Filtrado: ${filterSummary}`, 32, 128);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(28);
      doc.text('Resumen', 32, 188);

      this.drawSummaryCard(doc, 32, 210, 'Total Horas', `${this.totalHours().toFixed(2)} hrs`);
      this.drawSummaryCard(doc, 300, 210, 'Ganancias Totales', this.formatCurrency(this.totalIncome()));

      autoTable(doc, {
        startY: 318,
        head: [['Fecha', 'Inicio', 'Fin', 'Tarifa', 'Horas', 'Total']],
        body: rows.map((session) => [
          this.formatDateForPdf(session.startIso),
          this.formatTimeForPdf(session.startIso),
          this.formatEndTimeForExport(session),
          `$${session.hourlyRate.toFixed(2)}/hr`,
          session.durationHours.toFixed(2),
          this.formatCurrency(session.totalIncome)
        ]),
        theme: 'striped',
        styles: {
          fontSize: 12,
          cellPadding: 8,
          textColor: [15, 23, 42]
        },
        headStyles: {
          fillColor: [20, 96, 125],
          textColor: [255, 255, 255],
          fontStyle: 'bold'
        }
      });

      const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 700;
      doc.setFontSize(12);
      doc.setTextColor(107, 114, 128);
      doc.text('Generado por Mi App de Horas', 200, finalY + 36);
      doc.text(`Fecha de generacion: ${this.formatDateForPdf(new Date().toISOString())}`, 200, finalY + 56);

      const filename = this.buildExportFilename('pdf');
      const completed = await this.savePdf(doc, filename);
      this.setActionMessage(
        completed ? 'PDF exportado correctamente.' : 'Exportación cancelada.',
        3200
      );
    } catch (error) {
      console.error('No se pudo exportar el PDF', error);
      this.setActionMessage('No se pudo exportar el PDF.');
    } finally {
      this.exportingPdf.set(false);
    }
  }

  protected async exportExcel(): Promise<void> {
    const rows = this.filteredSessions();
    if (!rows.length || this.exportingExcel()) {
      return;
    }

    this.exportingExcel.set(true);
    this.setActionMessage(null);

    try {
      const workbook = XLSX.utils.book_new();
      const worksheet = buildExportSheet({
        filterSummary: this.currentFilterSummary(),
        totalHours: this.totalHours(),
        totalIncome: this.totalIncome(),
        rows: rows.map((session) => ({
          date: this.formatDateForPdf(session.startIso),
          start: this.formatTimeForPdf(session.startIso),
          end: this.formatEndTimeForExport(session),
          hourlyRate: session.hourlyRate,
          hours: session.durationHours,
          income: session.totalIncome
        }))
      });

      XLSX.utils.book_append_sheet(workbook, worksheet, 'Reporte Jornadas');

      const filename = this.buildExportFilename('xlsx');
      const completed = await this.saveExcel(workbook, filename);
      this.setActionMessage(
        completed ? 'Excel exportado correctamente.' : 'Exportación cancelada.',
        3200
      );
    } catch (error) {
      console.error('No se pudo exportar el Excel', error);
      this.setActionMessage('No se pudo exportar el Excel.');
    } finally {
      this.exportingExcel.set(false);
    }
  }

  private async loadData(): Promise<void> {
    try {
      await Promise.all([this.sessionsStore.ensureLoaded(), this.preferences.ensureLoaded()]);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudieron cargar los datos.';
      this.setActionMessage(fallback);
    }
  }

  private formatFilterBound(key: string): string {
    const timestamp = parseFilterDateTime(key);
    if (timestamp === null) {
      return 'Sin límite';
    }

    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(new Date(timestamp));
  }

  private toRow(session: WorkSession) {
    const start = new Date(session.startIso);
    const end = new Date(session.endIso);
    const note = this.dayChangeNote(session);
    const hours = formatDuration(session.durationHours);
    const income = this.formatCurrency(session.totalIncome);
    const date = `${start.getDate()} de ${MONTH_NAMES[start.getMonth()]} de ${start.getFullYear()}`;
    const times = `${this.timeFormatter.format(start)} a ${this.timeFormatter.format(end)}`;

    return {
      session,
      day: start.getDate(),
      weekday: WEEKDAY_NAMES[start.getDay()],
      range: this.formatTimeRange(session),
      note,
      hours,
      income,
      label: [`Editar jornada del ${date}`, times, note.toLowerCase(), hours, income]
        .filter(Boolean)
        .join(', ')
    };
  }

  private buildExportFilename(extension: 'pdf' | 'xlsx'): string {
    const today = new Date().toISOString().slice(0, 10);
    const userNameSegment = this.toFileNameSegment(this.preferences.userName());
    const workCenterSegment = this.toFileNameSegment(this.activeWorkCenterName());
    return `reporte-jornadas-${userNameSegment}-${workCenterSegment}-${today}.${extension}`;
  }

  private toFileNameSegment(value: string): string {
    const normalized = value
      .trim()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return normalized || 'usuario';
  }

  private async savePdf(doc: jsPDF, filename: string): Promise<boolean> {
    const platform = Capacitor.getPlatform();
    if (platform === 'web') {
      doc.save(filename);
      return true;
    }

    const bytes = doc.output('arraybuffer');
    const base64Data = this.arrayBufferToBase64(bytes);
    const { uri } = await Filesystem.writeFile({
      path: `exports/${filename}`,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true
    });

    return this.shareFile('Reporte PDF', uri);
  }

  private async saveExcel(workbook: XLSX.WorkBook, filename: string): Promise<boolean> {
    const platform = Capacitor.getPlatform();
    if (platform === 'web') {
      XLSX.writeFile(workbook, filename);
      return true;
    }

    const base64Data = XLSX.write(workbook, { bookType: 'xlsx', type: 'base64' });
    const { uri } = await Filesystem.writeFile({
      path: `exports/${filename}`,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true
    });

    return this.shareFile('Reporte Excel', uri);
  }

  /** Resolves to false when the user closes the share sheet, which is not a failure. */
  private async shareFile(title: string, uri: string): Promise<boolean> {
    const canShare = await Share.canShare();
    if (!canShare.value) {
      return true;
    }

    try {
      await Share.share({
        title,
        text: 'Te comparto el reporte de jornadas filtradas.',
        files: [uri]
      });
      return true;
    } catch (error) {
      if (error instanceof Error && error.message === SHARE_CANCELED_MESSAGE) {
        return false;
      }
      throw error;
    }
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return btoa(binary);
  }

  private drawSummaryCard(doc: jsPDF, x: number, y: number, title: string, value: string): void {
    doc.setFillColor(236, 247, 252);
    doc.setDrawColor(20, 96, 125);
    doc.roundedRect(x, y, 262, 86, 12, 12, 'FD');

    doc.setTextColor(17, 24, 39);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(17);
    doc.text(title, x + 18, y + 34);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(23);
    doc.text(value, x + 18, y + 64);
  }

  private formatDateForPdf(iso: string): string {
    const date = new Date(iso);
    const day = `${date.getDate()}`.padStart(2, '0');
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const year = `${date.getFullYear()}`.slice(-2);
    return `${day}/${month}/${year}`;
  }

  private formatTimeForPdf(iso: string): string {
    const date = new Date(iso);
    const hours = `${date.getHours()}`.padStart(2, '0');
    const minutes = `${date.getMinutes()}`.padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  private formatEndTimeForExport(session: WorkSession): string {
    return `${this.formatTimeForPdf(session.endIso)}${this.formatDayChange(session)}`;
  }

  /** Suffix for sessions that end on a later day, such as ' (+1 día)'; empty otherwise. */
  private formatDayChange(session: WorkSession): string {
    const extraDays = this.extraDays(session);
    return extraDays > 0 ? ` (+${extraDays} ${extraDays === 1 ? 'día' : 'días'})` : '';
  }

  private extraDays(session: WorkSession): number {
    return countLocalDaysBetween(new Date(session.startIso), new Date(session.endIso));
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private setActionMessage(message: string | null, autoClearMs = 0): void {
    this.clearActionMessageTimer();
    this.actionMessage.set(message);

    if (!message || autoClearMs <= 0) {
      return;
    }

    this.actionMessageTimeoutId = setTimeout(() => {
      this.actionMessage.set(null);
      this.actionMessageTimeoutId = null;
    }, autoClearMs);
  }

  private clearActionMessageTimer(): void {
    if (this.actionMessageTimeoutId === null) {
      return;
    }

    clearTimeout(this.actionMessageTimeoutId);
    this.actionMessageTimeoutId = null;
  }

}
