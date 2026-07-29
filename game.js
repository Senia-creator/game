// ================================================================
// 1. ХОЛСТ
// ================================================================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const CW = 800,
    CH = 600;

// ================================================================
// 2. ОПРЕДЕЛЕНИЕ УСТРОЙСТВА
// ================================================================
const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (window.innerWidth < 800);

if (isTouchDevice) {
    const touchControls = document.getElementById('touch-controls');
    if (touchControls) touchControls.style.display = 'block';
}

// ================================================================
// 3. ЗАГРУЗКА КАРТИНОК
// ================================================================
function loadImage(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
            console.warn('⚠️ Не загружено:', src);
            resolve(null);
        };
        img.src = src;
    });
}

const images = { rooms: {}, items: {}, player: {}, mirrorFrames: [] };

async function loadAll() {
    const rooms = ['livingroom', 'kitchen', 'bedroom', 'bathroom'];
    for (let name of rooms) images.rooms[name] = await loadImage(`images/rooms/${name}_base.png`);

    const items = ['diary', 'charger', 'phone', 'knife', 'pills',
        'photo', 'jacket', 'paper', 'sock',
        'hair', 'gloves'
    ];
    for (let id of items) images.items[id] = await loadImage(`images/items/${id}.png`);

    const dirs = ['down', 'up', 'left', 'right'];
    for (let dir of dirs) images.player[dir] = await loadImage(`images/characters/player_${dir}.png`);

    images.fotoFull = await loadImage('images/foto_full.png');

    images.mirrorFrames = [];
    for (let i = 1; i <= 13; i++) {
        const img = await loadImage(`images/mirror_${String(i).padStart(2, '0')}.png`);
        images.mirrorFrames.push(img);
    }

    // Финальные картинки
    images.win1 = await loadImage('images/win1.png');
    images.win2 = await loadImage('images/win2.png');
    images.win3 = await loadImage('images/win3.png');
    images.win4 = await loadImage('images/win4.png');
    images.mir = await loadImage('images/mir.png');

    console.log('✅ Все картинки загружены!');
    render();
}

// ================================================================
// 4. ИНИЦИАЛИЗАЦИЯ АУДИО (ДЛЯ ТЕЛЕФОНА)
// ================================================================
let audioInitialized = false;

function initAudio() {
    if (audioInitialized) return;
    audioInitialized = true;
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') {
            ctx.resume();
        }
        console.log('✅ Аудио инициализировано');
    } catch (e) {
        console.warn('AudioContext не доступен');
    }
}

// Разблокируем звук при первом тапе/клике
document.addEventListener('touchstart', initAudio, { once: true });
document.addEventListener('click', initAudio, { once: true });

// ================================================================
// 5. ФОНОВАЯ МУЗЫКА
// ================================================================
let bgMusic = null;

function startBackgroundMusic() {
    if (bgMusic) return;
    initAudio();
    try {
        bgMusic = new Audio('sounds/background.mp3');
        bgMusic.loop = true;
        bgMusic.volume = 0.3;
        bgMusic.play().catch(e => console.warn('Фоновая музыка не загружена:', e));
    } catch (e) {
        console.warn('Фоновая музыка не загружена:', e);
    }
}

function stopBackgroundMusic() {
    if (bgMusic) {
        bgMusic.pause();
        bgMusic.currentTime = 0;
        bgMusic = null;
    }
}

// ================================================================
// 6. ЗВУКИ
// ================================================================
function playSound(src, volume = 0.5, loop = false) {
    initAudio();
    try {
        const audio = new Audio(src);
        audio.volume = volume;
        audio.loop = loop;
        audio.play();
        return audio;
    } catch (e) {
        console.warn('Звук не загружен:', src);
        return null;
    }
}

function playPickupSound() {
    playSound('sounds/pickup.mp3', 0.5);
}

function playPianoSound() {
    playSound('sounds/piano_note.mp3', 0.4);
}

function playPanicSound() {
    playSound('sounds/panic.mp3', 0.6);
}

let mirrorAmbientAudio = null;

function playMirrorAmbient() {
    mirrorAmbientAudio = playSound('sounds/mirror_ambient.mp3', 0.4, true);
}

function stopMirrorAmbient() {
    if (mirrorAmbientAudio) {
        mirrorAmbientAudio.pause();
        mirrorAmbientAudio.currentTime = 0;
        mirrorAmbientAudio = null;
    }
}

function playGlassBreak() {
    playSound('sounds/glass_break.mp3', 0.6);
}

// ================================================================
// 7. КОНФИГУРАЦИЯ
// ================================================================
const ROOMS = ['Гостиная', 'Кухня', 'Спальня', 'Ванная'];

const walls = [
    { x1: 54, y1: 32, x2: 730, y2: 40 },
    { x1: 730, y1: 40, x2: 730, y2: 570 },
    { x1: 730, y1: 570, x2: 54, y2: 570 },
    { x1: 54, y1: 570, x2: 54, y2: 32 },
];

// ================================================================
// 8. ОБЪЕКТЫ
// ================================================================
const objectsData = [
    // ===== ГОСТИНАЯ (0) =====
    { id: 'diary', name: 'Дневник', desc: 'Старый дневник с признаниями. Ключевая улика!', fx: 123, fy: 62, w: 138,
        h: 60, room: 0, isEvidence: true, collected: false, hasItem: true, iconOffsetY: -10, visible: true },
    { id: 'charger', name: 'Зарядка', desc: 'Обычная зарядка для телефона.', fx: 500, fy: 310, w: 32, h: 60, room: 0,
        isEvidence: false, collected: false, hasItem: true, visible: true },
    { id: 'phone', name: 'Телефон', desc: 'Старый телефон. На экране — последний звонок.', fx: 380, fy: 310, w: 168,
        h: 85, room: 0, isEvidence: false, collected: false, hasItem: true, iconOffsetY: -25, visible: true },
    { id: 'tv', name: 'Телевизор', desc: 'Старый телевизор. Экран разбит.', fx: 387, fy: 104, w: 120, h: 13, room: 0,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'wardrobe', name: 'Шкаф', desc: 'Большой деревянный шкаф. Дверцы закрыты.', fx: 681, fy: 78, w: 98, h: 92,
        room: 0, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'plant', name: 'Растение', desc: 'Большое комнатное растение. В горшке земля.', fx: 266, fy: 290, w: 22,
        h: 58, room: 0, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'easel', name: 'Мольберт', desc: 'Мольберт с чистым холстом. На нём ничего нет.', fx: 154, fy: 486, w: 42,
        h: 90, room: 0, isEvidence: false, collected: false, hasItem: false, visible: true },

    // ===== КУХНЯ (1) =====
    { id: 'stove', name: 'Плита с раковиной', desc: 'Кухонная плита и раковина. Чисто.', fx: 273, fy: 72, w: 438,
        h: 70, room: 1, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'drawers', name: 'Кухонные ящики', desc: 'Стопка ящиков. Внутри кухонная утварь.', fx: 580, fy: 44, w: 150,
        h: 60, room: 1, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'pills', name: 'Таблетки', desc: 'Блистер с таблетками. Вы нашли их в ящике.', fx: 580, fy: 44, w: 150,
        h: 60, room: 1, isEvidence: false, collected: false, hasItem: true, visible: false, hiddenIn: 'drawers' },
    { id: 'fridge', name: 'Холодильник', desc: 'Большой холодильник. Внутри продукты.', fx: 700, fy: 50, w: 70, h: 90,
        room: 1, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'table', name: 'Кухонный стол', desc: 'Обычный кухонный стол. На нём лежат предметы.', fx: 533, fy: 480,
        w: 212, h: 83, room: 1, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'knife', name: 'Нож', desc: 'Кухонный нож с тёмными пятнами. Похоже на кровь!', fx: 500, fy: 470, w: 30,
        h: 40, room: 1, isEvidence: true, collected: false, hasItem: true, visible: true, parentId: 'table' },
    { id: 'pouf', name: 'Пуфик', desc: 'Мягкий пуфик для сидения.', fx: 96, fy: 551, w: 85, h: 37, room: 1,
        isEvidence: false, collected: false, hasItem: false, visible: true },

    // ===== СПАЛЬНЯ (2) =====
    { id: 'bed', name: 'Кровать', desc: 'Большая кровать. На ней мятые простыни.', fx: 120, fy: 110, w: 130, h: 60,
        room: 2, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'sock', name: 'Носок', desc: 'Обычный носок. Вы нашли его на кровати.', fx: 120, fy: 110, w: 130, h: 60,
        room: 2, isEvidence: false, collected: false, hasItem: true, visible: false, hiddenIn: 'bed' },
    { id: 'nightstand', name: 'Тумбочка', desc: 'Маленькая тумбочка у кровати.', fx: 58, fy: 206, w: 9, h: 30, room: 2,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'photo', name: 'Фотография', desc: 'Фото двух людей. Один из них — убийца, второй — жертва.', fx: 45,
        fy: 200, w: 30, h: 40, room: 2, isEvidence: true, collected: false, hasItem: true, visible: true,
        parentId: 'nightstand' },
    { id: 'wardrobe2', name: 'Шкаф', desc: 'Большой шкаф для одежды.', fx: 80, fy: 540, w: 70, h: 50, room: 2,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'jacket', name: 'Кофта', desc: 'Кофта с пятнами крови. Вы нашли её в шкафу.', fx: 80, fy: 540, w: 70, h: 50,
        room: 2, isEvidence: true, collected: false, hasItem: true, visible: false, hiddenIn: 'wardrobe2' },
    { id: 'mirror_bad', name: 'Зеркало', desc: 'Вы смотрите в зеркало. Ваше отражение улыбается... но вы не улыбаетесь.',
        fx: 727, fy: 286, w: 6, h: 82, room: 2, isEvidence: false, collected: false, hasItem: false, visible: true,
        isMirror: true },
    { id: 'aquarium', name: 'Аквариум', desc: 'Аквариум с рыбками. Вода чистая.', fx: 700, fy: 70, w: 50, h: 50,
        room: 2, isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'piano', name: 'Пианино', desc: 'Старое пианино. Клавиши пыльные.', fx: 522, fy: 70, w: 147, h: 40, room: 2,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'paper', name: 'Листок', desc: 'Пустой лист бумаги. Вы нашли его на пианино.', fx: 522, fy: 70, w: 147,
        h: 40, room: 2, isEvidence: false, collected: false, hasItem: true, visible: false, hiddenIn: 'piano' },

    // ===== ВАННАЯ (3) =====
    { id: 'toilet', name: 'Унитаз', desc: 'Белый унитаз. Чистый.', fx: 87, fy: 50, w: 67, h: 60, room: 3,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'bathtub', name: 'Ванна', desc: 'Белая ванна. Внутри чисто.', fx: 645, fy: 123, w: 169, h: 77, room: 3,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'towel', name: 'Полотенце', desc: 'Маленькое полотенце на крючке.', fx: 521, fy: 32, w: 20, h: 55, room: 3,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'washbasin', name: 'Раковина', desc: 'Раковина с зеркалом над ней.', fx: 715, fy: 517, w: 30, h: 94, room: 3,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'hair', name: 'Волосы', desc: 'Длинные волосы на раковине. Вероятно, принадлежат жертве.', fx: 700, fy: 500,
        w: 30, h: 20, room: 3, isEvidence: true, collected: false, hasItem: true, visible: true, parentId: 'washbasin' },
    { id: 'cabinet', name: 'Шкафчик', desc: 'Маленький шкафчик с полотенцами.', fx: 710, fy: 420, w: 40, h: 20, room: 3,
        isEvidence: false, collected: false, hasItem: false, visible: true },
    { id: 'gloves', name: 'Перчатки', desc: 'Чистые перчатки. Вы нашли их в шкафчике.', fx: 710, fy: 420, w: 40, h: 20,
        room: 3, isEvidence: false, collected: false, hasItem: true, visible: false, hiddenIn: 'cabinet' },
];

// ================================================================
// 9. ДВЕРИ
// ================================================================
const doorsData = [
    { from: 0, to: 1, x: 61, y: 238, w: 8, h: 40, sx: 715, sy: 238, label: 3 },
    { from: 0, to: -1, x: 723, y: 448, w: 8, h: 33, sx: 710, sy: 464, label: 4 },
    { from: 1, to: 0, x: 723, y: 217, w: 8, h: 43, sx: 70, sy: 258, label: 3 },
    { from: 1, to: 2, x: 61, y: 399, w: 8, h: 33, sx: 715, sy: 465, label: 3 },
    { from: 2, to: 3, x: 60, y: 273, w: 8, h: 20, sx: 715, sy: 236, label: 3 },
    { from: 2, to: 1, x: 723, y: 448, w: 8, h: 35, sx: 70, sy: 415, label: 3 },
    { from: 3, to: 2, x: 724, y: 215, w: 8, h: 42, sx: 70, sy: 283, label: 3 },
    { from: 3, to: -2, x: 66, y: 392, w: 8, h: 35, sx: 76, sy: 409, label: 3, locked: true },
];

// ================================================================
// 10. РАЗМЕРЫ
// ================================================================
const PLAYER_W = 48;
const PLAYER_H = 92;
const PLAYER_R = 6;
const INTERACT_R = 45;
const PANIC_TIME = 20;
const ESCAPE_TIME = 7;

// ================================================================
// 11. СОСТОЯНИЕ
// ================================================================
let room = 0;
let player = { x: 710, y: 464, dir: 0 };
let objects = JSON.parse(JSON.stringify(objectsData));
let doors = JSON.parse(JSON.stringify(doorsData));
let inventory = [];
const MAX_INV = 5;

let dialogActive = false;
let currentObject = null;
let dialogStep = 'description';
let isPaused = false;
let isPanic = false;
let panicTimer = 0;
let roomTimer = 0;
let gameOver = false;
let gameStarted = false;
let introDialogActive = false;

let fullImageVisible = false;
let fullImageKey = null;
let photoCollected = false;

let mirrorAnimating = false;
let mirrorFrame = 0;
let mirrorTimer = 0;
const mirrorInterval = 2;

// ================================================================
// 12. СТОЛКНОВЕНИЯ
// ================================================================
function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1,
        dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function rectCollide(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
    return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

function getObjectRect(obj) {
    return { x1: obj.fx - obj.w / 2, y1: obj.fy - obj.h / 2, x2: obj.fx + obj.w / 2, y2: obj.fy + obj.h / 2 };
}

function isCollidingWithWall(px, py, radius) {
    for (let wall of walls) {
        if (pointToSegmentDist(px, py, wall.x1, wall.y1, wall.x2, wall.y2) < radius) return true;
    }
    return false;
}

function isCollidingWithObject(px, py, radius) {
    const obs = objects.filter(o => o.room === room && o.visible && !(o.collected && o.hasItem));
    for (let obj of obs) {
        const rect = getObjectRect(obj);
        if (rectCollide(px - radius, py - radius, px + radius, py + radius,
                rect.x1 - radius, rect.y1 - radius, rect.x2 + radius, rect.y2 + radius)) return true;
    }
    return false;
}

function canMove(x, y, radius) {
    if (x < 0 || x > CW || y < 0 || y > CH) return false;
    if (isCollidingWithWall(x, y, radius)) return false;
    if (isCollidingWithObject(x, y, radius)) return false;
    return true;
}

// ================================================================
// 13. ТОЧКА ВЗАИМОДЕЙСТВИЯ
// ================================================================
function getInteractPoint() {
    return { x: player.x, y: player.y - 30 };
}

function isTouchingObject(obj, px, py) {
    const rect = getObjectRect(obj);
    const r = INTERACT_R;
    const expanded = {
        x1: rect.x1 - r,
        y1: rect.y1 - r,
        x2: rect.x2 + r,
        y2: rect.y2 + r
    };
    return (px >= expanded.x1 && px <= expanded.x2 &&
        py >= expanded.y1 && py <= expanded.y2);
}

function findTouchingObject(px, py) {
    const point = getInteractPoint();
    const checkX = point.x;
    const checkY = point.y;

    for (let obj of objects) {
        if (obj.room !== room) continue;
        if (obj.collected && obj.hasItem) continue;
        if (!obj.visible) continue;
        if (isTouchingObject(obj, checkX, checkY)) {
            const childItem = objects.find(o =>
                o.parentId === obj.id &&
                o.room === room &&
                !o.collected &&
                o.hasItem
            );
            if (childItem) return childItem;
            const hiddenItem = objects.find(o =>
                o.hiddenIn === obj.id &&
                o.room === room &&
                !o.collected &&
                o.hasItem
            );
            if (hiddenItem) return hiddenItem;
            return obj;
        }
    }

    for (let obj of objects) {
        if (obj.room !== room) continue;
        if (obj.collected && obj.hasItem) continue;
        if (obj.visible) continue;
        if (obj.hiddenIn) continue;
        if (isTouchingObject(obj, checkX, checkY)) {
            return obj;
        }
    }

    return null;
}

// ================================================================
// 14. ФОТО
// ================================================================
function showFullImage(key) {
    fullImageVisible = true;
    fullImageKey = key;
    const img = images[key];
    if (img) {
        ctx.clearRect(0, 0, CW, CH);
        ctx.drawImage(img, 0, 0, CW, CH);
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.font = '14px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('🖱️ Нажмите ЛКМ / тап для продолжения', CW / 2, CH - 20);
    }
}

function hideFullImage() {
    fullImageVisible = false;
    fullImageKey = null;
    render();
    if (currentObject && currentObject.id === 'photo') {
        photoCollected = true;
        showDialog('📸 Фотография', 'На фото — убийца и жертва вместе. Это доказывает, что они были знакомы.');
    }
}

// ================================================================
// 15. ЗЕРКАЛО
// ================================================================
function startMirrorAnimation() {
    if (mirrorAnimating) return;
    mirrorAnimating = true;
    mirrorFrame = 0;
    mirrorTimer = 0;
    dialogActive = true;
    document.getElementById('pause-btn').style.display = 'none';
    document.getElementById('inventory').style.display = 'none';
    document.getElementById('panic-text').classList.remove('show');

    stopBackgroundMusic();
    playMirrorAmbient();
}

function drawMirrorAnimation() {
    if (!mirrorAnimating) return;
    const frameIndex = Math.min(mirrorFrame, 12);
    const img = images.mirrorFrames[frameIndex];
    if (img) {
        ctx.drawImage(img, 0, 0, CW, CH);
    }
}

function updateMirrorAnimation(deltaTime) {
    if (!mirrorAnimating) return;
    mirrorTimer += deltaTime;
    if (mirrorTimer >= mirrorInterval) {
        mirrorTimer = 0;
        mirrorFrame++;
        if (mirrorFrame >= 13) {
            mirrorAnimating = false;
            dialogActive = false;
            document.getElementById('inventory').style.display = 'flex';
            stopMirrorAmbient();
            if (!gameOver) {
                startBackgroundMusic();
            }
            showFinalScreen('mir');
            return;
        }
        if (mirrorFrame === 9 || mirrorFrame === 10 || mirrorFrame === 11) {
            playGlassBreak();
        }
        render();
    }
}

// ================================================================
// 16. ПРОВЕРКА ЗАПОЛНЕННОСТИ ИНВЕНТАРЯ
// ================================================================
function checkInventoryFull() {
    if (inventory.length < MAX_INV) return false;

    let correct = 0;
    let wrong = 0;

    for (let id of inventory) {
        const item = objects.find(o => o.id === id);
        if (item && item.isEvidence) {
            correct++;
        } else {
            wrong++;
        }
    }

    if (correct === 5 && wrong === 0) {
        showFinalScreen('win1');
    } else if (correct > 0 && wrong > 0) {
        showFinalScreen('win2');
    } else if (correct === 0 && wrong === 5) {
        showFinalScreen('win3');
    }

    return true;
}

// ================================================================
// 17. ФИНАЛЬНЫЙ ЭКРАН
// ================================================================
function showFinalScreen(imageKey) {
    gameOver = true;
    dialogActive = false;
    isPaused = false;
    mirrorAnimating = false;
    fullImageVisible = false;
    document.getElementById('pause-btn').style.display = 'none';
    document.getElementById('inventory').style.display = 'none';
    document.getElementById('panic-text').classList.remove('show');
    document.getElementById('dialog').style.display = 'none';
    document.getElementById('choice').style.display = 'none';

    stopMirrorAmbient();
    stopBackgroundMusic();

    const img = images[imageKey];
    if (img) {
        ctx.clearRect(0, 0, CW, CH);
        ctx.drawImage(img, 0, 0, CW, CH);
    }

    const oldBtn = document.querySelector('.final-btn');
    if (oldBtn) oldBtn.remove();

    const btn = document.createElement('button');
    btn.className = 'final-btn';
    btn.textContent = '🏠 В ГЛАВНОЕ МЕНЮ';
    btn.style.cssText = `
        position: absolute;
        bottom: 60px;
        left: 50%;
        transform: translateX(-50%);
        padding: 14px 40px;
        font: 20px 'Courier New', monospace;
        background: rgba(20,15,10,0.9);
        color: #ffaa44;
        border: 2px solid #ffaa44;
        border-radius: 10px;
        cursor: pointer;
        z-index: 200;
        transition: 0.3s;
        letter-spacing: 2px;
    `;
    btn.onmouseover = () => { btn.style.background = '#ffaa44';
        btn.style.color = '#1a1008'; };
    btn.onmouseout = () => { btn.style.background = 'rgba(20,15,10,0.9)';
        btn.style.color = '#ffaa44'; };
    btn.onclick = () => {
        btn.remove();
        goToMainMenu();
    };
    document.body.appendChild(btn);
}

// ================================================================
// 18. ВОЗВРАТ В ГЛАВНОЕ МЕНЮ
// ================================================================
function goToMainMenu() {
    gameStarted = false;
    gameOver = false;
    room = 0;
    player.x = 710;
    player.y = 464;
    roomTimer = 0;
    isPanic = false;
    panicTimer = 0;
    mirrorAnimating = false;
    fullImageVisible = false;
    photoCollected = false;
    inventory = [];
    objects = JSON.parse(JSON.stringify(objectsData));
    document.getElementById('menu').style.display = 'flex';
    document.getElementById('pause-btn').style.display = 'none';
    document.getElementById('inventory').style.display = 'none';
    document.getElementById('panic-text').classList.remove('show');
    const btns = document.querySelectorAll('.final-btn');
    btns.forEach(btn => btn.remove());

    stopMirrorAmbient();
    stopBackgroundMusic();

    updateInventory();
    render();
}

// ================================================================
// 19. UI
// ================================================================
const dOverlay = document.getElementById('dialog');
const dTitle = document.getElementById('d-title');
const dDesc = document.getElementById('d-desc');

const cOverlay = document.getElementById('choice');
const cTitle = document.getElementById('c-title');
const cDesc = document.getElementById('c-desc');
const cYes = document.getElementById('c-yes');
const cNo = document.getElementById('c-no');

const slots = document.querySelectorAll('.slot');

function showDialog(title, desc) {
    dTitle.textContent = title;
    dDesc.textContent = desc;
    dOverlay.style.display = 'block';
    dialogActive = true;
    dialogStep = 'description';
    isPanic = false;
    document.getElementById('panic-text').classList.remove('show');
}

function closeDialog() {
    dOverlay.style.display = 'none';
    dialogActive = false;
    dialogStep = 'description';
    if (roomTimer >= PANIC_TIME) {
        isPanic = true;
        document.getElementById('panic-text').classList.add('show');
    }
}

function showChoice(title, desc, onYes, onNo) {
    cTitle.textContent = title;
    cDesc.textContent = desc;
    cYes.onclick = () => { cOverlay.style.display = 'none';
        dialogActive = false;
        onYes(); };
    cNo.onclick = () => { cOverlay.style.display = 'none';
        dialogActive = false;
        onNo(); };
    cOverlay.style.display = 'block';
    dialogActive = true;
    dialogStep = 'choice';
}

function updateInventory() {
    slots.forEach((slot, i) => {
        slot.innerHTML = '';
        slot.className = 'slot';
        if (i < inventory.length) {
            const id = inventory[i];
            const img = images.items[id];
            if (img) {
                slot.classList.add('has-item');
                const el = document.createElement('img');
                el.src = img.src;
                el.alt = id;
                slot.appendChild(el);
            }
        } else {
            slot.textContent = '—';
        }
    });
}

// ================================================================
// 20. ВЗАИМОДЕЙСТВИЕ
// ================================================================
function interact() {
    if (dialogActive || isPaused || gameOver) return;

    const point = getInteractPoint();
    const px = point.x;
    const py = point.y;

    const obj = findTouchingObject(px, py);
    if (obj) {
        currentObject = obj;

        if (obj.id === 'photo') {
            showFullImage('fotoFull');
            return;
        }

        if (obj.id === 'piano') {
            playPianoSound();
            showDialog('🎹 Пианино', 'Вы нажали на клавишу. Раздался звук...');
            return;
        }

        if (obj.isMirror) {
            if (photoCollected) {
                startMirrorAnimation();
            } else {
                showDialog('🪞 Зеркало', 'Обычное зеркало. Ничего примечательного.');
            }
            return;
        }

        if (!obj.visible && obj.hasItem) {
            const parent = objects.find(o => o.id === obj.hiddenIn && o.room === room);
            const parentName = parent ? parent.name : 'предмет';
            showDialog(`📦 ${obj.name}`, `Вы обыскали "${parentName}" и нашли: ${obj.desc}`);
            return;
        }

        showDialog(`📦 ${obj.name}`, obj.desc);
        return;
    }

    for (let d of doors) {
        if (d.from !== room) continue;
        const dist = Math.hypot(px - d.x, py - (d.y + d.h / 2));
        if (dist < 30) {
            if (d.locked) {
                showDialog('🔒 Закрыто', 'Дверь заперта. Вы не можете её открыть.');
                setTimeout(closeDialog, 1500);
                return;
            }
            if (d.to === -1) {
                showDialog('🚪 Выход', 'Вы не можете выйти, пока не соберёте все улики!');
                setTimeout(closeDialog, 1500);
                return;
            }
            if (d.to === -2) {
                showDialog('🔒 Закрыто', 'Дверь заперта. Вы не можете её открыть.');
                setTimeout(closeDialog, 1500);
                return;
            }
            room = d.to;
            player.x = d.sx;
            player.y = d.sy;
            roomTimer = 0;
            isPanic = false;
            document.getElementById('panic-text').classList.remove('show');
            render();
            updateInventory();
            return;
        }
    }
}

// ================================================================
// 21. КЛИК / ТАП (С ПОДДЕРЖКОЙ ТЕЛЕФОНА)
// ================================================================
function handleTap(e) {
    // Игнорируем клики по кнопкам меню и другим UI-элементам
    if (e.target.closest('#btn-play')) return;
    if (e.target.closest('#btn-exit')) return;
    if (e.target.closest('#choice')) return;
    if (e.target.closest('#pause-menu')) return;
    if (e.target.closest('#menu')) return;
    if (e.target.closest('#touch-controls')) return;

    if (fullImageVisible) {
        hideFullImage();
        return;
    }

    if (dialogActive) {
        if (dialogStep === 'description') {
            closeDialog();

            if (introDialogActive) {
                introDialogActive = false;
                startGame();
                return;
            }

            if (currentObject && currentObject.hasItem && !currentObject.collected) {
                if (inventory.length >= MAX_INV) {
                    showDialog('⚠️ Инвентарь полон', 'Освободите место.');
                    setTimeout(closeDialog, 1500);
                    return;
                }
                const obj = currentObject;
                showChoice(
                    `📦 ${obj.name}`,
                    `Взять "${obj.name}"?`,
                    () => {
                        obj.collected = true;
                        inventory.push(obj.id);
                        playPickupSound();
                        updateInventory();
                        render();
                        showDialog('✅ Взято!', `"${obj.name}" добавлен.`);
                        setTimeout(closeDialog, 1200);
                        currentObject = null;

                        if (inventory.length === MAX_INV) {
                            checkInventoryFull();
                        }
                    },
                    () => {
                        showDialog('❌ Оставлено', `Вы оставили "${obj.name}".`);
                        setTimeout(closeDialog, 1000);
                        currentObject = null;
                    }
                );
            } else {
                currentObject = null;
            }
        }
    }
}

document.addEventListener('click', handleTap);
document.addEventListener('touchstart', (e) => {
    if (!e.touches) return;
    handleTap(e);
}, { passive: true });

// ================================================================
// 22. ЗАПУСК ИГРЫ
// ================================================================
function startGame() {
    gameStarted = true;
    gameOver = false;
    room = 0;
    player.x = 710;
    player.y = 464;
    roomTimer = 0;
    isPanic = false;
    panicTimer = 0;
    mirrorAnimating = false;
    fullImageVisible = false;
    photoCollected = false;
    document.getElementById('panic-text').classList.remove('show');
    inventory = [];
    objects = JSON.parse(JSON.stringify(objectsData));
    document.getElementById('pause-btn').style.display = 'block';
    document.getElementById('inventory').style.display = 'flex';
    startBackgroundMusic();
    updateInventory();
    render();
}

// ================================================================
// 23. ТЕЛЕФОННЫЕ КНОПКИ
// ================================================================
if (isTouchDevice) {
    const touchKeys = {};

    document.querySelectorAll('#touch-controls [data-key]').forEach(btn => {
        const key = btn.dataset.key;

        const startPress = (e) => {
            e.preventDefault();
            touchKeys[key] = true;
        };
        const endPress = (e) => {
            e.preventDefault();
            touchKeys[key] = false;
        };

        btn.addEventListener('touchstart', startPress, { passive: false });
        btn.addEventListener('touchend', endPress, { passive: false });
        btn.addEventListener('touchcancel', endPress, { passive: false });
        btn.addEventListener('mousedown', startPress);
        btn.addEventListener('mouseup', endPress);
        btn.addEventListener('mouseleave', endPress);
    });

    document.getElementById('touch-interact').addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!dialogActive && !isPaused && !gameOver && !mirrorAnimating) {
            interact();
        }
    }, { passive: false });

    const origKeys = keys;
    setInterval(() => {
        for (let k in touchKeys) {
            if (touchKeys[k]) {
                origKeys[k] = true;
            } else {
                origKeys[k] = touchKeys[k];
            }
        }
    }, 50);
}

// ================================================================
// 24. КЛАВИАТУРА
// ================================================================
const keys = {};

document.addEventListener('keydown', (e) => {
    const key = e.key;

    if (key === 'e' || key === 'E' || key === 'у' || key === 'У') {
        e.preventDefault();
        if (!dialogActive && !isPaused && !gameOver && !mirrorAnimating) {
            interact();
        }
        return;
    }

    if (key === 'Escape') {
        togglePause();
        return;
    }

    if (key === 'w' || key === 'W' || key === 'ц' || key === 'Ц') keys['w'] = true;
    if (key === 'a' || key === 'A' || key === 'ф' || key === 'Ф') keys['a'] = true;
    if (key === 's' || key === 'S' || key === 'ы' || key === 'Ы') keys['s'] = true;
    if (key === 'd' || key === 'D' || key === 'в' || key === 'В') keys['d'] = true;
});

document.addEventListener('keyup', (e) => {
    const key = e.key;
    if (key === 'w' || key === 'W' || key === 'ц' || key === 'Ц') keys['w'] = false;
    if (key === 'a' || key === 'A' || key === 'ф' || key === 'Ф') keys['a'] = false;
    if (key === 's' || key === 'S' || key === 'ы' || key === 'Ы') keys['s'] = false;
    if (key === 'd' || key === 'D' || key === 'в' || key === 'В') keys['d'] = false;
});

// ================================================================
// 25. ПАУЗА
// ================================================================
function togglePause() {
    if (!gameStarted || gameOver) return;
    isPaused = !isPaused;
    document.getElementById('pause-menu').classList.toggle('show', isPaused);
    document.getElementById('pause-btn').textContent = isPaused ? '▶' : '⏸';

    if (isPaused) {
        stopBackgroundMusic();
        stopMirrorAmbient();
    } else {
        if (!mirrorAnimating) {
            startBackgroundMusic();
        }
    }
}

document.getElementById('pause-btn').addEventListener('click', togglePause);
document.getElementById('pause-resume').addEventListener('click', togglePause);

document.getElementById('pause-exit').addEventListener('click', () => {
    isPaused = false;
    document.getElementById('pause-menu').classList.remove('show');
    document.getElementById('pause-btn').textContent = '⏸';
    document.getElementById('menu').style.display = 'flex';
    document.getElementById('pause-btn').style.display = 'none';
    document.getElementById('inventory').style.display = 'none';
    gameStarted = false;
    gameOver = false;
    room = 0;
    player.x = 710;
    player.y = 464;
    roomTimer = 0;
    isPanic = false;
    mirrorAnimating = false;
    fullImageVisible = false;
    photoCollected = false;
    document.getElementById('panic-text').classList.remove('show');
    inventory = [];
    objects = JSON.parse(JSON.stringify(objectsData));

    stopMirrorAmbient();
    stopBackgroundMusic();

    updateInventory();
    render();
});

// ================================================================
// 26. ДВИЖЕНИЕ
// ================================================================
function movePlayer() {
    if (dialogActive || isPaused || gameOver || !gameStarted || mirrorAnimating) return;

    const speed = 2.5;
    let dx = 0,
        dy = 0,
        nd = player.dir;

    if (keys['w']) { dy = -speed;
        nd = 1; }
    if (keys['s']) { dy = speed;
        nd = 0; }
    if (keys['a']) { dx = -speed;
        nd = 2; }
    if (keys['d']) { dx = speed;
        nd = 3; }

    if (dx && dy) { dx *= 0.707;
        dy *= 0.707; }

    if (dx || dy) {
        player.dir = nd;
        const newX = player.x + dx;
        if (canMove(newX, player.y, PLAYER_R)) player.x = newX;
        else if (canMove(player.x + dx * 0.5, player.y, PLAYER_R)) player.x += dx * 0.5;

        const newY = player.y + dy;
        if (canMove(player.x, newY, PLAYER_R)) player.y = newY;
        else if (canMove(player.x, player.y + dy * 0.5, PLAYER_R)) player.y += dy * 0.5;

        if (!isPanic) {
            roomTimer += 1 / 60;
            if (roomTimer >= PANIC_TIME) {
                isPanic = true;
                document.getElementById('panic-text').classList.add('show');
                playPanicSound();
            }
        } else {
            panicTimer += 1 / 60;
            if (panicTimer >= ESCAPE_TIME) {
                showFinalScreen('win4');
                return;
            }
        }

        render();
        updateInventory();
    }
}

// ================================================================
// 27. ОТРИСОВКА
// ================================================================
function render() {
    ctx.clearRect(0, 0, CW, CH);

    if (mirrorAnimating) {
        drawMirrorAnimation();
        return;
    }

    if (fullImageVisible) {
        const img = images[fullImageKey];
        if (img) {
            ctx.drawImage(img, 0, 0, CW, CH);
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.font = '14px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText('🖱️ Нажмите ЛКМ / тап для продолжения', CW / 2, CH - 20);
        }
        return;
    }

    const bg = images.rooms[['livingroom', 'kitchen', 'bedroom', 'bathroom'][room]];
    if (bg) ctx.drawImage(bg, 0, 0, CW, CH);
    else { ctx.fillStyle = '#1a1008';
        ctx.fillRect(0, 0, CW, CH); }

    for (let obj of objects) {
        if (obj.room !== room) continue;
        if (obj.collected && obj.hasItem) continue;
        if (!obj.visible) continue;

        const rect = getObjectRect(obj);

        if (obj.hasItem && !obj.collected) {
            const img = images.items[obj.id];
            const offsetY = obj.iconOffsetY || 0;
            if (img) {
                ctx.drawImage(img, obj.fx - 16, obj.fy - 16 + offsetY, 32, 32);
            }
        }
    }

    if (room === 2) {
        const mirrorObj = objects.find(o => o.id === 'mirror_bad' && o.room === 2);
        if (mirrorObj && mirrorObj.visible) {
            ctx.fillStyle = 'rgba(170,68,255,0.15)';
            ctx.strokeStyle = 'rgba(170,68,255,0.3)';
            ctx.lineWidth = 2;
            const r = getObjectRect(mirrorObj);
            ctx.fillRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
            ctx.strokeRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
            ctx.fillStyle = 'rgba(170,68,255,0.1)';
            ctx.font = '30px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🪞', mirrorObj.fx, mirrorObj.fy + 5);
        }
    }

    const dirMap = ['down', 'up', 'left', 'right'];
    const pImg = images.player[dirMap[player.dir] || 'down'];
    const dx = player.x - PLAYER_W / 2,
        dy = player.y - PLAYER_H;
    if (pImg) ctx.drawImage(pImg, dx, dy, PLAYER_W, PLAYER_H);
    else {
        ctx.fillStyle = '#4a8acc';
        ctx.fillRect(dx, dy, PLAYER_W, PLAYER_H);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.strokeRect(dx, dy, PLAYER_W, PLAYER_H);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`📍 ${Math.round(player.x)}, ${Math.round(player.y)}`, 10, 10);
    ctx.fillText(`🏠 ${ROOMS[room]}`, 10, 26);
    ctx.fillText(`⌛ ${Math.round(roomTimer)}/${PANIC_TIME}с`, 10, 42);

    if (isPanic && !dialogActive) {
        const intensity = Math.min(1, panicTimer / ESCAPE_TIME);
        const grad = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.15, CW / 2, CH / 2, CH * 0.9);
        grad.addColorStop(0, `rgba(0,0,0,${0.05 * intensity})`);
        grad.addColorStop(0.5, `rgba(0,0,0,${0.3 * intensity})`);
        grad.addColorStop(1, `rgba(0,0,0,${0.8 * intensity})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CW, CH);
    }
}

// ================================================================
// 28. МЕНЮ (С ПОДДЕРЖКОЙ ТЕЛЕФОНА)
// ================================================================
function startGameHandler(e) {
    e.preventDefault();
    initAudio();
    document.getElementById('menu').style.display = 'none';
    introDialogActive = true;
    showDialog(
        '🕵️ СБОРЩИК УЛИК',
        'Управление:\nWASD / ЦФЫВ — ходьба\nE / У — взаимодействие\nЛКМ / тап — продолжить\n\n"Я найду в его доме улики,\nи он поплатится за убийство"'
    );
}

const playBtn = document.getElementById('btn-play');
playBtn.addEventListener('click', startGameHandler);
playBtn.addEventListener('touchstart', startGameHandler, { passive: false });

const exitBtn = document.getElementById('btn-exit');
function exitHandler(e) {
    e.preventDefault();
    if (confirm('Выйти из игры?')) {
        window.close();
    }
}
exitBtn.addEventListener('click', exitHandler);
exitBtn.addEventListener('touchstart', exitHandler, { passive: false });

// ================================================================
// 29. ЗАПУСК
// ================================================================
let lastTime = 0;

loadAll().then(() => {
    render();
    updateInventory();
    console.log('✅ Игра загружена!');
    if (isTouchDevice) {
        console.log('📱 Режим телефона: кнопки управления + тап по экрану');
    } else {
        console.log('💻 Режим компьютера: WASD + E + ЛКМ');
    }
});

function gameLoop(timestamp) {
    const deltaTime = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    if (mirrorAnimating) {
        updateMirrorAnimation(deltaTime);
    }

    movePlayer();
    requestAnimationFrame(gameLoop);
}

gameLoop(0);