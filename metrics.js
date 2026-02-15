import { getDateString } from './ui.js';

export function getHabitStreak(habitId, completions) {
    let streak = 0;
    const today = new Date();
    let d = new Date(today);
    const todayStr = getDateString(d);
    const todayRec = completions[`${habitId}_${todayStr}`];

    if (!todayRec || !todayRec.done) {
        d.setDate(d.getDate() - 1);
    }

    while (true) {
        const dateStr = getDateString(d);
        const rec = completions[`${habitId}_${dateStr}`];
        if (rec && rec.done) {
            streak++;
            d.setDate(d.getDate() - 1);
        } else {
            break;
        }
    }
    return streak;
}

export function monthlyCount(habitId, completions, currentMonth) {
    let count = 0;
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dateStr = getDateString(date);
        const rec = completions[`${habitId}_${dateStr}`];
        if (rec && rec.done) count++;
    }

    const percent = Math.round((count / daysInMonth) * 100);
    return { count, percent };
}

export function getDailyProgress(habits, completions, dateStr) {
    if (habits.length === 0) return { percentage: 0 };
    let count = 0;
    habits.forEach(h => {
        const rec = completions[`${h.id}_${dateStr}`];
        if (rec && rec.done) count++;
    });
    return { percentage: count / habits.length };
}

export function weeklySummary(habits, completions) {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - dayOfWeek);

    let totalPossible = 0;
    let totalDone = 0;

    for (let i = 0; i < 7; i++) {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        const dateStr = getDateString(d);
        if (dateStr > getDateString(today)) break;

        habits.forEach(h => {
            totalPossible++;
            const rec = completions[`${h.id}_${dateStr}`];
            if (rec && rec.done) totalDone++;
        });
    }

    let percent = 0;
    if (totalPossible > 0) {
        percent = Math.round((totalDone / totalPossible) * 100);
    }

    return { totalDone, totalPossible, percent };
}
