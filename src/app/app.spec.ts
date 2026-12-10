import { TestBed } from '@angular/core/testing';
import { App } from './app';

const STORAGE_KEY = 'escala-medica.shifts.v1';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app and show the empty state', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Nenhum plantão neste mês');
    expect(fixture.nativeElement.textContent).toContain('Previsão do mês');
    expect(fixture.nativeElement.querySelector('.nav-link[href="#meus-plantoes"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#meus-plantoes')).not.toBeNull();
  });

  it('should total expected, received, pending, and overnight hours for the month', async () => {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-10`;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'completed-overnight',
          date,
          startTime: '19:00',
          endTime: '07:00',
          location: 'Hospital Central',
          amount: 800,
          status: 'completed',
        },
        {
          id: 'paid',
          date,
          startTime: '07:00',
          endTime: '13:00',
          location: 'Clínica Sul',
          amount: 500,
          status: 'paid',
        },
        {
          id: 'planned',
          date,
          startTime: '07:00',
          endTime: '19:00',
          location: 'Hospital Norte',
          amount: 600,
          status: 'planned',
        },
      ]),
    );

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('.summary-card:nth-child(1) .metric-value')?.textContent).toContain('3');
    expect(page.querySelector('.summary-card:nth-child(2) .metric-value')?.textContent).toContain('18');
    expect(page.querySelector('.summary-card:nth-child(3) .metric-value')?.textContent).toContain('1.900,00');
    expect(page.querySelector('.summary-card:nth-child(4) .metric-value')?.textContent).toContain('800,00');
    expect(page.querySelector('.received-total strong')?.textContent).toContain('500,00');
  });

  it('should create a weekly recurring series through the selected end date', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const app = fixture.componentInstance as any;
    app.newShift = {
      date: '2026-12-01',
      startTime: '07:00',
      endTime: '19:00',
      location: 'Hospital Central',
      amount: 800,
      status: 'planned',
      repeatWeekly: true,
      recurrenceEndDate: '2026-12-22',
    };

    app.addShift({ valid: true, resetForm: () => undefined } as any);

    const savedShifts = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    expect(savedShifts.map((shift: { date: string }) => shift.date)).toEqual([
      '2026-12-01',
      '2026-12-08',
      '2026-12-15',
      '2026-12-22',
    ]);
  });

  it('should edit a shift and store who received a transferred shift', async () => {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-10`;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'shift-to-edit',
          date,
          startTime: '07:00',
          endTime: '19:00',
          location: 'Hospital Central',
          amount: 800,
          status: 'planned',
          transferredTo: '',
        },
      ]),
    );

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const app = fixture.componentInstance as any;
    app.openEditShift(app.shifts()[0]);
    app.newShift.status = 'transferred';
    app.newShift.transferredTo = 'Dra. Ana';
    app.addShift({ valid: true, resetForm: () => undefined } as any);

    const savedShifts = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    expect(savedShifts).toHaveLength(1);
    expect(savedShifts[0].status).toBe('transferred');
    expect(savedShifts[0].transferredTo).toBe('Dra. Ana');
  });

  it('should calculate the end time from a 6, 12, or 24 hour duration', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const app = fixture.componentInstance as any;

    app.newShift.startTime = '19:30';
    app.newShift.durationHours = 6;
    app.updateDraftEndTime();
    expect(app.newShift.endTime).toBe('01:30');

    app.newShift.durationHours = 24;
    app.updateDraftEndTime();
    expect(app.newShift.endTime).toBe('19:30');
  });
});
