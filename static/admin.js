const ordersGrid = document.getElementById("orders-grid");
const orderStats = document.getElementById("order-stats");
const refreshButton = document.getElementById("refresh-orders");
const menuForm = document.getElementById("menu-form");
const toggleMenuForm = document.getElementById("toggle-menu-form");
const menuTable = document.getElementById("menu-table");
const feedbackList = document.getElementById("feedback-list");
const refreshFeedback = document.getElementById("refresh-feedback");
const adminLogout = document.getElementById("admin-logout");

function escapeText(value) {
    const element = document.createElement("span");
    element.textContent = value;
    return element.innerHTML;
}

async function loadOrders() {
    const response = await fetch("/api/orders");
    if (!response.ok) {
        window.location.href = "/login";
        return;
    }
    const orders = await response.json();
    renderStats(orders);
    renderOrders(orders);
}

function renderStats(orders) {
    const statuses = ["received", "preparing", "ready", "delivered"];
    orderStats.innerHTML = statuses.map((status) => {
        const count = orders.filter((order) => order.status === status).length;
        return `<article><span>${count}</span><p>${status}</p></article>`;
    }).join("");
}

function renderOrders(orders) {
    if (orders.length === 0) {
        ordersGrid.innerHTML = '<div class="empty-admin"><h2>No orders yet</h2><p>New customer orders will appear here.</p></div>';
        return;
    }
    ordersGrid.innerHTML = orders.map((order) => {
        const items = order.items.map((item) =>
            `<li><span>${item.quantity}x ${escapeText(item.name)}</span><strong>₹${item.price * item.quantity}</strong></li>`
        ).join("");
        const options = ["received", "preparing", "ready", "delivered"];
        return `
            <article class="order-card status-${order.status}">
                <div class="order-card-header">
                    <div><span>Order #${String(order.id).padStart(3, "0")}</span><h2>${escapeText(order.customer_name)}</h2></div>
                    <strong class="seat-badge">Seat ${escapeText(order.seat)}</strong>
                </div>
                <ul>${items}</ul>
                <div class="order-card-footer">
                    <div><span>Total</span><strong>₹${order.total}</strong></div>
                    <select data-order-id="${order.id}" aria-label="Order status">
                        ${options.map((status) => `<option value="${status}" ${order.status === status ? "selected" : ""}>${status}</option>`).join("")}
                    </select>
                </div>
            </article>
        `;
    }).join("");
}

ordersGrid.addEventListener("change", async (event) => {
    const select = event.target.closest("select[data-order-id]");
    if (!select) return;
    await fetch(`/api/orders/${select.dataset.orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: select.value }),
    });
    await loadOrders();
});

toggleMenuForm.addEventListener("click", () => {
    menuForm.classList.toggle("open");
});

menuForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = menuForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    const response = await fetch("/api/admin/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: document.getElementById("menu-name").value,
            category: document.getElementById("menu-category").value,
            price: Number(document.getElementById("menu-price").value),
            stock: Number(document.getElementById("menu-stock").value),
            description: document.getElementById("menu-description").value,
            image: document.getElementById("menu-image").value,
        }),
    });
    submitButton.disabled = false;
    if (!response.ok) return;
    menuForm.reset();
    document.getElementById("menu-category").value = "Snack";
    document.getElementById("menu-stock").value = "50";
    menuForm.classList.remove("open");
    await loadMenuItems();
});

async function loadMenuItems() {
    const response = await fetch("/api/admin/menu");
    if (!response.ok) return;
    const items = await response.json();
    menuTable.innerHTML = items.map((item) => `
        <article class="menu-row ${item.available ? "" : "unavailable"}" data-item-id="${item.id}">
            <div class="menu-row-name">
                <strong>${escapeText(item.name)}</strong>
                <span>${escapeText(item.category)}</span>
            </div>
            <label>Price ₹
                <div class="price-control">
                    <button type="button" data-action="decrease-price" aria-label="Decrease price">-</button>
                    <input type="number" min="0" value="${item.price}" data-field="price">
                    <button type="button" data-action="increase-price" aria-label="Increase price">+</button>
                </div>
            </label>
            <label>Stock
                <div class="price-control stock-control">
                    <button type="button" data-action="decrease-stock" aria-label="Decrease stock">-</button>
                    <input type="number" min="0" value="${item.stock}" data-field="stock">
                    <button type="button" data-action="increase-stock" aria-label="Increase stock">+</button>
                </div>
            </label>
            <label>Name
                <input type="text" value="${escapeText(item.name)}" data-field="name">
            </label>
            <label>Category
                <input type="text" value="${escapeText(item.category)}" data-field="category">
            </label>
            <button class="save-menu-item" type="button" data-action="save">Save</button>
            <button class="toggle-menu-item" type="button" data-action="toggle">${item.available ? "Remove" : "Restore"}</button>
            <button class="delete-menu-item" type="button" data-action="delete">Delete</button>
        </article>
    `).join("");
}

menuTable.addEventListener("click", async (event) => {
    const priceControl = event.target.closest("[data-action]");
    if (priceControl) {
        const action = priceControl.dataset.action;
        if (action === "decrease-price" || action === "increase-price" || action === "decrease-stock" || action === "increase-stock") {
            const row = priceControl.closest(".menu-row");
            const field = action.includes("stock") ? "stock" : "price";
            const input = row.querySelector(`[data-field="${field}"]`);
            const increase = action.includes("increase");
            input.value = Math.max(0, (Number(input.value) || 0) + (increase ? 1 : -1));
            return;
        }
    }

    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const row = button.closest(".menu-row");
    const itemId = row.dataset.itemId;
    const action = button.dataset.action;

    if (action === "delete") {
        await fetch(`/api/admin/menu/${itemId}`, { method: "DELETE" });
    } else if (action === "toggle") {
        const unavailable = row.classList.contains("unavailable");
        await fetch(`/api/admin/menu/${itemId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ available: unavailable ? 1 : 0 }),
        });
    } else if (action === "save") {
        await fetch(`/api/admin/menu/${itemId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: row.querySelector('[data-field="name"]').value,
                category: row.querySelector('[data-field="category"]').value,
                price: row.querySelector('[data-field="price"]').value,
                stock: row.querySelector('[data-field="stock"]').value,
            }),
        });
    }
    await loadMenuItems();
});

async function loadFeedback() {
    const response = await fetch("/api/feedback");
    if (!response.ok) {
        feedbackList.innerHTML = '<p class="feedback-empty">Feedback is unavailable.</p>';
        return;
    }
    const feedback = await response.json();
    if (feedback.length === 0) {
        feedbackList.innerHTML = '<p class="feedback-empty">No feedback received yet.</p>';
        return;
    }
    feedbackList.innerHTML = feedback.map((item) => `
        <article class="feedback-card">
            <div><strong>${escapeText(item.name)}</strong><span>${"★".repeat(item.rating)}${"☆".repeat(5 - item.rating)}</span></div>
            <p>${escapeText(item.message)}</p>
            <small>${escapeText(item.created_at)}</small>
        </article>
    `).join("");
}

refreshButton.addEventListener("click", loadOrders);
refreshFeedback.addEventListener("click", loadFeedback);
adminLogout.addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
});

loadOrders();
loadMenuItems();
loadFeedback();
setInterval(loadOrders, 5000);
