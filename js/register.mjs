import { registerUser } from "./services/auth.mjs";
import "./Navigation.mjs";

// Page elements
const registerForm = document.querySelector("#register-form");
const fullNameInput = document.querySelector("#full-name");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const confirmPasswordInput = document.querySelector("#confirm-password");
const message = document.querySelector("#register-message");
const registerButton = document.querySelector("#register-button");

// Current year
const currentYear = document.querySelector("#current-year");

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}

// Check required registration elements
if (
    !registerForm ||
    !fullNameInput ||
    !emailInput ||
    !passwordInput ||
    !confirmPasswordInput ||
    !message ||
    !registerButton
) {
    console.error("Registration form elements could not be found.");

} else {

    // Handle registration
    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const fullName = fullNameInput.value.trim();
        const email = emailInput.value.trim().toLowerCase();
        const password = passwordInput.value;
        const confirmPassword = confirmPasswordInput.value;

        message.textContent = "";

        // Validate required fields
        if (!fullName || !email || !password || !confirmPassword) {
            message.textContent = "Please complete all required fields.";
            return;
        }

        // Validate name
        if (fullName.length < 2) {
            message.textContent = "Please enter your full name.";
            fullNameInput.focus();
            return;
        }

        // Validate password length
        if (password.length < 6) {
            message.textContent =
                "Your password must contain at least 6 characters.";
            passwordInput.focus();
            return;
        }

        // Check password confirmation
        if (password !== confirmPassword) {
            message.textContent = "Your passwords do not match.";
            confirmPasswordInput.focus();
            return;
        }

        // Prevent repeated submissions
        registerButton.disabled = true;
        registerButton.textContent = "Creating Account...";

        try {
            const data = await registerUser(fullName, email, password);

            if (data.session) {
                message.textContent =
                    "Your account has been created successfully! You can now log in.";
            } else {
                message.textContent =
                    "Registration successful! Please check your email and confirm your account before logging in.";
            }

            registerForm.reset();

        } catch (error) {
            console.error("Registration error:", error);

            if (error.message?.toLowerCase().includes("already registered")) {
                message.textContent =
                    "An account with this email already exists. Please log in instead.";
            } else {
                message.textContent =
                    error.message || "Registration failed. Please try again.";
            }

        } finally {
            registerButton.disabled = false;
            registerButton.textContent = "Create Account";
        }
    });
}


// Show or hide registration passwords
const passwordToggleButtons = document.querySelectorAll(".toggle-password");

passwordToggleButtons.forEach((button) => {
    button.addEventListener("click", () => {
        const passwordId = button.getAttribute("aria-controls");
        const passwordField = document.getElementById(passwordId);

        if (!passwordField) return;

        const isPasswordHidden = passwordField.type === "password";

        passwordField.type = isPasswordHidden ? "text" : "password";

        button.setAttribute(
            "aria-label",
            isPasswordHidden ? "Hide password" : "Show password"
        );

        button.setAttribute(
            "aria-pressed",
            String(isPasswordHidden)
        );
    });
});
