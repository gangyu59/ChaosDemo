// Turmite（多状态图灵蚂蚁）
// table[状态][脚下颜色] = [写入颜色, 转向, 下一状态]
// 转向编码与 Golly 一致：1 直行、2 右转、4 掉头、8 左转。兰顿蚂蚁就是只有 1 个状态的 Turmite。
import { openDemo, chips } from './demoKit.js';
import { createGridView } from './gridView.js';
import { Ant, SIZE, HISTORY } from './langtonAnt.js';

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const TURN = { 1: 0, 2: 1, 4: 2, 8: 3 };
const TURN_NAME = { 1: '直', 2: '右', 4: '返', 8: '左' };

// 现象与步数均按本页的模拟方式（全白起步）实测
const PRESETS = [
    { name: '条纹矩形', rule: '{{{1,8,1},{1,8,1}},{{1,2,1},{0,1,0}}}', speed: 40,
      text: '一块倾斜的条纹矩形一圈一圈往外长，规整得像织出来的布。' },
    { name: '回纹方框', rule: '{{{1,8,1},{0,2,0}},{{1,1,0},{0,1,0}}}', speed: 60,
      text: '外圈是一层层整齐的回纹，里面却是一团乱码：秩序和混乱同时存在。' },
    { name: '生长三角', rule: '{{{1,1,1},{0,4,0}},{{0,2,0},{0,1,1}}}', speed: 40,
      text: '先乱走一阵，然后扯出一个越来越大、布满斜纹的三角形。' },
    { name: '方形画框', rule: '{{{1,8,0},{1,2,1}},{{0,2,0},{0,8,1}}}', speed: 20,
      text: '活动范围始终保持接近正方形，沿着边框反复装修。' },
    { name: '混沌后上路', rule: '{{{1,8,0},{1,8,1}},{{1,2,0},{0,2,1}}}', speed: 150, jumps: [28000],
      text: '先是一大团混沌，三万多步后突然拉出一条粗壮的高速公路（周期 230）。' },
    { name: '巨浪公路', rule: '{{{1,4,1},{1,8,0}},{{0,2,0},{0,2,1}}}', speed: 100, jumps: [15000],
      text: '它的高速公路一个周期长达 2901 步，看起来像一串重复的浪花。' },
    { name: '方形螺旋', rule: '{{{1,8,0},{3,2,0},{3,8,0},{0,2,1}},{{1,4,0},{2,1,0},{3,2,1},{0,8,1}}}', speed: 300,
      text: '涂出一个蓝色菱形，中间留下一条不断向外盘旋的螺旋线。' },
    { name: '八边棋盘', rule: '{{{1,8,1},{2,4,1},{2,1,0},{2,8,1}},{{1,8,1},{2,4,1},{3,4,1},{3,4,0}}}', speed: 300,
      text: '长成一个八边形，内部是分区交替的细密棋盘纹。很难相信这来自一张 8 格的表。' },
    { name: '三色彗星', rule: '{{{1,2,0},{2,8,0},{0,8,1}},{{1,8,1},{0,2,0},{0,2,0}}}', speed: 200, jumps: [45000],
      text: '三色混沌团持续约五万步，然后甩出一条彗尾般的公路（周期 246）。' },
    { name: '三态长征', rule: '{{{1,2,1},{2,8,1},{1,1,2}},{{1,4,0},{2,4,0},{0,1,2}},{{1,8,1},{2,8,1},{0,4,0}}}', speed: 150, jumps: [25000],
      text: '3 个状态、3 种颜色。混沌之后走上一条周期 1415 的窄公路。' }
];

const INITS = [['blank', '全白'], ['line', '一条横线'], ['block', '实心方块'], ['dots', '随机斑点']];

// 解析规则串；格式不对时抛出带中文说明的错误
function parseRule(text) {
    let t;
    try {
        t = JSON.parse(text.replace(/\s/g, '').replace(/{/g, '[').replace(/}/g, ']'));
    } catch {
        throw new Error('括号或逗号不匹配');
    }
    const states = Array.isArray(t) ? t.length : 0;
    const colors = states && Array.isArray(t[0]) ? t[0].length : 0;
    if (states < 1 || states > 4 || colors < 2 || colors > 8) throw new Error('需要 1–4 个状态、2–8 种颜色');
    for (const row of t) {
        if (!Array.isArray(row) || row.length !== colors) throw new Error('每个状态的颜色数要一致');
        for (const c of row) {
            if (!Array.isArray(c) || c.length !== 3 || !c.every(Number.isInteger) ||
                c[0] < 0 || c[0] >= colors || !(c[1] in TURN) || c[2] < 0 || c[2] >= states) {
                throw new Error('每项为 {写入颜色, 转向 1/2/4/8, 下一状态}');
            }
        }
    }
    return t;
}

const formatRule = t => JSON.stringify(t).replace(/\[/g, '{').replace(/]/g, '}');
const randInt = n => Math.floor(Math.random() * n);

function randomTable(states, colors) {
    return Array.from({ length: states }, () => Array.from({ length: colors }, (_, c) =>
        [Math.random() < 0.7 ? (c + 1) % colors : randInt(colors), [1, 2, 4, 8][randInt(4)], randInt(states)]));
}

// 只改动表中某一格的某一项
function mutate(table) {
    const t = structuredClone(table);
    const s = randInt(t.length), c = randInt(t[0].length), cell = t[s][c];
    const options = [
        () => { cell[0] = (cell[0] + 1 + randInt(t[0].length - 1)) % t[0].length; },
        () => { cell[1] = [1, 2, 4, 8].filter(v => v !== cell[1])[randInt(3)]; }
    ];
    if (t.length > 1) options.push(() => { cell[2] = (cell[2] + 1 + randInt(t.length - 1)) % t.length; });
    options[randInt(options.length)]();
    return t;
}

// 复用 Ant 的高速公路识别，只替换行走规则
class Turmite extends Ant {
    constructor(table) {
        super('R');
        this.table = table;
        this.state = 0;
    }

    // 在网格中央放初始图案
    paint(kind, onFlip) {
        const c = SIZE / 2;
        const put = (x, y) => {
            this.grid[y * SIZE + x] = 1;
            if (onFlip) onFlip(y * SIZE + x, 1);
            this.minX = Math.min(this.minX, x);
            this.maxX = Math.max(this.maxX, x);
            this.minY = Math.min(this.minY, y);
            this.maxY = Math.max(this.maxY, y);
        };
        if (kind === 'line') for (let x = -20; x <= 20; x++) put(c + x, c + 4);
        if (kind === 'block') for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) put(c + x, c + y);
        if (kind === 'dots') {
            let seed = 7;   // 固定种子，换规则时可在同一图案上对比
            for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) {
                seed = (seed * 48271) % 2147483647;
                if (seed % 8 === 0) put(c + x, c + y);
            }
        }
    }

    run(count, onFlip) {
        const { grid, table, moves, xs, ys } = this;
        let { x, y, dir, steps, state } = this;
        for (let k = 0; k < count && !this.atEdge; k++) {
            const i = y * SIZE + x;
            const color = grid[i];
            const [write, turn, next] = table[state][color];
            dir = (dir + TURN[turn]) & 3;
            grid[i] = write;
            if (onFlip) onFlip(i, write);
            const h = steps & (HISTORY - 1);
            moves[h] = (color * 4 + state) * 4 + dir;
            xs[h] = x;
            ys[h] = y;
            state = next;
            x += DX[dir];
            y += DY[dir];
            steps++;
            if (x < this.minX) this.minX = x; else if (x > this.maxX) this.maxX = x;
            if (y < this.minY) this.minY = y; else if (y > this.maxY) this.maxY = y;
            if (x <= 0 || y <= 0 || x >= SIZE - 1 || y >= SIZE - 1) this.atEdge = true;
        }
        Object.assign(this, { x, y, dir, steps, state });
    }
}

function startTurmite(canvas, ctx) {
    const demo = openDemo(canvas, `
        <div class="ant-row"><span class="ant-label">规则</span><span class="ant-chips" data-role="presets"></span></div>
        <p class="ant-text" data-role="text"></p>
        <div class="ant-row"><span class="ant-label">初始图案</span><span class="ant-chips" data-role="inits"></span></div>
        <div class="ant-row">
            <span class="ant-label">自定义</span>
            <label>状态 <select data-role="states"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label>
            <label>颜色 <select data-role="colors"><option selected>2</option><option>3</option><option>4</option><option>5</option><option>6</option></select></label>
            <button type="button" data-role="random">🎲 随机规则</button>
            <button type="button" data-role="mutate">🧬 只改一处</button>
        </div>
        <div class="ant-row"><input class="rule-input" data-role="rule" spellcheck="false" aria-label="规则串"><button type="button" data-role="apply">应用</button></div>
        <div class="ant-row">
            <button type="button" data-role="play"></button>
            <button type="button" data-role="reset">重置</button>
            <label class="ant-speed">速度 <input type="range" min="0" max="100" data-role="speed"> <output data-role="speedText"></output></label>
            <span class="ant-chips" data-role="jumps"></span>
        </div>
        <div class="ant-row ant-status"><span data-role="status" aria-live="polite"></span></div>`);
    const el = demo.el;
    const grid = createGridView(canvas, ctx, SIZE);

    let preset = PRESETS[0];
    let table = parseRule(preset.rule);
    let init = 'blank';
    let ant, speed, playing = true;

    const toSpeed = pos => Math.round(Math.pow(5000, pos / 100));
    function setSpeed(s) {
        speed = s;
        el('speed').value = Math.round(100 * Math.log(s) / Math.log(5000));
        el('speedText').textContent = `${s} 步/帧`;
    }

    function render() {
        grid.draw(ant);
        const hw = ant.findHighway();
        let status = `第 ${ant.steps.toLocaleString()} 步 ｜ ${table.length} 状态 ${table[0].length} 色 ｜ 当前状态 ${'ABCD'[ant.state]}`;
        if (hw) status += ` ｜ 🛣️ 高速公路：周期 ${hw.period}`;
        if (ant.atEdge) status += ' ｜ 已走到网格边界，请重置';
        el('status').textContent = status;
    }

    function reset() {
        ant = new Turmite(table);
        grid.clear();
        ant.paint(init, grid.set);
        render();
    }

    function updatePlay() {
        el('play').textContent = playing ? '⏸ 暂停' : '▶ 继续';
    }

    // 换规则：preset 为 null 表示自定义规则
    function use(nextTable, nextPreset, note) {
        table = nextTable;
        preset = nextPreset;
        chips(el('presets'), PRESETS.map(p => [p, p.name]), preset, p => use(parseRule(p.rule), p));
        el('text').textContent = preset ? preset.text : note;
        el('rule').value = formatRule(table);
        el('states').value = table.length;
        el('colors').value = Math.min(table[0].length, 6);
        chips(el('jumps'), (preset?.jumps || []).map(t => [t, `跳到 ${t.toLocaleString()} 步`]), null, target => {
            if (ant.steps >= target) reset();
            ant.run(target - ant.steps, grid.set);
            render();
        });
        if (preset) setSpeed(preset.speed);
        playing = true;
        updatePlay();
        reset();
    }

    function pickInit(kind) {
        init = kind;
        chips(el('inits'), INITS, init, pickInit);
        if (ant) reset();
    }

    el('random').onclick = () => use(randomTable(+el('states').value, +el('colors').value), null,
        '随机生成的规则。大多数会走成一团混沌，偶尔能撞见意外的秩序，多试几次。');
    el('mutate').onclick = () => {
        const next = mutate(table);
        const s = next.findIndex((row, i) => formatRule([row]) !== formatRule([table[i]]));
        const c = next[s].findIndex((cell, i) => cell.join() !== table[s][i].join());
        const show = ([w, t, n]) => `写${w} ${TURN_NAME[t]} →${'ABCD'[n]}`;
        use(next, null, `只改了一处：状态 ${'ABCD'[s]} 踩到颜色 ${c} 时，从“${show(table[s][c])}”变成“${show(next[s][c])}”。看看轨迹差多远。`);
    };
    el('apply').onclick = () => {
        try {
            use(parseRule(el('rule').value), null, '自定义规则。格式：每个状态一组，组内按脚下颜色依次写 {写入颜色, 转向, 下一状态}；转向 1 直行、2 右、4 掉头、8 左。');
        } catch (err) {
            el('text').textContent = `规则无法识别：${err.message}`;
        }
    };
    el('rule').onkeydown = e => { if (e.key === 'Enter') el('apply').click(); };
    el('play').onclick = () => { playing = !playing; updatePlay(); };
    el('reset').onclick = reset;
    el('speed').oninput = e => setSpeed(toSpeed(Number(e.target.value)));
    canvas.onpointerdown = e => {
        e.preventDefault();
        el('play').click();
    };

    pickInit(init);
    use(table, preset);
    demo.loop(() => {
        if (playing && !ant.atEdge) {
            ant.run(speed, grid.set);
            render();
        }
    });
}

export { startTurmite, Turmite, PRESETS, parseRule };
