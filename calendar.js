import { getDateString } from './ui.js';
import { getDailyProgress } from './metrics.js';

export function getDaysInMonth(date) {
    const year = date.getFullYear();
    const month = date.getMonth();
    const days = [];
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    for (let i = 0; i < firstDay.getDay(); i++) {
        days.push(null);
    }
    for (let i = 1; i <= lastDay.getDate(); i++) {
        days.push(new Date(year, month, i));
    }
    return days;
}

export function renderCalendar(calendarGrid, currentMonth, habits, completions) {
    calendarGrid.innerHTML = '';
    const days = getDaysInMonth(currentMonth);
    const todayStr = getDateString(new Date());

    days.forEach(date => {
        const dayEl = document.createElement('div');
        dayEl.className = 'calendar-day';

        if (date) {
            const dateStr = getDateString(date);
            dayEl.setAttribute('data-date', dateStr);

            if (dateStr === todayStr) {
                dayEl.classList.add('today');
            }

            const { percentage } = getDailyProgress(habits, completions, dateStr);
            if (dateStr < todayStr && percentage === 0 && habits.length > 0) {
                dayEl.classList.add('missed-day');
            }

            if (percentage > 0) {
                const opacity = Math.max(0.2, percentage);
                dayEl.style.backgroundColor = `rgba(34, 197, 94, ${opacity})`;
                if (opacity > 0.6) dayEl.classList.add('text-white');
            }

            dayEl.innerHTML = `<div class="day-number">${date.getDate()}</div>`;
        }
        calendarGrid.appendChild(dayEl);
    });
}
