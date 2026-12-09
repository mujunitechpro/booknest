import { supabase } from "./services/supabase.mjs";
import { getAccountStatus } from "./services/auth.mjs";
import Chart from "chart.js/auto";

// =========================================
// GLOBAL VARIABLES
// =========================================

let allUsers = [];
let allBooks = [];
let allGoals = [];
let allActivityRecords = [];
let currentAdminId = null;
let analyticsCharts = [];

// Administrator session monitoring
const ADMIN_ACCESS_CHECK_INTERVAL = 30_000;

let adminAccessCheckInProgress = false;
let adminAccessRedirecting = false;
let adminAccessInterval = null;

// =========================================
// START ADMINISTRATOR SESSION MONITORING
// =========================================

function startAdminAccessMonitoring() {
    if (adminAccessInterval) return;

    adminAccessInterval = setInterval(() => {
        if (!document.hidden) {
            checkCurrentAdminAccess();
        }
    }, ADMIN_ACCESS_CHECK_INTERVAL);

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            checkCurrentAdminAccess();
        }
    });
}

// =========================================
// 1. VERIFY ADMINISTRATOR ACCESS
// =========================================

async function verifyAdminAccess() {
    const loading = document.querySelector("#admin-loading");
    const dashboard = document.querySelector("#admin-dashboard");

    try {
        const {
            data: { session },
            error: sessionError
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (!session) {
            window.location.replace("./login.html");
            return;
        }

        currentAdminId = session.user.id;

        // Check account status before checking administrator privileges.
        try {
            const accountStatus = await getAccountStatus(currentAdminId);

            if (accountStatus !== "active") {
                await supabase.auth.signOut();

                window.location.replace("./suspended-account.html");
                return;
            }

        } catch (statusError) {
            console.error(
                "Unable to verify administrator account status:",
                statusError
            );

            await supabase.auth.signOut();

            window.location.replace("./login.html");
            return;
        }

        // Verify administrator privileges.
        const { data: isAdmin, error: adminError } =
            await supabase.rpc("is_admin");

        if (adminError) throw adminError;

        if (!isAdmin) {
            window.location.replace("./index.html");
            return;
        }
        startAdminAccessMonitoring();

        loading.hidden = true;
        dashboard.hidden = false;

        // Load all dashboard information once.
        await loadDashboardStats();
        await loadRecentActivity();
        await loadUsers();

        setupUserRoleControls();

        await loadBooks();
        await loadGoals();
        await loadActivityRecords();
        await loadAnalytics();
        await loadCommunitySummary();

        console.log("BookNest admin dashboard loaded.");

    } catch (error) {
        console.error("Admin dashboard error:", error);

        loading.textContent =
            "Unable to load the admin dashboard. Please try again.";
    }
}
// =========================================
// RECHECK CURRENT ADMINISTRATOR ACCESS
// =========================================

async function checkCurrentAdminAccess() {
    if (adminAccessCheckInProgress || adminAccessRedirecting) {
        return;
    }

    adminAccessCheckInProgress = true;

    try {
        const {
            data: { session },
            error: sessionError
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        // No active login session.
        if (!session) {
            adminAccessRedirecting = true;
            window.location.replace("./login.html");
            return;
        }

        // Check whether the account is still active.
        const accountStatus = await getAccountStatus(session.user.id);

        if (accountStatus !== "active") {
            adminAccessRedirecting = true;

            await supabase.auth.signOut();

            window.location.replace("./suspended-account.html");
            return;
        }

        // Check whether the user still has administrator privileges.
        const { data: isAdmin, error: adminError } =
            await supabase.rpc("is_admin");

        if (adminError) throw adminError;

        if (!isAdmin) {
            adminAccessRedirecting = true;

            const dashboard = document.querySelector("#admin-dashboard");

            if (dashboard) {
                dashboard.hidden = true;
            }

            // Keep the user's normal login session.
            window.location.replace("./index.html");
            return;
        }

    } catch (error) {
        console.error("Administrator access recheck failed:", error);

        adminAccessRedirecting = true;

        await supabase.auth.signOut();

        window.location.replace("./login.html");

    } finally {
        adminAccessCheckInProgress = false;
    }
}
// =========================================
// 2. DASHBOARD STATISTICS
// =========================================

async function loadDashboardStats() {
    try {
        const [
            usersResult,
            booksResult,
            completedResult,
            goalsResult
        ] = await Promise.all([

            supabase.from("profiles")
                .select("*", { count: "exact", head: true }),

            supabase.from("library_books")
                .select("*", { count: "exact", head: true }),

            supabase.from("library_books")
                .select("*", { count: "exact", head: true })
                .eq("status", "Completed"),

            supabase.from("reading_goals")
                .select("*", { count: "exact", head: true })
        ]);

        if (usersResult.error) throw usersResult.error;
        if (booksResult.error) throw booksResult.error;
        if (completedResult.error) throw completedResult.error;
        if (goalsResult.error) throw goalsResult.error;

        document.querySelector("#total-users").textContent =
            usersResult.count ?? 0;

        document.querySelector("#total-books").textContent =
            booksResult.count ?? 0;

        document.querySelector("#completed-books").textContent =
            completedResult.count ?? 0;

        document.querySelector("#total-goals").textContent =
            goalsResult.count ?? 0;

        const dateElement = document.querySelector("#admin-date");

        if (dateElement) {
            dateElement.textContent = new Date().toLocaleDateString(
                "en-GB",
                {
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );
        }

        console.log("Dashboard statistics loaded.");

    } catch (error) {
        console.error("Dashboard statistics error:", error);
    }
}

// =========================================
// 3. RECENT READING ACTIVITY
// =========================================

async function loadRecentActivity() {
    const container = document.querySelector("#recent-activity");

    if (!container) return;

    try {
        container.innerHTML = `
            <p class="activity-empty">Loading recent activity...</p>
        `;

        const { data: activities, error } = await supabase
            .from("reading_activity")
            .select("id, user_id, activity_date, created_at")
            .order("created_at", { ascending: false })
            .limit(8);

        if (error) throw error;

        if (!activities || activities.length === 0) {
            container.innerHTML = `
                <p class="activity-empty">
                    No reading activity has been recorded yet.
                </p>
            `;
            return;
        }

        const userIds = [
            ...new Set(activities.map(activity => activity.user_id))
        ];

        const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", userIds);

        if (profileError) throw profileError;

        const profileMap = new Map(
            (profiles || []).map(profile => [
                profile.id,
                profile.full_name || "BookNest Reader"
            ])
        );

        container.innerHTML = activities.map(activity => {
            const readerName =
                profileMap.get(activity.user_id) || "BookNest Reader";

            const formattedDate = activity.activity_date
                ? new Date(
                    activity.activity_date + "T00:00:00"
                ).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                })
                : "Unavailable";

            return `
                <div class="activity-item">
                    <div class="activity-icon">📖</div>

                    <div class="activity-details">
                        <p class="activity-title">
                            <strong>${escapeHTML(readerName)}</strong>
                            recorded reading activity.
                        </p>

                        <span class="activity-date">
                            ${escapeHTML(formattedDate)}
                        </span>
                    </div>
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Recent activity error:", error);

        container.innerHTML = `
            <p class="activity-empty">
                Unable to load recent activity.
            </p>
        `;
    }
}

// =========================================
// 4. LOAD REGISTERED USERS
// =========================================

async function loadUsers() {
    const tableBody = document.querySelector("#users-table-body");
    const countLabel = document.querySelector("#user-count-label");

    if (!tableBody) return;

    try {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">Loading registered users...</td>
            </tr>
        `;

        const { data: users, error } = await supabase
            .from("profiles")
            .select("id, full_name, email, role, account_status, created_at")
            .order("created_at", { ascending: false });

        if (error) throw error;

        allUsers = (users || []).map(user => ({
            ...user,
            account_status: user.account_status || "active"
        }));

        renderUsers(allUsers);

        console.log("Registered users loaded:", allUsers.length);

    } catch (error) {
        console.error("Unable to load users:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="4">Unable to load registered users.</td>
            </tr>
        `;

        if (countLabel) {
            countLabel.textContent = "Users unavailable";
        }
    }

    const searchInput = document.querySelector("#user-search");

    if (searchInput && !searchInput.dataset.connected) {
        searchInput.addEventListener("input", () => {
            const searchTerm =
                searchInput.value.trim().toLowerCase();

            const filteredUsers = allUsers.filter(user => {
                const name =
                    (user.full_name || "").toLowerCase();

                const email =
                    (user.email || "").toLowerCase();

                return name.includes(searchTerm) ||
                    email.includes(searchTerm);
            });

            renderUsers(filteredUsers);
        });

        searchInput.dataset.connected = "true";
    }
}

// =========================================
// 5. DISPLAY REGISTERED USERS
// =========================================

function renderUsers(users) {
    const tableBody = document.querySelector("#users-table-body");
    const countLabel = document.querySelector("#user-count-label");

    if (!tableBody) return;

    if (countLabel) {
        countLabel.textContent =
            `${users.length} ${users.length === 1 ? "user" : "users"}`;
    }

    if (!users || users.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">No users found.</td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = users.map(user => {
        const fullName = user.full_name || "Unnamed Reader";
        const email = user.email || "No email available";
        const role = user.role || "user";

        const isAdmin = role.toLowerCase() === "admin";
        const isCurrentAdmin = user.id === currentAdminId;

        const status = user.account_status || "active";
        const isSuspended = status === "suspended";

        const registeredDate = user.created_at
            ? new Date(user.created_at).toLocaleDateString(
                "en-GB",
                {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                }
            )
            : "Unavailable";

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(fullName)}</strong>
                </td>

                <td>${escapeHTML(email)}</td>

                <td>
                    <div class="user-controls">

                        <select
                            class="user-role-select"
                            data-user-id="${escapeHTML(user.id)}"
                            data-current-role="${escapeHTML(role)}"
                            ${isCurrentAdmin ? "disabled" : ""}
                            aria-label="Change role for ${escapeHTML(fullName)}"
                        >
                            <option
                                value="user"
                                ${!isAdmin ? "selected" : ""}
                            >
                                Reader
                            </option>

                            <option
                                value="admin"
                                ${isAdmin ? "selected" : ""}
                            >
                                Administrator
                            </option>
                        </select>

                        <span class="account-status ${isSuspended ? "suspended" : "active"}">
                            ${isSuspended ? "Suspended" : "Active"}
                        </span>

                        <button
                            type="button"
                            class="account-status-button ${isSuspended ? "restore-button" : "suspend-button"}"
                            data-user-id="${escapeHTML(user.id)}"
                            data-current-status="${escapeHTML(status)}"
                            ${isAdmin ? "disabled" : ""}
                        >
                            ${isSuspended ? "Restore" : "Suspend"}
                        </button>

                    </div>
                </td>

                <td>${escapeHTML(registeredDate)}</td>
            </tr>
        `;
    }).join("");
}

// =========================================
// 6. LOAD SAVED BOOKS
// =========================================

async function loadBooks() {
    const tableBody = document.querySelector("#books-table-body");
    const countLabel = document.querySelector("#book-count-label");

    if (!tableBody) return;

    try {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">Loading saved books...</td>
            </tr>
        `;

        const { data: books, error } = await supabase
            .from("library_books")
            .select("id, user_id, title, status, date_added")
            .order("date_added", { ascending: false });

        if (error) throw error;

        if (!books || books.length === 0) {
            allBooks = [];
            renderBooks([]);
            return;
        }

        const userIds = [
            ...new Set(books.map(book => book.user_id))
        ];

        const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", userIds);

        if (profileError) throw profileError;

        const profileMap = new Map(
            (profiles || []).map(profile => [
                profile.id,
                profile.full_name || "BookNest Reader"
            ])
        );

        allBooks = books.map(book => ({
            ...book,
            readerName:
                profileMap.get(book.user_id) || "BookNest Reader"
        }));

        renderBooks(allBooks);

        console.log("Saved books loaded:", allBooks.length);

    } catch (error) {
        console.error("Unable to load saved books:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="4">Unable to load saved books.</td>
            </tr>
        `;

        if (countLabel) {
            countLabel.textContent = "Books unavailable";
        }
    }

    const searchInput = document.querySelector("#book-search");

    if (searchInput && !searchInput.dataset.connected) {
        searchInput.addEventListener("input", () => {
            const searchTerm =
                searchInput.value.trim().toLowerCase();

            const filteredBooks = allBooks.filter(book => {
                const title = (book.title || "").toLowerCase();
                const reader = (book.readerName || "").toLowerCase();

                return title.includes(searchTerm) ||
                    reader.includes(searchTerm);
            });

            renderBooks(filteredBooks);
        });

        searchInput.dataset.connected = "true";
    }
}

// =========================================
// 7. DISPLAY SAVED BOOKS
// =========================================

function renderBooks(books) {
    const tableBody = document.querySelector("#books-table-body");
    const countLabel = document.querySelector("#book-count-label");

    if (!tableBody) return;

    if (countLabel) {
        countLabel.textContent =
            `${books.length} ${books.length === 1 ? "book" : "books"}`;
    }

    if (!books || books.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">No saved books found.</td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = books.map(book => {
        const title = book.title || "Untitled Book";
        const reader = book.readerName || "BookNest Reader";
        const status = book.status || "Unknown";

        let statusClass = "";

        if (status.toLowerCase() === "completed") {
            statusClass = "completed";
        } else if (status.toLowerCase() === "currently reading") {
            statusClass = "reading";
        } else if (status.toLowerCase() === "want to read") {
            statusClass = "want-to-read";
        }

        const addedDate = book.date_added
            ? new Date(book.date_added).toLocaleDateString(
                "en-GB",
                {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                }
            )
            : "Unavailable";

        return `
            <tr>
                <td><strong>${escapeHTML(title)}</strong></td>
                <td>${escapeHTML(reader)}</td>

                <td>
                    <span class="book-status ${statusClass}">
                        ${escapeHTML(status)}
                    </span>
                </td>

                <td>${escapeHTML(addedDate)}</td>
            </tr>
        `;
    }).join("");
}

// =========================================
// 8. LOAD READING GOALS
// =========================================

async function loadGoals() {
    const tableBody = document.querySelector("#goals-table-body");
    const countLabel = document.querySelector("#goal-count-label");

    if (!tableBody) return;

    try {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">Loading reading goals...</td>
            </tr>
        `;

        const { data: goals, error } = await supabase
            .from("reading_goals")
            .select("user_id, month_start, target_books, updated_at")
            .order("month_start", { ascending: false });

        if (error) throw error;

        if (!goals || goals.length === 0) {
            allGoals = [];
            renderGoals([]);
            return;
        }

        const userIds = [
            ...new Set(goals.map(goal => goal.user_id))
        ];

        const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", userIds);

        if (profileError) throw profileError;

        const profileMap = new Map(
            (profiles || []).map(profile => [
                profile.id,
                profile.full_name || "BookNest Reader"
            ])
        );

        allGoals = goals.map(goal => ({
            ...goal,
            readerName:
                profileMap.get(goal.user_id) || "BookNest Reader"
        }));

        renderGoals(allGoals);

    } catch (error) {
        console.error("Unable to load reading goals:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="4">Unable to load reading goals.</td>
            </tr>
        `;

        if (countLabel) {
            countLabel.textContent = "Goals unavailable";
        }
    }

    const searchInput = document.querySelector("#goal-search");

    if (searchInput && !searchInput.dataset.connected) {
        searchInput.addEventListener("input", () => {
            const searchTerm =
                searchInput.value.trim().toLowerCase();

            const filteredGoals = allGoals.filter(goal =>
                (goal.readerName || "").toLowerCase().includes(searchTerm)
            );

            renderGoals(filteredGoals);
        });

        searchInput.dataset.connected = "true";
    }
}

// =========================================
// 9. DISPLAY READING GOALS
// =========================================

function renderGoals(goals) {
    const tableBody = document.querySelector("#goals-table-body");
    const countLabel = document.querySelector("#goal-count-label");

    if (!tableBody) return;

    if (countLabel) {
        countLabel.textContent =
            `${goals.length} ${goals.length === 1 ? "goal" : "goals"}`;
    }

    if (!goals || goals.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">No reading goals found.</td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = goals.map(goal => {
        const reader = goal.readerName || "BookNest Reader";

        const month = goal.month_start
            ? new Date(goal.month_start + "T00:00:00")
                .toLocaleDateString("en-GB", {
                    month: "long",
                    year: "numeric"
                })
            : "Unavailable";

        const target = Number(goal.target_books) || 0;

        const updatedDate = goal.updated_at
            ? new Date(goal.updated_at).toLocaleDateString(
                "en-GB",
                {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                }
            )
            : "Unavailable";

        return `
            <tr>
                <td><strong>${escapeHTML(reader)}</strong></td>
                <td>${escapeHTML(month)}</td>
                <td>${target} books</td>
                <td>${escapeHTML(updatedDate)}</td>
            </tr>
        `;
    }).join("");
}

// =========================================
// 10. LOAD READING ACTIVITY RECORDS
// =========================================

async function loadActivityRecords() {
    const tableBody = document.querySelector("#activity-table-body");
    const countLabel = document.querySelector("#activity-count-label");

    if (!tableBody) return;

    try {
        tableBody.innerHTML = `
            <tr>
                <td colspan="3">Loading reading activity...</td>
            </tr>
        `;

        const { data: activities, error } = await supabase
            .from("reading_activity")
            .select("id, user_id, activity_date, created_at")
            .order("activity_date", { ascending: false });

        if (error) throw error;

        if (!activities || activities.length === 0) {
            allActivityRecords = [];
            renderActivityRecords([]);
            return;
        }

        const userIds = [
            ...new Set(activities.map(activity => activity.user_id))
        ];

        const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", userIds);

        if (profileError) throw profileError;

        const profileMap = new Map(
            (profiles || []).map(profile => [
                profile.id,
                profile.full_name || "BookNest Reader"
            ])
        );

        allActivityRecords = activities.map(activity => ({
            ...activity,
            readerName:
                profileMap.get(activity.user_id) || "BookNest Reader"
        }));

        renderActivityRecords(allActivityRecords);

    } catch (error) {
        console.error("Unable to load activity records:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="3">Unable to load reading activity.</td>
            </tr>
        `;

        if (countLabel) {
            countLabel.textContent = "Activity unavailable";
        }
    }

    const searchInput = document.querySelector("#activity-search");

    if (searchInput && !searchInput.dataset.connected) {
        searchInput.addEventListener("input", () => {
            const searchTerm =
                searchInput.value.trim().toLowerCase();

            const filteredActivities = allActivityRecords.filter(activity =>
                (activity.readerName || "").toLowerCase().includes(searchTerm)
            );

            renderActivityRecords(filteredActivities);
        });

        searchInput.dataset.connected = "true";
    }
}

// =========================================
// 11. DISPLAY READING ACTIVITY RECORDS
// =========================================

function renderActivityRecords(activities) {
    const tableBody = document.querySelector("#activity-table-body");
    const countLabel = document.querySelector("#activity-count-label");

    if (!tableBody) return;

    if (countLabel) {
        countLabel.textContent =
            `${activities.length} ${activities.length === 1 ? "record" : "records"}`;
    }

    if (!activities || activities.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="3">No reading activity records found.</td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = activities.map(activity => {
        const reader = activity.readerName || "BookNest Reader";

        const activityDate = activity.activity_date
            ? new Date(activity.activity_date + "T00:00:00")
                .toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                })
            : "Unavailable";

        const createdDate = activity.created_at
            ? new Date(activity.created_at).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            })
            : "Unavailable";

        return `
            <tr>
                <td><strong>${escapeHTML(reader)}</strong></td>
                <td>${escapeHTML(activityDate)}</td>
                <td>${escapeHTML(createdDate)}</td>
            </tr>
        `;
    }).join("");
}

// =========================================
// 12. REPORTS & ANALYTICS
// =========================================

async function loadAnalytics() {
    try {
        const [
            usersResult,
            booksResult,
            activityResult,
            goalsResult
        ] = await Promise.all([

            supabase.from("profiles")
                .select("created_at, role"),

            supabase.from("library_books")
                .select("status, date_added"),

            supabase.from("reading_activity")
                .select("activity_date"),

            supabase.from("reading_goals")
                .select("month_start, target_books")
        ]);

        if (usersResult.error) throw usersResult.error;
        if (booksResult.error) throw booksResult.error;
        if (activityResult.error) throw activityResult.error;
        if (goalsResult.error) throw goalsResult.error;

        createUserGrowthChart(usersResult.data || []);
        createReadingStatusChart(booksResult.data || []);
        createMonthlyActivityChart(activityResult.data || []);
        createMonthlyGoalsChart(goalsResult.data || []);

        console.log("BookNest analytics loaded.");

    } catch (error) {
        console.error("Unable to load analytics:", error);
    }
}

// =========================================
// 13. SIX-MONTH DATE LABELS
// =========================================

function getLastSixMonths() {
    const months = [];
    const today = new Date();

    for (let i = 5; i >= 0; i--) {
        const date = new Date(
            today.getFullYear(),
            today.getMonth() - i,
            1
        );

        const key =
            `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

        months.push({
            key,
            label: date.toLocaleDateString("en-GB", {
                month: "short",
                year: "numeric"
            })
        });
    }

    return months;
}

// =========================================
// 14. SHARED BAR CHART
// =========================================

function createBarChart(canvasId, labels, data, label, color) {
    const canvas = document.querySelector(`#${canvasId}`);

    if (!canvas) return;

    const existingChart = Chart.getChart(canvas);

    if (existingChart) {
        existingChart.destroy();
    }

    const chart = new Chart(canvas, {
        type: "bar",

        data: {
            labels,

            datasets: [{
                label,
                data,
                backgroundColor: color,
                borderRadius: 7,
                maxBarThickness: 48
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: false
                }
            },

            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    });

    analyticsCharts.push(chart);
}

// =========================================
// 15. USER REGISTRATION GROWTH
// =========================================

function createUserGrowthChart(users) {
    const months = getLastSixMonths();

    const counts = months.map(month =>
        users.filter(user => {
            if (!user.created_at) return false;

            const date = new Date(user.created_at);

            const key =
                `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

            return key === month.key &&
                (user.role || "").toLowerCase() === "user";
        }).length
    );

    createBarChart(
        "user-growth-chart",
        months.map(month => month.label),
        counts,
        "New readers",
        "#3978B8"
    );
}

// =========================================
// 16. READING STATUS BREAKDOWN
// =========================================

function createReadingStatusChart(books) {
    const canvas = document.querySelector("#reading-status-chart");

    if (!canvas) return;

    const existingChart = Chart.getChart(canvas);

    if (existingChart) {
        existingChart.destroy();
    }

    const statuses = [
        "Want to Read",
        "Currently Reading",
        "Completed"
    ];

    const counts = statuses.map(status =>
        books.filter(book => book.status === status).length
    );

    const chart = new Chart(canvas, {
        type: "doughnut",

        data: {
            labels: statuses,

            datasets: [{
                data: counts,
                backgroundColor: [
                    "#F4B49B",
                    "#EF8A36",
                    "#3978B8"
                ],
                borderWidth: 2,
                borderColor: "#FFFFFF"
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    position: "bottom"
                }
            }
        }
    });

    analyticsCharts.push(chart);
}

// =========================================
// 17. MONTHLY READING ACTIVITY
// =========================================

function createMonthlyActivityChart(activities) {
    const months = getLastSixMonths();

    const counts = months.map(month =>
        activities.filter(activity =>
            activity.activity_date &&
            activity.activity_date.startsWith(month.key)
        ).length
    );

    createBarChart(
        "monthly-activity-chart",
        months.map(month => month.label),
        counts,
        "Reading activity records",
        "#EF8A36"
    );
}

// =========================================
// 18. MONTHLY READING GOALS
// =========================================

function createMonthlyGoalsChart(goals) {
    const months = getLastSixMonths();

    const totals = months.map(month =>
        goals
            .filter(goal =>
                goal.month_start &&
                goal.month_start.startsWith(month.key)
            )
            .reduce(
                (total, goal) =>
                    total + (Number(goal.target_books) || 0),
                0
            )
    );

    createBarChart(
        "monthly-goals-chart",
        months.map(month => month.label),
        totals,
        "Target books",
        "#D5A64A"
    );
}

// =========================================
// 19. COMMUNITY SUMMARY
// =========================================

async function loadCommunitySummary() {
    const container = document.querySelector("#community-summary");

    if (!container) return;

    try {
        container.innerHTML =
            "<p>Loading community insights...</p>";

        const [
            usersResult,
            booksResult,
            activityResult,
            goalsResult
        ] = await Promise.all([

            supabase.from("profiles")
                .select("id, role"),

            supabase.from("library_books")
                .select("id, user_id, status"),

            supabase.from("reading_activity")
                .select("user_id"),

            supabase.from("reading_goals")
                .select("user_id, target_books")
        ]);

        if (usersResult.error) throw usersResult.error;
        if (booksResult.error) throw booksResult.error;
        if (activityResult.error) throw activityResult.error;
        if (goalsResult.error) throw goalsResult.error;

        const users = usersResult.data || [];
        const books = booksResult.data || [];
        const activities = activityResult.data || [];
        const goals = goalsResult.data || [];

        const readers = users.filter(
            user => (user.role || "").toLowerCase() === "user"
        );

        const activeReaders = new Set(
            activities.map(activity => activity.user_id)
        ).size;

        const completedBooks = books.filter(
            book => book.status === "Completed"
        ).length;

        const totalTargets = goals.reduce(
            (total, goal) =>
                total + (Number(goal.target_books) || 0),
            0
        );

        container.innerHTML = `
            <div class="community-summary-grid">

                <div class="community-stat">
                    <span class="community-stat-icon">👥</span>
                    <div>
                        <strong>${readers.length}</strong>
                        <span>Registered readers</span>
                    </div>
                </div>

                <div class="community-stat">
                    <span class="community-stat-icon">📖</span>
                    <div>
                        <strong>${books.length}</strong>
                        <span>Books in libraries</span>
                    </div>
                </div>

                <div class="community-stat">
                    <span class="community-stat-icon">🔥</span>
                    <div>
                        <strong>${activeReaders}</strong>
                        <span>Readers with recorded activity</span>
                    </div>
                </div>

                <div class="community-stat">
                    <span class="community-stat-icon">🏆</span>
                    <div>
                        <strong>${completedBooks}</strong>
                        <span>Books completed</span>
                    </div>
                </div>

                <div class="community-stat">
                    <span class="community-stat-icon">🎯</span>
                    <div>
                        <strong>${totalTargets}</strong>
                        <span>Combined reading targets</span>
                    </div>
                </div>

                <div class="community-stat">
                    <span class="community-stat-icon">📅</span>
                    <div>
                        <strong>${goals.length}</strong>
                        <span>Reading goals created</span>
                    </div>
                </div>

            </div>
        `;

    } catch (error) {
        console.error("Community summary error:", error);

        container.innerHTML = `
            <p class="activity-empty">
                Unable to load community insights.
            </p>
        `;
    }
}

// =========================================
// 20. USER ROLE AND ACCOUNT STATUS
// =========================================

function setupUserRoleControls() {
    const tableBody = document.querySelector("#users-table-body");

    if (!tableBody || tableBody.dataset.roleControlsConnected) {
        return;
    }

    // ROLE MANAGEMENT
    tableBody.addEventListener("change", async event => {
        const select = event.target;

        if (!select.matches(".user-role-select")) return;

        const userId = select.dataset.userId;
        const previousRole = select.dataset.currentRole;
        const newRole = select.value;

        if (newRole === previousRole) return;

        if (!window.confirm(
            `Are you sure you want to change this user's role to ${newRole === "admin" ? "Administrator" : "Reader"
            }?`
        )) {
            select.value = previousRole;
            return;
        }

        select.disabled = true;

        try {
            const { error } = await supabase.rpc("update_user_role", {
                target_user_id: userId,
                new_role: newRole
            });

            if (error) throw error;

            allUsers = allUsers.map(user =>
                user.id === userId
                    ? { ...user, role: newRole }
                    : user
            );

            refreshUserTable();

            alert("User role updated successfully.");

        } catch (error) {
            console.error("Role update failed:", error);

            select.value = previousRole;
            select.disabled = false;

            alert(
                error.message ||
                "Unable to update user role. Please try again."
            );
        }
    });

    // ACCOUNT SUSPENSION AND RESTORATION
    tableBody.addEventListener("click", async event => {
        const button = event.target.closest(".account-status-button");

        if (!button) return;

        const userId = button.dataset.userId;
        const previousStatus = button.dataset.currentStatus;

        const newStatus =
            previousStatus === "suspended" ? "active" : "suspended";

        const action =
            newStatus === "suspended" ? "suspend" : "restore";

        if (!window.confirm(
            `Are you sure you want to ${action} this reader's account?`
        )) {
            return;
        }

        button.disabled = true;

        try {
            const { error } = await supabase.rpc(
                "update_account_status",
                {
                    target_user_id: userId,
                    new_status: newStatus
                }
            );

            if (error) throw error;

            allUsers = allUsers.map(user =>
                user.id === userId
                    ? { ...user, account_status: newStatus }
                    : user
            );

            refreshUserTable();

            alert(
                newStatus === "suspended"
                    ? "Reader account suspended successfully."
                    : "Reader account restored successfully."
            );

            console.log("Account status updated:", userId, newStatus);

        } catch (error) {
            console.error("Account status update failed:", error);

            button.disabled = false;

            alert(
                error.message ||
                "Unable to update account status. Please try again."
            );
        }
    });

    tableBody.dataset.roleControlsConnected = "true";
}

// =========================================
// 21. REFRESH USER TABLE AFTER CHANGES
// =========================================

function refreshUserTable() {
    const searchTerm =
        document.querySelector("#user-search")?.value
            .trim()
            .toLowerCase() || "";

    const filteredUsers = allUsers.filter(user => {
        const name = (user.full_name || "").toLowerCase();
        const email = (user.email || "").toLowerCase();

        return name.includes(searchTerm) ||
            email.includes(searchTerm);
    });

    renderUsers(filteredUsers);
}

// =========================================
// 22. ESCAPE HTML
// =========================================

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}

// =========================================
// 23. START ADMIN DASHBOARD
// =========================================

verifyAdminAccess();


// =========================================
// ADMIN PROFILE PHOTO UPLOADER
// =========================================

const adminPhotoUpload = document.querySelector("#admin-photo-upload");
const adminProfilePhoto = document.querySelector("#admin-profile-photo");
const adminAvatarPlaceholder = document.querySelector("#admin-avatar-placeholder");

const ADMIN_PHOTO_KEY = "booknest-admin-profile-photo";

// Display a saved profile photo
function displayAdminPhoto(photo) {
    if (!adminProfilePhoto || !adminAvatarPlaceholder) return;

    adminProfilePhoto.src = photo;
    adminProfilePhoto.hidden = false;
    adminAvatarPlaceholder.hidden = true;
}

// Load the saved photo when the dashboard opens
try {
    const savedAdminPhoto = localStorage.getItem(ADMIN_PHOTO_KEY);

    if (savedAdminPhoto) {
        displayAdminPhoto(savedAdminPhoto);
    }
} catch (error) {
    console.error("Could not load administrator profile photo:", error);
}

// Open the local photo picker and process the selected image
adminPhotoUpload?.addEventListener("change", async (event) => {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        alert("Please select a valid image.");
        return;
    }

    try {
        const image = await createImageBitmap(file);

        // Resize the image to reduce browser storage usage
        const canvas = document.createElement("canvas");
        const maxSize = 400;

        const scale = Math.min(
            maxSize / image.width,
            maxSize / image.height,
            1
        );

        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);

        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        const compressedPhoto = canvas.toDataURL("image/jpeg", 0.82);

        // Save the photo locally in this browser
        localStorage.setItem(ADMIN_PHOTO_KEY, compressedPhoto);

        // Display the selected photo
        displayAdminPhoto(compressedPhoto);

        image.close();

    } catch (error) {
        console.error("Profile photo upload failed:", error);
        alert("Could not save this photo. Please try another image.");
    }

    // Allow selecting the same image again
    event.target.value = "";
});