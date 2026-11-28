
const APP_NAME = "EcoRead";

const state = {
  currentUser: null,
  books: [],
  tests: [],
  results: [],
  ecoCoins: 0
};

function showMessage(message) {
  alert(message);
}

function login(studentCode) {
  if (!studentCode.trim()) {
    showMessage("Iltimos, o‘quvchi ID raqamini kiriting.");
    return false;
  }

  state.currentUser = studentCode.trim();
  return true;
}

function logout() {
  state.currentUser = null;
  window.location.href = "login.html";
}

function getAveragePercentage(results) {
  if (results.length === 0) return 0;

  const total = results.reduce(
    (sum, result) => sum + Number(result.percentage || 0),
    0
  );

  return Math.round(total / results.length);
}

function calculateTestPoints(percentage) {
  if (percentage <= 20) return 0.5;
  if (percentage <= 40) return 1;
  if (percentage <= 60) return 1.5;
  if (percentage <= 75) return 2;
  if (percentage <= 90) return 2.5;
  return 3;
}

function calculateMonthlyEcoCoins(averagePercentage) {
  return averagePercentage >= 86 ? 5 : 3;
}

function isTestAvailable(deadline) {
  return new Date() <= new Date(deadline);
}

function calculatePercentage(correctAnswers, totalQuestions) {
  if (totalQuestions <= 0) return 0;
  return Math.round((correctAnswers / totalQuestions) * 100);
}

function shuffleArray(array) {
  const shuffled = [...array];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

async function testSupabaseConnection() {
  if (typeof supabaseClient === "undefined") {
    console.error("EcoRead: Supabase sozlamalari topilmadi.");
    return;
  }

  const { data, error } = await supabaseClient
    .from("books")
    .select("id")
    .limit(1);

  if (error) {
    console.error("EcoRead ulanish xatosi:", error.message);
    return;
  }

  console.log("EcoRead: Supabase bilan aloqa muvaffaqiyatli!");
  console.log("Kitoblar jadvali ishlayapti.");
}

testSupabaseConnection();

console.log(`${APP_NAME} initialized.`);
window.addEventListener("load", async () => {
  const message = document.createElement("p");
  message.textContent = "Supabase tekshirilmoqda...";
  message.style.cssText = "padding:20px;background:#fff;color:#123b2b;font-size:18px;text-align:center;";
  document.body.appendChild(message);

  try {
    const { error } = await supabaseClient
      .from("books")
      .select("id")
      .limit(1);

    message.textContent = error
      ? "Ulanish xatosi: " + error.message
      : "Supabase bilan aloqa muvaffaqiyatli!";
  } catch (err) {
    message.textContent = "Xato: " + err.message;
  }
});
