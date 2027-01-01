import { getBookDetails } from "./services/google-books.mjs";
import "./Navigation.mjs";

import {
    saveBook,
    toggleFavorite,
    getFavoriteStatus
} from "./services/library-storage.mjs";

import { getCurrentUser } from "./services/auth.mjs";

// ==========================================
// DOM ELEMENTS
// ==========================================

const detailsContainer = document.querySelector("#book-details");
const detailsMessage = document.querySelector("#details-message");

const currentYear = document.querySelector("#current-year");

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}

// ==========================================
// AUTHENTICATION CHECK
// ==========================================

async function requireLogin() {
    try {
        const user = await getCurrentUser();

        if (!user) {
            detailsMessage.textContent =
                "Please log in to save books or manage your Favorites.";

            setTimeout(() => {
                window.location.href = "login.html";
            }, 1200);

            return false;
        }

        return true;

    } catch (error) {
        console.error("Authentication error:", error);

        detailsMessage.textContent =
            "Unable to verify your login. Please try again.";

        return false;
    }
}

// ==========================================
// DISPLAY BOOK INFORMATION
// ==========================================

async function displayBook(book) {
    if (!detailsContainer) return;

    detailsContainer.innerHTML = "";

    const cover = document.createElement("img");
    cover.classList.add("details-cover");
    cover.src = book.cover || "https://placehold.co/300x450?text=No+Cover";
    cover.alt = `Cover of ${book.title}`;

    cover.onerror = () => {
        cover.src = "https://placehold.co/300x450?text=No+Cover";
    };

    const information = document.createElement("div");
    information.classList.add("details-information");

    const title = document.createElement("h1");
    title.textContent = book.title || "Untitled Book";

    const author = document.createElement("p");
    author.classList.add("details-author");
    author.textContent = `By ${(book.authors || ["Unknown Author"]).join(", ")}`;

    const publication = document.createElement("p");
    publication.textContent =
        `First published: ${book.firstPublishDate || "Not available"}`;

    const descriptionHeading = document.createElement("h2");
    descriptionHeading.textContent = "About This Book";

    const description = document.createElement("p");
    description.textContent =
        book.description || "No description available.";

    const subjectsHeading = document.createElement("h2");
    subjectsHeading.textContent = "Subjects";

    const subjects = document.createElement("p");
    subjects.textContent = book.subjects?.length
        ? book.subjects.slice(0, 8).join(" • ")
        : "No subjects available.";

    // ==========================================
    // READ BOOK
    // ==========================================

    const readButton = document.createElement("button");
    readButton.classList.add("save-book-button");
    readButton.textContent = "Read Book";

    readButton.addEventListener("click", () => {
        if (!book.id || !/^\/works\/[^/]+$/.test(book.id)) {
            detailsMessage.textContent =
                "Unable to open this book. Its identifier is invalid.";
            return;
        }

        const readerUrl =
            `reader.html?work=${encodeURIComponent(book.id)}`;

        window.location.href = readerUrl;
    });

    // ==========================================
    // SAVE TO MY LIBRARY
    // ==========================================

    const saveButton = document.createElement("button");
    saveButton.classList.add("save-book-button");
    saveButton.textContent = "Add to My Library";

    saveButton.addEventListener("click", async () => {
        const authenticated = await requireLogin();

        if (!authenticated) return;

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            const wasSaved = await saveBook({
                id: book.id,
                title: book.title,
                authors: book.authors,
                description: book.description,
                cover: book.cover,
                firstPublishDate: book.firstPublishDate
            });

            saveButton.textContent = wasSaved
                ? "Added to My Library ✓"
                : "Already in My Library ✓";

            detailsMessage.textContent = wasSaved
                ? "Book successfully saved to your library."
                : "This book is already in your library.";

        } catch (error) {
            console.error("Save book error:", error);

            saveButton.textContent = "Add to My Library";

            detailsMessage.textContent =
                error.message || "Unable to save this book.";

        } finally {
            saveButton.disabled = false;
        }
    });

    // ==========================================
    // FAVORITES
    // ==========================================

    const favoriteButton = document.createElement("button");
    favoriteButton.classList.add("save-book-button");
    favoriteButton.textContent = "♡ Add to Favorites";

    try {
        const user = await getCurrentUser();

        if (user) {
            const isFavorite = await getFavoriteStatus(book.id);

            favoriteButton.textContent = isFavorite
                ? "♥ Remove from Favorites"
                : "♡ Add to Favorites";
        }

    } catch (error) {
        console.error("Favorite status error:", error);
    }

    favoriteButton.addEventListener("click", async () => {
        const authenticated = await requireLogin();

        if (!authenticated) return;

        favoriteButton.disabled = true;
        favoriteButton.textContent = "Updating...";

        try {
            const isFavorite = await toggleFavorite({
                id: book.id,
                title: book.title,
                authors: book.authors,
                description: book.description,
                cover: book.cover,
                firstPublishDate: book.firstPublishDate
            });

            favoriteButton.textContent = isFavorite
                ? "♥ Remove from Favorites"
                : "♡ Add to Favorites";

            detailsMessage.textContent = isFavorite
                ? "Added to your Favorites!"
                : "Removed from your Favorites.";

        } catch (error) {
            console.error("Favorite update error:", error);

            detailsMessage.textContent =
                error.message || "Unable to update Favorites.";

            try {
                const isFavorite = await getFavoriteStatus(book.id);

                favoriteButton.textContent = isFavorite
                    ? "♥ Remove from Favorites"
                    : "♡ Add to Favorites";

            } catch {
                favoriteButton.textContent = "♡ Add to Favorites";
            }

        } finally {
            favoriteButton.disabled = false;
        }
    });

    // ==========================================
    // ADD ELEMENTS TO THE PAGE
    // ==========================================

    information.append(
        title,
        author,
        publication,
        descriptionHeading,
        description,
        subjectsHeading,
        subjects,
        readButton,
        saveButton,
        favoriteButton
    );

    detailsContainer.append(cover, information);

    detailsMessage.textContent = "";
}

// ==========================================
// GET BOOK IDENTIFIER FROM URL
// ==========================================

const params = new URLSearchParams(window.location.search);
const workKey = params.get("work");

// ==========================================
// LOAD BOOK DETAILS
// ==========================================

async function loadBookDetails() {
    if (!detailsContainer || !detailsMessage) return;

    if (!workKey || !/^\/works\/[^/]+$/.test(workKey)) {
        detailsMessage.textContent =
            "Invalid book link. Please return to Discover.";
        return;
    }

    try {
        detailsMessage.textContent = "Loading book details...";

        const book = await getBookDetails(workKey);

        await displayBook(book);

    } catch (error) {
        console.error("Book details error:", error);

        detailsMessage.textContent =
            "Unable to load this book. Please try another book.";
    }
}

loadBookDetails();
