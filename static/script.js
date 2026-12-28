const menuGrid = document.getElementById("menu-grid");
const cartButton = document.getElementById("cart");
const cartLabel = document.getElementById("cart-label");
const cartItems = document.getElementById("cart-items");
const cartSidebar = document.getElementById("cart-sidebar");
const cartBackdrop = document.getElementById("cart-backdrop");
const closeCart = document.getElementById("close-cart");
const totalElement = document.getElementById("total");
const placeOrder = document.getElementById("place-order");
const customerName = document.getElementById("customer-name");
const seatNumber = document.getElementById("seat-number");
const aiLauncher = document.getElementById("ai-launcher");
const aiPanel = document.getElementById("ai-panel");
const closeAi = document.getElementById("close-ai");
const aiForm = document.getElementById("ai-form");
const aiInput = document.getElementById("ai-input");
const aiMessages = document.getElementById("ai-messages");

let cart = [];

let deferredInstallPrompt = null;
const installButton = document.getElementById("install-app");

window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installButton.hidden = true;
});

window.addEventListener("appinstalled", () => {
    installButton.hidden = true;
});

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("/service-worker.js").catch(() => {});
    });
}

const profileButton = document.getElementById("profile-button");
const profileMenu = document.getElementById("profile-menu");
const settingsModal = document.getElementById("settings-modal");
const feedbackModal = document.getElementById("feedback-modal");
let selectedRating = 0;

async function loadProfile() {
    const response = await fetch("/api/auth/me");
    if (!response.ok) {
        window.location.href = "/login";
        return;
    }
    const user = await response.json();
    const initial = user.name.charAt(0).toUpperCase();
    document.getElementById("avatar").textContent = initial;
    document.getElementById("menu-avatar").textContent = initial;
    document.getElementById("profile-name").textContent = user.name;
    document.getElementById("menu-name").textContent = user.name;
    document.getElementById("menu-username").textContent = `@${user.username}`;
    document.getElementById("profile-full-name").value = user.name;
    document.getElementById("profile-username").value = user.username;
}

function openModal(modal) {
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.getElementById("settings-backdrop").classList.add("open");
}

function closeModal(modal) {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    if (!settingsModal.classList.contains("open") && !feedbackModal.classList.contains("open")) {
        document.getElementById("settings-backdrop").classList.remove("open");
    }
}

profileButton.addEventListener("click", () => {
    const isOpen = profileMenu.classList.toggle("open");
    profileMenu.setAttribute("aria-hidden", String(!isOpen));
});

document.querySelectorAll("[data-profile-action]").forEach((button) => {
    button.addEventListener("click", async () => {
        profileMenu.classList.remove("open");
        profileMenu.setAttribute("aria-hidden", "true");
        if (button.dataset.profileAction === "settings") openModal(settingsModal);
        if (button.dataset.profileAction === "feedback") openModal(feedbackModal);
        if (button.dataset.profileAction === "logout") {
            await fetch("/api/auth/logout", { method: "POST" });
            window.location.href = "/login";
        }
    });
});

document.querySelectorAll("[data-close-modal]").forEach((button) => {
    button.addEventListener("click", () => closeModal(document.getElementById(button.dataset.closeModal)));
});
document.getElementById("settings-backdrop").addEventListener("click", () => {
    closeModal(settingsModal);
    closeModal(feedbackModal);
});

document.getElementById("profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = document.getElementById("profile-error");
    error.textContent = "";
    const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: document.getElementById("profile-full-name").value,
            username: document.getElementById("profile-username").value,
            currentPassword: document.getElementById("current-password").value,
            newPassword: document.getElementById("new-password").value,
        }),
    });
    const result = await response.json();
    if (!response.ok) {
        error.textContent = result.error || "Could not save changes.";
        return;
    }
    document.getElementById("current-password").value = "";
    document.getElementById("new-password").value = "";
    closeModal(settingsModal);
    loadProfile();
});

document.querySelectorAll("[data-rating]").forEach((button) => {
    button.addEventListener("click", () => {
        selectedRating = Number(button.dataset.rating);
        document.querySelectorAll("[data-rating]").forEach((item) => item.classList.toggle("selected", Number(item.dataset.rating) <= selectedRating));
    });
});

document.getElementById("feedback-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = document.getElementById("feedback-error");
    error.textContent = "";
    const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            rating: selectedRating,
            message: document.getElementById("feedback-message").value,
        }),
    });
    const result = await response.json();
    if (!response.ok) {
        error.textContent = result.error || "Could not send feedback.";
        return;
    }
    document.getElementById("feedback-message").value = "";
    selectedRating = 0;
    document.querySelectorAll("[data-rating]").forEach((item) => item.classList.remove("selected"));
    closeModal(feedbackModal);
});

async function loadMenu() {
    const response = await fetch("/api/menu");
    const items = await response.json();
    menuGrid.innerHTML = items.map((item) => {
        const image = item.image
            ? `/static/images/${item.image}`
            : "/static/images/charlesdeluvio-PvAAYZx-yf8-unsplash.jpg";
        return `
            <article class="food-card">
                <div class="food-image"><img src="${image}" alt="${escapeHtml(item.name)}"><span class="stock-badge">${item.stock} left</span></div>
                <div class="food-info">
                    <p class="category">${escapeHtml(item.category)}</p>
                    <h3>${escapeHtml(item.name)}</h3>
                    <p>${escapeHtml(item.description)}</p>
                    <div class="food-action">
                        <strong>&#8377;${item.price}</strong>
                        <button class="add-button" type="button" data-name="${escapeHtml(item.name)}" data-price="${item.price}" data-stock="${item.stock}">+ Add</button>
                    </div>
                </div>
            </article>
        `;
    }).join("");
    bindAddButtons();
}

function bindAddButtons() {
    document.querySelectorAll(".add-button").forEach((button) => {
        button.addEventListener("click", () => {
            const name = button.dataset.name;
            const price = Number(button.dataset.price);
            const stock = Number(button.dataset.stock);
            const existingItem = cart.find((item) => item.name === name);
            if ((existingItem?.quantity || 0) >= stock) {
                button.textContent = "Out of stock";
                return;
            }
            if (existingItem) existingItem.quantity += 1;
            else cart.push({ name, price, quantity: 1 });

            button.textContent = "Added";
            button.classList.add("added");
            window.setTimeout(() => {
                button.textContent = "+ Add";
                button.classList.remove("added");
            }, 700);
            renderCart();
            openCart();
        });
    });
}

function openCart() {
    cartSidebar.classList.add("open");
    cartBackdrop.classList.add("open");
    cartSidebar.setAttribute("aria-hidden", "false");
}

function closeCartPanel() {
    cartSidebar.classList.remove("open");
    cartBackdrop.classList.remove("open");
    cartSidebar.setAttribute("aria-hidden", "true");
}

function renderCart() {
    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

    cartLabel.textContent = `Cart (${itemCount})`;
    totalElement.textContent = total;

    if (cart.length === 0) {
        cartItems.innerHTML = '<div class="empty-cart"><span>0</span><h3>Your cart is empty</h3><p>Add some snacks for the interval.</p></div>';
        placeOrder.disabled = true;
        return;
    }

    placeOrder.disabled = false;
    cartItems.innerHTML = cart.map((item, index) => `
        <div class="cart-item">
            <div>
                <h3>${item.name}</h3>
                <p>&#8377;${item.price}</p>
            </div>
            <div class="quantity-control">
                <button type="button" data-action="decrease" data-index="${index}" aria-label="Decrease ${item.name}">-</button>
                <strong>${item.quantity}</strong>
                <button type="button" data-action="increase" data-index="${index}" aria-label="Increase ${item.name}">+</button>
            </div>
        </div>
    `).join("");
}

cartItems.addEventListener("click", (event) => {
    const control = event.target.closest("[data-action]");
    if (!control) return;

    const index = Number(control.dataset.index);
    if (control.dataset.action === "increase") {
        const stockButton = [...document.querySelectorAll(".add-button")].find(
            (button) => button.dataset.name === cart[index].name
        );
        if (!stockButton || cart[index].quantity < Number(stockButton.dataset.stock)) {
            cart[index].quantity += 1;
        }
    }
    if (control.dataset.action === "decrease") {
        cart[index].quantity -= 1;
        if (cart[index].quantity === 0) cart.splice(index, 1);
    }
    renderCart();
});

cartButton.addEventListener("click", openCart);
closeCart.addEventListener("click", closeCartPanel);
cartBackdrop.addEventListener("click", closeCartPanel);

placeOrder.addEventListener("click", () => {
    if (cart.length === 0) return;
    if (!seatNumber.value.trim()) {
        seatNumber.focus();
        seatNumber.classList.add("field-error");
        return;
    }

    placeOrder.disabled = true;
    placeOrder.textContent = "Placing order...";
    fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            customerName: customerName.value,
            seat: seatNumber.value,
            items: cart
        })
    })
        .then((response) => response.json())
        .then((result) => {
            if (result.error) throw new Error(result.error);
            window.location.href = "/order";
        })
        .catch((error) => {
            placeOrder.disabled = false;
            placeOrder.textContent = "Place Order";
            alert(error.message);
        });
});

seatNumber.addEventListener("input", () => seatNumber.classList.remove("field-error"));

function openAi() {
    aiPanel.classList.add("open");
    aiPanel.setAttribute("aria-hidden", "false");
    aiInput.focus();
}

function closeAiPanel() {
    aiPanel.classList.remove("open");
    aiPanel.setAttribute("aria-hidden", "true");
}

aiLauncher.addEventListener("click", openAi);
closeAi.addEventListener("click", closeAiPanel);

document.querySelectorAll("[data-prompt]").forEach((promptButton) => {
    promptButton.addEventListener("click", () => {
        aiInput.value = promptButton.dataset.prompt;
        aiForm.requestSubmit();
    });
});

aiForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const message = aiInput.value.trim();
    if (!message) return;

    aiMessages.insertAdjacentHTML("beforeend", `<div class="ai-message user">${escapeHtml(message)}</div>`);
    aiInput.value = "";
    aiMessages.insertAdjacentHTML("beforeend", '<div class="ai-message assistant typing">Thinking...</div>');
    aiMessages.scrollTop = aiMessages.scrollHeight;

    fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message })
    })
        .then((response) => response.json())
        .then((result) => {
            aiMessages.querySelector(".typing")?.remove();
            aiMessages.insertAdjacentHTML(
                "beforeend",
                `<div class="ai-message assistant">${escapeHtml(result.reply || "I could not prepare a recommendation.")}</div>`
            );

            if (result.action?.items) {
                addAiItems(result.action.items, Boolean(result.action.clearCart));
                aiMessages.insertAdjacentHTML(
                    "beforeend",
                    '<div class="ai-message assistant">Done - I added the items to your cart.</div>'
                );
            }
            if (result.action?.clearCart && !result.action.items) {
                cart = [];
                renderCart();
                loadMenu();
                loadProfile();
                loadProfile();
                loadProfile();
                loadProfile();
                aiMessages.insertAdjacentHTML(
                    "beforeend",
                    '<div class="ai-message assistant">I cleared your cart.</div>'
                );
            }
            if (result.action?.placeOrder) placeAiOrder();
            aiMessages.scrollTop = aiMessages.scrollHeight;
        })
        .catch(() => {
            aiMessages.querySelector(".typing")?.remove();
            aiMessages.insertAdjacentHTML(
                "beforeend",
                '<div class="ai-message assistant">The assistant is temporarily unavailable. Try asking for a combo.</div>'
            );
        });
});

function escapeHtml(value) {
    const element = document.createElement("div");
    element.textContent = value;
    return element.innerHTML;
}

function addAiItems(items, clearCart) {
    if (clearCart) cart = [];

    items.forEach((aiItem) => {
        const existingItem = cart.find((item) => item.name === aiItem.name);
        const stockButton = [...document.querySelectorAll(".add-button")].find(
            (button) => button.dataset.name === aiItem.name
        );
        const stock = stockButton ? Number(stockButton.dataset.stock) : aiItem.quantity;
        if (existingItem) {
            existingItem.quantity = Math.min(stock, existingItem.quantity + aiItem.quantity);
        } else {
            cart.push({ ...aiItem, quantity: Math.min(stock, aiItem.quantity) });
        }
    });
    renderCart();
    openCart();
}

function placeAiOrder() {
    if (cart.length === 0) return;
    closeAiPanel();
    openCart();

    if (!seatNumber.value.trim()) {
        seatNumber.focus();
        seatNumber.classList.add("field-error");
        aiMessages.insertAdjacentHTML(
            "beforeend",
            '<div class="ai-message assistant">Please enter your seat number in the cart, then confirm the order.</div>'
        );
        return;
    }
    placeOrder.click();
}

loadProfile();

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        closeCartPanel();
        closeAiPanel();
    }
});

renderCart();
loadMenu();