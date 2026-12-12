import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, getDocs, doc, getDoc, addDoc, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = id => document.getElementById(id);
const gamesRef = collection(db, "games");
let currentUser = null;
let allGames = [];

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "index.html"; 
        return;
    }
    currentUser = user;
    $("logoutBtn").classList.remove("hidden");
    $("userEmailDisplay").textContent = user.email;

    const userDoc = await getDoc(doc(db, "users", user.uid));
    const isAdmin = userDoc.exists() && userDoc.data().role === "admin";
    if (!isAdmin) {
        $("accessDenied").classList.remove("hidden");
        return;
    }

    // В GameShelf права управления каталогом есть у любого авторизованного пользователя.
    $("adminContent").classList.remove("hidden");
    loadData().catch((error) => {
        console.error(error);
        alert("Не удалось загрузить игры. Проверьте правила доступа Firestore.");
    });
});

$("logoutBtn").onclick = () => signOut(auth).then(() => window.location.href = "index.html");

async function loadData() {
    const snapshot = await getDocs(gamesRef);
    allGames = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

    let totalRating = 0;
    allGames.forEach(g => totalRating += Number(g.rating) || 0);
    
    $("statTotal").textContent = allGames.length;
    $("statAvg").textContent = allGames.length ? (totalRating / allGames.length).toFixed(1) : "0.0";

    const tbody = $("gamesTable");
    if(allGames.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center;">Игр пока нет</td></tr>`;
        return;
    }

    tbody.innerHTML = allGames.map(g => `
        <tr>
            <td><strong>${escapeHTML(g.title || "Без названия")}</strong></td>
            <td>${escapeHTML(g.genre || "—")}</td>
            <td>⭐ ${Number(g.rating) || 0}</td>
            <td class="admin-actions">
                <button type="button" class="btn btn-ghost" data-action="edit" data-id="${escapeHTML(g.id)}">Изменить</button>
                <button type="button" class="btn danger" data-action="delete" data-id="${escapeHTML(g.id)}">Удалить</button>
            </td>
        </tr>
    `).join("");
}

$("gameForm").onsubmit = async (e) => {
    e.preventDefault();
    const id = $("gameId").value;
    
    // Защита от пустого рейтинга
    let ratingValue = Number($("gameRating").value);
    if (isNaN(ratingValue)) ratingValue = 0;

    // Обработка тегов (разбиваем строку по запятым)
    const tagsString = $("gameTags").value;
    const tagsArray = tagsString.split(",").map(t => t.trim()).filter(Boolean);

    const data = {
        title: $("gameTitle").value.trim(),
        genre: $("gameGenre").value.trim(),
        tags: tagsArray,
        rating: ratingValue,
        coverUrl: $("gameCoverUrl").value.trim(),
        gameUrl: $("gamePlayUrl").value.trim(),
        description: $("gameDesc").value.trim(),
        updatedAt: serverTimestamp()
    };

    try {
        if (id) {
            await updateDoc(doc(db, "games", id), data);
            alert("Игра обновлена!");
        } else {
            data.createdAt = serverTimestamp();
            data.ownerId = currentUser.uid;
            await addDoc(gamesRef, data);
            alert("Игра добавлена!");
        }
        resetForm();
        await loadData();
    } catch (error) {
        console.error(error);
        alert("Не удалось сохранить игру. Проверьте правила Firestore: " + error.message);
    }
};

// Обработчик через делегирование: надёжно работает и для строк,
 // которые создаются заново после загрузки каталога.
$("gamesTable").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "edit") {
        const game = allGames.find(g => g.id === id);
        if (!game) return;
        $("gameId").value = game.id;
        $("gameTitle").value = game.title || "";
        $("gameGenre").value = game.genre || "";
        $("gameTags").value = (game.tags || []).join(", ");
        $("gameRating").value = game.rating ?? 0;
        $("gameCoverUrl").value = game.coverUrl || "";
        $("gamePlayUrl").value = game.gameUrl || "";
        $("gameDesc").value = game.description || "";
        $("formTitle").textContent = "Редактировать игру";
        $("cancelEditBtn").classList.remove("hidden");
        $("gameForm").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
    }
    if (action === "delete" && confirm("Удалить эту игру без возможности восстановления?")) {
        button.disabled = true;
        try {
            await deleteDoc(doc(db, "games", id));
            await loadData();
        } catch (error) {
            console.error(error);
            alert("Не удалось удалить игру. Проверьте правила Firestore: " + error.message);
            button.disabled = false;
        }
    }
});

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
}

$("cancelEditBtn").onclick = resetForm;
function resetForm() {
    $("gameForm").reset();
    $("gameId").value = "";
    $("formTitle").textContent = "➕ Добавить игру";
    $("cancelEditBtn").classList.add("hidden");
}
