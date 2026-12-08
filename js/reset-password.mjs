import { updateUserPassword } from "./services/auth.mjs";

// Page elements
const resetPasswordForm = document.querySelector("#reset-password-form");
const newPasswordInput = document.querySelector("#new-password");
const confirmPasswordInput = document.querySelector("#confirm-password");
const message = document.querySelector("#reset-password-message");
const submitButton = document.querySelector("#reset-password-button");

// Handle password update
resetPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const newPassword = newPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    // Check password confirmation
    if (newPassword !== confirmPassword) {
        message.textContent = "Your passwords do not match.";
        return;
    }

    if (newPassword.length < 6) {
        message.textContent = "Your password must contain at least 6 characters.";
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Updating...";
    message.textContent = "";

    try {
        await updateUserPassword(newPassword);

        message.textContent =
            "Your password has been updated successfully. You can now log in with your new password.";

        resetPasswordForm.reset();
        submitButton.textContent = "Password Updated";

    } catch (error) {
        console.error("Password update error:", error);

        message.textContent =
            "We couldn't update your password. Your reset link may have expired. Please request a new one.";

        submitButton.disabled = false;
        submitButton.textContent = "Update Password";
    }
});
