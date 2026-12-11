// 兰顿蚂蚁（含多颜色推广）
// 规则串第 i 个字母 = 蚂蚁踩到第 i 种颜色时的转向（R 右转 / L 左转），
// 转向后该格颜色变为下一种，蚂蚁前进一格。经典规则是 RL。

import { openDemo, chips } from './demoKit.js';
import { createGridView, PALETTE } from './gridView.js';

const SIZE = 2048;                 // 网格边长（用大网格近似无限平面）
const DX = [0, 1, 0, -1];          // 朝向：0 上、1 右、2 下、3 左
const DY = [-1, 0, 1, 0];
const HISTORY = 16384;             // 用于识别高速公路的历史长度（须为 2 的幂）

// 现象描述与步数均按本页的模拟方式（全白起步）实测
const RULES = [
    { rule: 'RL', name: '经典蚂蚁', speed: 20, jumps: [500, 9500],
      text: '三个阶段：前几百步是简单对称图案，随后约一万步看似混乱，到第 1 万步左右突然修起一条“高速公路”，每 104 步重复一次，沿对角线一直走下去。' },
    { rule: 'LLR', name: '瞬间上路', speed: 3, jumps: [],
      text: '几乎不经过混沌：不到 100 步就进入周期仅 18 的高速公路。' },
    { rule: 'RLR', name: '持续混沌', speed: 500, jumps: [100000, 1000000],
      text: '混沌增长，跑上百万步也看不到高速公路。它最终会不会出现，目前仍是未解问题。' },
    { rule: 'LLRR', name: '对称生长', speed: 100, jumps: [20000, 1000000],
      text: '完全由 LL、RR 成对组成的规则会反复回到对称形状：图案像一颗不断长大的心 / 蝴蝶，不出现高速公路。' },
    { rule: 'RLLR', name: '循环成对', speed: 200, jumps: [20000, 1000000],
      text: '把规则串首尾相接看，它同样由 RR 和 LL 成对组成，所以也会反复长出对称图案。' },
    { rule: 'LLLR', name: '高速公路族 L³R', speed: 4, jumps: [],
      text: '“若干个 L 加一个 R”这一族很快上路。LLLR 的高速公路周期是 52。可与 LLR、LLLLR 对比。' },
    { rule: 'LLLLR', name: '高速公路族 L⁴R', speed: 4, jumps: [],
      text: '同一族的下一个：周期 68。颜色越多，高速公路的纹理越宽、周期越长。' },
    { rule: 'LLRLRL', name: '无限多公路', speed: 500, jumps: [100000, 1000000],
      text: '理论上已证明它拥有无限多种高速公路（周期 220 + 24n），但那需要特定的初始格局。从全白出发，百万步内看到的仍是混沌。' },
    { rule: 'LLRRRLL', name: '千步上路', speed: 5, jumps: [],
      text: '短暂混沌后，约 1100 步进入周期 120 的高速公路。' },
    { rule: 'LLRLRRLL', name: '晚成的公路', speed: 300, jumps: [105000],
      text: '混沌约 11 万步后，才进入周期 436 的高速公路。点“跳到”按钮直接看转变时刻。' },
    { rule: 'LRRRRRLLR', name: '填充正方形', speed: 500, jumps: [20000, 200000, 1000000],
      text: '一边扩张一边把正方形区域填满纹理。途中会有高速公路冒出来，又撞回正方形里毁掉。' },
    { rule: 'LLRRRLRLRLLR', name: '缠绕公路', speed: 100, jumps: [29000],
      text: '约 3.2 万步后修出一条结构复杂、相互缠绕的高速公路，一个周期长达 1968 步。' },
    { rule: 'RRLLLRLLLRRR', name: '移动三角形', speed: 1000, jumps: [200000, 1000000],
      text: '长出一个填满花纹的三角形，三角形一边长大一边移动。' },
    { rule: 'RRLLLRRRLRRR', name: '百万步瞬态', speed: 1000, jumps: [1150000],
      text: '混沌期极长：约 116 万步后才开始修高速公路（周期 244）。耐心不够就点“跳到”按钮。' }
];

// 纯计算部分（不依赖页面，可单独测试）
class Ant {
    constructor(rule) {
        this.turns = Uint8Array.from(rule, c => (c === 'R' ? 1 : 3));
        this.grid = new Uint8Array(SIZE * SIZE);
        this.x = this.y = SIZE / 2;
        this.dir = 0;
        this.steps = 0;
        this.atEdge = false;
        this.minX = this.maxX = this.x;
        this.minY = this.maxY = this.y;
        this.moves = new Uint8Array(HISTORY);
        this.xs = new Int16Array(HISTORY);
        this.ys = new Int16Array(HISTORY);
    }

    // 走 count 步；onFlip(index, color) 在某格变色时调用
    run(count, onFlip) {
        const { grid, turns, moves, xs, ys } = this;
        const n = turns.length;
        let { x, y, dir, steps } = this;
        for (let k = 0; k < count && !this.atEdge; k++) {
            const i = y * SIZE + x;
            const color = grid[i];
            const next = color + 1 === n ? 0 : color + 1;
            dir = (dir + turns[color]) & 3;
            grid[i] = next;
            if (onFlip) onFlip(i, next);
            const h = steps & (HISTORY - 1);
            moves[h] = color * 4 + dir;
            xs[h] = x;
            ys[h] = y;
            x += DX[dir];
            y += DY[dir];
            steps++;
            if (x < this.minX) this.minX = x; else if (x > this.maxX) this.maxX = x;
            if (y < this.minY) this.minY = y; else if (y > this.maxY) this.maxY = y;
            if (x <= 0 || y <= 0 || x >= SIZE - 1 || y >= SIZE - 1) this.atEdge = true;
        }
        Object.assign(this, { x, y, dir, steps });
    }

    // 若最近的动作序列严格周期重复且在平移，返回 {period, dx, dy}，否则 null
    findHighway() {
        const len = Math.min(this.steps, HISTORY);
        if (len < 2000) return null;
        const mask = HISTORY - 1;
        const rev = new Uint8Array(len);   // 从最新一步倒着排
        for (let k = 0; k < len; k++) rev[k] = this.moves[(this.steps - 1 - k) & mask];
        const fail = new Int32Array(len);  // KMP 前缀函数：长度 k+1 的前缀最小周期为 k+1-fail[k]
        for (let k = 1, j = 0; k < len; k++) {
            while (j && rev[k] !== rev[j]) j = fail[j - 1];
            if (rev[k] === rev[j]) j++;
            fail[k] = j;
        }
        for (let k = len - 1; k >= 1999; k--) {
            const period = k + 1 - fail[k];
            if (k + 1 >= 4 * period) {
                const h = (this.steps - period) & mask;
                const dx = this.x - this.xs[h];
                const dy = this.y - this.ys[h];
                return dx || dy ? { period, dx, dy } : null;
            }
        }
        return null;
    }
}

function startLangtonAnt(canvas, ctx) {
    const demo = openDemo(canvas, `
        <div class="ant-row"><span class="ant-label">颜色数</span><span class="ant-chips" data-role="counts"></span></div>
        <div class="ant-row"><span class="ant-label">规则</span><span class="ant-chips" data-role="rules"></span></div>
        <p class="ant-text" data-role="text"></p>
        <div class="ant-row">
            <button type="button" data-role="play"></button>
            <button type="button" data-role="step">单步</button>
            <button type="button" data-role="reset">重置</button>
            <label class="ant-speed">速度 <input type="range" min="0" max="100" data-role="speed"> <output data-role="speedText"></output></label>
            <span class="ant-chips" data-role="jumps"></span>
        </div>
        <div class="ant-row ant-status"><span data-role="status" aria-live="polite"></span><span class="ant-legend" data-role="legend"></span></div>`);
    const el = demo.el;
    const grid = createGridView(canvas, ctx, SIZE);

    let spec = RULES[0];
    let ant, speed, hadHighway;
    let playing = true;

    // 滑块位置 0–100 ↔ 每帧步数 1–5000（对数刻度）
    const toSpeed = pos => Math.round(Math.pow(5000, pos / 100));
    const toPos = s => Math.round(100 * Math.log(s) / Math.log(5000));

    function setSpeed(s) {
        speed = s;
        el('speed').value = toPos(s);
        el('speedText').textContent = `${s} 步/帧`;
    }

    const onFlip = grid.set;

    function reset() {
        ant = new Ant(spec.rule);
        grid.clear();
        hadHighway = false;
        render();
    }

    function select(next) {
        spec = next;
        const n = spec.rule.length;
        const counts = [...new Set(RULES.map(r => r.rule.length))].sort((a, b) => a - b);
        chips(el('counts'), counts.map(c => [c, `${c} 色`]), n,
            c => select(RULES.find(r => r.rule.length === c)));
        chips(el('rules'), RULES.filter(r => r.rule.length === n).map(r => [r, `${r.rule} · ${r.name}`]), spec, select);
        el('text').textContent = spec.text;
        el('legend').replaceChildren(...[...spec.rule].map((turn, i) => {
            const s = document.createElement('i');
            s.textContent = turn;
            s.style.background = PALETTE[i];
            s.style.color = [0, 4, 5, 7, 9].includes(i) ? '#000' : '#fff';
            return s;
        }));
        chips(el('jumps'), spec.jumps.map(t => [t, `跳到 ${t.toLocaleString()} 步`]), null, jump);
        setSpeed(spec.speed);
        playing = true;
        reset();
        updatePlay();
    }

    function jump(target) {
        if (ant.steps >= target) reset();
        ant.run(target - ant.steps, onFlip);
        render();
    }

    function updatePlay() {
        el('play').textContent = playing ? '⏸ 暂停' : '▶ 继续';
    }

    function toggle() {
        playing = !playing;
        updatePlay();
    }

    function render() {
        grid.draw(ant);

        const highway = ant.findHighway();
        if (highway) hadHighway = true;
        let status = `第 ${ant.steps.toLocaleString()} 步`;
        if (highway) status += ` ｜ 🛣️ 高速公路：周期 ${highway.period}，每周期平移 (${highway.dx}, ${highway.dy})`;
        else if (hadHighway) status += ' ｜ 💥 高速公路中断了';
        if (ant.atEdge) status += ' ｜ 已走到网格边界，请重置';
        el('status').textContent = status;
    }

    el('play').onclick = toggle;
    el('step').onclick = () => {
        playing = false;
        updatePlay();
        ant.run(1, onFlip);
        render();
    };
    el('reset').onclick = reset;
    el('speed').oninput = e => setSpeed(toSpeed(Number(e.target.value)));

    // 点击/触摸画布：暂停 ⇄ 继续（与生命游戏一致）
    canvas.onpointerdown = e => {
        e.preventDefault();
        toggle();
    };

    select(spec);
    demo.loop(() => {
        if (playing && !ant.atEdge) {
            ant.run(speed, onFlip);
            render();
        }
    });
}

export { startLangtonAnt, Ant, RULES, SIZE, HISTORY };
