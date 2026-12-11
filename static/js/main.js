import { startGameOfLife, stopGameOfLife } from './gameOfLife.js';
import { closeDemo } from './demoKit.js';
import { startLangtonAnt } from './langtonAnt.js';
import { startTurmite } from './turmite.js';
import { startWireworld } from './wireworld.js';
import { startBoids } from './boids.js';
import { startGrayScott } from './grayScott.js';
import { drawMandelbrot } from './mandelbrot.js';
import { drawJulia } from './julia.js';
import { drawSierpinski } from './sierpinski.js';
import { drawLorenz } from './lorenz.js';
import { drawRossler } from './rossler.js';
import { drawHenon } from './henon.js';
import { drawLogistic } from './logistic.js';
import { drawIkeda } from './ikeda.js';
import { drawCantor } from './cantor.js';
import { drawBarnsleyFern } from './barnsleyFern.js';
import { drawTuring } from './turing.js';
import { drawKoch, handleTouch } from './koch.js';
import { drawDoublePendulum, stopDoublePendulum } from './doublePendulum.js';

document.addEventListener('DOMContentLoaded', function() {
    const canvas = document.getElementById('myCanvas');
    const ctx = canvas.getContext('2d');

    let intervalId = null;
    let currentTouchHandler = null;  // track Koch interaction handler for cleanup

    function clearCanvasAndStop(removeKochListener = true) {
        stopGameOfLife();
        closeDemo();
        stopDoublePendulum(); // 调用来自 doublePendulum.js 的停止函数
        if (intervalId !== null) {
            clearInterval(intervalId);
            intervalId = null;
        }
        if (removeKochListener && currentTouchHandler) {
            canvas.removeEventListener('pointerdown', currentTouchHandler);
            currentTouchHandler = null;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);  // 重置变换矩阵
        ctx.clearRect(0, 0, canvas.width, canvas.height);  // 清理画布
    }

    document.getElementById('showMandelbrot').addEventListener('click', function() {
        clearCanvasAndStop();
        drawMandelbrot(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showGameOfLife').addEventListener('click', function() {
        clearCanvasAndStop();
        intervalId = startGameOfLife(canvas, ctx, clearCanvasAndStop);
    });

    const panelDemos = {
        showLangtonAnt: startLangtonAnt,
        showTurmite: startTurmite,
        showWireworld: startWireworld,
        showBoids: startBoids,
        showGrayScott: startGrayScott
    };
    for (const [id, start] of Object.entries(panelDemos)) {
        document.getElementById(id).addEventListener('click', function() {
            clearCanvasAndStop();
            start(canvas, ctx);
        });
    }

    document.getElementById('showJulia').addEventListener('click', function() {
        clearCanvasAndStop();
        drawJulia(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showSierpinski').addEventListener('click', function() {
        clearCanvasAndStop();
        drawSierpinski(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showLorenz').addEventListener('click', function() {
        clearCanvasAndStop();
        drawLorenz(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showRossler').addEventListener('click', function() {
        clearCanvasAndStop();
        drawRossler(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showHenon').addEventListener('click', function() {
        clearCanvasAndStop();
        drawHenon(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showLogistic').addEventListener('click', function() {
        clearCanvasAndStop();
        drawLogistic(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showIkeda').addEventListener('click', function() {
        clearCanvasAndStop();
        drawIkeda(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showCantor').addEventListener('click', function() {
        clearCanvasAndStop();
        drawCantor(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showBarnsleyFern').addEventListener('click', function() {
        clearCanvasAndStop();
        drawBarnsleyFern(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showTuring').addEventListener('click', function() {
        clearCanvasAndStop();
        drawTuring(canvas, ctx, clearCanvasAndStop);
    });

    document.getElementById('showKoch').addEventListener('click', function() {
        clearCanvasAndStop(false);
        drawKoch(canvas, ctx, clearCanvasAndStop);  // Draw Koch curve
        // Remove existing interaction listener to prevent duplicates
        if (currentTouchHandler) {
            canvas.removeEventListener('pointerdown', currentTouchHandler);
        }
        // Use pointer events to support touch + mouse click
        currentTouchHandler = handleTouch(canvas, ctx, clearCanvasAndStop);
        canvas.addEventListener('pointerdown', currentTouchHandler);
    });

    document.getElementById('showDoublePendulum').addEventListener('click', function() {
        clearCanvasAndStop();
        drawDoublePendulum(canvas, ctx, clearCanvasAndStop);
    });

    // Register the service worker
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function() {
            navigator.serviceWorker.register('./service-worker.js').then(function(registration) {
                console.log('ServiceWorker registration successful with scope: ', registration.scope);
            }, function(error) {
                console.log('ServiceWorker registration failed: ', error);
            });
        });
    }
});