
import { supabase } from "./supabase.mjs";

// =========================================
// 1. REGISTER A NEW USER
// =========================================

export async function registerUser(fullName, email, password) {
    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: {
                full_name: fullName
            }
        }
    });

    if (error) {
        throw error;
    }

    return data;
}

// Check account status securely
export async function getAccountStatus(userId) {
    const { data, error } = await supabase.rpc(
        "get_my_account_status"
    );

    if (error) {
        throw error;
    }

    if (data !== "active" && data !== "suspended") {
        throw new Error("Unable to verify account status.");
    }

    return data;
}

// =========================================
// 3. LOG IN AN EXISTING USER
// =========================================

export async function loginUser(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        throw error;
    }

    try {
        const accountStatus = await getAccountStatus(data.user.id);

        if (accountStatus === "suspended") {
            await supabase.auth.signOut();

            const suspendedError = new Error(
                "Your BookNest account has been suspended. Please contact support to request an account review."
            );

            suspendedError.code = "ACCOUNT_SUSPENDED";

            throw suspendedError;
        }

        return data;

    } catch (statusError) {
        // Preserve the suspension error.
        if (statusError.code === "ACCOUNT_SUSPENDED") {
            throw statusError;
        }

        // Do not leave an authenticated session if account
        // verification fails.
        await supabase.auth.signOut();

        throw new Error(
            "We could not verify your account status. Please try again or contact BookNest Support."
        );
    }
}

// =========================================
// 4. LOG OUT THE CURRENT USER
// =========================================

export async function logoutUser() {
    const { error } = await supabase.auth.signOut();

    if (error) {
        throw error;
    }
}

// =========================================
// 5. GET THE CURRENTLY LOGGED-IN USER
// =========================================

export async function getCurrentUser() {
    const { data, error } = await supabase.auth.getUser();

    if (error) {
        throw error;
    }

    return data.user;
}

// =========================================
// 6. LISTEN FOR AUTHENTICATION CHANGES
// =========================================

export function listenToAuthChanges(callback) {
    return supabase.auth.onAuthStateChange(callback);
}

// =========================================
// 7. SEND PASSWORD RESET EMAIL
// =========================================

export async function sendPasswordResetEmail(email) {
    const { data, error } =
        await supabase.auth.resetPasswordForEmail(email, {
            redirectTo:
                "https://booknest-aw52.onrender.com/reset-password.html"
        });

    if (error) {
        throw error;
    }

    return data;
}

// =========================================
// 8. UPDATE THE USER'S PASSWORD
// =========================================

export async function updateUserPassword(newPassword) {
    const { data, error } = await supabase.auth.updateUser({
        password: newPassword
    });

    if (error) {
        throw error;
    }

    return data;
}
