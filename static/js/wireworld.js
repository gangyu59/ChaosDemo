// Wireworld（电线世界）
// 四种格子：空、导线、电子头、电子尾。规则：
//   电子头 → 电子尾；电子尾 → 导线；导线周围 8 格里恰好有 1 或 2 个电子头 → 电子头。
// 本页所有电路的逻辑行为都用模拟验证过。
import { openDemo, chips, pointerPos } from './demoKit.js';

const EMPTY = 0, WIRE = 1, HEAD = 2, TAIL = 3;
const CLOCK_PERIOD = 47;   // 计数器的时钟周期（与反馈回路长度一致）
const CARRY_DELAY = 57;    // 进位信号传到下一位需要的步数

const OR_GATE = ['#####', '.....#', '....####', '.....#', '#####'];
const XOR_GATE = ['#####', '.....#', '....####', '....#..#####', '....####', '.....#', '#####'];
const ANDNOT_GATE = ['######..#', '......#', '.....####', '....#..#######', '....###.#', '.....#.#', '#####..##'];

function builder() {
    const cells = new Map();   // "x,y" → 状态
    const set = (x, y, v = WIRE) => cells.set(`${x},${y}`, v);
    return {
        cells,
        set,
        // 依次连接各点（水平、垂直或 45°）
        line(...points) {
            for (let i = 1; i < points.length; i++) {
                let [x, y] = points[i - 1];
                const [tx, ty] = points[i];
                set(x, y);
                while (x !== tx || y !== ty) {
                    x += Math.sign(tx - x);
                    y += Math.sign(ty - y);
                    set(x, y);
                }
            }
        },
        stamp(rows, ox, oy) {
            rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') set(ox + x, oy + y); }));
        },
        // 时钟环：周长决定周期，右侧引出一根输出线。(ox, oy) 为左上角
        clock(ox, oy, w, h, stub = 5) {
            const p = (x, y) => [ox + x, oy + y];
            this.line(p(1, 0), p(w - 1, 0));
            this.line(p(w, 1), p(w, h - 1));
            this.line(p(w - 1, h), p(3, h));
            this.line(p(2, h), p(0, h - 2));
            this.line(p(0, h - 2), p(0, 1));
            this.line(p(w + 1, 2), p(w + stub, 2));
            set(ox + 3, oy, HEAD);
            set(ox + 2, oy, TAIL);
        }
    };
}

// 两输入逻辑门：左侧两根输入线，右侧一根输出线
function gateCircuit(shape, outX, outY) {
    const b = builder();
    const lead = 16;
    const bottom = shape.length - 1;
    b.stamp(shape, lead, 0);
    b.line([0, 0], [lead, 0]);
    b.line([0, bottom], [lead, bottom]);
    b.line([lead + outX, outY], [lead + outX + 18, outY]);
    return {
        cells: b.cells,
        inputs: [{ name: 'A', x: 0, y: 0 }, { name: 'B', x: 0, y: bottom }],
        outputs: [{ name: '输出', x: lead + outX + 18, y: outY }],
        auto: [['A'], ['B'], ['A', 'B']],
        period: 70
    };
}

function diodeCircuit() {
    const b = builder();
    // 二极管是导线上的一小块不对称结构：thickFirst 决定哪个方向能通过
    const diode = (y, thickFirst) => {
        b.line([0, y], [17, y]);
        b.line([20, y], [38, y]);
        const [thick, thin] = thickFirst ? [18, 19] : [19, 18];
        [y - 1, y, y + 1].forEach(row => b.set(thick, row));
        [y - 1, y + 1].forEach(row => b.set(thin, row));
    };
    diode(0, true);
    diode(10, false);
    return {
        cells: b.cells,
        inputs: [{ name: '正向', x: 0, y: 0 }, { name: '反向', x: 0, y: 10 }],
        outputs: [{ name: '通过', x: 38, y: 0 }, { name: '拦下', x: 38, y: 10 }],
        auto: [['正向', '反向']],
        period: 55
    };
}

function clockCircuit() {
    const b = builder();
    b.clock(0, 0, 8, 6, 40);
    b.clock(0, 14, 14, 6, 34);
    b.clock(0, 28, 20, 6, 28);
    return { cells: b.cells, inputs: [], outputs: [], auto: [], period: 0 };
}

// 3 位二进制计数器：每一位是“XOR + 反馈回路”（记住 0/1），进位是“上一拍为 1 且这一拍为 0”
function counterCircuit() {
    const b = builder();
    const probes = [];
    let X = 0;
    b.clock(-26, -2, 20, 6);
    for (let i = 0; i < 3; i++) {
        b.stamp(XOR_GATE, X, 0);
        b.line([X + 11, 3], [X + 18, 3]);
        // 反馈回路：长度正好让电子每 47 步回到 XOR 一次
        b.line([X + 14, 3], [X + 14, 12], [X + 9, 12], [X + 9, 15], [X + 7, 15], [X + 7, 12],
            [X - 3, 12], [X - 3, 6], [X, 6]);
        probes.push({ x: X + 14, y: 5 });
        if (i === 2) break;
        const A = X + 34;
        // 短路径直达进位门；长路径晚一个时钟周期到达
        b.line([X + 18, 3], [X + 21, 6], [A, 6]);
        b.line([X + 18, 3], [X + 18, 0], [X + 20, 0], [X + 20, -12], [X + 22, -12], [X + 22, 0],
            [X + 26, 0], [X + 26, -15], [X + 28, -15], [X + 28, 0], [A, 0]);
        b.stamp(ANDNOT_GATE, A, 0);
        b.line([A + 13, 3], [A + 17, 3], [A + 17, 0], [A + 22, 0]);
        X = A + 22;
    }
    return { cells: b.cells, inputs: [], outputs: [], auto: [], period: 0, probes };
}

const CIRCUITS = {
    clock: { label: '时钟', build: clockCircuit,
        text: '一个电子在环里绕圈，每绕一圈就向外发出一个脉冲。环越大，节拍越慢。' },
    diode: { label: '二极管', build: diodeCircuit,
        text: '两根线上装着方向相反的二极管：同时发信号，上面的通过，下面的被拦住。' },
    or: { label: 'OR 门', build: () => gateCircuit(OR_GATE, 7, 2),
        text: 'A 或 B 任意一个有信号，输出就有信号。' },
    xor: { label: 'XOR 门', build: () => gateCircuit(XOR_GATE, 11, 3),
        text: '只有一个输入有信号时才输出；两个同时到达会互相抵消。试试“同时触发”。' },
    andnot: { label: 'AND-NOT 门', build: () => gateCircuit(ANDNOT_GATE, 13, 3),
        text: '“A 且没有 B”才输出。B 的作用是把 A 的信号掐掉。' },
    counter: { label: '二进制计数器', build: counterCircuit,
        text: '最左边的时钟打拍子，右边三个回路各存一位二进制数，从 000 数到 111 再归零。进位信号要花时间传到下一位，下方读数已按这段延迟对齐。开头要等几秒信号才能铺满。' }
};

// 读计数器：pulses[i] 是第 i 位探针收到电子的时刻。
// 低位比高位早 CARRY_DELAY 步得出结果，所以往回看相应时间，三位才属于同一拍。
function counterBits(pulses, time) {
    return pulses.map((list, i) => {
        const t = time - (pulses.length - 1 - i) * CARRY_DELAY;
        return list.some(p => p <= t && t - p < CLOCK_PERIOD) ? 1 : 0;
    });
}

// 纯计算部分（不依赖页面，可单独测试）
class Wireworld {
    constructor(circuit, pad = 4) {
        const points = [...circuit.cells.keys()].map(k => k.split(',').map(Number));
        const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
        this.ox = pad - Math.min(...xs);
        this.oy = pad - Math.min(...ys);
        this.w = Math.max(...xs) + this.ox + pad + 1;
        this.h = Math.max(...ys) + this.oy + pad + 1;
        this.cells = new Uint8Array(this.w * this.h);
        for (const [key, v] of circuit.cells) {
            const [x, y] = key.split(',').map(Number);
            this.cells[this.index(x, y)] = v;
        }
        this.next = new Uint8Array(this.cells.length);
        this.time = 0;
    }

    index(x, y) {
        return (y + this.oy) * this.w + x + this.ox;
    }

    fire(x, y) {
        const i = this.index(x, y);
        if (this.cells[i] === WIRE) this.cells[i] = HEAD;
    }

    step() {
        const { cells, next, w, h } = this;
        for (let i = 0; i < cells.length; i++) {
            const v = cells[i];
            if (v === HEAD) next[i] = TAIL;
            else if (v === TAIL) next[i] = WIRE;
            else if (v === WIRE) {
                const x = i % w, y = (i - x) / w;
                let heads = 0;
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx, ny = y + dy;
                        if (nx >= 0 && ny >= 0 && nx < w && ny < h && cells[ny * w + nx] === HEAD) heads++;
                    }
                }
                next[i] = heads === 1 || heads === 2 ? HEAD : WIRE;
            } else next[i] = EMPTY;
        }
        this.cells = next;
        this.next = cells;
        this.time++;
    }
}

function startWireworld(canvas, ctx) {
    const demo = openDemo(canvas, `
        <div class="ant-row"><span class="ant-label">电路</span><span class="ant-chips" data-role="circuits"></span></div>
        <p class="ant-text" data-role="text"></p>
        <div class="ant-row">
            <span class="ant-chips" data-role="inputs"></span>
            <button type="button" data-role="auto"></button>
            <button type="button" data-role="play"></button>
            <button type="button" data-role="step">单步</button>
            <button type="button" data-role="reset">重置</button>
            <button type="button" data-role="draw">✏️ 画导线</button>
            <label class="ant-speed">速度 <input type="range" min="2" max="60" value="20" data-role="speed"></label>
        </div>
        <div class="ant-row ant-status"><span data-role="status">点任意一段导线，就能放出一个电子</span></div>`);
    const el = demo.el;

    let name = 'counter';
    let circuit, world, scale, left, top;
    let playing = true, auto = true, drawing = false;
    let autoIndex = 0, nextAuto = 0, last = 0, budget = 0;
    let pulses = [];   // 各输出 / 计数位最近收到电子的时刻

    const watched = () => circuit.probes || circuit.outputs;

    function reset() {
        circuit = CIRCUITS[name].build();
        world = new Wireworld(circuit);
        scale = Math.min(canvas.width / world.w, canvas.height / world.h);
        left = (canvas.width - world.w * scale) / 2;
        top = (canvas.height - world.h * scale) / 2;
        autoIndex = 0;
        nextAuto = 0;
        pulses = watched().map(() => []);
        render();
    }

    function fire(inputName) {
        const input = circuit.inputs.find(i => i.name === inputName);
        world.fire(input.x, input.y);
        render();
    }

    function advance() {
        if (auto && circuit.period && world.time >= nextAuto) {
            circuit.auto[autoIndex++ % circuit.auto.length].forEach(fire);
            nextAuto = world.time + circuit.period;
        }
        world.step();
        watched().forEach((p, i) => {
            if (world.cells[world.index(p.x, p.y)] !== HEAD) return;
            pulses[i].push(world.time);
            if (pulses[i].length > 8) pulses[i].shift();
        });
    }

    const centre = (x, y) => [left + (x + world.ox + 0.5) * scale, top + (y + world.oy + 0.5) * scale];

    function label(text, x, y, color, size = 18) {
        ctx.fillStyle = color;
        ctx.font = `700 ${size}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, y);
    }

    function render() {
        ctx.fillStyle = '#050b14';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const glow = [];
        const gap = scale > 6 ? 1 : 0.5;
        for (let i = 0; i < world.cells.length; i++) {
            const v = world.cells[i];
            if (!v) continue;
            const x = left + (i % world.w) * scale, y = top + Math.floor(i / world.w) * scale;
            if (v === WIRE) {
                ctx.fillStyle = '#7c5a1e';
                ctx.fillRect(x, y, scale - gap, scale - gap);
            } else glow.push([x, y, v]);
        }
        ctx.save();
        for (const [x, y, v] of glow) {
            ctx.shadowBlur = v === HEAD ? 18 : 8;
            ctx.shadowColor = ctx.fillStyle = v === HEAD ? '#67e8f9' : '#2563eb';
            ctx.fillRect(x, y, scale - gap, scale - gap);
        }
        ctx.restore();

        for (const input of circuit.inputs) {
            const [x, y] = centre(input.x, input.y);
            label(input.name, x + 12, y - 24, '#a7f3d0');
        }
        circuit.outputs.forEach((out, i) => {
            const [x, y] = centre(out.x, out.y);
            const on = world.time - pulses[i].at(-1) < 8;
            ctx.beginPath();
            ctx.arc(x + scale * 2, y, Math.max(scale * 0.9, 7), 0, Math.PI * 2);
            ctx.fillStyle = on ? '#fde047' : '#334155';
            ctx.fill();
            label(out.name, x - 12, y - 26, on ? '#fde047' : '#94a3b8');
        });
        if (circuit.probes) {
            const bits = counterBits(pulses, world.time);
            circuit.probes.forEach((p, i) => {
                const [x] = centre(p.x, p.y);
                const y = top + world.h * scale + 36;
                ctx.beginPath();
                ctx.arc(x, y, 20, 0, Math.PI * 2);
                ctx.fillStyle = bits[i] ? '#fde047' : '#1e293b';
                ctx.fill();
                label(bits[i], x, y, bits[i] ? '#111827' : '#64748b', 22);
                label(`第 ${i} 位 (×${1 << i})`, x, y + 36, '#94a3b8', 14);
            });
            const value = bits[0] + bits[1] * 2 + bits[2] * 4;
            const binary = [...bits].reverse().join('');
            label(`${binary}  =  ${value}`, canvas.width / 2, Math.max(top - 50, 60), '#fde047', 48);
            const [cx, cy] = centre(-16, 1);
            label('时钟', cx, cy, '#a7f3d0', 16);
        }
    }

    function select(next) {
        name = next;
        chips(el('circuits'), Object.entries(CIRCUITS).map(([k, c]) => [k, c.label]), name, select);
        el('text').textContent = CIRCUITS[name].text;
        reset();
        const buttons = circuit.inputs.map(i => [[i.name], `⚡ ${i.name}`]);
        if (circuit.inputs.length === 2) buttons.push([circuit.inputs.map(i => i.name), '⚡ 同时触发']);
        chips(el('inputs'), buttons, null, names => {
            auto = false;      // 手动操作时停止自动演示，避免干扰观察
            updateButtons();
            names.forEach(fire);
        });
        auto = true;
        playing = true;
        updateButtons();
    }

    function updateButtons() {
        el('auto').textContent = auto ? '自动触发：开' : '自动触发：关';
        el('auto').hidden = !circuit.period;
        el('play').textContent = playing ? '⏸ 暂停' : '▶ 继续';
        el('draw').setAttribute('aria-pressed', drawing);
    }

    el('auto').onclick = () => { auto = !auto; nextAuto = world.time; updateButtons(); };
    el('play').onclick = () => { playing = !playing; updateButtons(); };
    el('step').onclick = () => { playing = false; updateButtons(); advance(); render(); };
    el('reset').onclick = reset;
    el('draw').onclick = () => {
        drawing = !drawing;
        updateButtons();
        el('status').textContent = drawing
            ? '画导线模式：点空格添加导线，点导线擦除；按住可连续画'
            : '点任意一段导线，就能放出一个电子';
    };

    let paint = null;   // 拖动画线时写入的值
    function cellAt(e) {
        const p = pointerPos(canvas, e);
        const x = Math.floor((p.x - left) / scale), y = Math.floor((p.y - top) / scale);
        return x >= 0 && y >= 0 && x < world.w && y < world.h ? { x, y } : null;
    }
    canvas.onpointerdown = e => {
        e.preventDefault();
        const c = cellAt(e);
        if (!c) return;
        if (drawing) {
            const i = c.y * world.w + c.x;
            paint = world.cells[i] ? EMPTY : WIRE;
            world.cells[i] = paint;
        } else {
            // 手指不容易点准，取点击处周围最近的导线
            let best = null;
            for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) {
                    const x = c.x + dx, y = c.y + dy;
                    if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
                    const d = dx * dx + dy * dy;
                    if (world.cells[y * world.w + x] === WIRE && (!best || d < best.d)) best = { i: y * world.w + x, d };
                }
            }
            if (best) world.cells[best.i] = HEAD;
        }
        render();
    };
    canvas.onpointermove = e => {
        if (paint === null) return;
        const c = cellAt(e);
        if (c) {
            world.cells[c.y * world.w + c.x] = paint;
            render();
        }
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = () => { paint = null; };

    select(name);
    demo.loop(time => {
        // 按“每秒步数”推进，与屏幕刷新率无关
        const elapsed = Math.min(time - last, 100);
        last = time;
        if (!playing) return;
        budget += elapsed * Number(el('speed').value) / 1000;
        if (budget < 1) return;
        for (; budget >= 1; budget--) advance();
        render();
    });
}

export { startWireworld, Wireworld, CIRCUITS, counterBits };
