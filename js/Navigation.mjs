import {
    getCurrentUser,
    getAccountStatus,
    logoutUser,
    listenToAuthChanges
} from "./services/auth.mjs";

import { supabase } from "./services/supabase.mjs";

// ==========================================
// DOM ELEMENTS
// ==========================================

const menuToggle = document.querySelector("#menu-toggle");
const mainNav = document.querySelector("#main-nav");

const currentPage =
    window.location.pathname.split("/").pop() || "index.html";

const suspendedPage = "suspended-account.html";
const loginPage = "login.html";

const STATUS_CHECK_INTERVAL = 30_000;

let redirectingForAccountStatus = false;
let activeStatusCheck = null;
let navigationUpdateId = 0;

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
// CHECK WHETHER USER IS AN ACTIVE ADMIN
// ==========================================

async function isActiveAdministrator(user) {
    if (!user) return false;

    try {
        const accountStatus = await getAccountStatus(user.id);

        if (accountStatus !== "active") {
            return false;
        }

        const { data: isAdmin, error } =
            await supabase.rpc("is_admin");

        if (error) {
            throw error;
        }

        return isAdmin === true;

    } catch (error) {
        console.error(
            "Administrator permission verification failed:",
            error
        );

        return false;
    }
}

// ==========================================
// UPDATE NAVIGATION BASED ON LOGIN STATUS
// ==========================================

async function updateNavigation(user) {
    if (!mainNav) return;

    // Identify this particular navigation update.
    const updateId = ++navigationUpdateId;

    mainNav.innerHTML = "";

    mainNav.append(
        createNavigationLink("index.html", "Home"),
        createNavigationLink("search.html", "Discover")
    );

    if (user) {
        mainNav.append(
            createNavigationLink("library.html", "My Library")
        );

        // Check administrator permissions.
        const isAdmin = await isActiveAdministrator(user);

        // Ignore older updates that finished late.
        if (updateId !== navigationUpdateId) {
            return;
        }

        if (isAdmin) {
            mainNav.append(
                createNavigationLink(
                    "admin.html",
                    "Admin Dashboard"
                )
            );
        }

        const logoutButton = document.createElement("button");

        logoutButton.type = "button";
        logoutButton.id = "logout-button";
        logoutButton.className = "logout-button";
        logoutButton.textContent = "Logout";

        logoutButton.addEventListener("click", handleLogout);

        mainNav.append(logoutButton);

    } else {
        if (currentPage !== loginPage) {
            mainNav.append(
                createNavigationLink(loginPage, "Login")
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
// CHECK ACCOUNT STATUS
// ==========================================

async function enforceAccountStatus(user) {
    if (!user || redirectingForAccountStatus) return;

    // Avoid duplicate simultaneous checks for the same account.
    if (activeStatusCheck?.userId === user.id) {
        return activeStatusCheck.promise;
    }

    const checkPromise = (async () => {
        try {
            const accountStatus = await getAccountStatus(user.id);

            if (accountStatus !== "active") {
                redirectingForAccountStatus = true;

                await logoutUser();

                if (currentPage !== suspendedPage) {
                    window.location.replace(suspendedPage);
                }

                return;
            }

        } catch (error) {
            console.error("Account status verification failed:", error);

            // Fail closed if account status cannot be verified.
            redirectingForAccountStatus = true;

            try {
                await logoutUser();
            } catch (logoutError) {
                console.error("Unable to end session:", logoutError);
            }

            if (currentPage !== suspendedPage) {
                sessionStorage.setItem(
                    "booknest-auth-message",
                    "We could not verify your account status. Please log in again or contact BookNest Support."
                );

                window.location.replace(loginPage);
            }
        }
    })();

    activeStatusCheck = {
        userId: user.id,
        promise: checkPromise
    };

    try {
        await checkPromise;
    } finally {
        if (activeStatusCheck?.promise === checkPromise) {
            activeStatusCheck = null;
        }
    }
}

// ==========================================
// PERIODIC ACCOUNT STATUS MONITORING
// ==========================================

async function checkCurrentSessionStatus() {
    // The suspended page must remain accessible.
    if (
        currentPage === suspendedPage ||
        redirectingForAccountStatus
    ) {
        return;
    }

    try {
        const user = await getCurrentUser();

        if (user) {
            await enforceAccountStatus(user);
        }
    } catch (error) {
        console.error(
            "Periodic account status check failed:",
            error
        );
    }
}

// Check every 30 seconds.
setInterval(() => {
    if (document.visibilityState === "visible") {
        checkCurrentSessionStatus();
    }
}, STATUS_CHECK_INTERVAL);

// Check immediately when the user returns to the tab.
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        checkCurrentSessionStatus();
    }
});

// ==========================================
// LOGOUT
// ==========================================

async function handleLogout(event) {
    const logoutButton = event.currentTarget;

    logoutButton.disabled = true;
    logoutButton.textContent = "Logging out...";

    try {
        await logoutUser();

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

        if (user) {
            await enforceAccountStatus(user);

            if (redirectingForAccountStatus) return;
        }

        await updateNavigation(user);

    } catch (error) {
        console.error("Unable to check authentication:", error);
        await updateNavigation(null);
    }
}

initializeNavigation();

// ==========================================
// LISTEN FOR AUTHENTICATION CHANGES
// ==========================================

listenToAuthChanges((event, session) => {
    const user = session?.user ?? null;

    updateNavigation(user);

    if (user && (
        event === "SIGNED_IN" ||
        event === "INITIAL_SESSION" ||
        event === "TOKEN_REFRESHED"
    )) {
        setTimeout(() => {
            enforceAccountStatus(user);
        }, 0);
    }
});
