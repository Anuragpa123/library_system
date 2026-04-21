# Library Management Website

This is a simple beginner-friendly library management website built with:

- HTML, CSS, and JavaScript for the frontend
- Node.js for the backend
- SQLite for the database

## Features

- Display books like a small library
- Search books by title, author, or category
- Issue books to users
- Return issued books
- Add a fine automatically for late returns

## Project Structure

- `server.js` - backend server and API routes
- `public/index.html` - frontend layout
- `public/styles.css` - frontend styling
- `public/script.js` - frontend logic
- `data/library.db` - SQLite database file created automatically

## Run The Project

1. Open the project folder in a terminal
2. Run:

```bash
node server.js
```

3. Open this in your browser:

```text
http://127.0.0.1:3000
```

## Notes

- The app seeds sample books automatically on first run.
- Fine amount is `Rs. 10` per overdue day.
- Books are issued for `7 days`.
