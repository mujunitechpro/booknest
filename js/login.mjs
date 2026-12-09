
import { loginUser } from "./services/auth.mjs";
import "./Navigation.mjs";

const loginForm = document.querySelector("#login-form");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const message = document.querySelector("#login-message");
const loginButton = document.querySelector("#login-button");

const currentYear = document.querySelector("#current-year");

// =========================================
// UPDATE FOOTER YEAR
// =========================================

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}

// =========================================
// HANDLE LOGIN
// =========================================

if (!loginForm || !emailInput || !passwordInput || !message || !loginButton) {
    console.error("Login form elements could not be found.");

} else {

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = emailInput.value.trim().toLowerCase();
        const password = passwordInput.value;

        message.textContent = "";

        if (!email || !password) {
            message.textContent =
                "Please enter both your email and password.";
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "Logging in...";

        let redirectScheduled = false;

        try {
            await loginUser(email, password);

            message.textContent =
                "Login successful! Welcome to BookNest.";

            redirectScheduled = true;

            setTimeout(() => {
                window.location.href = "library.html";
            }, 1000);

        } catch (error) {
            console.error("Login error:", error);

            // Redirect suspended users to the support page.
            if (error.code === "ACCOUNT_SUSPENDED") {
                redirectScheduled = true;

                window.location.href = "suspended-account.html";
                return;
            }

            message.textContent =
                error.message ||
                "Login failed. Please check your details.";

        } finally {
            if (!redirectScheduled) {
                loginButton.disabled = false;
                loginButton.textContent = "Log In";
            }
        }
    });
}

// =========================================
// SHOW OR HIDE PASSWORD
// =========================================

const togglePasswordButton =
    document.querySelector(".toggle-password");

if (togglePasswordButton && passwordInput) {
    togglePasswordButton.addEventListener("click", () => {
        const isPasswordHidden =
            passwordInput.type === "password";

        passwordInput.type =
            isPasswordHidden ? "text" : "password";

        togglePasswordButton.setAttribute(
            "aria-label",
            isPasswordHidden ? "Hide password" : "Show password"
        );

        togglePasswordButton.setAttribute(
            "aria-pressed",
            String(isPasswordHidden)
        );
    });
}
