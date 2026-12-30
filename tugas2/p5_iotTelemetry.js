// FILE: Assets/scripts/p5_iotTelemetry.js
// MODUL PRAKTIKUM P5 — SIMULATOR TELEMETRI IOT 3 TAHAP (AMAN -> SIAGA -> DARURAT)
// Output 100% setara Unity ARTugas2UnityManager.OnCycleIoTStatusClicked().
// Pasang pada Entity "Camera" di samping ar_tugas2_playcanvas.js.

var P5IotTelemetry = pc.createScript('p5IotTelemetry');

P5IotTelemetry.prototype.initialize = function () {
    this._buildButton();

    var self = this;
    this.on('destroy', function () {
        if (self._btnIot) self._btnIot.remove();
    });
};

P5IotTelemetry.prototype._getCore = function () {
    return (this.entity && this.entity.script && this.entity.script.arTugas2Playcanvas) || window.__arTugas2 || null;
};

P5IotTelemetry.prototype._buildButton = function () {
    var bar = document.getElementById('ar-t2-btn-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'ar-t2-btn-bar';
        bar.style.cssText =
            'position:fixed;bottom:12px;left:8px;right:8px;margin:0 auto;max-width:640px;z-index:9999;' +
            'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;pointer-events:auto;';
        document.body.appendChild(bar);
    }

    var old = document.getElementById('p5-btn-iot');
    if (old) old.remove();

    var btn = document.createElement('button');
    btn.id = 'p5-btn-iot';
    btn.type = 'button';
    btn.textContent = 'P5: Ubah Suhu IoT';
    btn.style.cssText =
        'padding:8px 11px;border:0;border-radius:999px;color:#fff;font-family:system-ui,sans-serif;' +
        'font-weight:700;font-size:11px;cursor:pointer;touch-action:manipulation;' +
        'box-shadow:0 2px 6px rgba(0,0,0,0.3);background:#d97706;';

    var self = this;
    btn.addEventListener('click', function (e) {
        e.stopPropagation();
        self.cycleIoTStatus();
    });

    bar.appendChild(btn);
    this._btnIot = btn;
};

// Siklus 3 tahap: AMAN (26.5C/58% Hijau) -> SIAGA (33.8C/67% Oranye) -> DARURAT (41.2C/74% Merah)
P5IotTelemetry.prototype.cycleIoTStatus = function () {
    var core = this._getCore();
    if (!core) return;

    var cur = core.state.statusAlarm;
    if (cur === 'AMAN') {
        core.state.statusAlarm = 'SIAGA';
        core.state.suhu = 33.8;
        core.state.kelembapan = 67;
        core.state.pesan = 'Suhu meningkat (30-37 C) - Periksa ventilasi';
        if (this._btnIot) this._btnIot.style.background = '#ea580c';
    } else if (cur === 'SIAGA') {
        core.state.statusAlarm = 'DARURAT';
        core.state.suhu = 41.2;
        core.state.kelembapan = 74;
        core.state.pesan = 'ALARM SUHU TINGGI (>37 C) - Tindakan segera';
        if (this._btnIot) this._btnIot.style.background = '#dc2626';
    } else {
        core.state.statusAlarm = 'AMAN';
        core.state.suhu = 26.5;
        core.state.kelembapan = 58;
        core.state.pesan = 'Suhu normal (<30 C) - Kondisi aman';
        if (this._btnIot) this._btnIot.style.background = '#16a34a';
    }

    core.applyStatusColor();
    core.refreshHud();
};
