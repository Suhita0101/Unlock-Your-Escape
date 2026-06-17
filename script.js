const api = {
  rooms: "/api/rooms",
  reviews: "/api/reviews",
  leaderboard: "/api/leaderboard",
  sessions: "/api/sessions"
};

const state = {
  rooms: []
};

const demoVideos = [
  { id: "ZmAvNC8P0aA", title: "Escape room puzzle walkthrough" },
  { id: "Cbj1-5_AJuY", title: "Virtual team challenge demo" },
  { id: "0PWE4Hw7Twc", title: "Online escape room gameplay" },
  { id: "uO8PKrlWTIM", title: "Puzzle solving preview" },
  { id: "ARVp9SHkihE", title: "Escape room clue demo" },
  { id: "2OXq9G3e98Q", title: "Timed mystery room preview" }
];

document.addEventListener("DOMContentLoaded", async () => {
  setupNavigation();
  setupReviewModal();
  setupForms();
  renderDemoVideos();
  showSection("main-content");

  await loadPageData();
});

function setupNavigation() {
  document.querySelectorAll("nav ul li a").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      showSection(link.getAttribute("data-section"));
    });
  });

  document.querySelectorAll("[data-section-target]").forEach(button => {
    button.addEventListener("click", () => showSection(button.dataset.sectionTarget));
  });

  document.querySelector(".btn-start-now")?.addEventListener("click", event => {
    event.preventDefault();
    showSection("rooms");
  });
}

function showSection(sectionId) {
  document.querySelectorAll(".section").forEach(section => {
    section.classList.remove("active");
    section.classList.add("hidden");
  });

  const section = document.getElementById(sectionId);
  if (section) {
    section.classList.remove("hidden");
    section.classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("nav ul li a").forEach(link => {
    link.classList.toggle("active", link.getAttribute("data-section") === sectionId);
  });
}

function renderDemoVideos() {
  const grid = document.getElementById("video-grid");
  if (!grid) return;

  grid.innerHTML = demoVideos.map((video, index) => {
    const embedUrl = `https://www.youtube-nocookie.com/embed/${video.id}`;
    const watchUrl = `https://www.youtube.com/watch?v=${video.id}`;

    return `
      <article class="video-card">
        <div class="video-container">
          <iframe
            src="${embedUrl}"
            title="${escapeHtml(video.title)}"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen>
          </iframe>
        </div>
        <div class="video-card-footer">
          <span>Demo ${index + 1}</span>
          <a href="${watchUrl}" target="_blank" rel="noopener noreferrer">Open on YouTube</a>
        </div>
      </article>
    `;
  }).join("");
}

async function loadPageData() {
  try {
    const [roomsResponse, reviewsResponse, leaderboardResponse] = await Promise.all([
      fetchJson(api.rooms),
      fetchJson(api.reviews),
      fetchJson(api.leaderboard)
    ]);

    state.rooms = roomsResponse.rooms;
    renderRooms(state.rooms);
    renderRoomOptions(state.rooms);
    renderReviews(reviewsResponse.reviews);
    renderLeaderboard(leaderboardResponse.leaderboard);
  } catch (error) {
    showPopup(error.message, "error");
  }
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "Something went wrong.");
  }

  return payload;
}

function renderRooms(rooms) {
  const roomCards = document.getElementById("room-cards");
  if (!roomCards) return;

  roomCards.innerHTML = rooms.map(room => `
    <div class="room-card">
      <img src="${escapeHtml(room.image)}" alt="${escapeHtml(room.name)}">
      <div class="room-card-content">
        <h4>${escapeHtml(room.name)}</h4>
        <p>${escapeHtml(room.description)}</p>
        <div class="room-meta">
          <span>${room.durationMinutes} mins</span>
          <span>${escapeHtml(room.difficulty)}</span>
          <span>Up to ${room.capacity}</span>
        </div>
        <button type="button" class="plan-room-btn" data-room-id="${escapeHtml(room.id)}">Plan This Room</button>
      </div>
    </div>
  `).join("");

  roomCards.querySelectorAll(".plan-room-btn").forEach(button => {
    button.addEventListener("click", () => {
      document.getElementById("room-type").value = button.dataset.roomId;
      showSection("join");
      document.getElementById("name").focus();
    });
  });
}

function renderRoomOptions(rooms) {
  const selects = [
    document.getElementById("room-type"),
    document.getElementById("escape-room")
  ].filter(Boolean);

  selects.forEach(select => {
    const placeholder = select.querySelector("option[disabled]")?.outerHTML || "";
    select.innerHTML = `${placeholder}${rooms.map(room => `
      <option value="${escapeHtml(room.id)}">${escapeHtml(room.name)}</option>
    `).join("")}`;
  });
}

function renderReviews(reviews) {
  const grid = document.getElementById("reviews-grid");
  if (!grid) return;

  grid.innerHTML = reviews.map(review => `
    <div class="review-card">
      <h4>${escapeHtml(review.name)}</h4>
      <p><strong>${escapeHtml(review.roomName)}:</strong> ${renderStars(review.rating)}</p>
      <p>"${escapeHtml(review.text)}"</p>
    </div>
  `).join("");
}

function renderLeaderboard(leaderboard) {
  const container = document.getElementById("leaderboard-container");
  if (!container) return;

  container.innerHTML = `
    <ul>
      ${leaderboard.map(entry => `
        <li>
          <span>${escapeHtml(entry.teamName)}</span>
          <span>${escapeHtml(entry.roomName)} - ${entry.timeMinutes} mins</span>
        </li>
      `).join("")}
    </ul>
  `;
}

function setupForms() {
  const joinForm = document.getElementById("join-form");
  joinForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
      name: document.getElementById("name").value,
      teamName: document.getElementById("team-name").value,
      email: document.getElementById("email").value,
      age: document.getElementById("age").value,
      playerCount: document.getElementById("player-count").value,
      scheduledAt: document.getElementById("scheduled-at").value,
      roomId: document.getElementById("room-type").value,
      roomCode: document.getElementById("room-id").value
    };

    try {
      const { session } = await fetchJson(api.sessions, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      const room = state.rooms.find(item => item.id === session.roomId);
      const scheduled = session.scheduledAt
        ? ` Scheduled for ${new Date(session.scheduledAt).toLocaleString()}.`
        : "";

      showPopup(
        `You're in, ${payload.name.trim()}! ${session.teamName} is planned for ${session.roomName}. Room code: ${session.code}.${scheduled} Share this code with your team.`,
        "success"
      );

      document.getElementById("player-count").max = room?.capacity || 6;
      joinForm.reset();
    } catch (error) {
      showPopup(error.message, "error");
    }
  });

  const reviewForm = document.getElementById("review-submission-form");
  reviewForm?.addEventListener("submit", async event => {
    event.preventDefault();

    try {
      await fetchJson(api.reviews, {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("user-name").value,
          roomId: document.getElementById("escape-room").value,
          text: document.getElementById("review").value,
          rating: document.getElementById("rating").value
        })
      });

      const reviewsResponse = await fetchJson(api.reviews);
      renderReviews(reviewsResponse.reviews);
      reviewForm.reset();
      openReviewModal();
    } catch (error) {
      showPopup(error.message, "error");
    }
  });

  document.getElementById("room-type")?.addEventListener("change", event => {
    const room = state.rooms.find(item => item.id === event.target.value);
    if (room) {
      document.getElementById("player-count").max = room.capacity;
    }
  });
}

function setupReviewModal() {
  const modal = document.getElementById("review-modal");
  const closeBtn = document.getElementsByClassName("close-btn")[0];

  closeBtn.onclick = () => {
    modal.style.display = "none";
  };

  window.addEventListener("click", event => {
    if (event.target === modal) {
      modal.style.display = "none";
    }
  });
}

function openReviewModal() {
  const modal = document.getElementById("review-modal");
  modal.style.display = "block";

  setTimeout(() => {
    modal.style.display = "none";
  }, 6000);
}

function showPopup(message, type = "success") {
  const popup = document.getElementById("popup");
  const messageElement = document.getElementById("popup-message");
  const loading = document.getElementById("loading-animation");

  popup.classList.remove("hidden", "error", "success");
  popup.classList.add(type);
  loading.style.display = type === "success" ? "block" : "none";
  messageElement.textContent = message;

  setTimeout(() => {
    popup.classList.add("hidden");
  }, type === "error" ? 7000 : 9000);
}

function renderStars(rating) {
  const fullStars = "★".repeat(Number(rating));
  const emptyStars = "☆".repeat(5 - Number(rating));
  return `${fullStars}${emptyStars}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
