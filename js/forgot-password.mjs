import { sendPasswordResetEmail } from "./services/auth.mjs";

// Page elements
const forgotPasswordForm = document.querySelector("#forgot-password-form");
const emailInput = document.querySelector("#email");
const message = document.querySelector("#forgot-password-message");
const submitButton = document.querySelector("#forgot-password-button");

// Handle password recovery
forgotPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = emailInput.value.trim();

    if (!email) {
        message.textContent = "Please enter your email address.";
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Sending...";
    message.textContent = "";

    try {
        await sendPasswordResetEmail(email);

        message.textContent =
            "If an account exists for this email, a password reset link will be sent. Please check your inbox.";

        forgotPasswordForm.reset();

    } catch (error) {
        console.error("Password reset error:", error);

        message.textContent =
            "We couldn't process your request. Please check your email and try again.";

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Send Reset Link";
    }
});
