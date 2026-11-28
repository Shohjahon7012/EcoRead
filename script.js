const APP_NAME = "EcoRead";

const state = {
  currentUser: null,
  books: [],
  tests: [],
  results: [],
  ecoCoins: 0
};

// Xabar chiqarish
function showMessage(message) {
  alert(message);
}

// Kirish
function login(studentCode) {
  if (!studentCode.trim()) {
    showMessage("Iltimos, o‘quvchi ID raqamini kiriting.");
    return false;
  }

  state.currentUser = studentCode.trim();
  return true;
}

// Chiqish
function logout() {
  state.currentUser = null;
  window.location.href = "login.html";
}

// O‘rtacha natija
function getAveragePercentage(results) {
  if (results.length === 0) return 0;

  const total = results.reduce(
    (sum, result) => sum + Number(result.percentage || 0),
    0
  );

  return Math.round(total / results.length);
}

// Test ballari
function calculateTestPoints(percentage) {
  if (percentage <= 20) return 0.5;
  if (percentage <= 40) return 1;
  if (percentage <= 60) return 1.5;
  if (percentage <= 75) return 2;
  if (percentage <= 90) return 2.5;
  return 3;
}

// Oylik EcoCoin
function calculateMonthlyEcoCoins(averagePercentage) {
  return averagePercentage >= 86 ? 5 : 3;
}

// Test muddati
function isTestAvailable(deadline) {
  return new Date() <= new Date(deadline);
}

// Natijani foizda hisoblash
function calculatePercentage(correctAnswers, totalQuestions) {
  if (totalQuestions <= 0) return 0;

  return Math.round(
    (correctAnswers / totalQuestions) * 100
  );
}

// Savollarni aralashtirish
function shuffleArray(array) {
  const shuffled = [...array];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [shuffled[i], shuffled[j]] =
      [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

// Kitob qidirish
function searchBooks(books, searchText) {
  const query = searchText.toLowerCase().trim();

  return books.filter(book =>
    book.title.toLowerCase().includes(query) ||
    book.author.toLowerCase().includes(query)
  );
}

// Kategoriya bo‘yicha saralash
function filterBooks(books, category) {
  if (!category) return books;

  return books.filter(
    book => book.category === category
  );
}

console.log(`${APP_NAME} initialized.`);
