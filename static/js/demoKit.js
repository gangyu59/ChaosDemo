// 带控制面板的演示的公共部分：面板挂载/卸载、动画循环、选项按钮、指针坐标
let current = null;

function closeDemo() {
    if (!current) return;
    const { canvas, panel, frame } = current;
    cancelAnimationFrame(frame.id);
    panel.remove();
    document.body.classList.remove('panel-active');
    canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup =
        canvas.onpointerleave = canvas.onpointercancel = null;
    canvas.style.cursor = '';
    canvas.style.touchAction = '';
    current = null;
}

function openDemo(canvas, html) {
    closeDemo();
    const panel = document.createElement('div');
    panel.className = 'demo-panel';
    panel.innerHTML = html;
    canvas.insertAdjacentElement('afterend', panel);
    document.body.classList.add('panel-active');
    canvas.style.cursor = 'pointer';
    canvas.style.touchAction = 'none';   // 在画布上拖动时不滚动页面
    const frame = { id: 0 };
    current = { canvas, panel, frame };
    // 手机版按钮在页面下方，打开后滚回画面处
    if (window.innerWidth < 900) canvas.scrollIntoView({ behavior: 'smooth', block: 'start' });

    return {
        el: role => panel.querySelector(`[data-role="${role}"]`),
        loop(step) {
            const tick = time => {
                step(time);
                frame.id = requestAnimationFrame(tick);
            };
            frame.id = requestAnimationFrame(tick);
        }
    };
}

// 一组单选按钮：items 为 [值, 文字] 列表
function chips(container, items, selected, onPick) {
    container.replaceChildren(...items.map(([value, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.setAttribute('aria-pressed', value === selected);
        b.onclick = () => onPick(value);
        return b;
    }));
}

// 指针事件 → 画布像素坐标
function pointerPos(canvas, e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left - canvas.clientLeft) * canvas.width / canvas.clientWidth,
        y: (e.clientY - rect.top - canvas.clientTop) * canvas.height / canvas.clientHeight
    };
}

export { openDemo, closeDemo, chips, pointerPos };
