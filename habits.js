import { collection, addDoc, doc, updateDoc, deleteDoc, writeBatch, serverTimestamp, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { DEV_MODE } from './firebase-config.js';
import { getDateString } from './ui.js';
import { getHabitStreak, monthlyCount } from './metrics.js';

export async function addHabit(db, currentUser, name, type, targetValue, habits) {
    const safeName = name.trim();
    if (!safeName) return null;

    if (habits.some(h => h.name.toLowerCase() === safeName.toLowerCase())) {
        alert("Habit already exists!");
        return null; // duplicate
    }

    if (DEV_MODE) {
        return {
            id: 'h' + Date.now(),
            name: safeName,
            userId: currentUser.uid,
            targetType: type,
            targetValue: targetValue
        };
    }

    try {
        const docRef = await addDoc(collection(db, 'habits'), {
            userId: currentUser.uid,
            name: safeName,
            targetType: type,
            targetValue: targetValue,
            createdAt: serverTimestamp()
        });
        return { id: docRef.id }; // Simplified return, real update comes via snapshot
    } catch (error) {
        console.error("Add Habit Failed", error);
        alert("Failed to add habit.");
        return null;
    }
}

export async function deleteHabit(db, habitId, completions) {
    if (!confirm("Delete this habit and all its history?")) return false;

    if (DEV_MODE) {
        return true; // Main app handles filtering logic for DEV_MODE local state
    }

    try {
        const batch = writeBatch(db);
        const q = query(collection(db, 'completions'), where("habitId", "==", habitId));
        const snapshot = await getDocs(q);
        snapshot.forEach(doc => batch.delete(doc.ref));
        const habitRef = doc(db, 'habits', habitId);
        batch.delete(habitRef);
        await batch.commit();
        return true;
    } catch (error) {
        console.error("Delete Habit Failed", error);
        alert("Failed to delete habit.");
        return false;
    }
}

export function renderHabitList(habitList, habits, completions, currentMonth, onToggle, onDelete) {
    habitList.innerHTML = '';
    const todayStr = getDateString(new Date());

    habits.forEach(habit => {
        const streak = getHabitStreak(habit.id, completions);
        const { count, percent } = monthlyCount(habit.id, completions, currentMonth);
        const comp = completions[`${habit.id}_${todayStr}`];
        const isDone = comp?.done || false;

        const targetType = habit.targetType || 'binary';
        const targetVal = habit.targetValue || 1;

        const li = document.createElement('li');
        li.className = 'habit-item';

        const controlHtml = `<input type="checkbox" class="habit-checkbox" ${isDone ? 'checked' : ''}>`;
        const targetInfo = targetType !== 'binary' ? `<span class="text-xs text-muted">(${targetVal})</span>` : '';

        li.innerHTML = `
            <div class="habit-control">
                ${controlHtml}
            </div>
            <div class="habit-info">
                <span class="habit-name">${habit.name} ${targetInfo}</span>
                <div class="habit-stats">
                    <span title="Current Streak">🔥 ${streak}</span>
                    <span title="This Month">📅 ${count}</span>
                    <span title="Success Rate">${percent}%</span>
                </div>
            </div>
            <button class="delete-habit-btn">&times;</button>
        `;

        const checkbox = li.querySelector('.habit-checkbox');
        checkbox.addEventListener('change', () => {
            const valToSet = checkbox.checked ? targetVal : 0;
            onToggle(habit, valToSet);
        });

        li.querySelector('.delete-habit-btn').addEventListener('click', () => onDelete(habit.id));
        habitList.appendChild(li);
    });
}
