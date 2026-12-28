import json
import os
import sqlite3
import socket
import urllib.request
import urllib.error
from pathlib import Path

from flask import Flask, jsonify, redirect, render_template, request, send_file, send_from_directory, session, url_for
import qrcode
from io import BytesIO
from werkzeug.security import check_password_hash, generate_password_hash


app = Flask(__name__)
app.secret_key = os.getenv("CINEBITES_SECRET", "change-this-dev-secret")
DATABASE = Path(app.root_path) / "cinebites.db"


def get_db():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    with get_db() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                customer_name TEXT NOT NULL,
                seat TEXT NOT NULL,
                items TEXT NOT NULL,
                total INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'received',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS menu_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                price INTEGER NOT NULL,
                image TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT 'Snack',
                available INTEGER NOT NULL DEFAULT 1
            )
            """
        )
        columns = {
            row["name"]: row
            for row in connection.execute("PRAGMA table_info(menu_items)").fetchall()
        }
        if "stock" not in columns:
            connection.execute(
                "ALTER TABLE menu_items ADD COLUMN stock INTEGER NOT NULL DEFAULT 50"
            )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'customer',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                name TEXT NOT NULL,
                rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
                message TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
            """
        )
        admin_username = os.getenv("CINEBITES_ADMIN_USERNAME", "admin").strip().lower()
        admin_password = os.getenv("CINEBITES_ADMIN_PASSWORD")
        admin = connection.execute(
            "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
        ).fetchone()
        if admin is None:
            if not admin_password:
                admin_password = "CineBites2026!"
            connection.execute(
                "INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)",
                ("Administrator", admin_username, generate_password_hash(admin_password), "admin"),
            )
        elif admin_password:
            connection.execute(
                "UPDATE users SET username = ?, password_hash = ? WHERE id = ?",
                (admin_username, generate_password_hash(admin_password), admin["id"]),
            )
        else:
            connection.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (generate_password_hash("CineBites2026!"), admin["id"]),
            )
        count = connection.execute("SELECT COUNT(*) FROM menu_items").fetchone()[0]
        if count == 0:
            connection.executemany(
                """
                INSERT INTO menu_items (name, description, price, image, category)
                VALUES (?, ?, ?, ?, ?)
                """,
                [
                    ("Popcorn", "Classic butter flavor", 149, "charlesdeluvio-PvAAYZx-yf8-unsplash.jpg", "Salty"),
                    ("Coke", "Ice-cold and refreshing", 100, "mae-mu-z8PEoNIlGlg-unsplash.jpg", "Chilled"),
                    ("Coffee", "Fresh, rich and aromatic", 50, "nameless-3791-5nYLHK68TLM-unsplash.jpg", "Hot"),
                    ("Cold Coffee", "Creamy coffee, perfectly chilled", 110, "nathan-dumlao-vZOZJH_xkUk-unsplash.jpg", "Chilled"),
                    ("Tea", "A warm, soothing classic", 40, "matheus-bardemaker-wn6CTPy5E6Q-unsplash.jpg", "Hot"),
                    ("Chips", "Light, crispy and shareable", 50, "vinicius-amnx-amano-jf15-wy_Mow-unsplash.jpg", "Crunchy"),
                ],
            )


init_db()


@app.route("/")
def index():
    if "user_id" not in session:
        return redirect(url_for("login"))
    return render_template("index.html")


@app.route("/order")
def order():
    if "user_id" not in session:
        return redirect(url_for("login"))
    return render_template("order.html")


@app.route("/admin")
def admin():
    if session.get("role") != "admin":
        return redirect(url_for("login"))
    return render_template("admin.html")


@app.route("/login")
def login():
    if "user_id" in session:
        return redirect(url_for("admin" if session.get("role") == "admin" else "index"))
    return render_template("login.html")


def lan_url():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("8.8.8.8", 80))
            ip_address = probe.getsockname()[0]
    except OSError:
        ip_address = "127.0.0.1"
    return f"http://{ip_address}:5000/"


@app.route("/install")
def install():
    return render_template("install.html", app_url=lan_url())


@app.route("/install/qr.png")
def install_qr():
    qr = qrcode.QRCode(box_size=12, border=4)
    qr.add_data(lan_url())
    qr.make(fit=True)
    image = qr.make_image(fill_color="#0b0b0c", back_color="white")
    output = BytesIO()
    image.save(output, format="PNG")
    output.seek(0)
    return send_file(output, mimetype="image/png", max_age=0)


@app.route("/service-worker.js")
def service_worker():
    return send_from_directory(app.static_folder, "service-worker.js", mimetype="application/javascript")


@app.route("/api/auth/login", methods=["POST"])
def api_login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", ""))
    if not username or not password:
        return jsonify({"error": "Username and password are required."}), 400
    with get_db() as connection:
        user = connection.execute(
            "SELECT * FROM users WHERE username = ?", (username,)
        ).fetchone()
    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid username or password."}), 401

    session["user_id"] = user["id"]
    session["name"] = user["name"]
    session["username"] = user["username"]
    session["role"] = user["role"]
    return jsonify({"role": user["role"], "name": user["name"]})


@app.route("/api/auth/register", methods=["POST"])
def api_register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    username = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", ""))
    if not name or not username or not password:
        return jsonify({"error": "Name, username and password are required."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    try:
        with get_db() as connection:
            cursor = connection.execute(
                "INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, 'customer')",
                (name, username, generate_password_hash(password)),
            )
            user_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        return jsonify({"error": "That username is already registered."}), 409

    session["user_id"] = user_id
    session["name"] = name
    session["username"] = username
    session["role"] = "customer"
    return jsonify({"role": "customer", "name": name}), 201


@app.route("/api/auth/me")
def auth_me():
    if "user_id" not in session:
        return jsonify({"authenticated": False}), 401
    return jsonify({
        "authenticated": True,
        "name": session["name"],
        "username": session["username"],
        "role": session["role"],
    })


@app.route("/api/auth/profile", methods=["PATCH"])
def update_profile():
    if "user_id" not in session:
        return jsonify({"error": "Please sign in."}), 401

    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    username = str(data.get("username", "")).strip().lower()
    current_password = str(data.get("currentPassword", ""))
    new_password = str(data.get("newPassword", ""))

    if not name or not username:
        return jsonify({"error": "Name and username are required."}), 400

    with get_db() as connection:
        user = connection.execute(
            "SELECT * FROM users WHERE id = ?", (session["user_id"],)
        ).fetchone()
        if user is None:
            return jsonify({"error": "Account not found."}), 404

        if new_password:
            if len(new_password) < 6:
                return jsonify({"error": "New password must be at least 6 characters."}), 400
            if not check_password_hash(user["password_hash"], current_password):
                return jsonify({"error": "Current password is incorrect."}), 400

        try:
            if new_password:
                connection.execute(
                    "UPDATE users SET name = ?, username = ?, password_hash = ? WHERE id = ?",
                    (name, username, generate_password_hash(new_password), user["id"]),
                )
            else:
                connection.execute(
                    "UPDATE users SET name = ?, username = ? WHERE id = ?",
                    (name, username, user["id"]),
                )
        except sqlite3.IntegrityError:
            return jsonify({"error": "That username is already in use."}), 409

    session["name"] = name
    session["username"] = username
    return jsonify({"name": name, "username": username})


@app.route("/api/auth/logout", methods=["POST"])
def api_logout():
    session.clear()
    return jsonify({"loggedOut": True})


@app.route("/api/feedback", methods=["POST"])
def submit_feedback():
    if "user_id" not in session:
        return jsonify({"error": "Please sign in to send feedback."}), 401
    data = request.get_json(silent=True) or {}
    rating = int(data.get("rating", 0) or 0)
    message = str(data.get("message", "")).strip()
    if rating < 1 or rating > 5:
        return jsonify({"error": "Choose a rating from 1 to 5."}), 400
    if len(message) < 3:
        return jsonify({"error": "Please write a short feedback message."}), 400
    with get_db() as connection:
        cursor = connection.execute(
            "INSERT INTO feedback (user_id, name, rating, message) VALUES (?, ?, ?, ?)",
            (session["user_id"], session["name"], rating, message),
        )
        feedback_id = cursor.lastrowid
    return jsonify({"id": feedback_id, "submitted": True}), 201


@app.route("/api/feedback")
def list_feedback():
    if session.get("role") != "admin":
        return jsonify({"error": "Admin login required."}), 403
    with get_db() as connection:
        rows = connection.execute(
            "SELECT id, name, rating, message, created_at FROM feedback ORDER BY created_at DESC"
        ).fetchall()
    return jsonify([dict(row) for row in rows])


@app.route("/api/orders", methods=["POST"])
def create_order():
    if "user_id" not in session:
        return jsonify({"error": "Please sign in before ordering."}), 401
    data = request.get_json(silent=True) or {}
    items = data.get("items")
    seat = str(data.get("seat", "")).strip()
    customer_name = str(data.get("customerName", "")).strip()

    if not isinstance(items, list) or not items:
        return jsonify({"error": "Your cart is empty."}), 400
    if not seat:
        return jsonify({"error": "Please enter your seat number."}), 400

    try:
        with get_db() as connection:
            verified_items = []
            total = 0
            requested = {}
            for submitted_item in items:
                name = str(submitted_item.get("name", "")).strip()
                quantity = int(submitted_item.get("quantity", 0))
                if quantity < 1:
                    return jsonify({"error": "Item quantities must be at least 1."}), 400
                requested[name] = requested.get(name, 0) + quantity

            for name, quantity in requested.items():
                menu_item = connection.execute(
                    "SELECT name, price, stock, available FROM menu_items WHERE name = ?",
                    (name,),
                ).fetchone()
                if menu_item is None:
                    return jsonify({"error": f"{name} is no longer available."}), 400
                if not menu_item["available"]:
                    return jsonify({"error": f"{menu_item['name']} is currently unavailable."}), 400
                if menu_item["stock"] < quantity:
                    return jsonify({
                        "error": f"Only {menu_item['stock']} {menu_item['name']} left in stock."
                    }), 400

                verified_items.append({
                    "name": menu_item["name"],
                    "price": menu_item["price"],
                    "quantity": quantity,
                })
                total += menu_item["price"] * quantity

            combined = {}
            for verified_item in verified_items:
                name = verified_item["name"]
                if name not in combined:
                    combined[name] = dict(verified_item)
                else:
                    combined[name]["quantity"] += verified_item["quantity"]
            verified_items = list(combined.values())

            for verified_item in verified_items:
                connection.execute(
                    "UPDATE menu_items SET stock = stock - ? WHERE name = ?",
                    (verified_item["quantity"], verified_item["name"]),
                )
            cursor = connection.execute(
                "INSERT INTO orders (customer_name, seat, items, total) VALUES (?, ?, ?, ?)",
                (customer_name or session["name"], seat, json.dumps(verified_items), total),
            )
            order_id = cursor.lastrowid
    except (TypeError, ValueError, sqlite3.Error):
        return jsonify({"error": "Unable to place the order. Please try again."}), 400

    return jsonify({"orderId": order_id, "total": total}), 201


@app.route("/api/orders")
def list_orders():
    if session.get("role") != "admin":
        return jsonify({"error": "Admin login required."}), 403
    with get_db() as connection:
        rows = connection.execute(
            "SELECT * FROM orders ORDER BY created_at DESC"
        ).fetchall()

    orders = []
    for row in rows:
        order_data = dict(row)
        order_data["items"] = json.loads(order_data["items"])
        orders.append(order_data)
    return jsonify(orders)


@app.route("/api/menu")
def public_menu():
    with get_db() as connection:
        rows = connection.execute(
            "SELECT * FROM menu_items WHERE available = 1 AND stock > 0 ORDER BY id"
        ).fetchall()
    return jsonify([dict(row) for row in rows])


@app.route("/api/admin/menu")
def admin_menu():
    if session.get("role") != "admin":
        return jsonify({"error": "Admin login required."}), 403
    with get_db() as connection:
        rows = connection.execute("SELECT * FROM menu_items ORDER BY id").fetchall()
    return jsonify([dict(row) for row in rows])


@app.route("/api/admin/menu", methods=["POST"])
def create_menu_item():
    if session.get("role") != "admin":
        return jsonify({"error": "Admin login required."}), 403
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    description = str(data.get("description", "")).strip()
    category = str(data.get("category", "Snack")).strip()
    image = str(data.get("image", "")).strip()
    try:
        price = int(data.get("price", 0))
        stock = int(data.get("stock", 50))
    except (TypeError, ValueError):
        return jsonify({"error": "Price and stock must be whole numbers."}), 400
    if not name:
        return jsonify({"error": "Item name is required."}), 400
    if price < 0:
        return jsonify({"error": "Price cannot be negative."}), 400
    if stock < 0:
        return jsonify({"error": "Stock cannot be negative."}), 400

    with get_db() as connection:
        cursor = connection.execute(
            "INSERT INTO menu_items (name, description, price, image, category, stock) VALUES (?, ?, ?, ?, ?, ?)",
            (name, description, price, image, category, stock),
        )
        item_id = cursor.lastrowid
    return jsonify({"id": item_id, "name": name, "price": price}), 201


@app.route("/api/admin/menu/<int:item_id>", methods=["PATCH"])
def update_menu_item(item_id):
    if session.get("role") != "admin":
        return jsonify({"error": "Admin login required."}), 403
    data = request.get_json(silent=True) or {}
    fields = []
    values = []
    for column in ("name", "description", "category", "image", "price", "available", "stock"):
        if column in data:
            if column in ("price", "available", "stock"):
                try:
                    value = int(data[column])
                except (TypeError, ValueError):
                    return jsonify({"error": f"{column.title()} must be a whole number."}), 400
                if column == "price" and value < 0:
                    return jsonify({"error": "Price cannot be negative."}), 400
                if column == "stock" and value < 0:
                    return jsonify({"error": "Stock cannot be negative."}), 400
            else:
                value = str(data[column]).strip()
            fields.append(f"{column} = ?")
            values.append(value)
    if not fields:
        return jsonify({"error": "No changes supplied."}), 400

    values.append(item_id)
    with get_db() as connection:
        cursor = connection.execute(
            f"UPDATE menu_items SET {', '.join(fields)} WHERE id = ?", values
        )
        if cursor.rowcount == 0:
            return jsonify({"error": "Menu item not found."}), 404
    return jsonify({"id": item_id, "updated": True})


@app.route("/api/admin/menu/<int:item_id>", methods=["DELETE"])
def delete_menu_item(item_id):
    if session.get("role") != "admin":
        return jsonify({"error": "Admin login required."}), 403
    with get_db() as connection:
        cursor = connection.execute("DELETE FROM menu_items WHERE id = ?", (item_id,))
        if cursor.rowcount == 0:
            return jsonify({"error": "Menu item not found."}), 404
    return jsonify({"deleted": True})


@app.route("/api/orders/<int:order_id>/status", methods=["PATCH"])
def update_order_status(order_id):
    if session.get("role") != "admin":
        return jsonify({"error": "Admin login required."}), 403
    data = request.get_json(silent=True) or {}
    status = data.get("status")
    allowed = {"received", "preparing", "ready", "delivered"}
    if status not in allowed:
        return jsonify({"error": "Invalid order status."}), 400

    with get_db() as connection:
        connection.execute(
            "UPDATE orders SET status = ? WHERE id = ?", (status, order_id)
        )
    return jsonify({"orderId": order_id, "status": status})


def fallback_ai_reply(message):
    text = message.lower()
    if "popcorn" in text:
        return "Popcorn is the movie classic. I recommend the butter Popcorn (₹149), and add Coke for a complete combo."
    if "coffee" in text:
        return "For a hot break, choose Coffee (₹50). If you want something cooler, Cold Coffee is ₹110."
    if "drink" in text or "coke" in text:
        return "Coke is a refreshing choice at ₹100. Cold Coffee (₹110) is great if you prefer a richer drink."
    if "cheap" in text or "budget" in text:
        return "Try Tea (₹40) or Chips (₹50). Tea is the lowest-priced item on the menu."
    if "combo" in text or "recommend" in text:
        return "My top combo is Popcorn (₹149) with Coke (₹100). It is the perfect salty-and-refreshing interval pair."
    return "I can help with menu recommendations, drinks, budget picks, or a complete movie snack combo."


MENU_ITEMS = {
    "popcorn": {"name": "Popcorn", "price": 149},
    "coke": {"name": "Coke", "price": 100},
    "coffee": {"name": "Coffee", "price": 50},
    "cold coffee": {"name": "Cold Coffee", "price": 110},
    "tea": {"name": "Tea", "price": 40},
    "chips": {"name": "Chips", "price": 50},
}


def ai_cart_action(message):
    text = message.lower().strip()
    ordering_words = ("order", "add", "buy", "get", "place", "clear", "empty")
    if not any(word in text for word in ordering_words):
        return None

    action = {"clearCart": "clear" in text}
    items = []
    for key, menu_item in sorted(MENU_ITEMS.items(), key=lambda entry: -len(entry[0])):
        if key == "coffee" and "cold coffee" in text:
            continue
        if key in text:
            import re
            quantity_match = re.search(rf"(?:{re.escape(key)}[^\d]*(\d+)|(\d+)\s*{re.escape(key)})", text)
            quantity = int(quantity_match.group(1) or quantity_match.group(2)) if quantity_match else 1
            items.append({
                "name": menu_item["name"],
                "price": menu_item["price"],
                "quantity": max(1, quantity),
            })

    if items:
        action["items"] = items
        action["placeOrder"] = "place order" in text or "place the order" in text or "checkout" in text
        return action
    return None


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True) or {}
    message = str(data.get("message", "")).strip()
    if not message:
        return jsonify({"error": "Please enter a message."}), 400

    cart_action = ai_cart_action(message)

    api_key = os.getenv("OPENAI_API_KEY")
    if api_key:
        payload = json.dumps(
            {
                "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You are the CineBites snack assistant. Recommend only items from "
                            "this menu: Popcorn ₹149, Coke ₹100, Coffee ₹50, Cold Coffee ₹110, "
                            "Tea ₹40, Chips ₹50. Keep answers short and helpful. If the customer "
                            "asks to order, add, buy, or get an item, clearly confirm which item "
                            "was added and ask for a seat number before checkout."
                        ),
                    },
                    {"role": "user", "content": message},
                ],
                "temperature": 0.6,
            }
        ).encode("utf-8")
        request_api = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=payload,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request_api, timeout=12) as response:
                result = json.loads(response.read().decode("utf-8"))
            reply = result["choices"][0]["message"]["content"].strip()
            return jsonify({"reply": reply, "ai": True, "action": cart_action})
        except (urllib.error.URLError, urllib.error.HTTPError, KeyError, json.JSONDecodeError):
            pass

    return jsonify({
        "reply": fallback_ai_reply(message),
        "ai": False,
        "action": cart_action,
    })


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)