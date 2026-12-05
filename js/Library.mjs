import {
    getReadingActivity,
    recordReadingToday
} from "./services/reading-activity.mjs";

import {
    getLibrary,
    updateBookStatus,
    removeBook,
    getReadingGoal,
    saveReadingGoal
} from "./services/library-storage.mjs";

import { getCurrentUser } from "./services/auth.mjs";
import "./Navigation.mjs";
// ==========================================
// DOM ELEMENTS
// ==========================================

const libraryContainer = document.querySelector("#library-books");
const libraryMessage = document.querySelector("#library-message");
const statusFilter = document.querySelector("#status-filter");

const totalBooks = document.querySelector("#total-books");
const wantToReadCount = document.querySelector("#want-to-read-count");
const currentlyReadingCount = document.querySelector("#currently-reading-count");
const completedCount = document.querySelector("#completed-count");

const completedMonthCount = document.querySelector("#completed-month-count");
const completedYearCount = document.querySelector("#completed-year-count");
const completionRate = document.querySelector("#completion-rate");

const readingHistoryContainer =
    document.querySelector("#reading-history");

// Reading goals elements
const readingGoalInput = document.querySelector("#reading-goal-target");
const saveReadingGoalButton = document.querySelector("#save-reading-goal");
const readingGoalMessage = document.querySelector("#reading-goal-message");
const readingGoalCount = document.querySelector("#reading-goal-count");
const readingGoalProgress = document.querySelector("#reading-goal-progress");
const readingGoalProgressFill = document.querySelector("#reading-goal-progress-fill");
const readingGoalPercentage = document.querySelector("#reading-goal-percentage");

// Reading streak elements
const currentStreakElement = document.querySelector("#current-streak");
const longestStreakElement = document.querySelector("#longest-streak");
const recordReadingButton = document.querySelector("#record-reading-today");
const readingStreakMessage = document.querySelector("#reading-streak-message");

const calendarMonthYear = document.querySelector("#calendar-month-year");
const calendarDays = document.querySelector("#calendar-days");
const previousMonthButton = document.querySelector("#previous-month");
const nextMonthButton = document.querySelector("#next-month");
const calendarMessage = document.querySelector("#calendar-message");

// Reading activity chart
const readingActivityChart = document.querySelector(
    "#reading-activity-chart"
);

// Footer year
const currentYearElement = document.querySelector("#current-year");

if (currentYearElement) {
    currentYearElement.textContent = new Date().getFullYear();
}

// ==========================================
// READING STREAK CALCULATION
// ==========================================

function calculateReadingStreaks(activity) {
    const dates = [
        ...new Set(activity.map((item) => item.activity_date))
    ].sort();

    if (dates.length === 0) {
        return {
            currentStreak: 0,
            longestStreak: 0
        };
    }

    const dateToNumber = (dateString) => {
        const [year, month, day] = dateString.split("-").map(Number);

        return Date.UTC(year, month - 1, day);
    };

    const today = new Date();

    const todayString = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");

    const yesterday = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - 1
    );

    const yesterdayString = [
        yesterday.getFullYear(),
        String(yesterday.getMonth() + 1).padStart(2, "0"),
        String(yesterday.getDate()).padStart(2, "0")
    ].join("-");

    // Calculate the longest streak
    let longestStreak = 1;
    let runningStreak = 1;

    for (let i = 1; i < dates.length; i++) {
        const difference =
            (dateToNumber(dates[i]) - dateToNumber(dates[i - 1])) /
            86400000;

        if (difference === 1) {
            runningStreak++;
        } else {
            runningStreak = 1;
        }

        longestStreak = Math.max(longestStreak, runningStreak);
    }

    // Calculate the current streak
    let currentStreak = 0;

    const lastDate = dates[dates.length - 1];

    if (lastDate === todayString || lastDate === yesterdayString) {
        currentStreak = 1;

        for (let i = dates.length - 1; i > 0; i--) {
            const difference =
                (dateToNumber(dates[i]) - dateToNumber(dates[i - 1])) /
                86400000;

            if (difference === 1) {
                currentStreak++;
            } else {
                break;
            }
        }
    }

    return {
        currentStreak,
        longestStreak
    };
}

// ==========================================
// DISPLAY READING STREAKS
// ==========================================

async function displayReadingStreaks() {
    if (!currentStreakElement || !longestStreakElement) return;

    try {
        const activity = await getReadingActivity();

        const streaks = calculateReadingStreaks(activity);

        currentStreakElement.textContent = streaks.currentStreak;
        longestStreakElement.textContent = streaks.longestStreak;

    } catch (error) {
        console.error("Reading streak error:", error);

        if (readingStreakMessage) {
            readingStreakMessage.textContent =
                error.message || "Unable to load reading streaks.";
        }
    }
}

// ==========================================
// RECORD READING ACTIVITY
// ==========================================

if (recordReadingButton) {
    recordReadingButton.addEventListener("click", async () => {
        recordReadingButton.disabled = true;

        if (readingStreakMessage) {
            readingStreakMessage.textContent =
                "Recording your reading activity...";
        }

        try {
            await recordReadingToday();

            recordReadingButton.textContent = "Reading Recorded ✓";
            recordReadingButton.disabled = true;

            readingStreakMessage.textContent =
                "Great job! Your reading activity has been recorded.";

            await displayReadingStreaks();
            await loadReadingCalendar();

            if (readingStreakMessage) {
                readingStreakMessage.textContent =
                    "Great job! Your reading activity has been recorded for today.";
            }

        } catch (error) {
            console.error("Unable to record reading:", error);
            recordReadingButton?.addEventListener("click", () => {
                recordReadingButton.textContent = "I Read Today";
            });

            if (readingStreakMessage) {
                readingStreakMessage.textContent =
                    error.message || "Unable to record reading activity.";
            }

        } finally {
            recordReadingButton.disabled = false;
        }
    });
}

// ==========================================
// UPDATE LIBRARY STATISTICS
// ==========================================

function updateStatistics(books) {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const completedBooks = books.filter(
        (book) => book.status === "Completed"
    );

    const completedThisMonth = completedBooks.filter((book) => {
        if (!book.completedAt) return false;

        const completedDate = new Date(book.completedAt);

        return (
            completedDate.getMonth() === currentMonth &&
            completedDate.getFullYear() === currentYear
        );
    });

    const completedThisYear = completedBooks.filter((book) => {
        if (!book.completedAt) return false;

        const completedDate = new Date(book.completedAt);

        return completedDate.getFullYear() === currentYear;
    });

    const rate = books.length
        ? Math.round((completedBooks.length / books.length) * 100)
        : 0;

    if (totalBooks) {
        totalBooks.textContent = books.length;
    }

    if (wantToReadCount) {
        wantToReadCount.textContent = books.filter(
            (book) => book.status === "Want to Read"
        ).length;
    }

    if (currentlyReadingCount) {
        currentlyReadingCount.textContent = books.filter(
            (book) => book.status === "Currently Reading"
        ).length;
    }

    if (completedCount) {
        completedCount.textContent = completedBooks.length;
    }

    if (completedMonthCount) {
        completedMonthCount.textContent = completedThisMonth.length;
    }

    if (completedYearCount) {
        completedYearCount.textContent = completedThisYear.length;
    }

    if (completionRate) {
        completionRate.textContent = `${rate}%`;
    }
}

// ==========================================
// READING ACTIVITY CHART
// ==========================================

function displayReadingActivity(books) {
    if (!readingActivityChart) return;

    const now = new Date();

    // Prepare the last six months, including the current month
    const months = [];

    for (let i = 5; i >= 0; i--) {
        const date = new Date(
            now.getFullYear(),
            now.getMonth() - i,
            1
        );

        months.push({
            month: date.toLocaleDateString("en-US", {
                month: "short"
            }),
            year: date.getFullYear(),
            count: 0
        });
    }

    // Count completed books for each month
    books.forEach((book) => {
        if (book.status !== "Completed" || !book.completedAt) {
            return;
        }

        const completedDate = new Date(book.completedAt);

        if (Number.isNaN(completedDate.getTime())) return;

        const monthData = months.find(
            (month) =>
                month.month === completedDate.toLocaleDateString("en-US", {
                    month: "short"
                }) &&
                month.year === completedDate.getFullYear()
        );

        if (monthData) {
            monthData.count++;
        }
    });

    const highestCount = Math.max(
        ...months.map((month) => month.count),
        1
    );

    readingActivityChart.innerHTML = `
        <div class="activity-chart-bars">
            ${months.map((month) => {
        const barHeight = month.count
            ? Math.max((month.count / highestCount) * 100, 5)
            : 0;

        return `
                    <div class="activity-chart-column">
                        <span class="activity-chart-count">
                            ${month.count}
                        </span>

                        <div class="activity-chart-bar-wrapper">
                            <div
                                class="activity-chart-bar"
                                style="height: ${barHeight}%"
                                title="${month.count} books completed"
                            ></div>
                        </div>

                        <span class="activity-chart-month">
                            ${month.month}
                        </span>
                    </div>
                `;
    }).join("")}
        </div>
    `;
}

// ==========================================
// READING HISTORY
// ==========================================

function displayReadingHistory(books) {
    if (!readingHistoryContainer) return;

    const completedBooks = books
        .filter((book) => book.status === "Completed" && book.completedAt)
        .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));

    readingHistoryContainer.innerHTML = "";

    if (completedBooks.length === 0) {
        readingHistoryContainer.innerHTML =
            "<p>You haven't completed any books with a recorded completion date yet. Keep reading!</p>";
        return;
    }

    completedBooks.forEach((book) => {
        const item = document.createElement("article");
        item.classList.add("reading-history-item");

        const cover = document.createElement("img");
        cover.src = book.cover || "https://placehold.co/80x110?text=No+Cover";
        cover.alt = `Cover of ${book.title}`;

        const information = document.createElement("div");
        information.classList.add("reading-history-information");

        const title = document.createElement("h3");
        title.textContent = book.title;

        const author = document.createElement("p");
        author.textContent = `By ${book.authors.join(", ")}`;

        const date = document.createElement("p");
        date.textContent = `Completed on ${new Date(book.completedAt).toLocaleDateString()}`;

        information.append(title, author, date);
        item.append(cover, information);

        readingHistoryContainer.appendChild(item);
    });
}

// ==========================================
// READING GOALS
// ==========================================

// Get the first day of the current month
function getCurrentMonthStart() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}-01`;
}

// Load and display the monthly reading goal
async function displayReadingGoal() {
    if (!readingGoalInput) return;

    readingGoalMessage.textContent = "";

    try {
        const monthStart = getCurrentMonthStart();
        const goal = await getReadingGoal(monthStart);

        const target = goal?.targetBooks || 0;

        if (target > 0) {
            readingGoalInput.value = target;
        }

        const books = await getLibrary();

        const currentMonth = new Date();
        const currentYear = currentMonth.getFullYear();
        const currentMonthNumber = currentMonth.getMonth();

        const completedThisMonth = books.filter((book) => {
            if (book.status !== "Completed" || !book.completedAt) {
                return false;
            }

            const completionDate = new Date(book.completedAt);

            return (
                completionDate.getFullYear() === currentYear &&
                completionDate.getMonth() === currentMonthNumber
            );
        }).length;

        const percentage = target > 0
            ? Math.min(Math.round((completedThisMonth / target) * 100), 100)
            : 0;

        readingGoalCount.textContent = target > 0
            ? `${completedThisMonth} of ${target} books completed`
            : `${completedThisMonth} books completed. Set a goal to track your progress.`;

        readingGoalPercentage.textContent = `${percentage}% completed`;

        readingGoalProgress.setAttribute("aria-valuenow", percentage);
        readingGoalProgressFill.style.width = `${percentage}%`;

    } catch (error) {
        console.error("Reading goal loading error:", error);

        readingGoalMessage.textContent =
            error.message || "Unable to load your reading goal.";
    }
}

// Save the monthly reading goal
saveReadingGoalButton?.addEventListener("click", async () => {
    const target = Number(readingGoalInput.value);

    if (!Number.isInteger(target) || target < 1 || target > 100) {
        readingGoalMessage.textContent =
            "Please enter a target between 1 and 100 books.";

        return;
    }

    saveReadingGoalButton.disabled = true;
    saveReadingGoalButton.textContent = "Saving...";

    try {
        await saveReadingGoal(getCurrentMonthStart(), target);

        readingGoalMessage.textContent =
            "Your monthly reading goal has been saved!";

        await displayReadingGoal();

    } catch (error) {
        console.error("Reading goal saving error:", error);

        readingGoalMessage.textContent =
            error.message || "Unable to save your reading goal.";

    } finally {
        saveReadingGoalButton.disabled = false;
        saveReadingGoalButton.textContent = "Save Goal";
    }
});

// READING CALENDAR

let calendarDate = new Date();
let readingDates = new Set();

function getLocalDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function renderReadingCalendar() {
    if (!calendarDays || !calendarMonthYear) return;

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    calendarMonthYear.textContent = calendarDate.toLocaleDateString(
        "en-US",
        {
            month: "long",
            year: "numeric"
        }
    );

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = getLocalDateString(new Date());

    let calendarHTML = "";

    // Empty spaces before the first day
    for (let i = 0; i < firstDay; i++) {
        calendarHTML += `<div class="calendar-empty"></div>`;
    }

    // Calendar dates
    for (let day = 1; day <= daysInMonth; day++) {
        const dateString = getLocalDateString(
            new Date(year, month, day)
        );

        const isReadingDay = readingDates.has(dateString);
        const isToday = dateString === today;

        let classes = "calendar-day";

        if (isReadingDay) {
            classes += " reading-day";
        }

        if (isToday) {
            classes += " today-day";
        }

        let label = dateString;

        if (isReadingDay) {
            label += ", reading day";
        }

        if (isToday) {
            label += ", today";
        }

        calendarHTML += `
            <div
                class="${classes}"
                aria-label="${label}"
                title="${label}"
            >
                ${day}
            </div>
        `;
    }

    calendarDays.innerHTML = calendarHTML;

    // Prevent navigating beyond the current month
    if (nextMonthButton) {
        const nextMonth = new Date(year, month + 1, 1);
        const currentMonth = new Date(
            new Date().getFullYear(),
            new Date().getMonth(),
            1
        );

        nextMonthButton.disabled = nextMonth > currentMonth;
    }
}

async function loadReadingCalendar() {
    if (!calendarDays) return;

    try {
        calendarMessage.textContent = "";
        calendarDays.innerHTML = "<p>Loading calendar...</p>";

        const activity = await getReadingActivity();

        readingDates = new Set(
            activity.map((item) => item.activity_date)
        );

        renderReadingCalendar();

    } catch (error) {
        console.error("Reading calendar loading error:", error);

        calendarMessage.textContent =
            "Unable to load your reading calendar.";

        calendarDays.textContent =
            "Please try refreshing the page.";
    }
}

// Previous month
previousMonthButton?.addEventListener("click", () => {
    calendarDate = new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth() - 1,
        1
    );

    renderReadingCalendar();
});

// Next month
nextMonthButton?.addEventListener("click", () => {
    const nextMonth = new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth() + 1,
        1
    );

    const currentMonth = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1
    );

    if (nextMonth > currentMonth) return;

    calendarDate = nextMonth;
    renderReadingCalendar();
});

// ==========================================
// DISPLAY LIBRARY BOOKS
// ==========================================

async function displayLibrary() {
    libraryContainer.innerHTML = "<p>Loading your library...</p>";
    libraryMessage.textContent = "";

    try {
        const books = await getLibrary();

        updateStatistics(books);
        displayReadingActivity(books);
        displayReadingHistory(books);
        await displayReadingStreaks();

        const selectedStatus = statusFilter?.value || "All";

        const filteredBooks = selectedStatus === "All"
            ? books
            : selectedStatus === "Favorites"
                ? books.filter((book) => book.isFavorite)
                : books.filter((book) => book.status === selectedStatus);

        libraryContainer.innerHTML = "";

        if (filteredBooks.length === 0) {
            libraryContainer.innerHTML = books.length === 0
                ? "<p>Your library is empty. Discover books and add them to your collection!</p>"
                : "<p>No books match this reading status.</p>";

            return;
        }

        filteredBooks.forEach((book) => {
            const card = document.createElement("article");
            card.classList.add("library-book-card");

            const cover = document.createElement("img");
            cover.src = book.cover || "https://placehold.co/150x220?text=No+Cover";
            cover.alt = `Cover of ${book.title}`;
            cover.classList.add("library-book-cover");

            const information = document.createElement("div");
            information.classList.add("library-book-information");

            const title = document.createElement("h2");
            title.textContent = book.title;

            const author = document.createElement("p");
            author.textContent = `By ${book.authors.join(", ")}`;

            const statusLabel = document.createElement("label");
            statusLabel.textContent = "Reading Status: ";

            const statusSelect = document.createElement("select");

            const statuses = [
                "Want to Read",
                "Currently Reading",
                "Completed"
            ];

            statuses.forEach((status) => {
                const option = document.createElement("option");
                option.value = status;
                option.textContent = status;
                statusSelect.appendChild(option);
            });

            statusSelect.value = book.status;

            statusSelect.addEventListener("change", async () => {
                statusSelect.disabled = true;

                try {
                    await updateBookStatus(book.id, statusSelect.value);

                    await displayLibrary();
                    await displayReadingGoal();

                } catch (error) {
                    console.error("Status update error:", error);

                    libraryMessage.textContent =
                        error.message || "Unable to update reading status.";

                    await displayLibrary();
                    await displayReadingGoal();
                }
            });

            statusLabel.appendChild(statusSelect);

            const removeButton = document.createElement("button");
            removeButton.textContent = "Remove from Library";
            removeButton.classList.add("remove-book-button");

            removeButton.addEventListener("click", async () => {
                removeButton.disabled = true;
                removeButton.textContent = "Removing...";

                try {
                    await removeBook(book.id);
                    await displayLibrary();

                } catch (error) {
                    console.error("Remove book error:", error);

                    libraryMessage.textContent =
                        error.message || "Unable to remove this book.";

                    await displayLibrary();
                }
            });

            information.append(
                title,
                author,
                statusLabel,
                removeButton
            );

            card.append(cover, information);
            libraryContainer.appendChild(card);
        });

    } catch (error) {
        console.error("Library loading error:", error);

        libraryContainer.innerHTML = "";

        libraryMessage.textContent =
            error.message || "Unable to load your library. Please try again.";
    }
}

// ==========================================
// FILTER BOOKS
// ==========================================

statusFilter?.addEventListener("change", displayLibrary);

// ==========================================
// INITIAL PAGE LOAD AND AUTHENTICATION
// ==========================================

async function initializeLibraryPage() {
    try {
        // Verify that a user is logged in
        const user = await getCurrentUser();

        // Redirect unauthenticated users
        if (!user) {
            window.location.replace("login.html");
            return;
        }

        // Load private library information
        await Promise.all([
            displayLibrary(),
            displayReadingGoal(),
            loadReadingCalendar()
        ]);

    } catch (error) {
        console.error("Authentication verification error:", error);

        if (libraryMessage) {
            libraryMessage.textContent =
                "Unable to verify your login. Please refresh the page and try again.";
        }
    }
}

initializeLibraryPage();
