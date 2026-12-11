// Gray-Scott 反应扩散
// 两种化学物质 U、V：U 不断补入（速率 F），V 不断移走（速率 F + k），
// 反应 U + 2V → 3V 让 V 自我复制。两者扩散快慢不同，于是长出斑纹。
import { openDemo, chips, pointerPos } from './demoKit.js';

const W = 270, H = 210;            // 计算网格（与画布 900×700 同比例）
const DU = 1.0, DV = 0.5;

const PRESETS = {
    coral: { label: '珊瑚', F: 0.0545, k: 0.062, text: '从种子向外分枝蔓延，长成珊瑚礁一样的结构。' },
    mitosis: { label: '细胞分裂', F: 0.0367, k: 0.0649, text: '一个斑点拉长、掐断、变成两个，不断分裂直到铺满。' },
    spots: { label: '斑点', F: 0.030, k: 0.062, text: '稳定的圆斑彼此保持距离，像豹纹。' },
    maze: { label: '迷宫', F: 0.029, k: 0.057, text: '条纹弯弯绕绕填满平面，像指纹或脑珊瑚。' },
    worms: { label: '蠕虫', F: 0.058, k: 0.065, text: '短短的虫状结构缓慢伸长、拐弯、互相避让。' },
    holes: { label: '气泡', F: 0.039, k: 0.058, text: '反过来：整片被占满，只留下一个个小孔。' },
    chaos: { label: '翻腾', F: 0.026, k: 0.051, text: '图案永远定不下来，不断生成又瓦解。' }
};

// 配色：V 浓度从低到高依次经过这些颜色
const THEMES = {
    ocean: { label: '深海', stops: ['#020617', '#0c4a6e', '#06b6d4', '#a7f3d0', '#fefce8'] },
    lava: { label: '熔岩', stops: ['#0c0202', '#7f1d1d', '#ea580c', '#facc15', '#fffbeb'] },
    neon: { label: '荧光', stops: ['#10002b', '#5a189a', '#f72585', '#4cc9f0', '#f0fff1'] },
    skin: { label: '兽皮', stops: ['#f5deb3', '#d4a15a', '#8b5a2b', '#3b2313', '#120a04'] }
};

function buildLut(stops) {
    const rgb = stops.map(s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)));
    const lut = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        const t = i / 255 * (rgb.length - 1);
        const j = Math.min(Math.floor(t), rgb.length - 2);
        const [r, g, b] = rgb[j].map((v, c) => Math.round(v + (rgb[j + 1][c] - v) * (t - j)));
        lut[i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
    }
    return lut;
}

// 纯计算部分
class GrayScott {
    constructor() {
        this.u = new Float32Array(W * H).fill(1);
        this.v = new Float32Array(W * H);
        this.u2 = new Float32Array(W * H);
        this.v2 = new Float32Array(W * H);
    }

    // 滴一滴试剂
    drop(cx, cy, r) {
        for (let y = -r; y <= r; y++) {
            for (let x = -r; x <= r; x++) {
                if (x * x + y * y > r * r) continue;
                const i = ((cy + y + H) % H) * W + ((cx + x + W) % W);
                this.u[i] = 0.5;
                this.v[i] = 0.25 + Math.random() * 0.1;
            }
        }
    }

    step(F, k, count) {
        for (let n = 0; n < count; n++) {
            const { u, v, u2, v2 } = this;
            for (let y = 0; y < H; y++) {
                const row = y * W;
                const up = ((y + H - 1) % H) * W;
                const down = ((y + 1) % H) * W;
                for (let x = 0; x < W; x++) {
                    const l = x === 0 ? W - 1 : x - 1;
                    const r = x === W - 1 ? 0 : x + 1;
                    const i = row + x;
                    const a = u[i], b = v[i];
                    const lapU = 0.2 * (u[row + l] + u[row + r] + u[up + x] + u[down + x]) +
                        0.05 * (u[up + l] + u[up + r] + u[down + l] + u[down + r]) - a;
                    const lapV = 0.2 * (v[row + l] + v[row + r] + v[up + x] + v[down + x]) +
                        0.05 * (v[up + l] + v[up + r] + v[down + l] + v[down + r]) - b;
                    const react = a * b * b;
                    u2[i] = a + DU * lapU - react + F * (1 - a);
                    v2[i] = b + DV * lapV + react - (F + k) * b;
                }
            }
            this.u = u2;
            this.v = v2;
            this.u2 = u;
            this.v2 = v;
        }
    }
}

function startGrayScott(canvas, ctx) {
    const demo = openDemo(canvas, `
        <div class="ant-row"><span class="ant-label">花纹</span><span class="ant-chips" data-role="presets"></span></div>
        <p class="ant-text" data-role="text"></p>
        <div class="ant-row">
            <label class="ant-speed">F（补料） <input type="range" min="0.01" max="0.09" step="0.0005" data-role="F"> <output data-role="FText"></output></label>
            <label class="ant-speed">k（移除） <input type="range" min="0.045" max="0.07" step="0.0001" data-role="k"> <output data-role="kText"></output></label>
        </div>
        <div class="ant-row"><span class="ant-label">配色</span><span class="ant-chips" data-role="themes"></span></div>
        <div class="ant-row">
            <button type="button" data-role="play"></button>
            <button type="button" data-role="reset">重新播种</button>
            <button type="button" data-role="clear">清空</button>
            <label class="ant-speed">速度 <input type="range" min="1" max="30" value="12" data-role="speed"></label>
        </div>
        <div class="ant-row ant-status"><span>在画面上点击或拖动，滴入试剂</span></div>`);
    const el = demo.el;

    const small = document.createElement('canvas');
    small.width = W;
    small.height = H;
    const sctx = small.getContext('2d');
    const image = sctx.createImageData(W, H);
    const pixels = new Uint32Array(image.data.buffer);

    let sim, F, k, lut;
    let playing = true;

    function render() {
        const v = sim.v;
        for (let i = 0; i < v.length; i++) pixels[i] = lut[Math.max(0, Math.min(255, v[i] * 640 | 0))];
        sctx.putImageData(image, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
    }

    function seed() {
        sim = new GrayScott();
        sim.drop(W >> 1, H >> 1, 8);
        for (let n = 0; n < 14; n++) {
            sim.drop(Math.floor(Math.random() * W), Math.floor(Math.random() * H), 3 + Math.floor(Math.random() * 4));
        }
        render();
    }

    function setParam(name, value) {
        if (name === 'F') F = value; else k = value;
        el(name).value = value;
        el(`${name}Text`).textContent = value.toFixed(4);
    }

    const presetItems = Object.entries(PRESETS).map(([key, p]) => [key, p.label]);
    function pickPreset(key) {
        chips(el('presets'), presetItems, key, pickPreset);
        el('text').textContent = PRESETS[key].text;
        setParam('F', PRESETS[key].F);
        setParam('k', PRESETS[key].k);
        seed();
    }

    function pickTheme(key) {
        chips(el('themes'), Object.entries(THEMES).map(([n, t]) => [n, t.label]), key, pickTheme);
        lut = buildLut(THEMES[key].stops);
        if (sim) render();
    }

    function updatePlay() {
        el('play').textContent = playing ? '⏸ 暂停' : '▶ 继续';
    }

    // 手动调参时保留现有图案，实时看它变形
    for (const name of ['F', 'k']) {
        el(name).oninput = e => {
            setParam(name, Number(e.target.value));
            chips(el('presets'), presetItems, null, pickPreset);
            el('text').textContent = '自定义参数。很多组合会让图案消失，这时点“重新播种”或换一组数值。';
        };
    }
    el('play').onclick = () => { playing = !playing; updatePlay(); };
    el('reset').onclick = seed;
    el('clear').onclick = () => { sim = new GrayScott(); render(); };

    let pressing = false;
    const dropAt = e => {
        const p = pointerPos(canvas, e);
        sim.drop(Math.floor(p.x / canvas.width * W), Math.floor(p.y / canvas.height * H), 5);
        render();
    };
    canvas.onpointerdown = e => {
        e.preventDefault();
        pressing = true;
        dropAt(e);
    };
    canvas.onpointermove = e => { if (pressing) dropAt(e); };
    canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = () => { pressing = false; };

    pickTheme('ocean');
    pickPreset('coral');
    updatePlay();
    demo.loop(() => {
        if (!playing) return;
        sim.step(F, k, Number(el('speed').value));
        render();
    });
}

export { startGrayScott, GrayScott, PRESETS, W, H };
