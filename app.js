import { auth, db, googleProvider, DEV_MODE } from './firebase-config.js';
import { signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { collection, query, where, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getDateString, showLogin, showApp } from './ui.js';
import { weeklySummary } from './metrics.js';
import { renderCalendar } from './calendar.js';
import { addHabit, deleteHabit, renderHabitList } from './habits.js';

// --- State ---
let currentUser = null;
let habits = [];
let completions = {}; // Map: habitId_date -> { done: boolean, val: number }
let currentMonth = new Date();
let unsubscribes = [];
const writeLocks = new Set();
let pendingHabitName = "";

// --- DOM Elements ---
const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const prevMonthBtn = document.getElementById('prev-month-btn');
const nextMonthBtn = document.getElementById('next-month-btn');
const currentMonthDisplay = document.getElementById('current-month-display');
const habitList = document.getElementById('habit-list');
const addHabitForm = document.getElementById('add-habit-form');
const habitNameInput = document.getElementById('habit-name-input');
const calendarGrid = document.getElementById('calendar-grid');

// Feature 1 Inputs (Modal)
const habitConfigModal = document.getElementById('habit-config-modal');
const modalHabitNameDisplay = document.getElementById('modal-habit-name-display');
const modalTargetType = document.getElementById('modal-target-type');
const modalTargetValue = document.getElementById('modal-target-value');
const modalTargetValueContainer = document.getElementById('modal-target-value-container');
const saveHabitBtn = document.getElementById('save-habit-btn');
const cancelHabitBtn = document.getElementById('cancel-habit-btn');

// Feature 3 Elements
const weeklyProgressFill = document.getElementById('weekly-progress-fill');
const weeklySummaryText = document.getElementById('weekly-summary-text');

// --- Global Error Handler ---
window.addEventListener('error', (event) => {
    console.error("Global Error Caught:", event.error);
});

// --- Navigation ---
prevMonthBtn.addEventListener('click', () => {
    currentMonth.setMonth(currentMonth.getMonth() - 1);
    renderApp();
});

nextMonthBtn.addEventListener('click', () => {
    currentMonth.setMonth(currentMonth.getMonth() + 1);
    renderApp();
});

// --- Auth ---
loginBtn.addEventListener('click', async () => {
    if (DEV_MODE) {
        handleDevLogin();
        return;
    }
    try {
        await signInWithPopup(auth, googleProvider);
    } catch (error) {
        console.error("Login failed", error);
        alert("Login failed: " + error.message);
    }
});

logoutBtn.addEventListener('click', () => {
    if (DEV_MODE) {
        handleDevLogout();
        return;
    }
    signOut(auth);
});

// --- DEV_MODE ---
if (DEV_MODE) {
    console.log("DEV MODE ACTIVE");
    if (localStorage.getItem('dev_user')) {
        handleDevLogin();
    } else {
        showLogin(loginView, appView);
    }
} else {
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            await createUserDocIfNeeded(user);
            showApp(loginView, appView);
            setupRealtimeListeners();
        } else {
            handleLogoutCleanup();
        }
    });
}

function handleDevLogin() {
    currentUser = { uid: 'dev_user', displayName: 'Dev User' };
    localStorage.setItem('dev_user', 'true');
    showApp(loginView, appView);
    // Load mock
    habits = [
        { id: 'h1', name: 'Exercise', userId: 'dev_user', targetType: 'binary', targetValue: 1 },
        { id: 'h2', name: 'Read', userId: 'dev_user', targetType: 'time', targetValue: 30 }
    ];
    completions = {};
    const today = getDateString(new Date());
    completions[`h1_${today}`] = { done: true, val: 1 };
    renderApp();
}

function handleDevLogout() {
    localStorage.removeItem('dev_user');
    handleLogoutCleanup();
}

async function createUserDocIfNeeded(user) {
    const userRef = doc(db, 'users', user.uid);
    try {
        await setDoc(userRef, {
            userId: user.uid,
            name: user.displayName,
            email: user.email,
            photoURL: user.photoURL,
            createdAt: serverTimestamp()
        }, { merge: true });
    } catch (e) {
        console.error("Error creating user doc", e);
    }
}

function handleLogoutCleanup() {
    currentUser = null;
    habits = [];
    completions = {};
    writeLocks.clear();
    unsubscribes.forEach(unsub => unsub());
    unsubscribes = [];
    showLogin(loginView, appView);
}

// --- Main Render ---
function renderApp() {
    renderMonthHeader();
    renderHabitList(habitList, habits, completions, currentMonth, handleToggleCompletion, handleDeleteRefWrapper);
    renderCalendar(calendarGrid, currentMonth, habits, completions);
    updateWeeklySummary();
}

function renderMonthHeader() {
    const options = { month: 'long', year: 'numeric' };
    currentMonthDisplay.textContent = currentMonth.toLocaleDateString('en-US', options);
}

function updateWeeklySummary() {
    if (!weeklySummaryText || !weeklyProgressFill) return;

    if (habits.length === 0) {
        weeklySummaryText.textContent = "No habits to track.";
        weeklyProgressFill.style.width = '0%';
        return;
    }

    const { totalDone, totalPossible, percent } = weeklySummary(habits, completions);
    weeklySummaryText.textContent = `This week: ${totalDone}/${totalPossible} (${percent}%)`;
    weeklyProgressFill.style.width = `${percent}%`;
}

// --- Interactions ---

async function handleDeleteRefWrapper(habitId) {
    const success = await deleteHabit(db, habitId, completions);
    if (success && DEV_MODE) {
        habits = habits.filter(h => h.id !== habitId);
        Object.keys(completions).forEach(k => {
            if (k.startsWith(habitId + '_')) delete completions[k];
        });
        renderApp();
    }
}

async function handleToggleCompletion(habit, valToSet) {
    const todayStr = getDateString(new Date());
    updateCompletion(habit.id, todayStr, valToSet, habit.targetValue || 1);
}

// Kept in app.js as it manages write locks and state updates (for dev mode) or writes (for prod)
async function updateCompletion(habitId, dateStr, val, targetVal) {
    const lockKey = `${habitId}_${dateStr}`;
    if (writeLocks.has(lockKey)) return;
    writeLocks.add(lockKey);

    const isDone = val >= targetVal;

    try {
        if (DEV_MODE) {
            const key = `${habitId}_${dateStr}`;
            if (val > 0) completions[key] = { done: isDone, val: val };
            else delete completions[key];
            renderApp();
            return;
        }

        const docId = `${currentUser.uid}_${dateStr}_${habitId}`;
        const docRef = doc(db, 'completions', docId);

        if (val > 0) {
            await setDoc(docRef, {
                userId: currentUser.uid,
                habitId: habitId,
                date: dateStr,
                done: isDone,
                val: val,
                timestamp: serverTimestamp()
            }, { merge: true });
        } else {
            await deleteDoc(docRef);
        }
    } catch (error) {
        console.error("Update Failed", error);
    } finally {
        setTimeout(() => writeLocks.delete(lockKey), 500);
    }
}

function setupRealtimeListeners() {
    if (!currentUser) return;

    // Habits Listener
    const habitsRef = collection(db, 'habits');
    const qHabits = query(habitsRef, where("userId", "==", currentUser.uid));
    const unsubHabits = onSnapshot(qHabits, (snapshot) => {
        habits = [];
        snapshot.forEach(doc => {
            const d = doc.data();
            habits.push({
                id: doc.id,
                ...d,
                targetType: d.targetType || 'binary',
                targetValue: d.targetValue || 1
            });
        });
        renderApp();
    }, (error) => console.error("Habits Error", error));
    unsubscribes.push(unsubHabits);

    // Completions Listener
    const completionsRef = collection(db, 'completions');
    const qCompletions = query(completionsRef, where("userId", "==", currentUser.uid));
    const unsubCompletions = onSnapshot(qCompletions, (snapshot) => {
        completions = {};
        snapshot.forEach(doc => {
            const data = doc.data();
            const val = (data.val !== undefined) ? data.val : (data.done ? 1 : 0);
            completions[`${data.habitId}_${data.date}`] = {
                done: data.done,
                val: val
            };
        });
        renderApp();
    }, (error) => console.error("Completions Error", error));
    unsubscribes.push(unsubCompletions);
}

// --- Habit Management (Step 1: Modal Trigger) ---
addHabitForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = habitNameInput.value.trim();
    if (!name) return;

    if (habits.some(h => h.name.toLowerCase() === name.toLowerCase())) {
        alert("Habit already exists!");
        return;
    }

    pendingHabitName = name;
    modalHabitNameDisplay.textContent = name;

    // Reset Modal Defaults
    modalTargetType.value = 'binary';
    modalTargetValue.value = 1;
    modalTargetValueContainer.style.display = 'none';

    habitConfigModal.classList.remove('hidden');
});

// --- Habit Management (Step 2: Modal Logic) ---
modalTargetType.addEventListener('change', () => {
    if (modalTargetType.value === 'binary') {
        modalTargetValueContainer.style.display = 'none';
    } else {
        modalTargetValueContainer.style.display = 'block';
    }
});

cancelHabitBtn.addEventListener('click', () => {
    habitConfigModal.classList.add('hidden');
    pendingHabitName = "";
});

saveHabitBtn.addEventListener('click', async () => {
    if (!pendingHabitName || !currentUser) return;

    const type = modalTargetType.value;
    let targetVal = parseInt(modalTargetValue.value) || 1;
    if (type === 'binary') targetVal = 1;

    habitConfigModal.classList.add('hidden');

    const result = await addHabit(db, currentUser, pendingHabitName, type, targetVal, habits);

    if (result && DEV_MODE) {
        habits.push(result);
        habitNameInput.value = '';
        renderApp();
    } else if (result) {
        habitNameInput.value = '';
    }
});
