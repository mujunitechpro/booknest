import { searchBooks } from "./services/google-books.mjs";
import "./Navigation.mjs";

// =========================================
// DOM ELEMENTS
// =========================================

const searchForm = document.querySelector("#book-search-form");
const searchInput = document.querySelector("#book-search-input");
const searchResults = document.querySelector("#search-results");
const searchMessage = document.querySelector("#search-message");

const authorFilter = document.querySelector("#author-filter");
const categoryFilter = document.querySelector("#category-filter");
const sortFilter = document.querySelector("#sort-filter");
const clearFiltersButton = document.querySelector("#clear-filters");

const pagination = document.querySelector("#pagination");
const previousPageButton = document.querySelector("#previous-page");
const nextPageButton = document.querySelector("#next-page");
const pageInfo = document.querySelector("#page-info");

const currentYear = document.querySelector("#current-year");

// =========================================
// SETTINGS
// =========================================

const BOOKS_PER_PAGE = 6;
const FALLBACK_COVER = "https://placehold.co/160x230?text=No+Cover";

let allBooks = [];
let currentPage = 1;

// =========================================
// GENERAL PAGE SETUP
// =========================================

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}

// =========================================
// CATEGORY FILTERING
// =========================================

function matchesCategory(book, category) {
    if (!category || category === "all") {
        return true;
    }

    const subjects = (book.subjects || [])
        .join(" ")
        .toLowerCase()
        .replace(/[-_]/g, " ");

    const categoryKeywords = {
        fiction: ["fiction"],
        science: ["science"],
        technology: ["technology", "computers"],
        business: ["business", "management", "economics"],
        history: ["history"],
        romance: ["romance"],
        education: ["education", "teaching"],
        "self-help": [
            "self help",
            "self improvement",
            "personal development"
        ],
        "personal development": [
            "personal development",
            "self help",
            "self improvement"
        ]
    };

    const keywords = categoryKeywords[category] || [category];

    return keywords.some((keyword) => subjects.includes(keyword));
}

// =========================================
// FILTER AND SORT BOOKS
// =========================================

function getFilteredBooks() {
    const authorTerm = authorFilter?.value.trim().toLowerCase() || "";
    const selectedCategory = categoryFilter?.value || "all";
    const sortOption = sortFilter?.value || "relevance";

    let filteredBooks = [...allBooks];

    // Filter by author
    if (authorTerm) {
        filteredBooks = filteredBooks.filter((book) => {
            const authors = book.volumeInfo?.authors || [];

            return authors.some((author) =>
                String(author).toLowerCase().includes(authorTerm)
            );
        });
    }

    // Filter by category
    filteredBooks = filteredBooks.filter((book) =>
        matchesCategory(book, selectedCategory)
    );

    // Sort by title A-Z
    if (sortOption === "title-asc") {
        filteredBooks.sort((a, b) =>
            (a.volumeInfo?.title || "").localeCompare(
                b.volumeInfo?.title || ""
            )
        );
    }

    // Sort by title Z-A
    if (sortOption === "title-desc") {
        filteredBooks.sort((a, b) =>
            (b.volumeInfo?.title || "").localeCompare(
                a.volumeInfo?.title || ""
            )
        );
    }

    // Sort newest first
    if (sortOption === "newest") {
        filteredBooks.sort((a, b) => {
            const yearA = Number(a.firstPublishYear) || 0;
            const yearB = Number(b.firstPublishYear) || 0;

            return yearB - yearA;
        });
    }

    // Sort oldest first
    if (sortOption === "oldest") {
        filteredBooks.sort((a, b) => {
            const yearA = Number(a.firstPublishYear) || Infinity;
            const yearB = Number(b.firstPublishYear) || Infinity;

            return yearA - yearB;
        });
    }

    return filteredBooks;
}

// =========================================
// DISPLAY BOOKS
// =========================================

function displayBooks(books) {
    if (!searchResults) return;

    searchResults.innerHTML = "";

    const totalBooks = books.length;
    const totalPages = Math.ceil(totalBooks / BOOKS_PER_PAGE);

    // Handle empty results
    if (totalBooks === 0) {
        if (searchMessage) {
            searchMessage.textContent =
                allBooks.length === 0
                    ? "No books found. Try another search."
                    : "No books match your selected filters. Try changing your filters.";
        }

        if (pagination) {
            pagination.hidden = true;
        }

        return;
    }

    // Keep current page within valid limits
    currentPage = Math.min(
        Math.max(currentPage, 1),
        totalPages
    );

    const startIndex = (currentPage - 1) * BOOKS_PER_PAGE;
    const endIndex = startIndex + BOOKS_PER_PAGE;

    const currentBooks = books.slice(startIndex, endIndex);

    if (searchMessage) {
        searchMessage.textContent =
            `Showing ${startIndex + 1}-${Math.min(endIndex, totalBooks)} of ${totalBooks} books.`;
    }

    currentBooks.forEach((book) => {
        const info = book.volumeInfo || {};

        const title = info.title || "Untitled Book";

        const authors = Array.isArray(info.authors)
            ? info.authors.join(", ")
            : info.authors || "Unknown Author";

        const description = String(
            info.description || "No description available."
        );

        const cover = info.imageLinks?.thumbnail?.replace(
            "http://",
            "https://"
        );

        // Book card
        const bookCard = document.createElement("article");
        bookCard.classList.add("book-card");

        // Book cover
        const image = document.createElement("img");

        image.src = cover || FALLBACK_COVER;
        image.alt = `Cover of ${title}`;
        image.loading = "lazy";

        // Display fallback if the cover cannot load
        image.addEventListener("error", () => {
            image.onerror = null;
            image.src = FALLBACK_COVER;
        });

        // Book information
        const details = document.createElement("div");
        details.classList.add("book-card-details");

        const bookTitle = document.createElement("h3");
        bookTitle.textContent = title;

        const bookAuthor = document.createElement("p");
        bookAuthor.textContent = authors;

        const publicationYear = document.createElement("p");

        publicationYear.textContent = book.firstPublishYear
            ? `First published: ${book.firstPublishYear}`
            : "Publication year unavailable";

        const bookDescription = document.createElement("p");

        bookDescription.textContent = description
            .replace(/<[^>]*>/g, "")
            .slice(0, 120);

        // Book details link
        const detailsLink = document.createElement("a");

        detailsLink.href =
            `details.html?work=${encodeURIComponent(book.id)}`;

        detailsLink.classList.add("book-details-link");
        detailsLink.textContent = "View Details";

        details.append(
            bookTitle,
            bookAuthor,
            publicationYear,
            bookDescription,
            detailsLink
        );

        bookCard.append(image, details);
        searchResults.appendChild(bookCard);
    });

    // Update pagination
    if (pagination) {
        pagination.hidden = totalPages <= 1;
    }

    if (pageInfo) {
        pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    }

    if (previousPageButton) {
        previousPageButton.disabled = currentPage === 1;
    }

    if (nextPageButton) {
        nextPageButton.disabled = currentPage === totalPages;
    }
}

// =========================================
// UPDATE SEARCH RESULTS
// =========================================

function updateResults(resetPage = true) {
    if (resetPage) {
        currentPage = 1;
    }

    displayBooks(getFilteredBooks());
}

// =========================================
// SEARCH BOOKS
// =========================================

async function performSearch(searchTerm, resetFilters = true) {
    const term = searchTerm.trim();

    if (!term) {
        if (searchMessage) {
            searchMessage.textContent =
                "Please enter a book title, author, or keyword.";
        }

        searchInput?.focus();
        return;
    }

    if (resetFilters) {
        if (authorFilter) authorFilter.value = "";
        if (categoryFilter) categoryFilter.value = "all";
        if (sortFilter) sortFilter.value = "relevance";
    }

    if (searchMessage) {
        searchMessage.textContent = "Searching for books...";
    }

    if (searchResults) {
        searchResults.innerHTML = "";
    }

    if (pagination) {
        pagination.hidden = true;
    }

    allBooks = [];
    currentPage = 1;

    try {
        const results = await searchBooks(term);

        allBooks = Array.isArray(results) ? results : [];

        updateResults();

    } catch (error) {
        console.error("Book search failed:", error);

        let message =
            "We couldn't complete your search. Please try again.";

        if (error instanceof TypeError) {
            message =
                "Unable to connect to Open Library. Check your internet connection and try again.";
        } else if (error.message?.includes("429")) {
            message =
                "The book service is receiving too many requests. Please wait a moment and try again.";
        } else if (error.message?.includes("500")) {
            message =
                "The book service is temporarily unavailable. Please try again later.";
        }

        if (searchMessage) {
            searchMessage.textContent = message;
        }

        if (searchResults) {
            searchResults.innerHTML = "";
        }
    }
}

// Search form submission
searchForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const searchTerm = searchInput?.value || "";

    await performSearch(searchTerm);
});

// =========================================
// FILTER EVENTS
// =========================================

// Author filter
authorFilter?.addEventListener("input", () => {
    updateResults();
});

// Category filter
categoryFilter?.addEventListener("change", () => {
    updateResults();
});

// Sorting
sortFilter?.addEventListener("change", () => {
    updateResults();
});

// Clear filters
clearFiltersButton?.addEventListener("click", () => {
    if (authorFilter) authorFilter.value = "";
    if (categoryFilter) categoryFilter.value = "all";
    if (sortFilter) sortFilter.value = "relevance";

    updateResults();
});

// =========================================
// PAGINATION
// =========================================

// Previous page
previousPageButton?.addEventListener("click", () => {
    if (currentPage > 1) {
        currentPage--;
        updateResults(false);
    }
});

// Next page
nextPageButton?.addEventListener("click", () => {
    const totalPages = Math.ceil(
        getFilteredBooks().length / BOOKS_PER_PAGE
    );

    if (currentPage < totalPages) {
        currentPage++;
        updateResults(false);
    }
});

// =========================================
// HANDLE HOMEPAGE SEARCH AND CATEGORIES
// =========================================

const params = new URLSearchParams(window.location.search);

const initialQuery = params.get("q");
const initialCategory = params.get("category");

// Handle category links from the homepage
if (initialCategory) {
    const categoryExists = categoryFilter &&
        Array.from(categoryFilter.options).some(
            (option) => option.value === initialCategory
        );

    if (categoryFilter) {
        categoryFilter.value = categoryExists
            ? initialCategory
            : "all";
    }
}

// Automatically search when arriving from the homepage
if (initialQuery || initialCategory) {
    const searchTerm = initialQuery || initialCategory;

    if (searchInput) {
        searchInput.value = searchTerm;
    }

    performSearch(
        searchTerm,
        !initialCategory
    );
}
