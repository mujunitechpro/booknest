import { supabase } from "./supabase.mjs";

// =========================================
// VALIDATION HELPERS
// =========================================

const VALID_READING_STATUSES = [
    "Want to Read",
    "Currently Reading",
    "Completed"
];

function validateBook(book) {
    if (!book || typeof book !== "object" || Array.isArray(book)) {
        throw new Error("Invalid book information.");
    }

    if (
        typeof book.id !== "string" ||
        !book.id.trim()
    ) {
        throw new Error("A valid book identifier is required.");
    }

    if (
        typeof book.title !== "string" ||
        !book.title.trim()
    ) {
        throw new Error("A valid book title is required.");
    }
}

function validateBookId(bookId) {
    if (
        typeof bookId !== "string" ||
        !bookId.trim()
    ) {
        throw new Error("A valid book identifier is required.");
    }
}

function validateMonthStart(monthStart) {
    if (
        typeof monthStart !== "string" ||
        !/^\d{4}-\d{2}-01$/.test(monthStart)
    ) {
        throw new Error("A valid month start date is required (YYYY-MM-01).");
    }

    const date = new Date(`${monthStart}T00:00:00Z`);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== monthStart
    ) {
        throw new Error("The reading goal month is invalid.");
    }
}

// =========================================
// AUTHENTICATION
// =========================================

// Get the currently logged-in user
async function getAuthenticatedUser() {
    const {
        data: { user },
        error
    } = await supabase.auth.getUser();

    if (error) {
        throw error;
    }

    if (!user) {
        throw new Error("Please log in to access your library.");
    }

    return user;
}

// =========================================
// GET USER LIBRARY
// =========================================

export async function getLibrary() {
    const user = await getAuthenticatedUser();

    const { data, error } = await supabase
        .from("library_books")
        .select("*")
        .eq("user_id", user.id)
        .order("date_added", { ascending: false });

    if (error) {
        throw error;
    }

    return (data || []).map((book) => ({
        id: book.book_id,
        title: book.title,
        authors: Array.isArray(book.authors) ? book.authors : [],
        description: book.description || "No description available.",
        cover: book.cover || null,
        firstPublishDate: book.first_publish_date || "Not available",
        status: book.status,
        dateAdded: book.date_added,
        completedAt: book.completed_at || null,
        isFavorite: Boolean(book.is_favorite)
    }));
}

// =========================================
// SAVE BOOK
// =========================================

export async function saveBook(book) {
    validateBook(book);

    const user = await getAuthenticatedUser();

    const record = {
        user_id: user.id,
        book_id: book.id,
        title: book.title,
        authors: Array.isArray(book.authors) ? book.authors : [],
        description: book.description || "",
        cover: book.cover || null,
        first_publish_date: book.firstPublishDate || null,
        status: "Want to Read",
        is_favorite: false
    };

    const { error } = await supabase
        .from("library_books")
        .insert(record);

    if (error?.code === "23505") {
        return false;
    }

    if (error) {
        throw error;
    }

    return true;
}

// =========================================
// FAVORITES
// =========================================

// Add or remove a book from Favorites
export async function toggleFavorite(book) {
    validateBook(book);

    const user = await getAuthenticatedUser();

    const { data: existingBook, error: fetchError } = await supabase
        .from("library_books")
        .select("is_favorite")
        .eq("user_id", user.id)
        .eq("book_id", book.id)
        .maybeSingle();

    if (fetchError) {
        throw fetchError;
    }

    if (existingBook) {
        const newFavoriteStatus = !existingBook.is_favorite;

        const { error } = await supabase
            .from("library_books")
            .update({ is_favorite: newFavoriteStatus })
            .eq("user_id", user.id)
            .eq("book_id", book.id);

        if (error) {
            throw error;
        }

        return newFavoriteStatus;
    }

    const { error } = await supabase
        .from("library_books")
        .insert({
            user_id: user.id,
            book_id: book.id,
            title: book.title,
            authors: Array.isArray(book.authors) ? book.authors : [],
            description: book.description || "",
            cover: book.cover || null,
            first_publish_date: book.firstPublishDate || null,
            status: "Want to Read",
            is_favorite: true
        });

    if (error) {
        throw error;
    }

    return true;
}

// Check whether a book is already a favorite
export async function getFavoriteStatus(bookId) {
    validateBookId(bookId);

    const user = await getAuthenticatedUser();

    const { data, error } = await supabase
        .from("library_books")
        .select("is_favorite")
        .eq("user_id", user.id)
        .eq("book_id", bookId)
        .maybeSingle();

    if (error) {
        throw error;
    }

    return Boolean(data?.is_favorite);
}

// =========================================
// UPDATE READING STATUS
// =========================================

export async function updateBookStatus(bookId, status) {
    validateBookId(bookId);

    if (!VALID_READING_STATUSES.includes(status)) {
        throw new Error("Please select a valid reading status.");
    }

    const user = await getAuthenticatedUser();

    let completedAt = null;

    if (status === "Completed") {
        // Check whether the book already has a completion date
        const { data: existingBook, error: fetchError } = await supabase
            .from("library_books")
            .select("completed_at")
            .eq("user_id", user.id)
            .eq("book_id", bookId)
            .maybeSingle();

        if (fetchError) {
            throw fetchError;
        }

        // Preserve the original completion date if already completed
        completedAt = existingBook?.completed_at || new Date().toISOString();
    }

    const { data, error } = await supabase
        .from("library_books")
        .update({
            status,
            completed_at: completedAt
        })
        .eq("user_id", user.id)
        .eq("book_id", bookId)
        .select("book_id")
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!data) {
        throw new Error("The book could not be found in your library.");
    }
}

// =========================================
// REMOVE BOOK
// =========================================

export async function removeBook(bookId) {
    validateBookId(bookId);

    const user = await getAuthenticatedUser();

    const { error } = await supabase
        .from("library_books")
        .delete()
        .eq("user_id", user.id)
        .eq("book_id", bookId);

    if (error) {
        throw error;
    }
}

// =========================================
// READING GOALS
// =========================================

// Get a user's reading goal for a particular month
export async function getReadingGoal(monthStart) {
    validateMonthStart(monthStart);

    const user = await getAuthenticatedUser();

    const { data, error } = await supabase
        .from("reading_goals")
        .select("*")
        .eq("user_id", user.id)
        .eq("month_start", monthStart)
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!data) {
        return null;
    }

    return {
        monthStart: data.month_start,
        targetBooks: data.target_books
    };
}

// Save or update a user's monthly reading goal
export async function saveReadingGoal(monthStart, targetBooks) {
    validateMonthStart(monthStart);

    const user = await getAuthenticatedUser();

    if (
        !Number.isInteger(targetBooks) ||
        targetBooks < 1 ||
        targetBooks > 100
    ) {
        throw new Error("Your reading goal must be between 1 and 100 books.");
    }

    const { data, error } = await supabase
        .from("reading_goals")
        .upsert(
            {
                user_id: user.id,
                month_start: monthStart,
                target_books: targetBooks,
                updated_at: new Date().toISOString()
            },
            {
                onConflict: "user_id,month_start"
            }
        )
        .select()
        .single();

    if (error) {
        throw error;
    }

    return {
        monthStart: data.month_start,
        targetBooks: data.target_books
    };
}
