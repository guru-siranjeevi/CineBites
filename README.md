# CineBites

CineBites is a Flask-based theater canteen application with customer accounts, AI-assisted ordering, cart and inventory management, delivery status tracking, profile settings, and customer feedback.

## Features

- Customer registration and secure password login
- Role-based admin access
- AI snack recommendations and AI cart actions
- Live menu cards with available stock counts
- Server-side stock validation and automatic stock deduction
- Cart quantities and seat-based checkout
- Admin order workflow: received, preparing, ready, delivered
- Admin menu, price, availability, and stock management
- Customer profiles, password changes, logout, and feedback

## Run locally

```powershell
cd D:\mypersonalprojects
python -m pip install -r requirements.txt
python app.py
```

Open:

- Customer app: http://127.0.0.1:5000/
- Admin dashboard: http://127.0.0.1:5000/admin

## Install as an app

CineBites is installable as a Progressive Web App (PWA) on supported browsers.

1. Start the Flask server.
2. Open `http://127.0.0.1:5000/`.
3. Select **Install app** in the header, or use the browser menu.
4. Keep the Flask server running while using the installed app.

## Install on a phone with QR

1. Start the server with `python app.py`.
2. Open `http://127.0.0.1:5000/install` on the computer.
3. Keep the phone and computer on the same Wi-Fi network.
4. Scan the QR code and open the displayed local address.
5. In Chrome or Safari, use **Add to Home Screen**.

## Environment variables

Optional settings:

```text
CINEBITES_SECRET=replace-with-a-long-random-secret
CINEBITES_ADMIN_USERNAME=your-admin-username
CINEBITES_ADMIN_PASSWORD=replace-with-a-strong-password
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-4o-mini
```
