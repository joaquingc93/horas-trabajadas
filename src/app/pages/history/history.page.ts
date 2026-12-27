import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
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
  businessOutline,
  calendarOutline,
  cashOutline,
  createOutline,
  documentTextOutline,
  listOutline,
  timeOutline,
  trashOutline
} from 'ionicons/icons';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

import { WorkCenterSelectorComponent } from '../../components/work-center-selector/work-center-selector.component';
import { buildExportSheet } from './history-export-sheet.util';
import { normalizeFilterDateTimeValue, parseFilterDateTime } from './history-filter-datetime.util';
import { filterSessionsByStartDateRange } from './history-range-filter.util';
import {
  extractLocalDateKey,
  filterSessionsBySpecificDates,
  formatSelectedSpecificDates,
  formatSpecificDateShort
} from './history-specific-date-filter.util';
import { HistorySortDirection, sortSessionsByStartDate } from './history-session-sort.util';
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

type HistoryFilterMode = 'range' | 'specific-dates';
type WorkSessionDateHighlight = {
  date: string;
  textColor: string;
  backgroundColor: string;
  border: string;
};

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

  protected readonly filterFrom = signal('');
  protected readonly filterTo = signal('');
  protected readonly filterMode = signal<HistoryFilterMode>('range');
  protected readonly sortDirection = signal<HistorySortDirection>('desc');
  protected readonly selectedSpecificDates = signal<string[]>([]);
  protected readonly specificDateModalOpen = signal(false);
  protected readonly specificDateDraft = signal<string[]>([]);
  protected readonly filterFromModalOpen = signal(false);
  protected readonly filterToModalOpen = signal(false);
  protected readonly filterFromDraft = signal<string | null>(null);
  protected readonly filterToDraft = signal<string | null>(null);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly actionMessage = signal<string | null>(null);
  protected readonly exportingPdf = signal(false);
  protected readonly exportingExcel = signal(false);
  protected readonly deleteModalOpen = signal(false);
  protected readonly pendingDeleteSession = signal<WorkSession | null>(null);
  protected readonly deleteAcknowledged = signal(false);
  protected readonly deleteModalError = signal<string | null>(null);
  protected readonly editModalOpen = signal(false);
  protected readonly editingSessionId = signal<string | null>(null);
  protected readonly editStartModalOpen = signal(false);
  protected readonly editEndModalOpen = signal(false);
  protected readonly editStartDraft = signal<string | null>(null);
  protected readonly editEndDraft = signal<string | null>(null);
  protected readonly savingEdit = signal(false);
  protected readonly editModalError = signal<string | null>(null);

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
  protected readonly hasSelectedSpecificDates = computed(() => this.selectedSpecificDates().length > 0);
  protected readonly selectedSpecificDatesSummary = computed(() => formatSelectedSpecificDates(this.selectedSpecificDates()));
  protected readonly workSessionDateHighlights = computed<WorkSessionDateHighlight[]>(() => {
    const workedDateKeys = new Set<string>();

    this.sessionsByActiveCenter().forEach((session) => {
      const dateKey = extractLocalDateKey(session.startIso);
      if (dateKey !== null) {
        workedDateKeys.add(dateKey);
      }
    });

    return Array.from(workedDateKeys)
      .sort()
      .map((date) => ({
        date,
        textColor: '#4c1d95',
        backgroundColor: '#ddd6fe',
        border: '1px solid #a78bfa'
      }));
  });
  protected readonly filteredSessions = computed(() => {
    const sessions = this.sessionsByActiveCenter();
    const filteredSessions =
      this.filterMode() === 'specific-dates'
        ? filterSessionsBySpecificDates(sessions, this.selectedSpecificDates())
        : filterSessionsByStartDateRange(sessions, this.filterFrom(), this.filterTo());

    return sortSessionsByStartDate(filteredSessions, this.sortDirection());
  });
  protected readonly hasSessions = computed(() => this.filteredSessions().length > 0);
  protected readonly totalHours = computed(() =>
    this.round2(this.filteredSessions().reduce((sum, session) => sum + session.durationHours, 0))
  );
  protected readonly totalIncome = computed(() =>
    this.round2(this.filteredSessions().reduce((sum, session) => sum + session.totalIncome, 0))
  );
  protected readonly deletingPendingSession = computed(() => {
    const pendingSession = this.pendingDeleteSession();
    return pendingSession ? this.deletingId() === pendingSession.id : false;
  });
  protected readonly canConfirmDelete = computed(() => {
    const hasPendingSession = !!this.pendingDeleteSession();
    return hasPendingSession && this.deleteAcknowledged() && !this.deletingPendingSession();
  });

  private readonly dateLabelFormatter = new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: 'short'
  });
  private readonly weekdayFormatter = new Intl.DateTimeFormat('es', { weekday: 'short' });
  private readonly timeFormatter = new Intl.DateTimeFormat('es', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  constructor() {
    addIcons({
        'business-outline': businessOutline,
        'calendar-outline': calendarOutline,
        'time-outline': timeOutline,
        'cash-outline': cashOutline,
        'document-text-outline': documentTextOutline,
      'list-outline': listOutline,
      'create-outline': createOutline,
      'trash-outline': trashOutline
    });

    void this.loadData();

    this.destroyRef.onDestroy(() => {
      this.clearActionMessageTimer();
    });
  }

  protected openFilterModal(field: 'from' | 'to'): void {
    if (this.filterMode() !== 'range') {
      return;
    }

    const currentValue = normalizeFilterDateTimeValue(field === 'from' ? this.filterFrom() : this.filterTo());

    if (field === 'from') {
      this.filterFromDraft.set(currentValue);
      this.filterFromModalOpen.set(true);
      return;
    }

    this.filterToDraft.set(currentValue);
    this.filterToModalOpen.set(true);
  }

  protected closeFilterModal(field: 'from' | 'to'): void {
    if (field === 'from') {
      this.filterFromModalOpen.set(false);
      return;
    }

    this.filterToModalOpen.set(false);
  }

  protected onFilterDateSelection(
    field: 'from' | 'to',
    value: string | string[] | null | undefined
  ): void {
    const selectedValue = normalizeFilterDateTimeValue(value);

    if (field === 'from') {
      this.filterFromDraft.set(selectedValue);
      return;
    }

    this.filterToDraft.set(selectedValue);
  }

  protected applyFilterDate(field: 'from' | 'to'): void {
    if (field === 'from') {
      this.filterFrom.set(normalizeFilterDateTimeValue(this.filterFromDraft()) ?? '');
      this.closeFilterModal('from');
      return;
    }

    this.filterTo.set(normalizeFilterDateTimeValue(this.filterToDraft()) ?? '');
    this.closeFilterModal('to');
  }

  protected clearFilterDate(field: 'from' | 'to'): void {
    if (field === 'from') {
      this.filterFrom.set('');
      this.filterFromDraft.set(null);
      this.closeFilterModal('from');
      return;
    }

    this.filterTo.set('');
    this.filterToDraft.set(null);
    this.closeFilterModal('to');
  }

  protected setFilterMode(mode: HistoryFilterMode): void {
    this.filterMode.set(mode);
  }

  protected isFilterModeSelected(mode: HistoryFilterMode): boolean {
    return this.filterMode() === mode;
  }

  protected setSortDirection(direction: HistorySortDirection): void {
    this.sortDirection.set(direction);
  }

  protected isSortDirectionSelected(direction: HistorySortDirection): boolean {
    return this.sortDirection() === direction;
  }

  protected openSpecificDateModal(): void {
    this.specificDateDraft.set([...this.selectedSpecificDates()]);
    this.specificDateModalOpen.set(true);
  }

  protected closeSpecificDateModal(): void {
    this.specificDateModalOpen.set(false);
  }

  protected onSpecificDateSelection(value: string | string[] | null | undefined): void {
    this.specificDateDraft.set(this.normalizeSpecificDateValues(value));
  }

  protected applySpecificDates(): void {
    this.selectedSpecificDates.set([...this.specificDateDraft()].sort());
    this.closeSpecificDateModal();
  }

  protected removeSpecificDate(value: string): void {
    this.selectedSpecificDates.update((currentDates) => currentDates.filter((currentValue) => currentValue !== value));
  }

  protected formatSpecificDateChip(value: string): string {
    return formatSpecificDateShort(value);
  }

  protected clearSpecificDates(): void {
    this.selectedSpecificDates.set([]);
    this.specificDateDraft.set([]);
  }

  protected filterButtonLabel(field: 'from' | 'to'): string {
    const value = field === 'from' ? this.filterFrom() : this.filterTo();
    const timestamp = this.parseDateTime(value);
    if (timestamp === null) {
      return 'Sin límite';
    }

    const date = new Date(timestamp);

    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(date);
  }

  protected formatDateLabel(iso: string): string {
    const date = new Date(iso);
    return this.capitalize(this.dateLabelFormatter.format(date));
  }

  protected formatWeekDay(iso: string): string {
    const date = new Date(iso);
    return this.capitalize(this.weekdayFormatter.format(date).replace('.', ''));
  }

  protected formatYear(iso: string): string {
    return `${new Date(iso).getFullYear()}`;
  }

  protected formatTimeRange(session: WorkSession): string {
    const start = new Date(session.startIso);
    const end = new Date(session.endIso);
    const range = `${this.timeFormatter.format(start)} - ${this.timeFormatter.format(end)}`;
    return `${range}${this.formatDayChange(session)}`;
  }

  protected formatHours(value: number): string {
    return `${value.toFixed(2)} h`;
  }

  protected formatCurrency(value: number): string {
    return `$${value.toFixed(2)}`;
  }

  protected emptyStateMessage(): string {
    if (this.filterMode() === 'specific-dates' && !this.hasSelectedSpecificDates()) {
      return 'Selecciona una o más fechas específicas para ver jornadas.';
    }

    if (this.filterMode() === 'specific-dates') {
      return 'No hay registros para las fechas seleccionadas.';
    }

    return 'No hay registros en el rango seleccionado.';
  }

  protected currentFilterSummary(): string {
    if (this.filterMode() === 'specific-dates') {
      return `Fechas específicas: ${this.selectedSpecificDatesSummary()}`;
    }

    return `${this.filterButtonLabel('from')} - ${this.filterButtonLabel('to')}`;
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

  protected trackById(_: number, session: WorkSession): string {
    return session.id;
  }

  protected openDeleteModal(session: WorkSession): void {
    if (this.deletingId()) {
      return;
    }

    this.deleteModalError.set(null);
    this.pendingDeleteSession.set(session);
    this.deleteAcknowledged.set(false);
    this.deleteModalOpen.set(true);
  }

  protected onDeleteAcknowledgedChange(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    this.deleteAcknowledged.set(target.checked);
  }

  protected closeDeleteModal(): void {
    if (this.deletingId()) {
      return;
    }

    this.resetDeleteDialog();
  }

  protected pendingDeleteLabel(): string {
    const session = this.pendingDeleteSession();
    if (!session) {
      return '';
    }

    return `${this.formatDateLabel(session.startIso)} ${this.formatYear(session.startIso)} · ${this.formatTimeRange(session)}`;
  }

  protected async confirmDeleteSession(): Promise<void> {
    const session = this.pendingDeleteSession();
    if (!session) {
      return;
    }

    this.deletingId.set(session.id);
    this.deleteModalError.set(null);
    this.setActionMessage(null);

    try {
      await this.sessionsStore.remove(session.id);
      this.setActionMessage('Sesión eliminada.', 3200);
      this.resetDeleteDialog();
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo eliminar la sesión.';
      this.deleteModalError.set(fallback);
    } finally {
      this.deletingId.set(null);
    }
  }

  protected openEditModal(session: WorkSession): void {
    const start = toLocalDateTimeString(session.startIso) ?? '';
    const end = toLocalDateTimeString(session.endIso) ?? '';

    this.editModalError.set(null);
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
    this.editModalError.set(null);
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
    const value = this.editForm.controls[field].value;
    if (!value) {
      return 'Seleccionar fecha y hora';
    }

    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
      return 'Seleccionar fecha y hora';
    }

    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(date);
  }

  protected async saveEdition(): Promise<void> {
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
      this.closeEditModal();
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

  private parseDateTime(value: string): number | null {
    return parseFilterDateTime(value);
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
    const extraDays = countLocalDaysBetween(new Date(session.startIso), new Date(session.endIso));
    return extraDays > 0 ? ` (+${extraDays} ${extraDays === 1 ? 'día' : 'días'})` : '';
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private normalizeSpecificDateValues(value: string | string[] | null | undefined): string[] {
    const rawValues = Array.isArray(value) ? value : value ? [value] : [];
    const normalizedValues = rawValues
      .map((currentValue) => normalizeFilterDateTimeValue(currentValue))
      .filter((currentValue): currentValue is string => currentValue !== null);

    return Array.from(new Set(normalizedValues)).sort();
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

  private resetDeleteDialog(): void {
    this.deleteModalError.set(null);
    this.deleteModalOpen.set(false);
    this.pendingDeleteSession.set(null);
    this.deleteAcknowledged.set(false);
  }

  private capitalize(value: string): string {
    if (!value.length) {
      return value;
    }
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
}
