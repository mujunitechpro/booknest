import { supabase } from "./supabase.mjs";

// ==========================================
// GET AUTHENTICATED USER
// ==========================================

async function getAuthenticatedUser() {
    const {
        data: { user },
        error
    } = await supabase.auth.getUser();

    if (error) {
        throw error;
    }

    if (!user) {
        throw new Error(
            "Please log in to access your reading activity."
        );
    }

    return user;
}

// ==========================================
// GET TODAY'S LOCAL DATE
// ==========================================

function getTodayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// ==========================================
// RECORD READING ACTIVITY FOR TODAY
// ==========================================

export async function recordReadingToday() {
    const user = await getAuthenticatedUser();

    const today = getTodayDate();

    const { error } = await supabase
        .from("reading_activity")
        .upsert(
            {
                user_id: user.id,
                activity_date: today
            },
            {
                onConflict: "user_id,activity_date",
                ignoreDuplicates: true
            }
        );

    if (error) {
        throw error;
    }

    return today;
}

// ==========================================
// GET READING ACTIVITY
// ==========================================

export async function getReadingActivity() {
    const user = await getAuthenticatedUser();

    const { data, error } = await supabase
        .from("reading_activity")
        .select("activity_date")
        .eq("user_id", user.id)
        .order("activity_date", {
            ascending: true
        });

    if (error) {
        throw error;
    }

    return data || [];
}
