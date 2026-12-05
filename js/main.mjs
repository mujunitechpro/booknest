import "./Navigation.mjs";

// ==========================================
// HOMEPAGE SEARCH
// ==========================================

const searchForm = document.querySelector("#home-search");

searchForm?.addEventListener("submit", (event) => {
    event.preventDefault();

    const searchInput = document.querySelector("#home-search-input");
    const searchTerm = searchInput.value.trim();

    if (searchTerm) {
        window.location.href = `search.html?q=${encodeURIComponent(searchTerm)}`;
    }
});

// ==========================================
// LOGOUT WELCOME MESSAGE
// ==========================================

const logoutMessage = document.querySelector("#logout-message");

const storedLogoutMessage = sessionStorage.getItem(
    "booknest-logout-message"
);

if (logoutMessage && storedLogoutMessage) {
    logoutMessage.textContent = storedLogoutMessage;
    logoutMessage.hidden = false;

    sessionStorage.removeItem("booknest-logout-message");
}

// ==========================================
// FOOTER YEAR
// ==========================================

const currentYear = document.querySelector("#current-year");

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}
