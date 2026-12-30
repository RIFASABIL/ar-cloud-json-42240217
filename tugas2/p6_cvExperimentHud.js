// FILE: Assets/scripts/p6_cvExperimentHud.js
// MODUL PRAKTIKUM P6 — EKSPERIMEN CAHAYA (TERANG 1.30 <-> REDUP 0.35) & DIAGNOSTIK FPS MIN
// Output 100% setara Unity ARTugas2UnityManager.OnToggleLightClicked().
// Pasang pada Entity "Camera" di samping ar_tugas2_playcanvas.js & p5_iotTelemetry.js.

var P6CvExperimentHud = pc.createScript('p6CvExperimentHud');

P6CvExperimentHud.prototype.initialize = function () {
    this._dimLight = false;
    this._deltaAvg = 1 / 60;
    this._fpsMin = 60;
    this._warmupTimer = 0.8; // Abaikan lonjakan frame saat loading awal
    this._light = this.app.root.findByName('Light');

    this._applyLighting(false);
    this._buildButton();

    var self = this;
    this.on('destroy', function () {
        if (self._btnLight) self._btnLight.remove();
    });
};

P6CvExperimentHud.prototype._getCore = function () {
    return (this.entity && this.entity.script && this.entity.script.arTugas2Playcanvas) || window.__arTugas2 || null;
};

P6CvExperimentHud.prototype._buildButton = function () {
    var bar = document.getElementById('ar-t2-btn-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'ar-t2-btn-bar';
        bar.style.cssText =
            'position:fixed;bottom:12px;left:8px;right:8px;margin:0 auto;max-width:640px;z-index:9999;' +
            'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;pointer-events:auto;';
        document.body.appendChild(bar);
    }

    var old = document.getElementById('p6-btn-light');
    if (old) old.remove();

    var btn = document.createElement('button');
    btn.id = 'p6-btn-light';
    btn.type = 'button';
    btn.textContent = 'Uji Cahaya Redup';
    btn.style.cssText =
        'padding:8px 11px;border:0;border-radius:999px;color:#fff;font-family:system-ui,sans-serif;' +
        'font-weight:700;font-size:11px;cursor:pointer;touch-action:manipulation;' +
        'box-shadow:0 2px 6px rgba(0,0,0,0.3);background:#475569;';

    var self = this;
    btn.addEventListener('click', function (e) {
        e.stopPropagation();
        self.toggleLight();
    });

    bar.appendChild(btn);
    this._btnLight = btn;
};

P6CvExperimentHud.prototype._applyLighting = function (isDim) {
    if (!this._light) {
        this._light = this.app.root.findByName('Light');
    }
    if (this._light && this._light.light) {
        this._light.light.intensity = isDim ? 0.35 : 1.30;
        this._light.light.color = isDim
            ? new pc.Color(0.65, 0.75, 0.95)
            : new pc.Color(1.0, 0.99, 0.96);
    }
    // Sesuaikan ambient agar kontras TERANG (1.30) vs REDUP (0.35) terlihat tegas
    if (this.app && this.app.scene) {
        this.app.scene.ambientLight = isDim
            ? new pc.Color(0.04, 0.05, 0.08)
            : new pc.Color(0.28, 0.30, 0.34);
        this.app.scene.skyboxIntensity = isDim ? 0.15 : 1.0;
    }
};

P6CvExperimentHud.prototype.toggleLight = function () {
    this._dimLight = !this._dimLight;
    this._applyLighting(this._dimLight);

    // Reset FPS Min otomatis setiap perpindahan mode cahaya
    var fpsNow = this._deltaAvg > 0.0001 ? Math.min(60, 1.0 / this._deltaAvg) : 60;
    this._fpsMin = fpsNow;
    this._warmupTimer = 0.15;

    if (this._btnLight) {
        this._btnLight.textContent = this._dimLight ? 'Cahaya: REDUP (0.35)' : 'Uji Cahaya Redup';
        this._btnLight.style.background = this._dimLight ? '#1e3a8a' : '#475569';
    }

    var core = this._getCore();
    if (core) {
        core.state.dimLight = this._dimLight;
        core.state.lightIntensity = this._dimLight ? 0.35 : 1.30;
        core.state.fpsMin = this._fpsMin;
        core.state.pesan = this._dimLight
            ? 'Mode Cahaya REDUP (Intensity 0.35) - FPS Min direset'
            : 'Mode Cahaya TERANG (Intensity 1.30) - FPS Min direset';
        core.refreshHud();
    }
};

P6CvExperimentHud.prototype.update = function (dt) {
    if (dt <= 0 || dt > 0.5) return;
    this._deltaAvg += (dt - this._deltaAvg) * 0.1;
    var fpsNow = this._deltaAvg > 0.0001 ? Math.min(60, 1.0 / this._deltaAvg) : 60;

    if (this._warmupTimer > 0) {
        this._warmupTimer -= dt;
        this._fpsMin = fpsNow;
    } else if (fpsNow > 1 && fpsNow < this._fpsMin) {
        this._fpsMin = fpsNow;
    }

    var core = this._getCore();
    if (core) {
        core.state.fpsNow = fpsNow;
        core.state.fpsMin = this._fpsMin;
    }
};
