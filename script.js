const booksList = document.getElementById("books-list");
const bookSelect = document.getElementById("book-select");
const issueSelect = document.getElementById("issue-select");
const issuesTableBody = document.getElementById("issues-table-body");
const messageBox = document.getElementById("message-box");
const bookCount = document.getElementById("book-count");
const searchInput = document.getElementById("search-input");
let allBooks = [];

document.getElementById("search-button").addEventListener("click", () => {
  loadBooks(searchInput.value.trim());
});

document.getElementById("refresh-button").addEventListener("click", () => {
  loadDashboard();
});

document.getElementById("issue-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const response = await fetch("/api/issues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookId: Number(bookSelect.value),
        userName: document.getElementById("user-name").value
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message);
    }

    event.target.reset();
    showMessage(`${data.message} Due date: ${data.dueDate}.`, "success");
    await loadDashboard();
  } catch (error) {
    showMessage(error.message, "error");
  }
});

document.getElementById("return-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const response = await fetch("/api/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        issueId: Number(issueSelect.value)
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message);
    }

    showMessage(data.message, "success");
    await loadDashboard();
  } catch (error) {
    showMessage(error.message, "error");
  }
});

searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    loadBooks(searchInput.value.trim());
  }
});

async function loadDashboard() {
  const [booksResponse, issuesResponse] = await Promise.all([
    fetch("/api/books"),
    fetch("/api/issues")
  ]);
  allBooks = await booksResponse.json();
  const issues = await issuesResponse.json();

  applyBookFilter(searchInput.value.trim());
  renderIssues(issues);
  renderIssueOptions(issues.filter((issue) => issue.status === "Issued"));
}

function applyBookFilter(search = "") {
  const trimmedSearch = search.trim().toLowerCase();
  const visibleBooks = trimmedSearch
    ? allBooks.filter((book) =>
        [book.title, book.author, book.category].some((value) =>
          value.toLowerCase().includes(trimmedSearch)
        )
      )
    : allBooks;

  renderBooks(visibleBooks);
  renderBookOptions(allBooks);
}

function renderBooks(books) {
  bookCount.textContent = allBooks.reduce((sum, book) => sum + book.availableCopies, 0);

  if (!books.length) {
    booksList.innerHTML = `<p class="empty-state">No books found.</p>`;
    bookSelect.innerHTML = `<option value="">No book available</option>`;
    return;
  }

  booksList.innerHTML = books
    .map(
      (book) => `
        <article class="book-card">
          <h3>${book.title}</h3>
          <p><strong>Author:</strong> ${book.author}</p>
          <p><strong>Category:</strong> ${book.category}</p>
          <p><strong>Total Copies:</strong> ${book.totalCopies}</p>
          <span class="book-status">Available: ${book.availableCopies}</span>
        </article>
      `
    )
    .join("");
}

function renderBookOptions(books) {
  const availableBooks = books.filter((book) => book.availableCopies > 0);

  if (!availableBooks.length) {
    bookSelect.innerHTML = `<option value="">No book available</option>`;
    return;
  }

  bookSelect.innerHTML = availableBooks
    .map(
      (book) =>
        `<option value="${book.id}">${book.title} (${book.availableCopies} left)</option>`
    )
    .join("");
}

function renderIssues(issues) {
  if (!issues.length) {
    issuesTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">No issued books yet.</td>
      </tr>
    `;
    return;
  }

  issuesTableBody.innerHTML = issues
    .map(
      (issue) => `
        <tr>
          <td>${issue.userName}</td>
          <td>${issue.bookTitle}</td>
          <td>${issue.issueDate}</td>
          <td>${issue.dueDate}</td>
          <td class="${issue.status === "Issued" ? "status-issued" : "status-returned"}">${issue.status}</td>
          <td class="${issue.fineAmount > 0 ? "fine" : ""}">Rs. ${issue.fineAmount}</td>
        </tr>
      `
    )
    .join("");
}

function renderIssueOptions(issues) {
  if (!issues.length) {
    issueSelect.innerHTML = `<option value="">No active issue record</option>`;
    return;
  }

  issueSelect.innerHTML = issues
    .map(
      (issue) =>
        `<option value="${issue.id}">${issue.userName} - ${issue.bookTitle} (Due: ${issue.dueDate})</option>`
    )
    .join("");
}

function showMessage(message, type) {
  messageBox.textContent = message;
  messageBox.className = `message-box ${type === "success" ? "message-success" : "message-error"}`;

  setTimeout(() => {
    messageBox.className = "message-box hidden";
  }, 3000);
}

loadDashboard().catch(() => {
  showMessage("Could not load library data.", "error");
});
