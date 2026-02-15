export function getDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function showLogin(loginView, appView) {
    loginView.classList.remove('hidden');
    loginView.classList.add('active');
    appView.classList.add('hidden');
    appView.classList.remove('active');
}

export function showApp(loginView, appView) {
    loginView.classList.add('hidden');
    loginView.classList.remove('active');
    appView.classList.remove('hidden');
    appView.classList.add('active');
}
