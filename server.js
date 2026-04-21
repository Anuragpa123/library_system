const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const { DatabaseSync } = require("node:sqlite");

const PORT = 3000;
const HOST = "127.0.0.1";
const ISSUE_DAYS = 7;
const FINE_PER_DAY = 10;

const dataDir = path.join(__dirname, "data");
const publicDir = path.join(__dirname, "public");
const databasePath = path.join(dataDir, "library.db");

fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(databasePath);
const app = express();

app.use(express.json());
app.use(express.static(publicDir));

setupDatabase();

app.get("/api/books", (req, res) => {
  const search = (req.query.search || "").trim().toLowerCase();

  const books = search
    ? db
        .prepare(
          `SELECT id, title, author, category, total_copies AS totalCopies, available_copies AS availableCopies
           FROM books
           WHERE LOWER(title) LIKE ? OR LOWER(author) LIKE ? OR LOWER(category) LIKE ?
           ORDER BY title`
        )
        .all(`%${search}%`, `%${search}%`, `%${search}%`)
    : db
        .prepare(
          `SELECT id, title, author, category, total_copies AS totalCopies, available_copies AS availableCopies
           FROM books
           ORDER BY title`
        )
        .all();

  res.json(books);
});

app.get("/api/issues", (_req, res) => {
  const issues = db
    .prepare(
      `SELECT
        issues.id,
        issues.user_name AS userName,
        issues.issue_date AS issueDate,
        issues.due_date AS dueDate,
        issues.return_date AS returnDate,
        issues.fine_amount AS fineAmount,
        books.title AS bookTitle,
        books.author AS bookAuthor
      FROM issues
      JOIN books ON books.id = issues.book_id
      ORDER BY issues.return_date IS NOT NULL, issues.due_date ASC, issues.id DESC`
    )
    .all()
    .map((issue) => ({
      ...issue,
      status: issue.returnDate ? "Returned" : "Issued"
    }));

  res.json(issues);
});

app.post("/api/issues", (req, res) => {
  const { bookId, userName } = req.body || {};
  const trimmedName = (userName || "").trim();

  if (!bookId || !trimmedName) {
    res.status(400).json({ message: "Book and user name are required." });
    return;
  }

  const book = db
    .prepare("SELECT id, title, available_copies AS availableCopies FROM books WHERE id = ?")
    .get(bookId);

  if (!book) {
    res.status(404).json({ message: "Book not found." });
    return;
  }

  if (book.availableCopies < 1) {
    res.status(400).json({ message: "This book is currently unavailable." });
    return;
  }

  const today = new Date();
  const dueDate = new Date(today);
  dueDate.setDate(dueDate.getDate() + ISSUE_DAYS);

  db.prepare(
    `INSERT INTO issues (book_id, user_name, issue_date, due_date, return_date, fine_amount)
     VALUES (?, ?, ?, ?, NULL, 0)`
  ).run(bookId, trimmedName, formatDate(today), formatDate(dueDate));

  db.prepare("UPDATE books SET available_copies = available_copies - 1 WHERE id = ?").run(bookId);

  res.status(201).json({
    message: `${book.title} issued successfully.`,
    dueDate: formatDate(dueDate)
  });
});

app.post("/api/returns", (req, res) => {
  const { issueId } = req.body || {};

  if (!issueId) {
    res.status(400).json({ message: "Issue record is required." });
    return;
  }

  const issue = db
    .prepare(
      `SELECT issues.id, issues.book_id AS bookId, issues.due_date AS dueDate, issues.return_date AS returnDate,
              books.title AS bookTitle
       FROM issues
       JOIN books ON books.id = issues.book_id
       WHERE issues.id = ?`
    )
    .get(issueId);

  if (!issue) {
    res.status(404).json({ message: "Issue record not found." });
    return;
  }

  if (issue.returnDate) {
    res.status(400).json({ message: "This book has already been returned." });
    return;
  }

  const returnDate = new Date();
  const fineAmount = calculateFine(issue.dueDate, returnDate);

  db.prepare("UPDATE issues SET return_date = ?, fine_amount = ? WHERE id = ?").run(
    formatDate(returnDate),
    fineAmount,
    issueId
  );
  db.prepare("UPDATE books SET available_copies = available_copies + 1 WHERE id = ?").run(issue.bookId);

  const fineMessage =
    fineAmount > 0 ? ` Fine added: Rs. ${fineAmount}.` : " No fine was added.";

  res.json({
    message: `${issue.bookTitle} returned successfully.${fineMessage}`,
    fineAmount
  });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`Library app running at http://${HOST}:${PORT}`);
  });
}

function setupDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      category TEXT NOT NULL,
      total_copies INTEGER NOT NULL,
      available_copies INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      fine_amount INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (book_id) REFERENCES books(id)
    );
  `);

  const seedBooks = [
    ["Atomic Habits", "James Clear", "Self Help", 4, 4],
    ["The Alchemist", "Paulo Coelho", "Fiction", 5, 5],
    ["Harry Potter and the Sorcerer's Stone", "J.K. Rowling", "Fantasy", 6, 6],
    ["Rich Dad Poor Dad", "Robert Kiyosaki", "Finance", 3, 3],
    ["Think and Grow Rich", "Napoleon Hill", "Motivation", 3, 3],
    ["Ikigai", "Hector Garcia", "Lifestyle", 4, 4],
    ["The Psychology of Money", "Morgan Housel", "Finance", 5, 5],
    ["To Kill a Mockingbird", "Harper Lee", "Classic", 2, 2],
    ["The Great Gatsby", "F. Scott Fitzgerald", "Classic", 2, 2],
    ["Clean Code", "Robert C. Martin", "Programming", 4, 4]
  ];

  const electronicsBooks = [
    ["Electronic Devices and Circuit Theory", "Robert L. Boylestad", "Electronics", 5, 5],
    ["Microelectronic Circuits", "Adel S. Sedra", "Electronics", 4, 4],
    ["Integrated Electronics", "Jacob Millman", "Electronics", 4, 4],
    ["Digital Signal Processing", "John G. Proakis", "Electronics", 4, 4],
    ["Signals and Systems", "Alan V. Oppenheim", "Electronics", 5, 5],
    ["Communication Systems", "Simon Haykin", "Electronics", 4, 4],
    ["Principles of Communication Systems", "Herbert Taub", "Electronics", 3, 3],
    ["Network Analysis", "M.E. Van Valkenburg", "Electronics", 4, 4],
    ["Engineering Electromagnetics", "William H. Hayt", "Electronics", 4, 4],
    ["Control Systems Engineering", "Norman S. Nise", "Electronics", 3, 3],
    ["Linear Integrated Circuits", "D. Roy Choudhury", "Electronics", 5, 5],
    ["Modern Digital Electronics", "R.P. Jain", "Electronics", 4, 4],
    ["Analog Electronic Circuits", "U.A. Bakshi", "Electronics", 3, 3],
    ["Power Electronics", "P.S. Bimbhra", "Electronics", 4, 4],
    ["Antenna and Wave Propagation", "K.D. Prasad", "Electronics", 3, 3],
    ["Microwave Engineering", "David M. Pozar", "Electronics", 3, 3],
    ["VLSI Design", "Neil H.E. Weste", "Electronics", 3, 3],
    ["Pulse and Digital Circuits", "A. Anand Kumar", "Electronics", 4, 4]
  ];

  const insertBook = db.prepare(
    `INSERT INTO books (title, author, category, total_copies, available_copies)
     VALUES (?, ?, ?, ?, ?)`
  );

  const existingTitles = new Set(
    db.prepare("SELECT title FROM books").all().map((book) => book.title)
  );

  for (const book of [...seedBooks, ...electronicsBooks]) {
    if (!existingTitles.has(book[0])) {
      insertBook.run(...book);
    }
  }
}

function formatDate(date) {
  return date.toISOString().split("T")[0];
}

function calculateFine(dueDateString, returnedOn) {
  const dueDate = new Date(`${dueDateString}T00:00:00`);
  const returnedDate = new Date(
    `${returnedOn.toISOString().split("T")[0]}T00:00:00`
  );
  const diffInMs = returnedDate.getTime() - dueDate.getTime();
  const overdueDays = Math.ceil(diffInMs / (1000 * 60 * 60 * 24));

  return overdueDays > 0 ? overdueDays * FINE_PER_DAY : 0;
}

module.exports = { app, db, calculateFine, formatDate };
