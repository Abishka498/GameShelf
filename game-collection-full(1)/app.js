import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, getDocs, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = id => document.getElementById(id);
const gamesRef = collection(db, "games");
let games = [];
let authMode = "login";

// --- КОНТАКТЫ ---
if ($("contactsBtn")) $("contactsBtn").onclick = () => $("contactsDialog").showModal();
if ($("closeContactsDialog")) $("closeContactsDialog").onclick = () => $("contactsDialog").close();
if ($("contactsDialog")) {
    $("contactsDialog").addEventListener("click", (event) => {
        if (event.target === $("contactsDialog")) $("contactsDialog").close();
    });
}

// --- АВТОРИЗАЦИЯ ---
if ($("loginBtn")) $("loginBtn").onclick = () => { setMode("login"); $("authDialog").showModal(); };
if ($("registerBtn")) $("registerBtn").onclick = () => { setMode("register"); $("authDialog").showModal(); };
if ($("switchAuth")) $("switchAuth").onclick = () => setMode(authMode === "login" ? "register" : "login");

function setMode(mode) {
    authMode = mode;
    $("authTitle").textContent = mode === "login" ? "Вход" : "Регистрация";
    $("nameLabel").classList.toggle("hidden", mode === "login");
    $("authError").textContent = "";
}

if ($("authForm")) {
    $("authForm").onsubmit = async (e) => {
        e.preventDefault();
        $("authError").textContent = "";
        const email = $("authEmail").value.trim();
        const password = $("authPassword").value;
        try {
            if (authMode === "register") {
                const name = $("authName").value.trim() || email.split("@")[0];
                const cred = await createUserWithEmailAndPassword(auth, email, password);
                await updateProfile(cred.user, { displayName: name });
                await setDoc(doc(db, "users", cred.user.uid), { displayName: name, email, role: "user", createdAt: serverTimestamp() });
            } else {
                await signInWithEmailAndPassword(auth, email, password);
            }
            $("authDialog").close();
        } catch (error) {
            $("authError").textContent = "Ошибка: " + error.message;
        }
    };
}

if ($("logoutBtn")) $("logoutBtn").onclick = () => signOut(auth);

// --- ОТСЛЕЖИВАНИЕ ВХОДА ---
onAuthStateChanged(auth, async (user) => {
    $("loginBtn").classList.toggle("hidden", !!user);
    $("registerBtn").classList.toggle("hidden", !!user);
    $("logoutBtn").classList.toggle("hidden", !user);
    $("userLabel").textContent = user ? (user.displayName || user.email) : "";

    if (user) {
        $("catalog").classList.remove("hidden");
        // По настройке проекта любой вошедший пользователь может управлять каталогом.
        const userDoc = await getDoc(doc(db, "users", user.uid));
        const isAdmin = userDoc.exists() && userDoc.data().role === "admin";
        $("adminLink").classList.toggle("hidden", !isAdmin);
    } else {
        $("catalog").classList.add("hidden");
        $("adminLink").classList.add("hidden");
    }
    loadGames();
});

// --- ЗАГРУЗКА ИГР ---
async function loadGames() {
    try {
        const snapshot = await getDocs(gamesRef);
        games = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        fillFilters(); // Заполняем выпадающие списки
        renderGames(); // Отрисовываем карточки
    } catch (e) {
        console.error(e);
    }
}

// --- ЗАПОЛНЕНИЕ ФИЛЬТРОВ ---
function fillFilters() {
    const genreFilter = $("genreFilter");
    const tagFilter = $("tagFilter");
    if (!genreFilter || !tagFilter) return;

    // Собираем уникальные жанры и теги из всех игр
    const genres = [...new Set(games.map(g => g.genre).filter(Boolean))].sort();
    const tags = [...new Set(games.flatMap(g => g.tags || []))].sort();

    // Сохраняем текущий выбор, чтобы он не сбрасывался
    const currentGenre = genreFilter.value;
    const currentTag = tagFilter.value;

    // Заполняем жанры
    genreFilter.innerHTML = '<option value="">Все жанры</option>' + 
        genres.map(g => `<option value="${g}">${g}</option>`).join("");
    
    // Заполняем теги
    tagFilter.innerHTML = '<option value="">Все теги</option>' + 
        tags.map(t => `<option value="${t}">${t}</option>`).join("");

    // Возвращаем выбор обратно
    genreFilter.value = currentGenre;
    tagFilter.value = currentTag;
}

// --- ОТРИСОВКА И ФИЛЬТРАЦИЯ ---
function renderGames() {
    const grid = $("gameGrid");
    if (!grid) return;

    const term = $("searchInput")?.value.toLowerCase() || "";
    const genre = $("genreFilter")?.value || "";
    const tag = $("tagFilter")?.value || "";
    const sort = $("sortSelect")?.value || "newest";

    // 1. Фильтрация
    let list = games.filter(g => {
        const titleMatch = String(g.title || "").toLowerCase().includes(term);
        const descMatch = String(g.description || "").toLowerCase().includes(term);
        const genreMatch = !genre || g.genre === genre;
        const tagMatch = !tag || (g.tags || []).includes(tag);
        
        return (titleMatch || descMatch) && genreMatch && tagMatch;
    });

    // 2. Сортировка
    if (sort === "rating-desc") {
        list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    } else {
        // По умолчанию (сначала новые) - сортируем по времени создания (если нет, то просто по ID)
        list.sort((a, b) => {
            const timeA = a.createdAt?.toMillis?.() || 0;
            const timeB = b.createdAt?.toMillis?.() || 0;
            return timeB - timeA;
        });
    }

    // 3. Отрисовка
    if (list.length === 0) {
        grid.innerHTML = `<div class="empty-state">Игр пока нет или ничего не найдено.</div>`;
        return;
    }

    grid.innerHTML = list.map(game => `
        <article class="game-card" tabindex="0" role="button" data-game-id="${escapeHTML(game.id)}" aria-label="Открыть ${escapeHTML(game.title || "игру")}">
            ${game.coverUrl ? `<img class="cover" src="${escapeHTML(game.coverUrl)}" alt="${escapeHTML(game.title || "Обложка игры")}" loading="lazy">` : `<div class="cover-placeholder">Игра</div>`}
            <div class="game-info">
                <div class="game-meta">
                    <span>${game.genre || "Без жанра"}</span>
                    <span>⭐ ${game.rating || 0}</span>
                </div>
                <h3>${game.title}</h3>
                <p>${game.description || "Описание отсутствует."}</p>
                <div class="tags">
                    ${(game.tags || []).map(t => `<span class="tag">${escapeHTML(t)}</span>`).join("")}
                </div>
                ${safeGameUrl(game.gameUrl) ? `<a class="btn btn-primary btn-wide" href="${escapeHTML(safeGameUrl(game.gameUrl))}" target="_blank" rel="noopener noreferrer" data-play-link>Играть в браузере ↗</a>` : `<span class="muted">Браузерная ссылка не добавлена</span>`}
            </div>
        </article>
    `).join("");
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
}

function openGameDetails(game) {
    if (!game || !$("gameDialog")) return;
    $("detailTitle").textContent = game.title || "Без названия";
    $("detailGenre").textContent = game.genre || "Без жанра";
    $("detailRating").textContent = `Рейтинг: ${Number(game.rating) || 0} / 10`;
    $("detailDescription").textContent = game.description || "Описание отсутствует.";
    $("detailTags").innerHTML = (game.tags || []).map(tag => `<span class="tag">${escapeHTML(tag)}</span>`).join("");
    const cover = $("detailCover");
    if (game.coverUrl) {
        cover.src = game.coverUrl;
        cover.alt = game.title || "Обложка игры";
        cover.classList.remove("hidden");
        cover.onerror = () => cover.classList.add("hidden");
    } else {
        cover.removeAttribute("src");
        cover.classList.add("hidden");
    }
    const playLink = $("detailPlayLink");
    const playUrl = safeGameUrl(game.gameUrl);
    playLink.classList.toggle("hidden", !playUrl);
    $("detailNoPlayLink").classList.toggle("hidden", !!playUrl);
    if (playUrl) playLink.href = playUrl;
    else playLink.removeAttribute("href");
    $("gameDialog").showModal();
}

function safeGameUrl(value) {
    try {
        const url = new URL(String(value || ""));
        return url.protocol === "https:" ? url.href : "";
    } catch {
        return "";
    }
}

if ($("gameGrid")) {
    $("gameGrid").addEventListener("click", event => {
        if (event.target.closest("[data-play-link]")) return;
        const card = event.target.closest("[data-game-id]");
        if (card) openGameDetails(games.find(game => game.id === card.dataset.gameId));
    });
    $("gameGrid").addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const card = event.target.closest("[data-game-id]");
        if (card) {
            event.preventDefault();
            openGameDetails(games.find(game => game.id === card.dataset.gameId));
        }
    });
}
if ($("closeGameDialog")) $("closeGameDialog").onclick = () => $("gameDialog").close();
if ($("gameGrid")) {
    $("gameGrid").addEventListener("error", event => {
        if (event.target.matches("img.cover")) {
            const fallback = document.createElement("div");
            fallback.className = "cover-placeholder";
            fallback.textContent = "Обложка недоступна";
            event.target.replaceWith(fallback);
        }
    }, true);
}

// Слушатели для поиска и фильтров (срабатывают при вводе или изменении)
if ($("searchInput")) $("searchInput").addEventListener("input", renderGames);
if ($("genreFilter")) $("genreFilter").addEventListener("change", renderGames);
if ($("tagFilter")) $("tagFilter").addEventListener("change", renderGames);
if ($("sortSelect")) $("sortSelect").addEventListener("change", renderGames);
