const mp = {
  roomId: null,
  room: null,
  studentId: null,
  questions: [],
  questionIndex: 0,
  answers: [],
  timer: null,
  resultsLoaded: false,
  readyUpdating: false,
  readyLock: false,
  finalized: false,
  pollBusy: false,
  correctAnswers: []
};

const mpEl = id => document.getElementById(id);

function mpMessage(id, message) {
  mpEl(id).textContent = message;
}

async function mpInit() {
  if (typeof supabaseClient === "undefined") {
    alert("Supabase ulanishi topilmadi.");
    return;
  }

  const { data: authData, error: authError } =
    await supabaseClient.auth.getUser();

  if (authError || !authData.user) {
    location.href = "login.html";
    return;
  }

  const { data: student, error } = await supabaseClient
    .from("Students")
    .select("id")
    .eq("user_id", authData.user.id)
    .single();

  if (error || !student) {
    alert("O‘quvchi profili topilmadi.");
    return;
  }

  mp.studentId = student.id;
  await mpLoadTests();
}

async function mpLoadTests() {
  const select = mpEl("roomTest");

  const { data, error } = await supabaseClient
    .from("tests")
    .select("id, title")
    .order("id", { ascending: false });

  if (error) {
    mpMessage("createMessage", "Xatolik: " + error.message);
    return;
  }

  select.innerHTML = '<option value="">Testni tanlang</option>';

  (data || []).forEach(test => {
    const option = document.createElement("option");
    option.value = test.id;
    option.textContent = test.title;
    select.appendChild(option);
  });
}

async function mpCreateRoom() {
  const testId = Number(mpEl("roomTest").value);
  const maxPlayers = Number(mpEl("maxPlayers").value);

  if (!testId) {
    mpMessage("createMessage", "Avval testni tanlang.");
    return;
  }

  mpEl("createRoom").disabled = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "create_game_room",
      {
        p_test_id: testId,
        p_max_players: maxPlayers
      }
    );

    if (error) throw error;

    await mpOpenRoom(data);
    mpMessage("createMessage", "Xona muvaffaqiyatli yaratildi!");
  } catch (error) {
    mpMessage("createMessage", "Xatolik: " + error.message);
  } finally {
    mpEl("createRoom").disabled = false;
  }
}

async function mpJoinRoom() {
  const code = mpEl("roomCode").value.trim().toUpperCase();

  if (!code) {
    mpMessage("joinMessage", "Xona kodini kiriting.");
    return;
  }

  mpEl("joinRoom").disabled = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "join_game_room",
      { p_room_code: code }
    );

    if (error) throw error;

    await mpOpenRoom(data);
    mpMessage("joinMessage", "Xonaga muvaffaqiyatli qo‘shildingiz!");
  } catch (error) {
    mpMessage("joinMessage", "Xatolik: " + error.message);
  } finally {
    mpEl("joinRoom").disabled = false;
  }
}

async function mpOpenRoom(roomId) {
  mp.roomId = roomId;
  mp.questionIndex = 0;
  mp.questions = [];
  mp.answers = [];
  mp.correctAnswers = [];
  mp.finalized = false;
  mp.resultsLoaded = false;
  mp.readyUpdating = false;
  mp.readyLock = false;
  mp.pollBusy = false;

  mpEl("roomPanel").hidden = false;
  mpEl("gamePanel").hidden = true;
  mpEl("resultsPanel").hidden = true;

  if (mp.timer) clearInterval(mp.timer);

  await mpRefreshRoom();

  mp.timer = setInterval(mpRefreshRoom, 3000);
}

async function mpRefreshRoom() {
  if (!mp.roomId || mp.pollBusy) return;

  mp.pollBusy = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "get_game_room_state",
      { p_room_id: mp.roomId }
    );

    if (error) {
      mpMessage("roomStatus", "Xatolik: " + error.message);
      return;
    }

    mp.room = data;

    mpEl("roomCodeDisplay").textContent =
      "Xona kodi: " + data.room_code;

    mpEl("roomStatus").textContent =
      data.status === "waiting" ? "O‘quvchilar kutilmoqda" :
      data.status === "playing" ? "Bellashuv davom etmoqda" :
      "Bellashuv tugadi";

    mpRenderPlayers(data.players || []);

    const isHost = String(data.host_id) === String(mp.studentId);

    mpEl("readyButton").hidden = data.status !== "waiting";

    mpEl("startButton").hidden =
      data.status !== "waiting" || !isHost;

    // Xonani yopish tugmasi endi o‘quvchi testini yakunlash uchun ishlatilmaydi.
    mpEl("finishButton").hidden = true;

    if (data.status === "playing") {
      await mpLoadQuestions();
    }

    if (data.status === "finished") {
      mpEl("gamePanel").hidden = true;
      mpEl("readyButton").hidden = true;
      mpEl("startButton").hidden = true;

      if (!mp.resultsLoaded) {
        await mpLoadResults();
      }
    }
  } finally {
    mp.pollBusy = false;
  }
}

function mpRenderPlayers(players) {
  const container = mpEl("playersList");
  container.innerHTML = "";

  players.forEach(player => {
    const item = document.createElement("p");

    item.textContent =
      player.full_name +
      " — " +
      (player.is_ready ? "✓ TAYYOR" : "Tayyor emas") +
      " — " +
      player.score +
      " ball";

    if (player.is_ready) {
      item.style.fontWeight = "bold";
    }

    container.appendChild(item);
  });

  const me = players.find(
    p => String(p.student_id) === String(mp.studentId)
  );

  if (me && mp.room?.status === "waiting") {
    if (me.is_ready) {
      mp.readyLock = true;
    }

    if (mp.readyLock) {
      mpEl("readyButton").textContent = "✓ TAYYOR";
      mpEl("readyButton").disabled = true;
    } else if (!mp.readyUpdating) {
      mpEl("readyButton").textContent = "Tayyor";
      mpEl("readyButton").disabled = false;
    }
  }
}

async function mpToggleReady() {
  if (!mp.room || mp.readyUpdating || mp.readyLock) return;

  mp.readyUpdating = true;

  mpEl("readyButton").disabled = true;
  mpEl("readyButton").textContent = "✓ TAYYOR";

  const { error } = await supabaseClient.rpc(
    "set_room_ready",
    {
      p_room_id: mp.roomId,
      p_ready: true
    }
  );

  if (error) {
    mp.readyUpdating = false;
    mp.readyLock = false;

    mpEl("readyButton").disabled = false;
    mpEl("readyButton").textContent = "Tayyor";

    alert(error.message);
    return;
  }

  mp.readyLock = true;
  mp.readyUpdating = false;

  mpEl("readyButton").textContent = "✓ TAYYOR";
  mpEl("readyButton").disabled = true;

  if (mp.room?.players) {
    const me = mp.room.players.find(
      p => String(p.student_id) === String(mp.studentId)
    );

    if (me) me.is_ready = true;
  }

  await mpRefreshRoom();
}

async function mpStartRoom() {
  mpEl("startButton").disabled = true;

  const { error } = await supabaseClient.rpc(
    "start_game_room",
    { p_room_id: mp.roomId }
  );

  mpEl("startButton").disabled = false;

  if (error) {
    alert(error.message);
    return;
  }

  mp.questionIndex = 0;
  mp.questions = [];
  mp.answers = [];
  mp.correctAnswers = [];
  mp.finalized = false;

  await mpRefreshRoom();
}

async function mpLoadQuestions() {
  if (mp.questions.length > 0) {
    if (!mp.finalized) {
      mpEl("gamePanel").hidden = false;
    }
    return;
  }

  const { data, error } = await supabaseClient.rpc(
    "get_room_questions",
    { p_room_id: mp.roomId }
  );

  if (error) {
    mpMessage("answerMessage", error.message);
    return;
  }

  mp.questions = data || [];

  mp.answers = mp.questions.map(() => null);
  mp.correctAnswers = mp.questions.map(() => null);

  mpCreateNavigation();

  if (!mp.finalized) {
    mpEl("gamePanel").hidden = false;
    mpShowQuestion();
  }
}

function mpCreateNavigation() {
  if (mpEl("mpNavigation")) {
    mpEl("mpNavigation").hidden = false;
    return;
  }

  const nav = document.createElement("div");

  nav.id = "mpNavigation";
  nav.style.display = "flex";
  nav.style.flexWrap = "wrap";
  nav.style.gap = "12px";
  nav.style.justifyContent = "center";
  nav.style.marginTop = "25px";

  const prev = document.createElement("button");

  prev.id = "mpPrev";
  prev.textContent = "← Oldingi savol";
  prev.type = "button";
  prev.onclick = mpPrevQuestion;

  const next = document.createElement("button");

  next.id = "mpNext";
  next.textContent = "Keyingi savol →";
  next.type = "button";
  next.onclick = mpNextQuestion;

  const finish = document.createElement("button");

  finish.id = "mpSubmitTest";
  finish.textContent = "Testni yakunlash";
  finish.type = "button";
  finish.onclick = mpFinalizeTest;

  finish.style.background = "#15803d";
  finish.style.color = "white";

  nav.append(prev, next, finish);

  mpEl("answerOptions").after(nav);
}

function mpShowQuestion() {
  if (mp.finalized || mp.questions.length === 0) return;

  const question = mp.questions[mp.questionIndex];

  mpEl("questionText").textContent =
    (mp.questionIndex + 1) + ". " + question.question;

  mpEl("answerOptions").innerHTML = "";

  mpEl("nextQuestion").hidden = true;

  const selected = mp.answers[mp.questionIndex];
  const correctness = mp.correctAnswers[mp.questionIndex];

  (question.options || []).forEach((option, index) => {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = option;

    button.style.padding = "20px";
    button.style.borderRadius = "15px";
    button.style.cursor = "pointer";

    if (selected === index) {
      button.style.background = "#2563eb";
      button.style.color = "white";
      button.style.border = "3px solid #1d4ed8";
    }

    button.addEventListener("click", () => {
      mpSelectAnswer(index);
    });

    mpEl("answerOptions").appendChild(button);
  });

  if (selected !== null && correctness !== null) {
    mpMessage(
      "answerMessage",
      correctness
        ? "✓ To‘g‘ri javob! Bu javob hozir tanlangan."
        : "✗ Noto‘g‘ri javob. Boshqa variantni tanlashingiz mumkin."
    );
  } else {
    mpMessage(
      "answerMessage",
      "Javobni tanlang."
    );
  }

  mpUpdateNavigation();
}

async function mpSelectAnswer(index) {
  if (mp.finalized) return;

  const oldAnswer = mp.answers[mp.questionIndex];

  // Agar aynan shu javob allaqachon tanlangan bo'lsa, qayta yubormaymiz.
  if (oldAnswer === index) return;

  mp.answers[mp.questionIndex] = index;

  mpShowQuestion();

  mpMessage(
    "answerMessage",
    "Javob tekshirilmoqda..."
  );

  const { data, error } = await supabaseClient.rpc(
    "check_room_answer",
    {
      p_room_id: mp.roomId,
      p_question_index: mp.questionIndex,
      p_selected_answer: String(index)
    }
  );

  if (error) {
    mp.answers[mp.questionIndex] = oldAnswer;

    mpShowQuestion();

    mpMessage(
      "answerMessage",
      "Xatolik: " + error.message
    );

    return;
  }

  mp.correctAnswers[mp.questionIndex] = data;

  mpShowQuestion();

  mpMessage(
    "answerMessage",
    data
      ? "✓ To‘g‘ri javob! Istasangiz, javobni o‘zgartirishingiz mumkin."
      : "✗ Noto‘g‘ri javob. Istasangiz, boshqa variantni tanlashingiz mumkin."
  );
}

function mpPrevQuestion() {
  if (mp.finalized) return;

  if (mp.questionIndex > 0) {
    mp.questionIndex--;
    mpShowQuestion();
  }
}

function mpNextQuestion() {
  if (mp.finalized) return;

  if (mp.questionIndex < mp.questions.length - 1) {
    mp.questionIndex++;
    mpShowQuestion();
  }
}

function mpUpdateNavigation() {
  const prev = mpEl("mpPrev");
  const next = mpEl("mpNext");
  const finish = mpEl("mpSubmitTest");

  if (!prev) return;

  prev.disabled = mp.questionIndex === 0;

  next.disabled =
    mp.questionIndex >= mp.questions.length - 1;

  const unanswered =
    mp.answers.filter(a => a === null).length;

  finish.textContent =
    unanswered > 0
      ? `Testni yakunlash (${unanswered} ta javobsiz)`
      : "Testni yakunlash";
}

async function mpFinalizeTest() {
  if (mp.finalized) return;

  const unanswered =
    mp.answers.filter(a => a === null).length;

  if (unanswered > 0) {
    if (!confirm(
      unanswered +
      " ta savol javobsiz. Testni baribir yakunlaysizmi?"
    )) {
      return;
    }
  }

  if (!confirm(
    "Testni yakunlaysizmi? Yakunlaganingizdan keyin javoblarni o‘zgartira olmaysiz."
  )) {
    return;
  }

  mpEl("mpSubmitTest").disabled = true;

  const payload = mp.answers
    .map((answer, index) => ({
      question_index: index,
      selected_answer:
        answer === null ? null : String(answer)
    }))
    .filter(item => item.selected_answer !== null);

  const { data, error } = await supabaseClient.rpc(
    "finalize_room_answers",
    {
      p_room_id: mp.roomId,
      p_answers: payload
    }
  );

  mpEl("mpSubmitTest").disabled = false;

  if (error) {
    alert("Yakunlashda xatolik: " + error.message);
    return;
  }

  mp.finalized = true;

  mpEl("answerOptions").innerHTML = "";

  mpEl("mpNavigation").hidden = true;

  mpEl("questionText").textContent =
    "Test yakunlandi!";

  mpMessage(
    "answerMessage",
    "Siz " + data + " ta to‘g‘ri javob topdingiz. Test yakunlandi."
  );

  mpEl("gamePanel").hidden = false;

  // Xona egasi yoki boshqa qatnashchini kutmaymiz.
  // Har bir o'quvchi o'z natijasini mustaqil yakunlaydi.
}

async function mpFinishRoom() {
  // Xonani umumiy tugatish endi ishlatilmaydi.
  return;
}

async function mpLoadResults() {
  const { data, error } = await supabaseClient.rpc(
    "get_room_results",
    { p_room_id: mp.roomId }
  );

  if (error) {
    mpMessage("roomStatus", "Natijalarni olishda xatolik: " + error.message);
    return;
  }

  const container = mpEl("resultsList");

  container.innerHTML = "";

  (data || []).forEach(player => {
    const item = document.createElement("p");

    item.textContent =
      player.rank_position + "-o‘rin: " +
      player.student_name + " — " +
      player.total_score + " ball";

    container.appendChild(item);
  });

  mp.resultsLoaded = true;

  mpEl("resultsPanel").hidden = false;
}

mpEl("createRoom").addEventListener("click", mpCreateRoom);
mpEl("joinRoom").addEventListener("click", mpJoinRoom);
mpEl("readyButton").addEventListener("click", mpToggleReady);
mpEl("startButton").addEventListener("click", mpStartRoom);
mpEl("nextQuestion").addEventListener("click", mpNextQuestion);
mpEl("finishButton").addEventListener("click", mpFinishRoom);

mpInit();
