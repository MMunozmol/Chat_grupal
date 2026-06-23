const socket = io();

let username = "";
let age = "";
let room = "";
let userBio = "";
let activeAvatar = localStorage.getItem('chatActiveAvatar') || 'https://api.dicebear.com/7.x/bottts/svg?seed=Default';
let userAvatar = activeAvatar;
let userGenero = "";
let userNacionalidad = "";

let userLevel = parseInt(localStorage.getItem('chatUserLevel')) || 1;
let userXP = parseInt(localStorage.getItem('chatUserXP')) || 0;
let userTokens = parseInt(localStorage.getItem('chatUserTokens')) || 0;
let unlockedItems = JSON.parse(localStorage.getItem('chatUnlockedItems')) || [];
let activeBg = localStorage.getItem('chatActiveBg') || 'none';
let msgCounter = 0;
const xpPerLevel = 100;

let showFloatingReactions = localStorage.getItem('showFloatingReactions') !== 'false';
let usuariosEnSala = [];
let misAmigos = JSON.parse(localStorage.getItem('chatAmigos')) || [];

// Historial privado local a la sesión
let privateHistories = {};
let currentPrivateChatTarget = null;

function guardarDatos() {
    localStorage.setItem('chatUserLevel', userLevel);
    localStorage.setItem('chatUserXP', userXP);
    localStorage.setItem('chatUserTokens', userTokens);
    localStorage.setItem('chatUnlockedItems', JSON.stringify(unlockedItems));
    localStorage.setItem('chatActiveBg', activeBg);
    localStorage.setItem('chatActiveAvatar', activeAvatar);
    localStorage.setItem('showFloatingReactions', showFloatingReactions);
    actualizarUIExperiencia();
    actualizarFondosLobby();
}

function ganarXP(cantidad) {
    userXP += cantidad;
    if (userXP >= xpPerLevel) {
        userXP -= xpPerLevel;
        userLevel++;
        ganarTokens(50);
        alert(`¡Felicidades ${username}! Eres Nivel ${userLevel}. ¡Ganaste 50 Tokens! 🎉`);
    }
    guardarDatos();
}

function ganarTokens(cantidad) {
    userTokens += cantidad;
    guardarDatos();
    const notif = document.createElement("div");
    notif.className = "token-notification";
    notif.innerText = `+${cantidad} 🪙`;
    notif.style.position = "fixed";
    notif.style.bottom = "20px";
    notif.style.right = "20px";
    notif.style.background = "rgba(245, 158, 11, 0.9)";
    notif.style.color = "#000";
    notif.style.padding = "12px 24px";
    notif.style.borderRadius = "12px";
    notif.style.fontWeight = "bold";
    notif.style.boxShadow = "0 4px 12px rgba(0,0,0,0.3)";
    notif.style.zIndex = "99999";
    notif.style.transition = "transform 0.3s ease";
    document.body.appendChild(notif);
    setTimeout(() => {
        notif.style.transform = "translateY(-20px)";
        notif.style.opacity = "0";
        setTimeout(() => notif.remove(), 500);
    }, 1500);
}

function actualizarUIExperiencia() {
    const xpText = document.getElementById("xpTextDisplay");
    const xpBar = document.getElementById("xpBarFill");
    const lvlBadge = document.getElementById("levelBadgeDisplay");
    const tokensLobby = document.getElementById("lobbyTokenDisplay");
    const tokensSidebar = document.getElementById("sidebarTokenDisplay");
    const tokensShop = document.getElementById("shopTokenDisplay");
    const tokensSettings = document.getElementById("settingsTokenDisplay");

    if (xpText) xpText.innerText = `${userXP} / ${xpPerLevel} XP`;
    if (xpBar) xpBar.style.width = `${(userXP / xpPerLevel) * 100}%`;
    if (lvlBadge) lvlBadge.innerText = `Nv. ${userLevel}`;
    if (tokensLobby) tokensLobby.innerText = userTokens;
    if (tokensSidebar) tokensSidebar.innerText = userTokens;
    if (tokensShop) tokensShop.innerText = userTokens;
    if (tokensSettings) tokensSettings.innerText = userTokens;
}

// ========== NOTIFICACIONES (TOASTS) ==========
function mostrarToastInteractivo(titulo, mensaje, onAccept, onReject) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'glass-panel p-3 mb-2 shadow-lg';
    toast.style.width = '300px';
    toast.style.borderLeft = '4px solid var(--accent-color)';
    toast.innerHTML = `
        <h6 class="theme-text fw-bold mb-1">${titulo}</h6>
        <p class="text-secondary small mb-2">${mensaje}</p>
        <div class="d-flex gap-2 justify-content-end">
            <button class="btn btn-sm btn-danger fw-bold btn-reject">Rechazar</button>
            <button class="btn btn-sm btn-success fw-bold btn-accept">Aceptar</button>
        </div>
    `;
    container.appendChild(toast);
    toast.querySelector('.btn-accept').onclick = () => { onAccept(); toast.remove(); };
    toast.querySelector('.btn-reject').onclick = () => { onReject(); toast.remove(); };
    setTimeout(() => { if(document.body.contains(toast)) toast.remove(); }, 30000);
}

function mostrarToastSimple(titulo, mensaje) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'glass-panel p-3 mb-2 shadow-lg';
    toast.style.width = '300px';
    toast.style.borderLeft = '4px solid #f59e0b';
    toast.innerHTML = `
        <h6 class="theme-text fw-bold mb-1">${titulo}</h6>
        <p class="text-secondary small mb-0">${mensaje}</p>
    `;
    container.appendChild(toast);
    setTimeout(() => { if(document.body.contains(toast)) toast.remove(); }, 5000);
}

// ========== SISTEMA DE CHAT PRIVADO EN VENTANA CON TOOLBAR ==========
window.abrirChatPrivado = function(target) {
    currentPrivateChatTarget = target;
    document.getElementById('privateChatTitle').innerText = target;
    document.getElementById('privateChatWindow').classList.remove('d-none');
    const m = bootstrap.Modal.getInstance(document.getElementById('perfilModal'));
    if(m) m.hide();
    renderPrivateChat();
};

window.cerrarChatPrivado = function() {
    document.getElementById('privateChatWindow').classList.add('d-none');
    currentPrivateChatTarget = null;
};

window.enviarMensajePrivadoPayload = function(payload) {
    if (!currentPrivateChatTarget) return;
    const msgObj = {
        from: username,
        time: new Date().toLocaleTimeString(),
        ...payload
    };
    if (!privateHistories[currentPrivateChatTarget]) privateHistories[currentPrivateChatTarget] = [];
    privateHistories[currentPrivateChatTarget].push(msgObj);
    socket.emit("mensajePrivado", { target: currentPrivateChatTarget, msg: msgObj });
    renderPrivateChat();
};

window.enviarMensajePrivadoUI = function() {
    const input = document.getElementById('privateChatInput');
    const text = input.value.trim();
    if (!text) return;
    enviarMensajePrivadoPayload({ type: 'text', text: text });
    input.value = '';
};

document.getElementById('privateChatInput').addEventListener("keypress", e => {
    if (e.key === "Enter") enviarMensajePrivadoUI();
});

function renderPrivateChat() {
    const container = document.getElementById('privateChatMessages');
    container.innerHTML = '';
    if (privateHistories[currentPrivateChatTarget]) {
        privateHistories[currentPrivateChatTarget].forEach(msg => {
            const div = document.createElement('div');
            div.className = `priv-msg ${msg.from === username ? 'sent' : 'received'}`;

            let content = `<div class="fw-bold" style="font-size:0.7rem; margin-bottom:2px; color:rgba(255,255,255,0.7);">${msg.from} <span class="ms-1">${msg.time||''}</span></div>`;

            if (msg.type === "audio") content += `<audio controls src="${msg.data}" style="height:35px; width:100%; min-width: 150px;"></audio>`;
            else if (msg.type === "file") content += `📎 <a download="${msg.fileName}" href="${msg.data}" class="text-white text-decoration-underline" style="word-break: break-all;">${msg.fileName}</a>`;
            else if (msg.type === "image") content += `<img src="${msg.data}" class="rounded shadow-sm" style="max-width:100%; cursor:pointer;" onclick="window.open(this.src)">`;
            else if (msg.type === "location") content += `📍 <a href="https://www.google.com/maps?q=${msg.lat},${msg.lng}" target="_blank" class="text-white text-decoration-underline fw-bold">Ubicación</a>`;
            else content += `<span style="word-break: break-word;">${msg.text}</span>`;

            div.innerHTML = content;
            container.appendChild(div);
        });
    }
    container.scrollTop = container.scrollHeight;
}

// Eventos Toolbar Privada
const privEmojiBtn = document.getElementById("privEmojiBtn");
const privEmojiContainer = document.getElementById("privEmojiContainer");
privEmojiBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    privEmojiContainer.classList.toggle("d-none");
});
privEmojiContainer.querySelector("emoji-picker").addEventListener("emoji-click", (e) => {
    document.getElementById("privateChatInput").value += e.detail.unicode;
});

document.getElementById("privLocBtn").addEventListener("click", () => {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((pos) => {
            enviarMensajePrivadoPayload({ type: "location", lat: pos.coords.latitude, lng: pos.coords.longitude });
        });
    }
});

const privFileInput = document.getElementById("privFileInput");
document.getElementById("privFileBtn").addEventListener("click", () => privFileInput.click());
privFileInput.addEventListener("change", () => {
    const file = privFileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
        const isImage = file.type.startsWith('image/');
        enviarMensajePrivadoPayload({ type: isImage ? "image" : "file", data: reader.result, fileName: file.name });
    };
    reader.readAsDataURL(file);
    privFileInput.value = "";
});

let privMediaRecorder, privChunks = [], privRecording = false, privStream;
const privAudioBtn = document.getElementById("privAudioBtn");
privAudioBtn.addEventListener("click", async () => {
    if (!privRecording) {
        privStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        privMediaRecorder = new MediaRecorder(privStream);
        privChunks = [];
        privMediaRecorder.ondataavailable = e => privChunks.push(e.data);
        privMediaRecorder.onstop = () => {
            const reader = new FileReader();
            reader.onloadend = () => {
                enviarMensajePrivadoPayload({ type: "audio", data: reader.result });
            };
            reader.readAsDataURL(new Blob(privChunks, { type: "audio/webm" }));
            privStream.getTracks().forEach(t => t.stop());
        };
        privMediaRecorder.start();
        privRecording = true;
        privAudioBtn.innerText = "⏹️";
        privAudioBtn.classList.replace("btn-outline-danger", "btn-danger");
    } else {
        privMediaRecorder.stop();
        privRecording = false;
        privAudioBtn.innerText = "🎤";
        privAudioBtn.classList.replace("btn-danger", "btn-outline-danger");
    }
});

// ========== TIENDA ==========
const shopItems = [
    { id: 'av_default', type: 'avatar', name: 'Avatar Default', desc: 'Por defecto', price: 0, value: 'https://api.dicebear.com/7.x/bottts/svg?seed=Default', bg: '#1e293b' },
    { id: 'av_mecha', type: 'avatar', name: 'Avatar Mecha', desc: 'Robot Anime', price: 60, value: 'https://api.dicebear.com/7.x/bottts/svg?seed=Mecha', bg: '#1e293b' },
    { id: 'av_astro', type: 'avatar', name: 'Avatar Astro', desc: 'Explorador', price: 100, value: 'https://api.dicebear.com/7.x/bottts/svg?seed=Astro', bg: '#1e1b4b' },
    { id: 'av_aesthetic', type: 'avatar', name: 'Perfil Aesthetic', desc: 'Minimalista y limpio', price: 70, value: 'https://api.dicebear.com/7.x/shapes/svg?seed=Aesthetic', bg: '#f8fafc' },
    { id: 'av_cyber', type: 'avatar', name: 'Cyber Punk', desc: 'Estilo futurista', price: 120, value: 'https://api.dicebear.com/7.x/bottts/svg?seed=CyberPunk', bg: '#000' },
    { id: 'av_robot', type: 'avatar', name: 'Robot Clásico', desc: 'Retro', price: 150, value: 'https://api.dicebear.com/7.x/bottts/svg?seed=RetroBot', bg: '#000' },
    { id: 'bg_aesthetic', type: 'bg', name: 'Aesthetic', desc: 'Papel Roto', price: 150, value: 'url("https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop")', bg: '#334155' },
    { id: 'bg_synth', type: 'bg', name: 'Synthwave', desc: 'Retrofuturismo', price: 200, value: 'url("https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=2564&auto=format&fit=crop")', bg: '#701a75' },
    { id: 'bg_space', type: 'bg', name: 'Galaxia', desc: 'Espacio Profundo', price: 250, value: 'url("https://images.unsplash.com/photo-1541701494587-cb58502866ab?q=80&w=2564&auto=format&fit=crop")', bg: '#020617' },
    { id: 'bg_forest', type: 'bg', name: 'Bosque Encantado', desc: 'Naturaleza mágica', price: 180, value: 'url("https://images.unsplash.com/photo-1448375240586-882707db888b?q=80&w=2564&auto=format&fit=crop")', bg: '#064e3b' },
    { id: 'bg_city', type: 'bg', name: 'Ciudad Nocturna', desc: 'Luces urbanas', price: 220, value: 'url("https://images.unsplash.com/photo-1519501025264-65ba15a82390?q=80&w=2564&auto=format&fit=crop")', bg: '#0f172a' },
    { id: 'bg_pink', type: 'bg', name: 'Atardecer Rosa', desc: 'Cielo romántico', price: 160, value: 'url("https://images.unsplash.com/photo-1503803548695-c2a7b4a5b875?q=80&w=2564&auto=format&fit=crop")', bg: '#831843' },
    { id: 'st_dunk', type: 'sticker', name: 'Dunk', desc: 'Baloncesto', price: 40, value: 'https://media.giphy.com/media/3o7aTnTBlMbHjMl0Eo/giphy.gif', bg: '#000' },
    { id: 'st_hi', type: 'sticker', name: 'Hola Oso', desc: 'Oso Saludando', price: 30, value: 'https://media.giphy.com/media/dzaUX7CAG0Ihi/giphy.gif', bg: '#000' },
    { id: 'st_cry', type: 'sticker', name: 'Gato Triste', desc: 'Llorando', price: 50, value: 'https://media.giphy.com/media/L95W4wv8nnb9K/giphy.gif', bg: '#000' },
    { id: 'st_fire', type: 'sticker', name: 'Fuego', desc: 'Todo arde', price: 60, value: 'https://media.giphy.com/media/Lopx9eUi34rbq/giphy.gif', bg: '#000' },
    { id: 'st_dance', type: 'sticker', name: 'Bailando', desc: 'Ritmo', price: 45, value: 'https://media.giphy.com/media/3o6Zt6ML6BklcajjsA/giphy.gif', bg: '#000' },
];

const datalist = document.createElement('datalist');
datalist.id = 'iaCommands';
const opciones = ['ayuda', 'chiste', 'creador', 'proyecto', 'dado', 'moneda', 'blackjack', 'pedir', 'plantarse', 'par', 'impar', 'cara', 'cruz'];
opciones.forEach(op => { const opt = document.createElement('option'); opt.value = `@ia ${op}`; datalist.appendChild(opt); });
document.body.appendChild(datalist);
document.addEventListener('DOMContentLoaded', () => { const input = document.getElementById('messageInput'); if (input) input.setAttribute('list', 'iaCommands'); });

window.cambiarAvatar = function(url) {
    activeAvatar = url;
    userAvatar = url;
    guardarDatos();
    document.querySelectorAll('.user-avatar-img').forEach(img => img.src = url);
    const items = document.querySelectorAll('.avatar-selector-item');
    items.forEach(el => el.classList.toggle('active', el.dataset.url === url));
    document.getElementById("avatarOverlay").classList.add("d-none");
};

window.cambiarFondo = function(bgValue) {
    activeBg = bgValue;
    document.documentElement.style.setProperty('--bg-image', activeBg);
    guardarDatos();
    document.querySelectorAll('.bg-btn').forEach(btn => btn.classList.toggle('active-bg', btn.dataset.bg === bgValue));
};

function abrirSelectorAvatar() {
    document.getElementById("settingsOverlay").classList.add("d-none");
    const overlay = document.getElementById("avatarOverlay");
    overlay.classList.remove("d-none");
    const container = document.getElementById("avatarSelectorContainer");
    container.innerHTML = "";

    const defaultAvatar = 'https://api.dicebear.com/7.x/bottts/svg?seed=Default';
    const defItem = document.createElement("div");
    defItem.className = "avatar-selector-item";
    if (activeAvatar === defaultAvatar) defItem.classList.add("active");
    defItem.dataset.url = defaultAvatar;
    defItem.innerHTML = `<img src="${defaultAvatar}" style="width:80px;height:80px;border-radius:50%;object-fit:cover;border:2px solid #3b82f6;">`;
    defItem.onclick = () => window.cambiarAvatar(defaultAvatar);
    container.appendChild(defItem);

    const unlockedAvatars = shopItems.filter(item => item.type === 'avatar' && unlockedItems.includes(item.id));
    unlockedAvatars.forEach(item => {
        const div = document.createElement("div");
        div.className = "avatar-selector-item";
        if (activeAvatar === item.value) div.classList.add("active");
        div.dataset.url = item.value;
        div.innerHTML = `<img src="${item.value}" style="width:80px;height:80px;border-radius:50%;object-fit:cover;border:2px solid #334155;">`;
        div.onclick = () => window.cambiarAvatar(item.value);
        container.appendChild(div);
    });
    if (unlockedAvatars.length === 0) container.innerHTML += `<div class="text-secondary col-12 text-center">No tienes avatares comprados. Ve a la tienda 🛒</div>`;
}

function actualizarFondosLobby() {
    const container = document.getElementById("lobbyFondosContainer");
    if (!container) return;
    container.innerHTML = "";
    const btnNone = document.createElement("button");
    btnNone.className = "bg-btn bg-btn-none";
    btnNone.dataset.bg = "none";
    btnNone.innerText = "X";
    btnNone.onclick = () => window.cambiarFondo("none");
    if (activeBg === "none") btnNone.classList.add("active-bg");
    container.appendChild(btnNone);

    const unlockedBgs = shopItems.filter(item => item.type === 'bg' && unlockedItems.includes(item.id));
    unlockedBgs.forEach(item => {
        const btn = document.createElement("button");
        btn.className = "bg-btn";
        btn.dataset.bg = item.value;
        btn.style.backgroundImage = item.value;
        btn.title = item.name;
        if (activeBg === item.value) btn.classList.add("active-bg");
        btn.onclick = () => window.cambiarFondo(item.value);
        container.appendChild(btn);
    });
}

// ========== SECCIÓN MIS AMIGOS ==========
window.eliminarAmigo = function(amigo) {
    if(confirm(`¿Seguro que quieres eliminar a ${amigo} de tus amigos?`)) {
        misAmigos = misAmigos.filter(a => a !== amigo);
        localStorage.setItem('chatAmigos', JSON.stringify(misAmigos));
        renderAmigosOverlay();
        
        const m = bootstrap.Modal.getInstance(document.getElementById('perfilModal'));
        if(m) m.hide();

        mostrarToastSimple("🗑️ Amigo Eliminado", `Has eliminado a ${amigo}.`);
    }
};

function renderAmigosOverlay() {
    const container = document.getElementById("amigosListContainer");
    if (!container) return;
    container.innerHTML = "";
    
    if (misAmigos.length === 0) {
        container.innerHTML = '<div class="text-center text-secondary mt-4">Aún no tienes amigos agregados.</div>';
        return;
    }
    
    misAmigos.forEach(amigo => {
        const isOnline = usuariosEnSala.some(u => u.username === amigo);
        const statusIcon = isOnline ? '🟢' : '⚪';
        const div = document.createElement("div");
        div.className = "d-flex justify-content-between align-items-center p-3 mb-2 bg-dark rounded border border-secondary theme-text";
        div.innerHTML = `
            <div class="d-flex align-items-center gap-3">
                <div class="fs-2">👤</div>
                <div>
                    <div class="fw-bold">${amigo}</div>
                    <small class="text-secondary">${statusIcon} ${isOnline ? 'En tu sala' : 'Desconectado / Otra sala'}</small>
                </div>
            </div>
            <div class="d-flex gap-2">
                <button class="btn btn-sm btn-primary fw-bold" onclick="abrirChatPrivado('${amigo}')">💬 Chat</button>
                <button class="btn btn-sm btn-outline-primary fw-bold" onclick="verPerfil('${amigo}')">Perfil</button>
            </div>
        `;
        container.appendChild(div);
    });
}

function abrirAjustes() {
    document.getElementById("settingsOverlay").classList.remove("d-none");
    document.getElementById("settingsUsername").value = username;
    document.getElementById("settingsBio").value = document.getElementById("bioInput").value;
    document.getElementById("settingsLevel").innerText = userLevel;
    document.getElementById("settingsXP").innerText = `${userXP} / ${xpPerLevel} XP`;
    document.getElementById("settingsTokens").innerText = userTokens;
    
    document.querySelectorAll('.settings-theme-btn').forEach(btn => {
        btn.classList.remove('locked-theme');
        btn.style.pointerEvents = 'auto';
        btn.title = '';
        btn.classList.toggle('active-theme', document.body.className === btn.dataset.theme);
    });
    
    actualizarFondosSettings();
    document.getElementById("toggleFloatingReactions").checked = showFloatingReactions;
}

function cerrarAjustes() {
    document.getElementById("settingsOverlay").classList.add("d-none");
}

function actualizarFondosSettings() {
    const container = document.getElementById("settingsFondosContainer");
    if (!container) return;
    container.innerHTML = "";
    const btnNone = document.createElement("button");
    btnNone.className = "bg-btn bg-btn-none";
    btnNone.dataset.bg = "none";
    btnNone.innerText = "X";
    btnNone.onclick = () => window.cambiarFondo("none");
    if (activeBg === "none") btnNone.classList.add("active-bg");
    container.appendChild(btnNone);

    const unlockedBgs = shopItems.filter(item => item.type === 'bg' && unlockedItems.includes(item.id));
    unlockedBgs.forEach(item => {
        const btn = document.createElement("button");
        btn.className = "bg-btn";
        btn.dataset.bg = item.value;
        btn.style.backgroundImage = item.value;
        btn.title = item.name;
        if (activeBg === item.value) btn.classList.add("active-bg");
        btn.onclick = () => window.cambiarFondo(item.value);
        container.appendChild(btn);
    });
}

function abrirTienda() {
    document.getElementById("shopOverlay").classList.remove("d-none");
    const container = document.getElementById("shopItemsContainer");
    container.innerHTML = "";

    const tipos = [{ key: 'avatar', label: '👤 Avatares' }, { key: 'bg', label: '🖼️ Fondos' }, { key: 'sticker', label: '🎨 Stickers' }];
    tipos.forEach(tipo => {
        const seccion = document.createElement("div");
        seccion.className = "col-12";
        seccion.innerHTML = `<h5 class="theme-text fw-bold mt-3 mb-2 border-bottom border-secondary pb-2">${tipo.label}</h5>`;
        container.appendChild(seccion);

        const itemsFiltrados = shopItems.filter(item => item.type === tipo.key);
        const row = document.createElement("div");
        row.className = "row g-3";

        itemsFiltrados.forEach(item => {
            const isUnlocked = unlockedItems.includes(item.id);
            const btnClass = isUnlocked ? "btn-success disabled" : "btn-warning";
            const btnText = isUnlocked ? "Obtenido ✔" : `Comprar (${item.price} 🪙)`;
            let previewHTML = (item.type === 'bg') ? `<div class="shop-item-preview" style="background-image:${item.value}; background-size:cover; background-position:center; height:80px; border-radius:12px;"></div>` : `<img src="${item.value}" class="shop-item-preview" style="background: ${item.bg};">`;

            const card = document.createElement("div");
            card.className = "col-6 col-md-4 col-lg-3";
            card.innerHTML = `<div class="shop-item-card h-100 d-flex flex-column">${previewHTML}<h6 class="theme-text fw-bold mb-1">${item.name}</h6><small class="text-secondary mb-3 d-block" style="font-size:0.75rem;">${item.desc}</small><button class="btn btn-sm ${btnClass} w-100 mt-auto fw-bold" onclick="comprarItem('${item.id}')">${btnText}</button></div>`;
            row.appendChild(card);
        });
        container.appendChild(row);
    });
}

window.comprarItem = function(id) {
    if (unlockedItems.includes(id)) return;
    const item = shopItems.find(i => i.id === id);
    if (userTokens >= item.price) {
        userTokens -= item.price; unlockedItems.push(id); guardarDatos(); aplicarInventario(); abrirTienda();
        mostrarToastSimple("🛒 Compra Exitosa", `Compraste ${item.name}`);
    } else mostrarToastSimple("⚠️ Fondos insuficientes", "No tienes suficientes Tokens 🪙.");
};

function aplicarInventario() {
    const bgContainer = document.getElementById("backgroundButtons");
    bgContainer.innerHTML = `<button class="bg-btn bg-btn-none" onclick="cambiarFondo('none')" title="Sin Fondo">X</button>`;
    const stickerGrid = document.getElementById("stickerGridContainer");
    stickerGrid.innerHTML = "";

    let hasBg = false, hasStickers = false;

    shopItems.forEach(item => {
        if (unlockedItems.includes(item.id)) {
            if (item.type === 'bg') {
                hasBg = true;
                const btn = document.createElement("button"); btn.className = "bg-btn"; btn.style.backgroundImage = item.value;
                btn.onclick = () => cambiarFondo(item.value); btn.title = item.name; bgContainer.appendChild(btn);
            } else if (item.type === 'sticker') {
                hasStickers = true;
                const img = document.createElement("img"); img.src = item.value; img.className = "sticker-item";
                img.onclick = () => {
                    socket.emit("chatMessage", { id: generateId(), user: username, avatar: userAvatar, room, type: "image", data: item.value, time: new Date().toLocaleTimeString(), level: userLevel });
                    document.getElementById("stickerContainer").style.display = "none"; ganarXP(5);
                };
                stickerGrid.appendChild(img);
            }
        }
    });

    if (hasBg) document.getElementById("fondosSection").classList.remove("d-none");
    if (hasStickers) document.getElementById("openStickersBtn").classList.remove("d-none");
    cambiarFondo(activeBg); actualizarFondosLobby();
}

// ========== VISTA DE PERFIL INTERACTIVA CON SISTEMA SOCIAL ==========
window.verPerfil = function(targetUsername) {
    if (targetUsername === "Sistema" || targetUsername === "IA Asistente 🤖") return;

    let u = usuariosEnSala.find(user => user.username === targetUsername);
    
    const modalAvatar = document.getElementById('perfilModalAvatar');
    const modalNombre = document.getElementById('perfilModalNombre');
    const modalGenero = document.getElementById('perfilModalGenero');
    const modalNac = document.getElementById('perfilModalNacionalidad');
    const modalBio = document.getElementById('perfilModalBio');
    const btnInvitar = document.getElementById('btnInvitarPerfil');
    const btnAmigo = document.getElementById('btnAmigoPerfil');
    const btnPrivado = document.getElementById('btnPrivadoPerfil');

    if (targetUsername === username) {
        modalAvatar.src = activeAvatar; 
        modalNombre.innerText = username;
        modalGenero.innerText = userGenero || 'No especificado'; 
        modalNac.innerText = userNacionalidad || 'No especificada';
        modalBio.innerText = userBio || 'Sin biografía';
        btnInvitar.style.display = "none"; 
        btnAmigo.style.display = "none";
        btnPrivado.style.display = "none";
        new bootstrap.Modal(document.getElementById('perfilModal')).show();
        return;
    }
    
    if (!u && misAmigos.includes(targetUsername)) {
        modalAvatar.src = 'https://api.dicebear.com/7.x/bottts/svg?seed=Default';
        modalNombre.innerText = targetUsername;
        modalGenero.innerText = 'Desconocido';
        modalNac.innerText = 'Desconocida';
        modalBio.innerText = 'Usuario fuera de tu sala actual.';
        
        btnInvitar.style.display = "inline-block"; 
        btnPrivado.style.display = "inline-block";
        
        btnAmigo.style.display = "inline-block";
        btnAmigo.innerText = "❌ Eliminar Amigo";
        btnAmigo.className = "btn btn-sm btn-danger fw-bold text-white";
        btnAmigo.onclick = () => window.eliminarAmigo(targetUsername);
        
        btnInvitar.onclick = () => {
            socket.emit("invitarUsuario", { target: targetUsername, room });
            mostrarToastSimple("📩 Invitación", `Has enviado una invitación a ${targetUsername}`);
        };
        btnPrivado.onclick = () => window.abrirChatPrivado(targetUsername);

        new bootstrap.Modal(document.getElementById('perfilModal')).show();
        return; 
    }

    if (!u) {
        mostrarToastSimple("⚠️ Error", "Usuario no encontrado o desconectado."); 
        return; 
    }

    modalAvatar.src = u.avatar || 'https://via.placeholder.com/40';
    modalNombre.innerText = u.username;
    modalGenero.innerText = u.genero || 'No especificado';
    modalNac.innerText = u.nacionalidad || 'No especificada';
    modalBio.innerText = u.bio || 'Sin biografía';

    btnInvitar.style.display = "inline-block"; 
    btnPrivado.style.display = "inline-block";
    btnAmigo.style.display = "inline-block";
    
    btnInvitar.onclick = () => {
        socket.emit("invitarUsuario", { target: u.username, room });
        mostrarToastSimple("📩 Invitación", `Has enviado una invitación a ${u.username}`);
    };
    btnPrivado.onclick = () => window.abrirChatPrivado(u.username);
    
    if (misAmigos.includes(u.username)) {
        btnAmigo.innerText = "❌ Eliminar Amigo";
        btnAmigo.className = "btn btn-sm btn-danger fw-bold text-white";
        btnAmigo.onclick = () => window.eliminarAmigo(u.username);
    } else {
        btnAmigo.innerText = "➕ Enviar Amistad";
        btnAmigo.className = "btn btn-sm btn-warning fw-bold text-dark";
        btnAmigo.onclick = () => {
            socket.emit("enviarSolicitudAmistad", { target: u.username });
            mostrarToastSimple("➕ Solicitud", `Solicitud de amistad enviada a ${u.username}`);
            const m = bootstrap.Modal.getInstance(document.getElementById('perfilModal'));
            if(m) m.hide();
        };
    }

    new bootstrap.Modal(document.getElementById('perfilModal')).show();
};

document.getElementById("btnOpenAmigosLobby").addEventListener("click", () => { document.getElementById("amigosOverlay").classList.remove("d-none"); renderAmigosOverlay(); });
document.getElementById("btnOpenAmigosSidebar").addEventListener("click", () => { document.getElementById("amigosOverlay").classList.remove("d-none"); renderAmigosOverlay(); });
document.getElementById("btnCloseAmigos").addEventListener("click", () => document.getElementById("amigosOverlay").classList.add("d-none"));
document.getElementById("btnOpenShopLobby").addEventListener("click", abrirTienda);
document.getElementById("btnCloseShop").addEventListener("click", () => document.getElementById("shopOverlay").classList.add("d-none"));
document.getElementById("btnOpenSettingsLobby").addEventListener("click", abrirAjustes);
document.getElementById("btnOpenSettingsSidebar").addEventListener("click", abrirAjustes);
document.getElementById("btnCloseSettings").addEventListener("click", cerrarAjustes);
document.getElementById("avatarContainer").addEventListener("click", abrirSelectorAvatar);
document.getElementById("btnCloseAvatarSelector").addEventListener("click", () => document.getElementById("avatarOverlay").classList.add("d-none"));

document.getElementById("btnSaveSettings").addEventListener("click", () => {
    const newName = document.getElementById("settingsUsername").value.trim();
    if (newName) {
        username = newName;
        document.getElementById("lobbyNameDisplay").innerText = username;
        document.getElementById("perfilNombre").innerText = username;
    }
    const newBio = document.getElementById("settingsBio").value.trim();
    document.getElementById("bioInput").value = newBio;
    document.getElementById("perfilBio").innerText = newBio;
    userBio = newBio;
    showFloatingReactions = document.getElementById("toggleFloatingReactions").checked;
    localStorage.setItem('showFloatingReactions', showFloatingReactions);
    cerrarAjustes();
});

document.querySelectorAll('.settings-theme-btn').forEach(btn => {
    btn.addEventListener('click', function() {
        setTheme(this.dataset.theme);
        document.querySelectorAll('.settings-theme-btn').forEach(b => b.classList.remove('active-theme'));
        this.classList.add('active-theme');
    });
});

socket.on("ganarTokens", (cantidad) => ganarTokens(cantidad));

// --- NOTIFICACIONES ENTRANTES DE SISTEMA SOCIAL ---
socket.on("mensajeInvitacion", (data) => {
    mostrarToastInteractivo("📩 Nueva Invitación", `<b>${data.from}</b> te invita a la sala <b>#${data.room}</b>.`,
        () => {
            socket.emit("respuestaInvitacion", { target: data.from, room: data.room, accepted: true });
            entrarModoEspectador(data.room);
        },
        () => {
            socket.emit("respuestaInvitacion", { target: data.from, room: data.room, accepted: false });
        }
    );
});

socket.on("invitacionRechazada", (data) => {
    mostrarToastSimple("❌ Invitación Rechazada", `<b>${data.from}</b> rechazó tu invitación a la sala.`);
});

socket.on("solicitudRecibida", (data) => {
    mostrarToastInteractivo("➕ Solicitud de Amistad", `<b>${data.from}</b> quiere ser tu amigo.`,
        () => {
            if(!misAmigos.includes(data.from)) { misAmigos.push(data.from); localStorage.setItem('chatAmigos', JSON.stringify(misAmigos)); renderAmigosOverlay(); }
            socket.emit("respuestaAmistad", { target: data.from, accepted: true });
            mostrarToastSimple("✅ Amistad Aceptada", `Ahora eres amigo de ${data.from}`);
        },
        () => {
            socket.emit("respuestaAmistad", { target: data.from, accepted: false });
        }
    );
});

socket.on("amistadAceptada", (data) => {
    if(!misAmigos.includes(data.from)) { misAmigos.push(data.from); localStorage.setItem('chatAmigos', JSON.stringify(misAmigos)); renderAmigosOverlay(); }
    mostrarToastSimple("🎉 Nuevo Amigo", `<b>${data.from}</b> aceptó tu solicitud.`);
});

socket.on("amistadRechazada", (data) => {
    mostrarToastSimple("❌ Solicitud Rechazada", `<b>${data.from}</b> rechazó tu solicitud.`);
});

socket.on("recibirMensajePrivado", ({ msg }) => {
    const sender = msg.from;
    if (!privateHistories[sender]) privateHistories[sender] = [];
    privateHistories[sender].push(msg);

    if (currentPrivateChatTarget === sender && !document.getElementById('privateChatWindow').classList.contains('d-none')) {
        renderPrivateChat();
        popSound.play().catch(()=>{});
    } else {
        mostrarToastInteractivo("💬 Nuevo Mensaje Privado", `${sender} te ha enviado un archivo o mensaje.`, 
            () => abrirChatPrivado(sender), 
            () => {} 
        );
        popSound.play().catch(()=>{});
    }
});

socket.on("usuarioDesconectado", ({ target }) => {
    mostrarToastSimple("⚠️ Fallo de envío", `El usuario ${target} no existe o se ha desconectado.`);
});

const popSound = new Audio("https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3");
const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);
const authOverlay = document.getElementById("authOverlay");
const lobbyContainer = document.getElementById("lobbyContainer");
const chatContainer = document.getElementById("chatContainer");
const chatBox = document.getElementById("chatBox");
const spectatorBanner = document.getElementById("spectatorBanner");
const mainToolbar = document.getElementById("mainToolbar");
const typingIndicator = document.getElementById("typingIndicator");
const mobileOverlay = document.getElementById("mobileOverlay");
const mainChatSidebar = document.getElementById("mainChatSidebar");
const usersSidebar = document.getElementById("usersSidebar");

window.setTheme = function(themeName) { document.body.className = themeName; localStorage.setItem('chatTheme', themeName); }
if (localStorage.getItem('chatTheme')) document.body.className = localStorage.getItem('chatTheme');

document.getElementById("btnEnterApp").addEventListener("click", () => {
    username = document.getElementById("usernameInput").value.trim(); age = document.getElementById("ageInput").value;
    userGenero = document.querySelector('input[name="genero"]:checked')?.value || ''; userNacionalidad = document.getElementById("nacionalidadInput").value;
    if (!username || !age || !userGenero || !userNacionalidad) { alert("Completa todos los campos del formulario."); return; }
    
    // REGISTRAR AL USUARIO GLOBALMENTE PARA PODER RECIBIR MENSAJES AUNQUE ESTÉ EN EL LOBBY
    socket.emit("registerUser", username);
    
    userBio = '';
    document.getElementById("lobbyNameDisplay").innerText = username; document.getElementById("perfilNombre").innerText = username;
    document.querySelectorAll('.user-avatar-img').forEach(img => img.src = activeAvatar);
    document.getElementById("perfilBio").innerText = userBio; document.getElementById("bioInput").value = userBio;

    localStorage.setItem('chatUsername', username); localStorage.setItem('chatGenero', userGenero); localStorage.setItem('chatNacionalidad', userNacionalidad); localStorage.setItem('chatBio', userBio);
    authOverlay.classList.add("d-none"); lobbyContainer.classList.remove("d-none");
    actualizarUIExperiencia(); aplicarInventario(); document.documentElement.style.setProperty('--bg-image', activeBg);
});

document.addEventListener('DOMContentLoaded', () => {
    const savedUsername = localStorage.getItem('chatUsername'), savedGenero = localStorage.getItem('chatGenero'), savedNacionalidad = localStorage.getItem('chatNacionalidad');
    if (savedUsername) document.getElementById('usernameInput').value = savedUsername;
    if (savedGenero) { const radio = document.querySelector(`input[name="genero"][value="${savedGenero}"]`); if (radio) radio.checked = true; }
    if (savedNacionalidad) document.getElementById('nacionalidadInput').value = savedNacionalidad;
});

document.getElementById("bioInput").addEventListener("input", (e) => { document.getElementById("perfilBio").innerText = e.target.value.trim(); userBio = e.target.value.trim(); });

socket.on("roomList", (salas) => {
    const lobbyRooms = document.getElementById("lobbyRoomsContainer"), sidebarRooms = document.getElementById("sidebarRoomList");
    lobbyRooms.innerHTML = ''; sidebarRooms.innerHTML = '';
    salas.forEach(s => {
        const card = document.createElement("div"); card.className = "room-card theme-text";
        card.innerHTML = `<div class="d-flex align-items-center"><div class="room-icon me-3">💬</div><div><h5 class="mb-0 fw-bold">${s}</h5><small class="text-secondary">Unirse como espectador</small></div></div><span class="text-info fs-5">➔</span>`;
        card.onclick = () => entrarModoEspectador(s); lobbyRooms.appendChild(card);
        const divSidebar = document.createElement("div"); divSidebar.className = "d-flex gap-1 mb-1";
        divSidebar.innerHTML = `<button class="btn btn-sm text-start fw-bold flex-grow-1 ${s === room ? 'btn-info text-dark' : 'btn-outline-secondary theme-text'}" onclick="entrarModoEspectador('${s}')"># ${s}</button><button class="btn btn-sm btn-outline-danger" onclick="event.stopPropagation(); if(confirm('¿Eliminar sala?')) socket.emit('deleteRoom', '${s}');">🗑️</button>`;
        sidebarRooms.appendChild(divSidebar);
    });
});

socket.on("roomDeleted", () => { alert("Sala eliminada."); chatContainer.classList.add("d-none"); lobbyContainer.classList.remove("d-none"); room = ""; });

window.entrarModoEspectador = function(nuevaSala) {
    room = nuevaSala;
    socket.emit("spectateRoom", { username, avatar: userAvatar, room, genero: userGenero, nacionalidad: userNacionalidad, bio: userBio });
    document.getElementById("roomTitle").innerText = `Sala: ${room}`; chatBox.innerHTML = ''; lobbyContainer.classList.add("d-none"); chatContainer.classList.remove("d-none");
    spectatorBanner.style.display = "block"; mainToolbar.classList.add("d-none"); document.getElementById("reactionBar").classList.add("d-none");
    
    // Auto cerrar menús en celular al entrar a sala
    mainChatSidebar?.classList.remove("show-sidebar");
    usersSidebar?.classList.add("d-none");
    usersSidebar?.classList.remove("d-flex");
    mobileOverlay?.classList.add("d-none");
};

document.getElementById("btnJoinActive").addEventListener("click", () => { socket.emit("joinActiveRoom"); spectatorBanner.style.display = "none"; mainToolbar.classList.remove("d-none"); document.getElementById("reactionBar").classList.remove("d-none"); });
document.getElementById("btnCreateRoomLobby").addEventListener("click", () => { const r = document.getElementById("newLobbyRoomInput").value.trim(); if (r) { socket.emit("createRoom", r); document.getElementById("newLobbyRoomInput").value = ''; ganarTokens(5); } });
document.getElementById("btnCreateRoomSidebar").addEventListener("click", () => { const r = document.getElementById("newRoomInput").value.trim(); if (r) { socket.emit("createRoom", r); document.getElementById("newRoomInput").value = ''; ganarTokens(5); } });

document.getElementById("btnExitLobby").addEventListener("click", () => { 
    chatContainer.classList.add("d-none"); lobbyContainer.classList.remove("d-none"); room = ""; 
    mainChatSidebar?.classList.remove("show-sidebar");
    mobileOverlay?.classList.add("d-none");
});

// EVENTOS DE BOTONES MENÚ MÓVIL
document.getElementById("toggleSidebarBtn")?.addEventListener("click", () => {
    mainChatSidebar.classList.add("show-sidebar");
    mobileOverlay.classList.remove("d-none");
});
document.getElementById("closeSidebarBtn")?.addEventListener("click", () => {
    mainChatSidebar.classList.remove("show-sidebar");
    mobileOverlay.classList.add("d-none");
});

document.getElementById("toggleUsersBtn")?.addEventListener("click", () => { 
    usersSidebar.classList.remove("d-none"); 
    usersSidebar.classList.add("d-flex"); 
    mobileOverlay.classList.remove("d-none");
});
document.getElementById("closeUsersSidebar")?.addEventListener("click", () => { 
    usersSidebar.classList.add("d-none"); 
    usersSidebar.classList.remove("d-flex"); 
    mobileOverlay.classList.add("d-none");
});

mobileOverlay?.addEventListener("click", () => {
    mainChatSidebar?.classList.remove("show-sidebar");
    usersSidebar?.classList.add("d-none");
    usersSidebar?.classList.remove("d-flex");
    mobileOverlay.classList.add("d-none");
});

socket.on("roomUsers", (users) => {
    usuariosEnSala = users;
    const list = document.getElementById("roomUsersList"), userCountSidebar = document.getElementById("userCount"), userCountBadge = document.getElementById("userCountBadge");
    if (userCountSidebar) userCountSidebar.innerText = users.length; if (userCountBadge) userCountBadge.innerText = `${users.length} conectados`;
    list.innerHTML = "";
    if (users.length === 0) { list.innerHTML = `<div class="text-secondary text-center small py-3">No hay usuarios</div>`; return; }
    users.forEach(u => {
        const div = document.createElement("div"); div.className = "d-flex align-items-center gap-2 user-item"; div.style.cursor = "pointer";
        const op = u.isSpectating ? "opacity: 0.4;" : "", icon = u.isSpectating ? "👁️" : "🟢";
        div.innerHTML = `<img src="${u.avatar || 'https://via.placeholder.com/40'}" class="rounded-circle shadow-sm" style="width:36px;height:36px;object-fit:cover;border:1px solid #334155;${op}"><div style="${op}"><div class="fw-bold theme-text" style="font-size:0.85rem;">${u.username}</div><div style="font-size:0.7rem;color:#94a3b8;">${icon} ${u.isSpectating ? 'Espectador' : 'Activo'}</div></div>`;
        div.onclick = () => verPerfil(u.username); list.appendChild(div);
    });
});

let typingTimer; const typingUsers = new Set();
document.getElementById("messageInput").addEventListener("input", () => { socket.emit("typing"); clearTimeout(typingTimer); typingTimer = setTimeout(() => socket.emit("stopTyping"), 1500); });
socket.on("userTyping", (user) => { typingUsers.add(user); updateTyping(); }); socket.on("userStoppedTyping", (user) => { typingUsers.delete(user); updateTyping(); });
function updateTyping() { typingIndicator.style.display = typingUsers.size === 0 ? "none" : "block"; typingIndicator.innerText = Array.from(typingUsers).join(", ") + " está escribiendo..."; }

window.sendReaction = function(emoji) { if (!room) return; socket.emit("sendReaction", { room, emoji, user: username }); ganarTokens(1); };
socket.on("receiveReaction", (data) => {
    if (!showFloatingReactions) return;
    const container = document.createElement("div"); container.className = "floating-reaction-container";
    container.innerHTML = `<div class="floating-emoji">${data.emoji}</div><div class="floating-name">${data.user}</div>`;
    container.style.left = `${Math.floor(Math.random() * 80) + 10}%`; container.style.bottom = "120px";
    document.body.appendChild(container); setTimeout(() => container.remove(), 2500);
});

window.toggleMsgReactions = function(msgId) { const picker = document.getElementById(`reaction-picker-${msgId}`); if (picker) picker.classList.toggle("d-none"); };
window.reactToMsg = function(msgId, emoji) { socket.emit("messageReaction", { room, msgId, emoji, user: username }); document.getElementById(`reaction-picker-${msgId}`).classList.add("d-none"); ganarTokens(2); };

socket.on("updateMessageReactions", ({ msgId, reactions }) => {
    const reactionContainer = document.getElementById(`reactions-${msgId}`);
    if (reactionContainer) {
        reactionContainer.innerHTML = "";
        for (const [emoji, usersArr] of Object.entries(reactions)) {
            if (usersArr.length > 0) {
                const badge = document.createElement("span"); badge.className = "reaction-badge"; badge.title = usersArr.join(", "); badge.innerText = `${emoji} ${usersArr.length}`; badge.onclick = () => reactToMsg(msgId, emoji); reactionContainer.appendChild(badge);
            }
        }
    }
});

function sendMessage() {
    const text = document.getElementById("messageInput").value.trim(); if (!text) return;
    socket.emit("chatMessage", { id: generateId(), user: username, avatar: userAvatar, room, type: "text", text, time: new Date().toLocaleTimeString(), level: userLevel });
    document.getElementById("messageInput").value = ""; socket.emit("stopTyping"); ganarXP(15); msgCounter++; if (msgCounter >= 3) { ganarTokens(5); msgCounter = 0; }
}

document.getElementById("sendBtn").addEventListener("click", sendMessage); document.getElementById("messageInput").addEventListener("keypress", e => { if (e.key === "Enter") sendMessage(); });
window.deleteMessage = (id) => { if (confirm("¿Borrar este mensaje?")) socket.emit("deleteMessage", id); };
socket.on("messageDeleted", (id) => { const el = document.getElementById(`msg-${id}`); if (el) el.innerHTML = `<div class="text-secondary fst-italic" style="font-size:0.85rem;">🚫 Eliminado.</div>`; });

socket.on("loadHistory", (historial) => { chatBox.innerHTML = ''; historial.forEach(data => renderMessage(data, false)); });
socket.on("message", (data) => { renderMessage(data, true); if (data.user !== username && data.user !== "Sistema") popSound.play().catch(() => {}); });

function renderMessage(data, isNew) {
    const div = document.createElement("div"); div.classList.add("message"); const msgId = data.id || generateId(); div.id = `msg-${msgId}`;
    let content = `<div class="d-flex gap-3">`;
    if (data.user !== "Sistema") content += `<img src="${data.avatar || 'https://via.placeholder.com/40'}" class="rounded-circle shadow-sm" style="width:40px;height:40px;object-fit:cover;border:1px solid #334155;cursor:pointer;" onclick="verPerfil('${data.user}')">`;
    const isMine = data.user === username; const trashBtn = isMine ? `<span class="ms-2" style="cursor:pointer; font-size:0.9rem;" onclick="deleteMessage('${msgId}')">🗑️</span>` : "";
    const reactBtn = data.user !== "Sistema" ? `<span class="ms-2 msg-reaction-btn" onclick="toggleMsgReactions('${msgId}')">➕😀</span>` : "";
    const levelTag = data.level ? `<span class="badge bg-warning text-dark me-2" style="font-size:0.7em;">Nv.${data.level}</span>` : "";

    content += `<div class="flex-grow-1"><strong style="color:var(--accent-color); font-size:0.9em; text-transform:uppercase;cursor:pointer;" onclick="verPerfil('${data.user}')">${levelTag}${data.user}</strong> <span class="text-secondary" style="font-size:0.75em; margin-left:8px;">${data.time}</span> ${trashBtn} ${reactBtn}<br>`;
    if (data.type === "audio") content += `<audio controls src="${data.data}" class="mt-2" style="height:35px;"></audio>`;
    else if (data.type === "file") content += `📎 <a download="${data.fileName}" href="${data.data}" class="text-info text-decoration-none">${data.fileName}</a>`;
    else if (data.type === "image") content += `<img src="${data.data}" class="mt-2 rounded shadow-sm" style="max-width:250px; cursor:pointer;" onclick="window.open(this.src)">`;
    else if (data.type === "location") content += `<br>📍 <a href="https://www.google.com/maps?q=${data.lat},${data.lng}" target="_blank" class="text-success text-decoration-none fw-bold">Ver ubicación</a>`;
    else content += `<span class="theme-text mt-1 d-block" style="word-break: break-word;">${data.text}</span>`;

    content += `<div id="reactions-${msgId}" class="mt-2 d-flex gap-1 flex-wrap"></div><div id="reaction-picker-${msgId}" class="d-none mt-1 p-2 bg-dark rounded border border-secondary shadow" style="width:fit-content;"><span style="cursor:pointer;font-size:1.2rem;margin-right:5px;" onclick="reactToMsg('${msgId}', '❤️')">❤️</span><span style="cursor:pointer;font-size:1.2rem;margin-right:5px;" onclick="reactToMsg('${msgId}', '😂')">😂</span><span style="cursor:pointer;font-size:1.2rem;margin-right:5px;" onclick="reactToMsg('${msgId}', '👍')">👍</span><span style="cursor:pointer;font-size:1.2rem;" onclick="reactToMsg('${msgId}', '👀')">👀</span></div></div></div>`;
    div.innerHTML = content; chatBox.appendChild(div);
    if (data.reactions) window.dispatchEvent(new CustomEvent('renderOldReactions', { detail: { msgId, reactions: data.reactions } }));
    if (isNew) chatBox.scrollTop = chatBox.scrollHeight;
}

window.addEventListener('renderOldReactions', (e) => {
    const { msgId, reactions } = e.detail; const reactionContainer = document.getElementById(`reactions-${msgId}`);
    if (reactionContainer) {
        reactionContainer.innerHTML = "";
        for (const [emoji, usersArr] of Object.entries(reactions)) {
            if (usersArr.length > 0) { const badge = document.createElement("span"); badge.className = "reaction-badge"; badge.title = usersArr.join(", "); badge.innerText = `${emoji} ${usersArr.length}`; badge.onclick = () => reactToMsg(msgId, emoji); reactionContainer.appendChild(badge); }
        }
    }
});

const emojiBtn = document.getElementById("emojiBtn"); const emojiContainer = document.getElementById("emojiContainer"); const stickerBtn = document.getElementById("openStickersBtn"); const stickerContainer = document.getElementById("stickerContainer");
emojiBtn.addEventListener("click", (e) => { e.stopPropagation(); stickerContainer.style.display = "none"; emojiContainer.style.display = emojiContainer.style.display === "block" ? "none" : "block"; });
stickerBtn.addEventListener("click", (e) => { e.stopPropagation(); emojiContainer.style.display = "none"; stickerContainer.style.display = stickerContainer.style.display === "block" ? "none" : "block"; });
document.querySelector("emoji-picker").addEventListener("emoji-click", (e) => { document.getElementById("messageInput").value += e.detail.unicode; socket.emit("typing"); });
document.addEventListener("click", (e) => { 
    if (!emojiContainer.contains(e.target) && e.target !== emojiBtn) emojiContainer.style.display = "none"; 
    if (!stickerContainer.contains(e.target) && e.target !== stickerBtn) stickerContainer.style.display = "none"; 

    const privEmojiC = document.getElementById("privEmojiContainer");
    const privEmojiB = document.getElementById("privEmojiBtn");
    if (privEmojiC && !privEmojiC.contains(e.target) && e.target !== privEmojiB) privEmojiC.classList.add("d-none");
});

document.getElementById("locBtn").addEventListener("click", () => { if (navigator.geolocation) { navigator.geolocation.getCurrentPosition((pos) => { socket.emit("chatMessage", { id: generateId(), user: username, avatar: userAvatar, room, type: "location", lat: pos.coords.latitude, lng: pos.coords.longitude, time: new Date().toLocaleTimeString(), level: userLevel }); ganarXP(15); ganarTokens(2); }, () => alert("Error")); } });
const fileInput = document.getElementById("fileInput"); document.getElementById("fileBtn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => { const file = fileInput.files[0]; if (!file) return; const reader = new FileReader(); reader.onloadend = () => { socket.emit("chatMessage", { id: generateId(), user: username, avatar: userAvatar, room, type: "file", data: reader.result, fileName: file.name, time: new Date().toLocaleTimeString(), level: userLevel }); ganarXP(15); ganarTokens(2); }; reader.readAsDataURL(file); fileInput.value = ""; });

let mediaRecorder, chunks = [], recording = false, stream; const audioBtn = document.getElementById("audioBtn");
audioBtn.addEventListener("click", async () => {
    if (!recording) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true }); mediaRecorder = new MediaRecorder(stream); chunks = [];
        mediaRecorder.ondataavailable = e => chunks.push(e.data);
        mediaRecorder.onstop = () => { const reader = new FileReader(); reader.onloadend = () => { socket.emit("chatMessage", { id: generateId(), user: username, avatar: userAvatar, room, type: "audio", data: reader.result, time: new Date().toLocaleTimeString(), level: userLevel }); ganarXP(15); ganarTokens(3); }; reader.readAsDataURL(new Blob(chunks, { type: "audio/webm" })); stream.getTracks().forEach(t => t.stop()); };
        mediaRecorder.start(); recording = true; audioBtn.innerText = "⏹️"; audioBtn.classList.replace("btn-outline-danger", "btn-danger"); document.getElementById("recordingStatus").style.display = "block";
    } else { mediaRecorder.stop(); recording = false; audioBtn.innerText = "🎤"; audioBtn.classList.replace("btn-danger", "btn-outline-danger"); document.getElementById("recordingStatus").style.display = "none"; }
});