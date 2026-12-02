import assert from 'node:assert/strict';
import { addDays, computeStreak, isoDate, isDone, progressOf } from '../src/domain/streak';
import {
  appliesOn,
  daysLabel,
  defaultReminders,
  normalizeHabit,
  planLine,
  requiredUids,
  spreadTimes,
  type Completion,
  type Habit,
  type HabitDraft,
} from '../src/domain/models';

const today = '2026-11-18'; // a Wednesday
const A = 'a';
const B = 'b';

const habit = (id: string, createdOn = '2026-11-01', extra: Partial<Habit> = {}): Habit =>
  normalizeHabit({ id, title: id, createdOn, order: 0, ...extra });

const step = (habitId: string, uid: string, date: string, count = 1): Completion => ({
  habitId,
  uid,
  date,
  at: 0,
  count,
});

const both = (date: string, habitId = 'h1'): Completion[] => [step(habitId, A, date), step(habitId, B, date)];
const run = (habits: Habit[], c: Completion[]) => computeStreak(today, habits, [A, B], c);

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log('ok  ', name);
};

// ---- dates ------------------------------------------------------------------------------------

test('addDays crosses month and year boundaries', () => {
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('isoDate is zero padded and local', () => {
  assert.equal(isoDate(new Date(2026, 0, 5)), '2026-01-05');
});

// ---- streak -----------------------------------------------------------------------------------

test('no completions: streak 0, at rest because days could have been missed', () => {
  const r = run([habit('h1')], []);
  assert.deepEqual(r, { streak: 0, todayComplete: false, atRest: true });
});

test('brand new pair (habit created today): streak 0 but NOT at rest', () => {
  const r = run([habit('h1', today)], []);
  assert.equal(r.streak, 0);
  assert.equal(r.atRest, false);
});

test('counts consecutive days up to yesterday when today is open', () => {
  const c = [1, 2, 3].flatMap((n) => both(addDays(today, -n)));
  assert.deepEqual(run([habit('h1')], c), { streak: 3, todayComplete: false, atRest: false });
});

test('today counts once both finished', () => {
  const c = [0, 1, 2].flatMap((n) => both(addDays(today, -n)));
  assert.deepEqual(run([habit('h1')], c), { streak: 3, todayComplete: true, atRest: false });
});

test('a gap breaks the streak', () => {
  const c = [...both(addDays(today, -1)), ...both(addDays(today, -3))];
  assert.equal(run([habit('h1')], c).streak, 1);
});

test('one person missing breaks the day and puts the streak at rest', () => {
  const c = [...both(addDays(today, -2)), step('h1', A, addDays(today, -1))];
  const r = run([habit('h1')], c);
  assert.equal(r.streak, 0);
  assert.equal(r.atRest, true);
});

test('missed yesterday but done today is a streak of 1, not at rest', () => {
  const r = run([habit('h1')], both(today));
  assert.deepEqual(r, { streak: 1, todayComplete: true, atRest: false });
});

test('a habit added today does not break existing history', () => {
  const c = [1, 2, 3, 4].flatMap((n) => both(addDays(today, -n)));
  assert.equal(run([habit('h1'), habit('h2', today)], c).streak, 4);
});

test('all habits must be done by both', () => {
  const c = [...both(addDays(today, -1)), ...both(addDays(today, -1), 'h2'), ...both(addDays(today, -2))];
  assert.equal(run([habit('h1'), habit('h2')], c).streak, 1);
});

// ---- counted habits ---------------------------------------------------------------------------

test('a counted habit is only done at its target', () => {
  const h = habit('water', '2026-11-01', { kind: 'count', target: 5, unit: 'glass of water' });
  assert.equal(isDone([step('water', A, today, 4)], h, A, today), false);
  assert.equal(isDone([step('water', A, today, 5)], h, A, today), true);
  assert.equal(progressOf([step('water', A, today, 3)], 'water', A, today), 3);
});

test('a partly drunk day does not count for the streak', () => {
  const h = habit('water', '2026-11-01', { kind: 'count', target: 5 });
  const c = [step('water', A, today, 5), step('water', B, today, 2)];
  assert.equal(run([h], c).todayComplete, false);
  assert.equal(run([h], [step('water', A, today, 5), step('water', B, today, 5)]).todayComplete, true);
});

test('counts above the target are not needed and not harmful', () => {
  const h = habit('water', '2026-11-01', { kind: 'count', target: 3 });
  assert.equal(isDone([step('water', A, today, 9)], h, A, today), true);
});

// ---- weekdays ---------------------------------------------------------------------------------

test('a Mon-Fri habit is absent on a weekend and does not break the streak', () => {
  const sunday = '2026-11-15';
  const h = habit('run', '2026-11-01', { days: [1, 2, 3, 4, 5] });
  assert.equal(appliesOn(h, sunday), false);
  assert.equal(appliesOn(h, today), true); // Wednesday
  // Mon, Tue, Wed done; the weekend before simply does not count against them.
  const c = [addDays(today, -2), addDays(today, -1), today].flatMap((d) => both(d, 'run'));
  assert.equal(computeStreak(today, [h], [A, B], c).streak, 3);
});

test('a day where nothing applies is never "complete"', () => {
  const saturday = '2026-11-14';
  const h = habit('run', '2026-11-01', { days: [1, 2, 3, 4, 5] });
  assert.equal(computeStreak(saturday, [h], [A, B], both(saturday, 'run')).todayComplete, false);
});

// ---- personal habits --------------------------------------------------------------------------

test('a personal habit is owed by its owner only', () => {
  const h = habit('study', '2026-11-01', { scope: 'mine', ownerUid: A });
  assert.deepEqual(requiredUids(h, [A, B]), [A]);
  assert.deepEqual(requiredUids(habit('shared'), [A, B]), [A, B]);
  // A alone closes the day.
  assert.equal(computeStreak(today, [h], [A, B], [step('study', A, today)]).todayComplete, true);
});

test('a personal habit whose owner left the pair blocks nothing by accident', () => {
  const h = habit('study', '2026-11-01', { scope: 'mine', ownerUid: 'ghost' });
  assert.deepEqual(requiredUids(h, [A, B]), []);
  // Nobody can close it, so the day cannot be complete: it must be deleted, not silently ignored.
  assert.equal(computeStreak(today, [h], [A, B], []).todayComplete, false);
});

// ---- normalising old documents ----------------------------------------------------------------

test('a habit document from the first version gets sane defaults', () => {
  const h = normalizeHabit({ id: 'h1', title: 'Walk', detail: '', createdOn: '2026-01-01', order: 1 });
  assert.equal(h.kind, 'check');
  assert.equal(h.target, 1);
  assert.deepEqual(h.days, [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(h.reminders, []);
  assert.equal(h.scope, 'shared');
});

test('rubbish in a document cannot produce a broken habit', () => {
  const h = normalizeHabit({
    id: 'h1',
    title: '  Water  ',
    kind: 'count',
    target: 999,
    days: [9, -1, 3, 3],
    reminders: ['25:00', '08:00', 'nope', '08:00'],
  } as Partial<Habit> & { id: string });
  assert.equal(h.title, 'Water');
  assert.equal(h.target, 20); // clamped
  assert.deepEqual(h.days, [3]);
  assert.deepEqual(h.reminders, ['08:00', '08:00']); // valid ones kept, invalid dropped
});

test('a check habit never keeps a target above one', () => {
  const h = normalizeHabit({ id: 'h1', title: 'Walk', kind: 'check', target: 7 } as HabitDraft & { id: string });
  assert.equal(h.target, 1);
});

// ---- plan wording -----------------------------------------------------------------------------

test('the plan line reads the way a person would say it', () => {
  const h = habit('water', '2026-11-01', {
    kind: 'count',
    target: 5,
    unit: 'glass of water',
    days: [1, 2, 3, 4, 5],
    reminders: ['08:00', '12:00'],
  });
  assert.equal(planLine(h), '5 × glass of water · Mon–Fri · 08:00, 12:00');
  assert.equal(daysLabel([0, 1, 2, 3, 4, 5, 6]), '');
  assert.equal(daysLabel([0, 6]), 'Weekend');
});

// ---- before the partner joins -----------------------------------------------------------------

test('alone in the pair, your own days still count', () => {
  const h = habit('water', '2026-11-01');
  const c = [1, 2].flatMap((n) => [step('water', A, addDays(today, -n))]);
  const r = computeStreak(today, [h], [A], c);
  assert.equal(r.streak, 2);
  assert.deepEqual(requiredUids(h, [A]), [A]);
});

test('a day you closed alone stays closed once your partner joins', () => {
  // The partner joined today, so yesterday was only ever yours to close.
  const h = habit('water', '2026-11-01');
  const yesterday = addDays(today, -1);
  assert.equal(computeStreak(yesterday, [h], [A], [step('water', A, yesterday)]).todayComplete, true);
  // From today on, both are required.
  assert.equal(computeStreak(today, [h], [A, B], [step('water', A, today)]).todayComplete, false);
});

test('an empty uid is never a member', () => {
  assert.deepEqual(requiredUids(habit('h1'), [A, '']), [A]);
  assert.deepEqual(requiredUids(habit('h1'), [A, A]), [A]);
});

// ---- default reminder times ---------------------------------------------------------------------

test('a new counted habit gets one reminder per step, spread through the day', () => {
  assert.deepEqual(defaultReminders('count', 4), ['08:00', '12:45', '17:15', '22:00']);
  assert.deepEqual(defaultReminders('check', 1), ['09:00']);
  assert.equal(spreadTimes(1).length, 1);
  assert.equal(spreadTimes(5).length, 5);
});

test('spread times are valid, ordered and inside waking hours', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    const times = spreadTimes(n);
    assert.equal(times.length, n);
    times.forEach((t) => assert.ok(/^([01]\d|2[0-3]):[0-5]\d$/.test(t), `bad time ${t}`));
    assert.deepEqual([...times].sort(), times);
    assert.ok(times[0] >= '08:00' && times[times.length - 1] <= '22:00');
  }
});

test('a habit built with defaults is never silent', () => {
  const h = normalizeHabit({
    id: 'h1',
    title: 'Water',
    kind: 'count',
    target: 4,
    reminders: defaultReminders('count', 4),
  });
  assert.equal(h.reminders.length, 4);
});

console.log(`\n${passed} passed`);
