import { loginUser } from "./services/auth.mjs";
import "./Navigation.mjs";

const loginForm = document.querySelector("#login-form");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const message = document.querySelector("#login-message");
const loginButton = document.querySelector("#login-button");

const currentYear = document.querySelector("#current-year");

// Update footer year
if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}

// Check that required login elements exist
if (!loginForm || !emailInput || !passwordInput || !message || !loginButton) {
    console.error("Login form elements could not be found.");
} else {

    // Handle login
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = emailInput.value.trim().toLowerCase();
        const password = passwordInput.value;

        message.textContent = "";

        // Validate required fields
        if (!email || !password) {
            message.textContent = "Please enter both your email and password.";
            return;
        }

        // Prevent repeated submissions
        loginButton.disabled = true;
        loginButton.textContent = "Logging in...";

        let redirectScheduled = false;

        try {
            await loginUser(email, password);

            message.textContent = "Login successful! Welcome to BookNest.";

            redirectScheduled = true;

            setTimeout(() => {
                window.location.href = "library.html";
            }, 1000);

        } catch (error) {
            console.error("Login error:", error);

            message.textContent =
                error.message || "Login failed. Please check your details.";

        } finally {
            if (!redirectScheduled) {
                loginButton.disabled = false;
                loginButton.textContent = "Log In";
            }
        }
    });
}
