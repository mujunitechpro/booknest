import {
    searchInternetArchive,
    checkArchiveAccess
} from "./services/internet-archive.mjs";

const OPEN_LIBRARY = "https://openlibrary.org";

const titleElement = document.querySelector("#reader-title");
const authorElement = document.querySelector("#reader-author");
const messageElement = document.querySelector("#reader-message");
const viewerElement = document.querySelector("#book-reader");

const params = new URLSearchParams(window.location.search);
const workKey = params.get("work");

const delay = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

// ==========================================
// DISPLAY MESSAGES
// ==========================================

function showMessage(message) {
    messageElement.textContent = message;
}

// ==========================================
// LOAD BOOK INFORMATION
// ==========================================

async function loadBookInformation() {
    const response = await fetch(`${OPEN_LIBRARY}${workKey}.json`);

    if (!response.ok) {
        throw new Error("Unable to load book information.");
    }

    const book = await response.json();

    const title = book.title || "Untitled Book";
    titleElement.textContent = title;

    const authorKeys = (book.authors || [])
        .map((entry) => entry.author?.key)
        .filter(Boolean);

    const authorNames = await Promise.all(
        authorKeys.map(async (authorKey) => {
            try {
                const authorResponse = await fetch(
                    `${OPEN_LIBRARY}${authorKey}.json`
                );

                if (!authorResponse.ok) return null;

                const author = await authorResponse.json();

                return author.name || null;

            } catch (error) {
                console.error("Author loading error:", error);
                return null;
            }
        })
    );

    const authors = authorNames.filter(Boolean);

    authorElement.textContent = authors.length
        ? `By ${authors.join(", ")}`
        : "By Unknown Author";

    return {
        title,
        authors
    };
}

// ==========================================
// VERIFY INTERNET ARCHIVE IDENTIFIER
// ==========================================

function getArchiveIdentifier(itemURL) {
    try {
        const url = new URL(itemURL);

        if (
            url.protocol !== "https:" ||
            !["archive.org", "www.archive.org"].includes(url.hostname)
        ) {
            return null;
        }

        const match = url.pathname.match(
            /^\/(?:stream|details)\/([^/]+)/
        );

        return match ? decodeURIComponent(match[1]) : null;

    } catch {
        return null;
    }
}

// ==========================================
// OPEN INTERNET ARCHIVE BOOK
// ==========================================

function openArchiveBook(identifier) {
    if (!/^[a-zA-Z0-9._-]+$/.test(identifier)) {
        showMessage("The reading identifier could not be verified.");
        return;
    }

    const iframe = document.createElement("iframe");

    iframe.src =
        `https://archive.org/embed/${encodeURIComponent(identifier)}`;

    iframe.title = "BookNest online book reader";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";

    viewerElement.replaceChildren(iframe);

    showMessage("Opening your book...");
}

// ==========================================
// MATCH INTERNET ARCHIVE RESULTS
// ==========================================

function normalizeText(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

function hasMatchingAuthor(archiveCreator, authors) {
    const creator = normalizeText(archiveCreator);

    if (!creator || !authors.length) return false;

    return authors.some((author) => {
        const normalizedAuthor = normalizeText(author);

        return (
            creator.includes(normalizedAuthor) ||
            normalizedAuthor.includes(creator)
        );
    });
}

function hasMatchingTitle(archiveTitle, bookTitle) {
    const archive = normalizeText(archiveTitle);
    const requested = normalizeText(bookTitle);

    if (!archive || !requested) return false;

    return (
        archive === requested ||
        archive.includes(requested) ||
        requested.includes(archive)
    );
}

// ==========================================
// INTERNET ARCHIVE FALLBACK
// ==========================================

async function tryInternetArchive(title, authors) {
    if (!authors.length) {
        showMessage(
            "No author information is available for Internet Archive search."
        );
        return false;
    }

    try {
        showMessage("Searching Internet Archive...");

        const results = await searchInternetArchive(
            title,
            authors[0]
        );

        if (!results.length) return false;

        for (const item of results) {
            const identifier = item.identifier;

            if (
                !identifier ||
                !hasMatchingTitle(item.title, title) ||
                !hasMatchingAuthor(item.creator, authors)
            ) {
                continue;
            }

            showMessage("Checking digital reading permissions...");

            const isAvailable =
                await checkArchiveAccess(identifier);

            if (!isAvailable) continue;

            openArchiveBook(identifier);

            return true;
        }

        return false;

    } catch (error) {
        console.error("Internet Archive error:", error);
        return false;
    }
}

// ==========================================
// CHECK OPEN LIBRARY AVAILABILITY
// ==========================================

// ==========================================
// CHECK OPEN LIBRARY AVAILABILITY
// ==========================================

async function checkOpenLibrary() {
    const response = await fetch(
        `${OPEN_LIBRARY}${workKey}/editions.json?limit=20`
    );

    if (!response.ok) {
        throw new Error("Unable to retrieve Open Library editions.");
    }

    const editionsData = await response.json();
    const editions = editionsData.entries || [];

    let readableItem = null;
    let borrowableEdition = null;
    let checkedOutEdition = null;
    let restrictedEdition = null;

    for (const edition of editions) {
        const editionKey = edition.key || "";
        const editionId = editionKey.split("/").pop();

        if (!/^OL\d+M$/.test(editionId)) continue;

        const apiResponse = await fetch(
            `${OPEN_LIBRARY}/api/volumes/brief/olid/${editionId}.json`
        );

        if (!apiResponse.ok) continue;

        const availability = await apiResponse.json();
        const items = availability.items || [];

        const fullAccess = items.find(
            (item) => item.status === "full access"
        );

        if (fullAccess) {
            readableItem = fullAccess;
            break;
        }

        if (
            !borrowableEdition &&
            items.some((item) => item.status === "lendable")
        ) {
            borrowableEdition = editionKey;
        }

        if (
            !checkedOutEdition &&
            items.some((item) => item.status === "checked out")
        ) {
            checkedOutEdition = editionKey;
        }

        if (
            !restrictedEdition &&
            items.some((item) => item.status === "restricted")
        ) {
            restrictedEdition = editionKey;
        }

        await delay(1100);
    }

    // FULL ACCESS
    if (readableItem) {
        const identifier = getArchiveIdentifier(
            readableItem.itemURL
        );

        if (identifier) {
            openArchiveBook(identifier);
            return "readable";
        }
    }

    // BORROWABLE
    if (borrowableEdition) {
        const borrowLink = document.createElement("a");

        borrowLink.href = `${OPEN_LIBRARY}${borrowableEdition}`;
        borrowLink.textContent =
            "View borrowing options on Open Library";

        borrowLink.target = "_blank";
        borrowLink.rel = "noopener noreferrer";

        viewerElement.replaceChildren(borrowLink);

        showMessage(
            "This book can be borrowed through Open Library. " +
            "Sign-in and borrowing authorization may be required."
        );

        return "borrowable";
    }

    // CURRENTLY CHECKED OUT
    if (checkedOutEdition) {
        const borrowLink = document.createElement("a");

        borrowLink.href = `${OPEN_LIBRARY}${checkedOutEdition}`;
        borrowLink.textContent =
            "Check borrowing availability on Open Library";

        borrowLink.target = "_blank";
        borrowLink.rel = "noopener noreferrer";

        viewerElement.replaceChildren(borrowLink);

        showMessage(
            "This edition is currently checked out. " +
            "Visit Open Library to check its borrowing options."
        );

        return "checked-out";
    }

    // RESTRICTED
    if (restrictedEdition) {
        const borrowLink = document.createElement("a");

        borrowLink.href = `${OPEN_LIBRARY}${restrictedEdition}`;
        borrowLink.textContent =
            "View edition on Open Library";

        borrowLink.target = "_blank";
        borrowLink.rel = "noopener noreferrer";

        viewerElement.replaceChildren(borrowLink);

        showMessage(
            "This digital edition has access restrictions. " +
            "Visit Open Library to check its availability."
        );

        return "restricted";
    }

    return "unavailable";
}

// ==========================================
// START READING PROCESS
// ==========================================

async function startReader() {
    if (!workKey || !/^\/works\/[^/]+$/.test(workKey)) {
        showMessage("Invalid book link. Please select a book again.");
        return;
    }

    try {
        viewerElement.replaceChildren();

        showMessage("Loading book information...");

        const book = await loadBookInformation();

        showMessage("Checking Open Library...");

        const openLibraryStatus =
            await checkOpenLibrary(book.title);

        if (
            openLibraryStatus === "readable" ||
            openLibraryStatus === "borrowable" ||
            openLibraryStatus === "checked-out" ||
            openLibraryStatus === "restricted"
        ) {
            return;
        }

        const archiveFound = await tryInternetArchive(
            book.title,
            book.authors
        );

        if (archiveFound) return;

        showMessage(
            "No verified openly accessible digital edition was found. " +
            "Try another title or check the book's official borrowing options."
        );

    } catch (error) {
        console.error("Reader error:", error);

        showMessage(
            "Unable to load this book right now. Please try again later."
        );
    }
}

startReader();
