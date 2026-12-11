// Boids 鸟群：每只鸟只看附近的邻居，遵守三条规则——分离、对齐、聚集
import { openDemo, chips, pointerPos } from './demoKit.js';

const RADIUS = 55;         // 能看到邻居的距离
const TOO_CLOSE = 22;      // 小于这个距离就要躲开
const FEAR = 130;          // 捕食者的威慑半径
const MAX_SPEED = 4.2;
const MIN_SPEED = 2;

const PRESETS = {
    flock: { label: '编队飞行', sep: 1.4, ali: 1.2, coh: 0.9,
        text: '三条规则都开启：没有领队，鸟群却自己排出整齐的队形。' },
    chaos: { label: '各飞各的', sep: 0.4, ali: 0, coh: 0,
        text: '关掉对齐和聚集，只剩互相躲避：一片混乱。慢慢把“对齐”拉高，看秩序出现。' },
    school: { label: '紧密鱼群', sep: 0.9, ali: 0.8, coh: 2.2,
        text: '聚集力很强：缩成几个翻滚的鱼团。' },
    stream: { label: '平行洪流', sep: 1.2, ali: 2.8, coh: 0.3,
        text: '对齐力很强：很快所有个体朝同一个方向流动。' },
    swarm: { label: '蚊群', sep: 2.6, ali: 0, coh: 1.8,
        text: '想靠近又嫌挤、方向互不配合：像一团嗡嗡打转的蚊子。' }
};

// 纯计算部分
function createBoid(w, h) {
    const a = Math.random() * Math.PI * 2;
    return { x: Math.random() * w, y: Math.random() * h, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3 };
}

function stepBoids(boids, weights, w, h, predator, obstacles) {
    // 按视野大小分桶，只和相邻桶里的鸟比较
    const cols = Math.ceil(w / RADIUS), rows = Math.ceil(h / RADIUS);
    const buckets = Array.from({ length: cols * rows }, () => []);
    const cell = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v / RADIUS)));
    for (const b of boids) buckets[cell(b.y, rows) * cols + cell(b.x, cols)].push(b);

    for (const b of boids) {
        let n = 0, avx = 0, avy = 0, cx = 0, cy = 0, sx = 0, sy = 0;
        const bx = cell(b.x, cols), by = cell(b.y, rows);
        for (let j = Math.max(0, by - 1); j <= Math.min(rows - 1, by + 1); j++) {
            for (let i = Math.max(0, bx - 1); i <= Math.min(cols - 1, bx + 1); i++) {
                for (const o of buckets[j * cols + i]) {
                    if (o === b) continue;
                    const dx = o.x - b.x, dy = o.y - b.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 > RADIUS * RADIUS) continue;
                    n++;
                    avx += o.vx;
                    avy += o.vy;
                    cx += dx;
                    cy += dy;
                    if (d2 < TOO_CLOSE * TOO_CLOSE) {
                        const d = Math.sqrt(d2) || 1;
                        sx -= dx / d * (1 - d / TOO_CLOSE);
                        sy -= dy / d * (1 - d / TOO_CLOSE);
                    }
                }
            }
        }
        let ax = sx * weights.sep * 0.45;
        let ay = sy * weights.sep * 0.45;
        if (n) {
            ax += (avx / n - b.vx) * weights.ali * 0.05 + (cx / n) * weights.coh * 0.004;
            ay += (avy / n - b.vy) * weights.ali * 0.05 + (cy / n) * weights.coh * 0.004;
        }
        if (predator) {
            const dx = b.x - predator.x, dy = b.y - predator.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d < FEAR) {
                ax += dx / d * (1 - d / FEAR) * 1.8;
                ay += dy / d * (1 - d / FEAR) * 1.8;
            }
        }
        for (const o of obstacles) {
            // 看向前方，提前绕开
            const dx = b.x + b.vx * 8 - o.x, dy = b.y + b.vy * 8 - o.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d < o.r + 20) {
                ax += dx / d * (1 - d / (o.r + 20)) * 2.2;
                ay += dy / d * (1 - d / (o.r + 20)) * 2.2;
            }
        }
        // 随机扰动：对齐越弱越明显，这样关掉对齐后队形会真的散开
        const noise = 0.8 / (1 + 6 * weights.ali);
        b.vx += ax + (Math.random() - 0.5) * noise;
        b.vy += ay + (Math.random() - 0.5) * noise;
    }

    for (const b of boids) {
        const speed = Math.hypot(b.vx, b.vy) || 1;
        const scared = predator && Math.hypot(b.x - predator.x, b.y - predator.y) < FEAR;
        const max = scared ? MAX_SPEED * 1.6 : MAX_SPEED;
        const k = Math.min(max, Math.max(MIN_SPEED, speed)) / speed;
        b.vx *= k;
        b.vy *= k;
        b.x = (b.x + b.vx + w) % w;
        b.y = (b.y + b.vy + h) % h;
        // 障碍是实心的：撞进去的推回边缘
        for (const o of obstacles) {
            const dx = b.x - o.x, dy = b.y - o.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d < o.r) {
                b.x = o.x + dx / d * o.r;
                b.y = o.y + dy / d * o.r;
            }
        }
    }
}

// 整齐度：所有个体朝向的平均值长度，0 = 完全杂乱，1 = 完全一致
function alignment(boids) {
    let x = 0, y = 0;
    for (const b of boids) {
        const s = Math.hypot(b.vx, b.vy) || 1;
        x += b.vx / s;
        y += b.vy / s;
    }
    return Math.hypot(x, y) / boids.length;
}

function startBoids(canvas, ctx) {
    const slider = (role, label, max, step) =>
        `<label class="ant-speed">${label} <input type="range" min="${step === 10 ? 50 : 0}" max="${max}" step="${step}" data-role="${role}"> <output data-role="${role}Text"></output></label>`;
    const demo = openDemo(canvas, `
        <div class="ant-row"><span class="ant-label">场景</span><span class="ant-chips" data-role="presets"></span></div>
        <p class="ant-text" data-role="text"></p>
        <div class="ant-row">${slider('sep', '分离', 3, 0.1)}${slider('ali', '对齐', 3, 0.1)}${slider('coh', '聚集', 3, 0.1)}${slider('count', '数量', 800, 10)}</div>
        <div class="ant-row">
            <span class="ant-label">点画面</span><span class="ant-chips" data-role="modes"></span>
            <button type="button" data-role="clear">清除障碍</button>
        </div>
        <div class="ant-row ant-status"><span data-role="status"></span></div>`);
    const el = demo.el;
    const { width: w, height: h } = canvas;

    const boids = [];
    let obstacles = [];
    let predator = null;
    let mode = 'predator';
    const weights = {};

    function setCount(n) {
        while (boids.length < n) boids.push(createBoid(w, h));
        boids.length = n;
        el('count').value = n;
        el('countText').textContent = n;
    }

    function setWeight(key, v) {
        weights[key] = v;
        el(key).value = v;
        el(`${key}Text`).textContent = v.toFixed(1);
    }

    function pickPreset(key) {
        chips(el('presets'), Object.entries(PRESETS).map(([k, p]) => [k, p.label]), key, pickPreset);
        el('text').textContent = PRESETS[key].text;
        ['sep', 'ali', 'coh'].forEach(k => setWeight(k, PRESETS[key][k]));
    }

    function pickMode(next) {
        mode = next;
        predator = null;
        chips(el('modes'), [['predator', '🦅 放出老鹰'], ['obstacle', '🪨 放障碍']], mode, pickMode);
    }

    ['sep', 'ali', 'coh'].forEach(k => {
        el(k).oninput = e => {
            setWeight(k, Number(e.target.value));
            chips(el('presets'), Object.entries(PRESETS).map(([key, p]) => [key, p.label]), null, pickPreset);
        };
    });
    el('count').oninput = e => setCount(Number(e.target.value));
    el('clear').onclick = () => { obstacles = []; };

    canvas.onpointerdown = e => {
        e.preventDefault();
        const p = pointerPos(canvas, e);
        if (mode === 'obstacle') obstacles.push({ ...p, r: 38 });
        else predator = p;
    };
    canvas.onpointermove = e => {
        if (mode === 'predator') predator = pointerPos(canvas, e);
    };
    canvas.onpointerleave = canvas.onpointercancel = () => { predator = null; };
    canvas.onpointerup = e => { if (e.pointerType !== 'mouse') predator = null; };

    pickPreset('flock');
    pickMode(mode);
    setCount(window.innerWidth < 900 ? 250 : 400);
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, w, h);

    let frames = 0;
    demo.loop(() => {
        stepBoids(boids, weights, w, h, predator, obstacles);
        // 半透明覆盖上一帧，留下拖尾
        ctx.fillStyle = 'rgba(4, 16, 31, 0.28)';
        ctx.fillRect(0, 0, w, h);
        for (const b of boids) {
            const a = Math.atan2(b.vy, b.vx);
            const c = Math.cos(a), s = Math.sin(a);
            // 颜色表示飞行方向：队形一致时全体同色
            ctx.fillStyle = `hsl(${Math.round(a * 180 / Math.PI + 360) % 360}, 90%, 66%)`;
            ctx.beginPath();
            ctx.moveTo(b.x + c * 8, b.y + s * 8);
            ctx.lineTo(b.x - c * 5 - s * 4, b.y - s * 5 + c * 4);
            ctx.lineTo(b.x - c * 5 + s * 4, b.y - s * 5 - c * 4);
            ctx.fill();
        }
        for (const o of obstacles) {
            ctx.beginPath();
            ctx.arc(o.x, o.y, o.r - 4, 0, Math.PI * 2);
            ctx.fillStyle = '#475569';
            ctx.fill();
        }
        if (predator) {
            ctx.font = '38px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🦅', predator.x, predator.y);
        }
        if (frames++ % 15 === 0) {
            el('status').textContent = `${boids.length} 只 ｜ 整齐度 ${Math.round(alignment(boids) * 100)}%（颜色代表飞行方向）`;
        }
    });
}

export { startBoids, stepBoids, createBoid, alignment, PRESETS };
