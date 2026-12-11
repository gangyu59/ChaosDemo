// 蚂蚁类演示的画面：大网格（一格一像素的离屏画布）+ 自动缩放的镜头 + 蚂蚁标记
const PALETTE = [
    '#ffffff', '#111827', '#ef4444', '#3b82f6', '#22c55e', '#f59e0b',
    '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#92400e', '#64748b'
];

function createGridView(canvas, ctx, size) {
    const world = document.createElement('canvas');
    world.width = world.height = size;
    const wctx = world.getContext('2d');
    const image = wctx.createImageData(size, size);
    const pixels = new Uint32Array(image.data.buffer);
    const colors = PALETTE.map(hex => {
        const v = parseInt(hex.slice(1), 16);
        // 小端序：ABGR
        return (0xff000000 | ((v & 0xff) << 16) | (v & 0xff00) | (v >> 16)) >>> 0;
    });
    let view = null;

    return {
        set(i, color) {
            pixels[i] = colors[color];
        },
        clear() {
            pixels.fill(colors[0]);
            wctx.putImageData(image, 0, 0);
            view = null;
        },
        draw(ant) {
            // 镜头跟随已访问区域，平滑拉远
            const aspect = canvas.width / canvas.height;
            const w = Math.max(ant.maxX - ant.minX + 12, (ant.maxY - ant.minY + 12) * aspect, 60);
            const target = { cx: (ant.minX + ant.maxX + 1) / 2, cy: (ant.minY + ant.maxY + 1) / 2, w };
            if (!view) view = target;
            else for (const key in target) view[key] += (target[key] - view[key]) * 0.15;

            wctx.putImageData(image, 0, 0, ant.minX, ant.minY,
                ant.maxX - ant.minX + 1, ant.maxY - ant.minY + 1);

            const scale = canvas.width / view.w;
            const ox = canvas.width / 2 - view.cx * scale;
            const oy = canvas.height / 2 - view.cy * scale;
            ctx.fillStyle = PALETTE[0];
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = scale < 1;
            ctx.drawImage(world, ox, oy, size * scale, size * scale);
            ctx.imageSmoothingEnabled = true;

            // 蚂蚁：指向前进方向的三角形
            const r = Math.max(scale * 0.6, 8);
            ctx.save();
            ctx.translate(ox + (ant.x + 0.5) * scale, oy + (ant.y + 0.5) * scale);
            ctx.rotate(ant.dir * Math.PI / 2);
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r * 0.8, r * 0.8);
            ctx.lineTo(-r * 0.8, r * 0.8);
            ctx.closePath();
            ctx.fillStyle = '#f43f5e';
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
    };
}

export { createGridView, PALETTE };
