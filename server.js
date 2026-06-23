const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));
app.use(express.static(__dirname));

app.get('/', (req, res) => {
    const publicIndex = path.join(__dirname, 'public', 'index.html');
    const rootIndex = path.join(__dirname, 'index.html');
    if (fs.existsSync(publicIndex)) {
        res.sendFile(publicIndex);
    } else if (fs.existsSync(rootIndex)) {
        res.sendFile(rootIndex);
    } else {
        res.status(404).send('index.html no encontrado');
    }
});

app.use((req, res) => {
    const publicIndex = path.join(__dirname, 'public', 'index.html');
    const rootIndex = path.join(__dirname, 'index.html');
    if (fs.existsSync(publicIndex)) {
        res.sendFile(publicIndex);
    } else if (fs.existsSync(rootIndex)) {
        res.sendFile(rootIndex);
    } else {
        res.status(404).send('index.html no encontrado');
    }
});

const historialSalas = {};
let salas = ["Programacion", "Musica", "Videojuegos", "Casino"];

// ENRUTADOR GLOBAL: Para saber en qué socket está cada usuario en todo momento
const connectedUsers = {};

async function actualizarUsuarios(room) {
    if (!room) return;
    const sockets = await io.in(room).fetchSockets();
    const users = sockets.map(s => ({
        username: s.username,
        avatar: s.avatar,
        isSpectating: s.isSpectating,
        genero: s.genero || 'No especificado',
        nacionalidad: s.nacionalidad || 'No especificada',
        bio: s.bio || ''
    }));
    io.to(room).emit("roomUsers", users);
}

const partidasBlackjack = {};
const juegosEstado = {};

function crearBaraja() {
    const palos = ['♠', '♥', '♦', '♣'];
    const valores = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    let baraja = [];
    for (let palo of palos) {
        for (let valor of valores) {
            baraja.push({ valor, palo });
        }
    }
    for (let i = baraja.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [baraja[i], baraja[j]] = [baraja[j], baraja[i]];
    }
    return baraja;
}

function valorCarta(carta) {
    if (carta.valor === 'A') return 11;
    if (['J', 'Q', 'K'].includes(carta.valor)) return 10;
    return parseInt(carta.valor);
}

function calcularMano(mano) {
    let total = 0, ases = 0;
    for (let carta of mano) {
        let val = valorCarta(carta);
        if (val === 11) ases++;
        total += val;
    }
    while (total > 21 && ases > 0) {
        total -= 10;
        ases--;
    }
    return total;
}

function manoToString(mano) {
    return mano.map(c => c.valor + c.palo).join(' ');
}

function iniciarBlackjack(socketId) {
    try {
        const baraja = crearBaraja();
        const manoUsuario = [baraja.pop(), baraja.pop()];
        const manoIA = [baraja.pop(), baraja.pop()];
        partidasBlackjack[socketId] = { manoUsuario, manoIA, baraja, estado: 'turnoUsuario' };
        const totalUsuario = calcularMano(manoUsuario);
        let mensaje = `🃏 **Blackjack**\nTus cartas: ${manoToString(manoUsuario)} (total: ${totalUsuario})\nIA: ${manoToString([manoIA[0]])} + ?\n`;
        if (totalUsuario === 21) {
            mensaje += '¡Blackjack! Has ganado 20 rokkens. 🎉';
            partidasBlackjack[socketId].estado = 'fin';
            return { mensaje, premio: 20 };
        } else {
            mensaje += 'Escribe **@ia pedir** para pedir carta o **@ia plantarse** para terminar.';
            return { mensaje, premio: 0 };
        }
    } catch (error) {
        return { mensaje: 'Error al iniciar la partida. Intenta de nuevo.', premio: 0 };
    }
}

function blackjackPedir(socketId) {
    try {
        const partida = partidasBlackjack[socketId];
        if (!partida || partida.estado === 'fin') return { mensaje: 'No hay partida activa.', premio: 0 };
        if (partida.estado !== 'turnoUsuario') return { mensaje: 'Ahora no es tu turno.', premio: 0 };
        const carta = partida.baraja.pop();
        partida.manoUsuario.push(carta);
        const total = calcularMano(partida.manoUsuario);
        if (total > 21) {
            partida.estado = 'fin';
            return { mensaje: `🃏 Pediste: ${carta.valor}${carta.palo}. Tu total es ${total}. ¡Te has pasado! Has perdido.`, premio: 0 };
        } else if (total === 21) {
            return blackjackPlantarse(socketId);
        } else {
            return { mensaje: `🃏 Pediste: ${carta.valor}${carta.palo}. Tu total es ${total}. ¿Quieres **@ia pedir** o **@ia plantarse**?`, premio: 0 };
        }
    } catch (error) {
        return { mensaje: 'Error al pedir carta.', premio: 0 };
    }
}

function blackjackPlantarse(socketId) {
    try {
        const partida = partidasBlackjack[socketId];
        if (!partida || partida.estado === 'fin') return { mensaje: 'No hay partida activa.', premio: 0 };
        if (partida.estado !== 'turnoUsuario') return { mensaje: 'Ahora no es tu turno.', premio: 0 };
        partida.estado = 'turnoIA';
        let totalIA = calcularMano(partida.manoIA);
        while (totalIA < 17) {
            const carta = partida.baraja.pop();
            partida.manoIA.push(carta);
            totalIA = calcularMano(partida.manoIA);
        }
        const totalUsuario = calcularMano(partida.manoUsuario);
        let mensaje = `🃏 **Resultado final**\nTus cartas: ${manoToString(partida.manoUsuario)} (total: ${totalUsuario})\nIA: ${manoToString(partida.manoIA)} (total: ${totalIA})\n`;
        let premio = 0;
        if (totalIA > 21 || totalUsuario > totalIA) {
            mensaje += '¡Has ganado 20 rokkens! 🎉';
            premio = 20;
        } else if (totalUsuario === totalIA) {
            mensaje += 'Empate. No hay premio.';
        } else {
            mensaje += 'Has perdido. ¡Suerte la próxima!';
        }
        partida.estado = 'fin';
        return { mensaje, premio };
    } catch (error) {
        return { mensaje: 'Error al finalizar la partida.', premio: 0 };
    }
}

function iniciarJuegoDado(socketId) {
    juegosEstado[socketId] = { juego: 'dado', eleccion: null };
    return { mensaje: '🎲 Has elegido jugar al dado. ¿Qué eliges? Escribe **@ia par** o **@ia impar**.', premio: 0 };
}

function procesarEleccionDado(socketId, eleccion) {
    if (!juegosEstado[socketId] || juegosEstado[socketId].juego !== 'dado') return { mensaje: 'No hay un juego de dado activo.', premio: 0 };
    if (eleccion !== 'par' && eleccion !== 'impar') return { mensaje: 'Elección no válida. Escribe **@ia par** o **@ia impar**.', premio: 0 };
    
    juegosEstado[socketId].eleccion = eleccion;
    const resultado = Math.floor(Math.random() * 6) + 1;
    const esPar = resultado % 2 === 0;
    const ganador = (eleccion === 'par' && esPar) || (eleccion === 'impar' && !esPar);
    const mensaje = `🎲 Tiraste un dado y salió **${resultado}** (${esPar ? 'par' : 'impar'}). Elegiste **${eleccion}**. ${ganador ? '¡Has ganado 10 rokkens!' : 'Has perdido.'}`;
    delete juegosEstado[socketId];
    return { mensaje, premio: ganador ? 10 : 0 };
}

function iniciarJuegoMoneda(socketId) {
    juegosEstado[socketId] = { juego: 'moneda', eleccion: null };
    return { mensaje: '🪙 Has elegido jugar a la moneda. ¿Qué eliges? Escribe **@ia cara** o **@ia cruz**.', premio: 0 };
}

function procesarEleccionMoneda(socketId, eleccion) {
    if (!juegosEstado[socketId] || juegosEstado[socketId].juego !== 'moneda') return { mensaje: 'No hay un juego de moneda activo.', premio: 0 };
    if (eleccion !== 'cara' && eleccion !== 'cruz') return { mensaje: 'Elección no válida. Escribe **@ia cara** o **@ia cruz**.', premio: 0 };
    
    juegosEstado[socketId].eleccion = eleccion;
    const resultado = Math.random() < 0.5 ? 'cara' : 'cruz';
    const ganador = eleccion === resultado;
    const mensaje = `🪙 Lanzaste una moneda y salió **${resultado}**. Elegiste **${eleccion}**. ${ganador ? '¡Has ganado 5 rokkens!' : 'Has perdido.'}`;
    delete juegosEstado[socketId];
    return { mensaje, premio: ganador ? 5 : 0 };
}

io.on("connection", (socket) => {
    socket.emit("roomList", salas);

    // REGISTRO GLOBAL DE USUARIOS EN EL LOBBY
    socket.on("registerUser", (username) => {
        socket.username = username;
        connectedUsers[username] = socket.id;
    });

    socket.on("createRoom", (newRoom) => {
        if (!salas.includes(newRoom) && newRoom.trim() !== "") {
            salas.push(newRoom);
            io.emit("roomList", salas);
        }
    });

    socket.on("deleteRoom", (roomToDelete) => {
        salas = salas.filter(s => s !== roomToDelete);
        delete historialSalas[roomToDelete];
        io.emit("roomList", salas);
        io.to(roomToDelete).emit("roomDeleted");
    });

    socket.on("spectateRoom", async ({ username, avatar, room, genero, nacionalidad, bio }) => {
        const oldRoom = socket.room;
        if (oldRoom) {
            socket.leave(oldRoom);
            if (!socket.isSpectating) {
                const sysMsg = { id: Date.now().toString(36), user: "Sistema", type: "text", text: `${socket.username} se fue.`, time: new Date().toLocaleTimeString() };
                if (!historialSalas[oldRoom]) historialSalas[oldRoom] = [];
                historialSalas[oldRoom].push(sysMsg);
                io.to(oldRoom).emit("message", sysMsg);
            }
            await actualizarUsuarios(oldRoom);
        }
        socket.join(room);
        socket.username = username;
        connectedUsers[username] = socket.id; // Actualiza el enrutador
        socket.avatar = avatar;
        socket.room = room;
        socket.isSpectating = true;
        socket.genero = genero || 'No especificado';
        socket.nacionalidad = nacionalidad || 'No especificada';
        socket.bio = bio || '';
        if (!historialSalas[room]) historialSalas[room] = [];
        socket.emit("loadHistory", historialSalas[room]);
        await actualizarUsuarios(room);
    });

    socket.on("joinActiveRoom", async () => {
        socket.isSpectating = false;
        const sysMsg = { id: Date.now().toString(36), user: "Sistema", type: "text", text: `${socket.username} se unió al chat.`, time: new Date().toLocaleTimeString() };
        if (!historialSalas[socket.room]) historialSalas[socket.room] = [];
        historialSalas[socket.room].push(sysMsg);
        io.to(socket.room).emit("message", sysMsg);
        await actualizarUsuarios(socket.room);

        io.to(socket.room).emit("userTyping", "IA Asistente 🤖");
        setTimeout(() => {
            io.to(socket.room).emit("userStoppedTyping", "IA Asistente 🤖");
            const botMessage = {
                id: Date.now().toString(36) + "ai_welcome",
                user: "IA Asistente 🤖",
                avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=AsistentePro",
                room: socket.room,
                type: "text",
                text: `¡Hola, <b>${socket.username}</b>! 👋 Soy el asistente automático de la sala. Respondo a comandos específicos. Escribe <b>@ia</b> seguido de:<br><br>• <b>ayuda</b><br>• <b>chiste</b><br>• <b>creador</b><br>• <b>dado</b><br>• <b>moneda</b><br>• <b>blackjack</b>`,
                time: new Date().toLocaleTimeString(),
                reactions: {}
            };
            historialSalas[socket.room].push(botMessage);
            io.to(socket.room).emit("message", botMessage);
        }, 1500);
    });

    socket.on("typing", () => {
        if (!socket.isSpectating) socket.to(socket.room).emit("userTyping", socket.username);
    });
    socket.on("stopTyping", () => {
        socket.to(socket.room).emit("userStoppedTyping", socket.username);
    });

    socket.on("deleteMessage", (msgId) => {
        if (historialSalas[socket.room]) {
            historialSalas[socket.room] = historialSalas[socket.room].filter(m => m.id !== msgId);
        }
        io.to(socket.room).emit("messageDeleted", msgId);
    });

    function obtenerRespuestaIA(mensaje, usuario) {
        const msg = mensaje.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (msg.includes("hola") || msg.includes("buenas")) return `¡Hola, ${usuario}! Recuerda que puedes escribir <b>@ia ayuda</b> para ver mis comandos.`;
        if (msg.includes("creador") || msg.includes("martin")) return "Fui programado íntegramente por Martín. ¡Es un desarrollador genial y este chat es la prueba! 😎";
        if (msg.includes("chiste") || msg.includes("broma")) {
            const chistes = [
                "¿Qué le dice un bit al otro? Nos vemos en el bus. 😂",
                "Hay 10 tipos de personas: las que saben binario y las que no.",
                "¿Por qué los programadores prefieren el modo oscuro? Porque la luz atrae a los bugs. 🐛"
            ];
            return chistes[Math.floor(Math.random() * chistes.length)];
        }
        if (msg.includes("ayuda") || msg.includes("comandos")) return "Soy un bot de respuestas rápidas. Mis comandos son:<br>• <b>@ia creador</b><br>• <b>@ia chiste</b><br>• <b>@ia proyecto</b><br>• <b>@ia hola</b><br>• <b>@ia dado</b><br>• <b>@ia moneda</b><br>• <b>@ia blackjack</b>";
        if (msg.includes("proyecto") || msg.includes("evaluacion") || msg.includes("nota")) return "Este es un Chat en tiempo real con WebSockets, salas dinámicas, diseño Glassmorphism y esta IA integrada. ¡Un 7 seguro! 🚀";
        return `Aún no entiendo ese comando, ${usuario}. 😅 Recuerda que soy un bot con funciones específicas. Escribe <b>@ia ayuda</b> para ver mi lista de comandos.`;
    }

    socket.on("chatMessage", (data) => {
        try {
            if (!historialSalas[data.room]) historialSalas[data.room] = [];
            data.reactions = {};
            historialSalas[data.room].push(data);
            io.to(data.room).emit("message", data);

            if (data.type === "text" && data.text.toLowerCase().includes("@ia")) {
                const texto = data.text;
                const partes = texto.toLowerCase().split('@ia');
                const comando = partes.length > 1 ? partes[1].trim() : '';
                let respuesta = null, premio = 0, juego = false;

                const estadoJuego = juegosEstado[socket.id];
                if (estadoJuego) {
                    if (estadoJuego.juego === 'dado' && (comando === 'par' || comando === 'impar')) {
                        const resultado = procesarEleccionDado(socket.id, comando);
                        respuesta = resultado.mensaje; premio = resultado.premio; juego = true;
                    } else if (estadoJuego.juego === 'moneda' && (comando === 'cara' || comando === 'cruz')) {
                        const resultado = procesarEleccionMoneda(socket.id, comando);
                        respuesta = resultado.mensaje; premio = resultado.premio; juego = true;
                    } else {
                        if (estadoJuego.juego === 'dado') respuesta = 'Estás en una partida de dado. Escribe **@ia par** o **@ia impar**.';
                        else if (estadoJuego.juego === 'moneda') respuesta = 'Estás en una partida de moneda. Escribe **@ia cara** o **@ia cruz**.';
                        juego = true;
                    }
                }

                if (!juego) {
                    if (comando.startsWith('dado')) {
                        juego = true; const resultado = iniciarJuegoDado(socket.id);
                        respuesta = resultado.mensaje; premio = resultado.premio;
                    } else if (comando.startsWith('moneda')) {
                        juego = true; const resultado = iniciarJuegoMoneda(socket.id);
                        respuesta = resultado.mensaje; premio = resultado.premio;
                    } else if (comando.startsWith('blackjack')) {
                        juego = true; const resultado = iniciarBlackjack(socket.id);
                        respuesta = resultado.mensaje; premio = resultado.premio;
                    } else if (comando.startsWith('pedir')) {
                        juego = true; const resultado = blackjackPedir(socket.id);
                        respuesta = resultado.mensaje; premio = resultado.premio;
                    } else if (comando.startsWith('plantarse') || comando.startsWith('plantar')) {
                        juego = true; const resultado = blackjackPlantarse(socket.id);
                        respuesta = resultado.mensaje; premio = resultado.premio;
                    }
                }

                if (juego) {
                    io.to(data.room).emit("userTyping", "IA Asistente 🤖");
                    setTimeout(() => {
                        io.to(data.room).emit("userStoppedTyping", "IA Asistente 🤖");
                        const botMessage = {
                            id: Date.now().toString(36) + Math.random().toString(36).substr(2), user: "IA Asistente 🤖",
                            avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=AsistentePro", room: data.room, type: "text",
                            text: respuesta, time: new Date().toLocaleTimeString(), reactions: {}
                        };
                        historialSalas[data.room].push(botMessage);
                        io.to(data.room).emit("message", botMessage);
                        if (premio > 0) io.to(socket.id).emit("ganarTokens", premio);
                    }, 1200);
                    return;
                }

                io.to(data.room).emit("userTyping", "IA Asistente 🤖");
                setTimeout(() => {
                    const preguntaLimpia = data.text.replace(/@ia/gi, "").trim();
                    const respuestaFinal = obtenerRespuestaIA(preguntaLimpia, data.user);
                    io.to(data.room).emit("userStoppedTyping", "IA Asistente 🤖");
                    const botMessage = {
                        id: Date.now().toString(36) + Math.random().toString(36).substr(2), user: "IA Asistente 🤖",
                        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=AsistentePro", room: data.room, type: "text",
                        text: respuestaFinal, time: new Date().toLocaleTimeString(), reactions: {}
                    };
                    historialSalas[data.room].push(botMessage);
                    io.to(data.room).emit("message", botMessage);
                }, 1200);
            }
        } catch (error) {
            console.error('Error en chatMessage:', error);
        }
    });

    // --- MANEJO ENRUTADO DE INVITACIONES Y AMISTAD ---
    socket.on("invitarUsuario", ({ target, room }) => {
        const targetSocketId = connectedUsers[target];
        if (targetSocketId) {
            io.to(targetSocketId).emit("mensajeInvitacion", { from: socket.username, room });
        } else {
            socket.emit("usuarioDesconectado", { target });
        }
    });

    socket.on("respuestaInvitacion", ({ target, room, accepted }) => {
        const targetSocketId = connectedUsers[target];
        if (targetSocketId && !accepted) {
            io.to(targetSocketId).emit("invitacionRechazada", { from: socket.username });
        }
    });

    socket.on("enviarSolicitudAmistad", ({ target }) => {
        const targetSocketId = connectedUsers[target];
        if (targetSocketId) {
            io.to(targetSocketId).emit("solicitudRecibida", { from: socket.username });
        } else {
            socket.emit("usuarioDesconectado", { target });
        }
    });

    socket.on("respuestaAmistad", ({ target, accepted }) => {
        const targetSocketId = connectedUsers[target];
        if (targetSocketId) {
            if (accepted) {
                io.to(targetSocketId).emit("amistadAceptada", { from: socket.username });
            } else {
                io.to(targetSocketId).emit("amistadRechazada", { from: socket.username });
            }
        }
    });

    // --- MANEJO ENRUTADO DE MENSAJES PRIVADOS ---
    socket.on("mensajePrivado", ({ target, msg }) => {
        const targetSocketId = connectedUsers[target];
        if (targetSocketId) {
            io.to(targetSocketId).emit("recibirMensajePrivado", { msg });
        } else {
            socket.emit("usuarioDesconectado", { target });
        }
    });

    // --- REACCIONES ---
    socket.on("sendReaction", (data) => io.to(data.room).emit("receiveReaction", data));

    socket.on("messageReaction", ({ room, msgId, emoji, user }) => {
        if (historialSalas[room]) {
            const msg = historialSalas[room].find(m => m.id === msgId);
            if (msg) {
                if (!msg.reactions) msg.reactions = {};
                if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
                if (msg.reactions[emoji].includes(user)) msg.reactions[emoji] = msg.reactions[emoji].filter(u => u !== user);
                else msg.reactions[emoji].push(user);
                io.to(room).emit("updateMessageReactions", { msgId, reactions: msg.reactions });
            }
        }
    });

    socket.on("disconnect", () => {
        if (socket.username) {
            delete connectedUsers[socket.username]; // Limpiar del enrutador
        }
        if (socket.room) {
            if (!socket.isSpectating) {
                const sysMsg = { id: Date.now().toString(36), user: "Sistema", type: "text", text: `${socket.username} se desconectó.`, time: new Date().toLocaleTimeString() };
                if (!historialSalas[socket.room]) historialSalas[socket.room] = [];
                historialSalas[socket.room].push(sysMsg);
                io.to(socket.room).emit("message", sysMsg);
            }
            const roomToUpdate = socket.room;
            socket.leave(roomToUpdate);
            actualizarUsuarios(roomToUpdate);
        }
        delete partidasBlackjack[socket.id];
        delete juegosEstado[socket.id];
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor corriendo en el puerto ${PORT}`);
});