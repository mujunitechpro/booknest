import {
    getCurrentUser,
    logoutUser,
    listenToAuthChanges
} from "./services/auth.mjs";

// ==========================================
// DOM ELEMENTS
// ==========================================

const menuToggle = document.querySelector("#menu-toggle");
const mainNav = document.querySelector("#main-nav");

// Current page
const currentPage = window.location.pathname.split("/").pop() || "index.html";

// ==========================================
// NAVIGATION LINKS
// ==========================================

function createNavigationLink(href, label) {
    const link = document.createElement("a");

    link.href = href;
    link.textContent = label;

    if (currentPage === href) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
    }

    return link;
}

// ==========================================
// UPDATE NAVIGATION BASED ON LOGIN STATUS
// ==========================================

function updateNavigation(user) {
    if (!mainNav) return;

    mainNav.innerHTML = "";

    mainNav.append(
        createNavigationLink("index.html", "Home"),
        createNavigationLink("search.html", "Discover")
    );

    if (user) {
        mainNav.append(
            createNavigationLink("library.html", "My Library")
        );

        const logoutButton = document.createElement("button");

        logoutButton.type = "button";
        logoutButton.id = "logout-button";
        logoutButton.className = "logout-button";
        logoutButton.textContent = "Logout";

        logoutButton.addEventListener("click", handleLogout);

        mainNav.append(logoutButton);

    } else {
        if (currentPage !== "login.html") {
            mainNav.append(
                createNavigationLink("login.html", "Login")
            );
        }

        if (currentPage !== "register.html") {
            const registerLink = createNavigationLink(
                "register.html",
                "Sign Up"
            );

            registerLink.classList.add("nav-register");
            mainNav.append(registerLink);
        }
    }
}

// ==========================================
// LOGOUT
// ==========================================

async function handleLogout(event) {
    const logoutButton = event.currentTarget;

    logoutButton.disabled = true;
    logoutButton.textContent = "Logging out...";

    try {
        await logoutUser();

        // Show a confirmation message after returning home
        sessionStorage.setItem(
            "booknest-logout-message",
            "You have successfully logged out. Welcome to BookNest! Discover books, explore new ideas, and enjoy your next reading journey."
        );

        window.location.href = "index.html";

    } catch (error) {
        console.error("Logout error:", error);

        logoutButton.disabled = false;
        logoutButton.textContent = "Logout";

        alert(error.message || "Unable to log out. Please try again.");
    }
}

// ==========================================
// MOBILE NAVIGATION
// ==========================================

menuToggle?.addEventListener("click", () => {
    if (!mainNav) return;

    const isOpen = mainNav.classList.toggle("show");

    menuToggle.setAttribute("aria-expanded", String(isOpen));

    menuToggle.setAttribute(
        "aria-label",
        isOpen ? "Close navigation menu" : "Open navigation menu"
    );
});

// ==========================================
// INITIALIZE NAVIGATION
// ==========================================

async function initializeNavigation() {
    try {
        const user = await getCurrentUser();
        updateNavigation(user);

    } catch (error) {
        console.error("Unable to check authentication:", error);

        // If authentication cannot be verified, show public links
        updateNavigation(null);
    }
}

initializeNavigation();

// Listen for login/logout changes
listenToAuthChanges((_event, session) => {
    updateNavigation(session?.user ?? null);
});
