import { computed, signal } from '@angular/core';
import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';

type ShiftStatus = 'planned' | 'completed' | 'paid' | 'transferred';
type ShiftDuration = 6 | 12 | 24;

interface Shift {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  amount: number;
  status: ShiftStatus;
  transferredTo: string;
  durationHours?: ShiftDuration;
}

interface ShiftDraft {
  date: string;
  startTime: string;
  endTime: string;
  durationHours: ShiftDuration;
  location: string;
  amount: number | null;
  status: ShiftStatus;
  transferredTo: string;
  repeatWeekly: boolean;
  recurrenceEndDate: string;
}

const STORAGE_KEY = 'escala-medica.shifts.v1';

@Component({
  imports: [FormsModule],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly today = new Date();
  protected readonly selectedMonth = signal(new Date(this.today.getFullYear(), this.today.getMonth(), 1));
  protected readonly shifts = signal<Shift[]>(this.loadShifts());
  protected readonly isModalOpen = signal(false);
  protected readonly todayLabel = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(this.today);
  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(this.selectedMonth()),
  );
  protected readonly monthlyShifts = computed(() => {
    const monthKey = this.monthKey(this.selectedMonth());
    return this.shifts().filter((shift) => shift.date.startsWith(monthKey));
  });
  protected readonly workedHours = computed(() => {
    const totalMinutes = this.monthlyShifts()
      .filter((shift) => shift.status === 'completed' || shift.status === 'paid')
      .reduce((total, shift) => total + this.durationMinutes(shift), 0);
    return Math.round((totalMinutes / 60) * 10) / 10;
  });
  protected readonly expectedTotal = computed(() =>
    this.monthlyShifts()
      .filter((shift) => shift.status !== 'transferred')
      .reduce((total, shift) => total + shift.amount, 0),
  );
  protected readonly toReceive = computed(() =>
    this.monthlyShifts()
      .filter((shift) => shift.status === 'completed')
      .reduce((total, shift) => total + shift.amount, 0),
  );
  protected readonly paidTotal = computed(() =>
    this.monthlyShifts()
      .filter((shift) => shift.status === 'paid')
      .reduce((total, shift) => total + shift.amount, 0),
  );
  protected newShift: ShiftDraft = this.createDraft(this.formatDateInput(this.today));
  protected readonly editingShiftId = signal<string | null>(null);

  protected sortedShifts(): Shift[] {
    return [...this.monthlyShifts()].sort((first, second) =>
      `${first.date}T${first.startTime}`.localeCompare(`${second.date}T${second.startTime}`),
    );
  }

  protected changeMonth(offset: number): void {
    const current = this.selectedMonth();
    this.selectedMonth.set(new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  protected goToCurrentMonth(): void {
    this.selectedMonth.set(new Date(this.today.getFullYear(), this.today.getMonth(), 1));
  }

  protected openNewShift(): void {
    const month = this.selectedMonth();
    const isCurrentMonth =
      month.getFullYear() === this.today.getFullYear() && month.getMonth() === this.today.getMonth();
    const defaultDate = isCurrentMonth
      ? this.formatDateInput(this.today)
      : `${this.monthKey(month)}-01`;
    this.newShift = this.createDraft(defaultDate);
    this.editingShiftId.set(null);
    this.isModalOpen.set(true);
  }

  protected openEditShift(shift: Shift): void {
    this.newShift = {
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      durationHours: this.durationForShift(shift),
      location: shift.location,
      amount: shift.amount,
      status: shift.status,
      transferredTo: shift.transferredTo ?? '',
      repeatWeekly: false,
      recurrenceEndDate: '',
    };
    this.editingShiftId.set(shift.id);
    this.isModalOpen.set(true);
  }

  protected closeNewShift(): void {
    this.isModalOpen.set(false);
    this.editingShiftId.set(null);
  }

  protected updateDraftEndTime(): void {
    this.newShift.endTime = this.endTimeFor(this.newShift.startTime, this.newShift.durationHours);
  }

  protected addShift(form: NgForm): void {
    const draft = this.newShift;
    if (
      !form.valid ||
      draft.amount === null ||
      draft.amount < 0 ||
      !draft.date ||
      (draft.status === 'transferred' && !draft.transferredTo.trim()) ||
      (draft.repeatWeekly && (!draft.recurrenceEndDate || draft.recurrenceEndDate < draft.date))
    ) {
      return;
    }

    const durationHours = this.isShiftDuration(draft.durationHours)
      ? draft.durationHours
      : this.durationFromTimes(draft.startTime, draft.endTime);
    const endTime = this.endTimeFor(draft.startTime, durationHours);
    const transferredTo = draft.status === 'transferred' ? draft.transferredTo.trim() : '';
    const editId = this.editingShiftId();
    const updatedShifts = editId
      ? this.shifts().map((shift) =>
          shift.id === editId
            ? {
                ...shift,
                date: draft.date,
                startTime: draft.startTime,
                endTime,
                durationHours,
                location: draft.location,
                amount: Number(draft.amount),
                status: draft.status,
                transferredTo,
              }
            : shift,
        )
      : [
          ...this.shifts(),
          ...this.shiftDates(draft).map((date) => ({
            id: globalThis.crypto.randomUUID(),
            date,
            startTime: draft.startTime,
            endTime,
            durationHours,
            location: draft.location,
            amount: Number(draft.amount),
            status: draft.status,
            transferredTo,
          })),
        ];
    this.saveShifts(updatedShifts);
    this.shifts.set(updatedShifts);
    form.resetForm();
    this.newShift = this.createDraft(this.formatDateInput(this.today));
    this.closeNewShift();
  }

  protected updateStatus(id: string, event: Event): void {
    const status = (event.target as HTMLSelectElement).value;
    if (!this.isShiftStatus(status)) {
      return;
    }
    const updatedShifts = this.shifts().map((shift) =>
      shift.id === id ? { ...shift, status } : shift,
    );
    this.saveShifts(updatedShifts);
    this.shifts.set(updatedShifts);
  }

  protected removeShift(id: string): void {
    const updatedShifts = this.shifts().filter((shift) => shift.id !== id);
    this.saveShifts(updatedShifts);
    this.shifts.set(updatedShifts);
  }

  protected formatCurrency(amount: number): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount);
  }

  protected formatHours(shift: Shift): string {
    const minutes = this.durationMinutes(shift);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return remainingMinutes === 0 ? `${hours}h` : `${hours}h${String(remainingMinutes).padStart(2, '0')}`;
  }

  protected dayOfMonth(date: string): string {
    return date.slice(8, 10);
  }

  protected weekdayShort(date: string): string {
    return new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
      .format(new Date(`${date}T12:00:00`))
      .replace('.', '');
  }

  private createDraft(date: string): ShiftDraft {
    return {
      date,
      startTime: '07:00',
      endTime: '19:00',
      durationHours: 12,
      location: '',
      amount: null,
      status: 'planned',
      transferredTo: '',
      repeatWeekly: false,
      recurrenceEndDate: '',
    };
  }

  private shiftDates(draft: ShiftDraft): string[] {
    if (!draft.repeatWeekly) {
      return [draft.date];
    }

    const dates: string[] = [];
    const [year, month, day] = draft.date.split('-').map(Number);
    const [endYear, endMonth, endDay] = draft.recurrenceEndDate.split('-').map(Number);
    const current = new Date(year, month - 1, day);
    const end = new Date(endYear, endMonth - 1, endDay);

    while (current <= end) {
      dates.push(this.formatDateInput(current));
      current.setDate(current.getDate() + 7);
    }

    return dates;
  }

  private loadShifts(): Shift[] {
    const storedShifts = localStorage.getItem(STORAGE_KEY);
    return storedShifts ? (JSON.parse(storedShifts) as Shift[]) : [];
  }

  private saveShifts(shifts: Shift[]): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shifts));
  }

  private monthKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  private formatDateInput(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private durationMinutes(shift: Shift): number {
    const [startHour, startMinute] = shift.startTime.split(':').map(Number);
    const [endHour, endMinute] = shift.endTime.split(':').map(Number);
    let duration = endHour * 60 + endMinute - (startHour * 60 + startMinute);
    if (duration <= 0) {
      duration += 24 * 60;
    }
    return duration;
  }

  private durationForShift(shift: Shift): ShiftDuration {
    if (this.isShiftDuration(shift.durationHours)) {
      return shift.durationHours;
    }
    return this.durationFromTimes(shift.startTime, shift.endTime);
  }

  private durationFromTimes(startTime: string, endTime: string): ShiftDuration {
    const [startHour, startMinute] = startTime.split(':').map(Number);
    const [endHour, endMinute] = endTime.split(':').map(Number);
    let minutes = endHour * 60 + endMinute - (startHour * 60 + startMinute);
    if (minutes <= 0) {
      minutes += 24 * 60;
    }
    return minutes === 6 * 60 || minutes === 12 * 60 || minutes === 24 * 60
      ? (minutes / 60) as ShiftDuration
      : 12;
  }

  private endTimeFor(startTime: string, durationHours: ShiftDuration): string {
    const [hour, minute] = startTime.split(':').map(Number);
    const totalMinutes = (hour * 60 + minute + durationHours * 60) % (24 * 60);
    return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
  }

  private isShiftStatus(value: string): value is ShiftStatus {
    return value === 'planned' || value === 'completed' || value === 'paid' || value === 'transferred';
  }

  private isShiftDuration(value: unknown): value is ShiftDuration {
    return value === 6 || value === 12 || value === 24;
  }
}
