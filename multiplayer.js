
const mp = {
  roomId: null,
  room: null,
  studentId: null,
  questions: [],
  questionIndex: 0,
  answered: false,
  timer: null
};

const mpEl = id => document.getElementById(id);

function mpMessage(id, message) {
  mpEl(id).textContent = message;
}

async function mpInit() {
  if (typeof supabaseClient === "undefined") {
    alert("Supabase ulanishi topilmadi. supabase-config.js ni tekshiring.");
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
    mpMessage("createMessage", "Testlarni yuklashda xatolik: " + error.message);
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

  const { data, error } = await supabaseClient.rpc(
    "create_game_room",
    {
      p_test_id: testId,
      p_max_players: maxPlayers
    }
  );

  mpEl("createRoom").disabled = false;

  if (error) {
    mpMessage("createMessage", "Xatolik: " + error.message);
    return;
  }

  await mpOpenRoom(data);
  mpMessage("createMessage", "Xona muvaffaqiyatli yaratildi!");
}

async function mpJoinRoom() {
  const code = mpEl("roomCode").value.trim().toUpperCase();

  if (!code) {
    mpMessage("joinMessage", "Xona kodini kiriting.");
    return;
  }

  mpEl("joinRoom").disabled = true;

  const { data, error } = await supabaseClient.rpc(
    "join_game_room",
    { p_room_code: code }
  );

  mpEl("joinRoom").disabled = false;

  if (error) {
    mpMessage("joinMessage", "Xatolik: " + error.message);
    return;
  }

  await mpOpenRoom(data);
  mpMessage("joinMessage", "Xonaga muvaffaqiyatli qo‘shildingiz!");
}

async function mpOpenRoom(roomId) {
  mp.roomId = roomId;
  mp.questionIndex = 0;
  mp.questions = [];
  mp.answered = false;

  mpEl("roomPanel").hidden = false;
  mpEl("gamePanel").hidden = true;
  mpEl("resultsPanel").hidden = true;

  if (mp.timer) clearInterval(mp.timer);

  await mpRefreshRoom();

  mp.timer = setInterval(mpRefreshRoom, 3000);
}

async function mpRefreshRoom() {
  if (!mp.roomId) return;

  const { data, error } = await supabaseClient.rpc(
    "get_game_room_state",
    { p_room_id: mp.roomId }
  );

  if (error) {
    mpMessage("roomStatus", error.message);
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

  const isHost = data.host_id === mp.studentId;

  mpEl("readyButton").hidden = data.status !== "waiting";
  mpEl("startButton").hidden =
    data.status !== "waiting" || !isHost;

  mpEl("finishButton").hidden =
    data.status !== "playing" || !isHost;

  if (data.status === "playing") {
    await mpLoadQuestions();
  }

  if (data.status === "finished") {
    mpEl("gamePanel").hidden = true;
    mpEl("readyButton").hidden = true;
    mpEl("startButton").hidden = true;
    mpEl("finishButton").hidden = true;
    await mpLoadResults();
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
      (player.is_ready ? "Tayyor" : "Tayyor emas") +
      " — " +
      player.score +
      " ball";

    container.appendChild(item);
  });
}

async function mpToggleReady() {
  if (!mp.room) return;

  const me = (mp.room.players || []).find(
    p => p.student_id === mp.studentId
  );

  if (!me) return;

  const { error } = await supabaseClient.rpc(
    "set_room_ready",
    {
      p_room_id: mp.roomId,
      p_ready: !me.is_ready
    }
  );

  if (error) {
    alert(error.message);
    return;
  }

  await mpRefreshRoom();
}

async function mpStartRoom() {
  const { error } = await supabaseClient.rpc(
    "start_game_room",
    { p_room_id: mp.roomId }
  );

  if (error) {
    alert(error.message);
    return;
  }

  mp.questionIndex = 0;
  await mpRefreshRoom();
}

async function mpLoadQuestions() {
  if (mp.questions.length > 0) {
    mpEl("gamePanel").hidden = false;
    mpShowQuestion();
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
  mpEl("gamePanel").hidden = false;
  mpShowQuestion();
}

function mpShowQuestion() {
  if (mp.questionIndex >= mp.questions.length) {
    mpEl("questionText").textContent =
      "Barcha savollarni tugatdingiz!";

    mpEl("answerOptions").innerHTML = "";
    mpEl("nextQuestion").hidden = true;
    mpMessage("answerMessage", "Xona egasi bellashuvni yakunlashini kuting.");
    return;
  }

  const question = mp.questions[mp.questionIndex];

  mp.answered = false;

  mpEl("questionText").textContent =
    (mp.questionIndex + 1) + ". " + question.question;

  mpEl("answerOptions").innerHTML = "";
  mpMessage("answerMessage", "");
  mpEl("nextQuestion").hidden = true;

  (question.options || []).forEach((option, index) => {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = option;

    button.addEventListener("click", () => {
      mpSubmitAnswer(index, button);
    });

    mpEl("answerOptions").appendChild(button);
  });
}

async function mpSubmitAnswer(answerIndex, selectedButton) {
  if (mp.answered) return;

  mp.answered = true;

  const buttons = mpEl("answerOptions").querySelectorAll("button");
  buttons.forEach(button => button.disabled = true);

  const { data, error } = await supabaseClient.rpc(
    "submit_room_answer",
    {
      p_room_id: mp.roomId,
      p_question_index: mp.questionIndex,
      p_selected_answer: String(answerIndex)
    }
  );

  if (error) {
    mp.answered = false;
    buttons.forEach(button => button.disabled = false);
    mpMessage("answerMessage", "Xatolik: " + error.message);
    return;
  }

  mpMessage(
    "answerMessage",
    data ? "To‘g‘ri javob! +1 ball" : "Noto‘g‘ri javob."
  );

  selectedButton.disabled = true;
  mpEl("nextQuestion").hidden = false;
}

function mpNextQuestion() {
  mp.questionIndex++;
  mpShowQuestion();
}

async function mpFinishRoom() {
  if (!confirm("Bellashuvni yakunlaysizmi?")) return;

  const { error } = await supabaseClient.rpc(
    "finish_game_room",
    { p_room_id: mp.roomId }
  );

  if (error) {
    alert(error.message);
    return;
  }

  await mpRefreshRoom();
}

async function mpLoadResults() {
  const { data, error } = await supabaseClient.rpc(
    "get_room_results",
    { p_room_id: mp.roomId }
  );

  if (error) {
    mpMessage("roomStatus", error.message);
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

  mpEl("resultsPanel").hidden = false;
}

mpEl("createRoom").addEventListener("click", mpCreateRoom);
mpEl("joinRoom").addEventListener("click", mpJoinRoom);
mpEl("readyButton").addEventListener("click", mpToggleReady);
mpEl("startButton").addEventListener("click", mpStartRoom);
mpEl("nextQuestion").addEventListener("click", mpNextQuestion);
mpEl("finishButton").addEventListener("click", mpFinishRoom);

mpInit();
                         
