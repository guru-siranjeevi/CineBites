const form = document.getElementById("auth-form");
const nameField = document.getElementById("name-field");
const nameInput = document.getElementById("name");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const errorElement = document.getElementById("auth-error");
const title = document.getElementById("auth-title");
const submitButton = document.getElementById("auth-submit");
const switchButton = document.getElementById("auth-switch");
let registerMode = false;

switchButton.addEventListener("click", () => {
    registerMode = !registerMode;
    title.textContent = registerMode ? "Create account" : "Sign in";
    submitButton.textContent = registerMode ? "Create account" : "Sign in";
    switchButton.textContent = registerMode ? "Already have an account? Sign in" : "New here? Create an account";
    nameField.hidden = !registerMode;
    nameInput.required = registerMode;
    passwordInput.autocomplete = registerMode ? "new-password" : "current-password";
    errorElement.textContent = "";
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    submitButton.textContent = registerMode ? "Creating..." : "Signing in...";
    errorElement.textContent = "";

    const payload = {
        username: usernameInput.value,
        password: passwordInput.value,
    };
    if (registerMode) payload.name = nameInput.value;

    try {
        const response = await fetch(registerMode ? "/api/auth/register" : "/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Login failed.");
        window.location.href = result.role === "admin" ? "/admin" : "/";
    } catch (error) {
        errorElement.textContent = error.message;
        submitButton.disabled = false;
        submitButton.textContent = registerMode ? "Create account" : "Sign in";
    }
});
