// FILE: Assets/scripts/ar_tugas2_playcanvas.js
// TUGAS PRAKTIKUM 2 (P4 - P7) — JALUR A: PLAYCANVAS WEBAR
// Modul P4: Kamera Live WebRTC, Cloud JSON Sync + Latensi (ms), Offline Cache,
// HUD Terpadu 4 Baris (#ar-t2-hud), Thumb Zone (#ar-t2-btn-bar), & Reset Kubus 1.2 m.
// Pasang pada Entity "Camera" di Hierarchy.

var ArTugas2Playcanvas = pc.createScript('arTugas2Playcanvas');

ArTugas2Playcanvas.attributes.add('namaMahasiswa', {
    type: 'string',
    default: 'RIFA SABIL NUR SAFI',
    title: 'Nama Mahasiswa'
});

ArTugas2Playcanvas.attributes.add('nimMahasiswa', {
    type: 'string',
    default: '42240217',
    title: 'NIM Mahasiswa'
});

ArTugas2Playcanvas.attributes.add('cloudEndpointUrl', {
    type: 'string',
    default: 'https://raw.githubusercontent.com/RIFASABIL/ar-cloud-json-42240217/main/tugas2/cloud_status.json',
    title: 'Cloud JSON Endpoint',
    description: 'Raw URL GitHub cloud_status.json (tanpa token rahasia)'
});

ArTugas2Playcanvas.attributes.add('targetCube', {
    type: 'entity',
    title: 'Target Cube (VirtualCube)'
});

ArTugas2Playcanvas.attributes.add('mainLight', {
    type: 'entity',
    title: 'Directional Light'
});

ArTugas2Playcanvas.attributes.add('orbitPlane', {
    type: 'entity',
    title: 'Plane Alas 3D Orbit'
});

ArTugas2Playcanvas.prototype.initialize = function () {
    // Pastikan kanvas WebGL dan body transparan agar feed kamera terlihat
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';

    var canvas = (this.app && this.app.graphicsDevice && this.app.graphicsDevice.canvas)
        ? this.app.graphicsDevice.canvas
        : document.getElementById('application-canvas');
    if (canvas) {
        canvas.style.position = 'fixed';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.zIndex = '1';
        canvas.style.background = 'transparent';
    }

    if (this.entity && this.entity.camera) {
        this.entity.camera.clearColor = new pc.Color(0, 0, 0, 0);
        this.entity.camera.clearColorBuffer = true;
        this.entity.camera.layers = this.entity.camera.layers.filter(function (id) {
            return id !== pc.LAYERID_SKYBOX;
        });
    }

    // Referensi Entity otomatis jika belum di-drag manual di Inspector
    this._cube = this.targetCube || this.app.root.findByName('VirtualCube') || this.app.root.findByName('Box');
    this._light = this.mainLight || this.app.root.findByName('Light');
    this._plane = this.orbitPlane || this.app.root.findByName('Plane');

    if (this._plane) {
        this._plane.enabled = false;
    }

    // State terpadu P4 - P7 (diakses juga oleh p5, p6, p7)
    this.state = {
        statusAlarm: 'AMAN',
        pesan: 'Unit normal - siap pantau Cloud/IoT',
        suhu: 26.5,
        kelembapan: 58,
        syncCount: 0,
        lastLatencyMs: 0,
        offlineFallback: false,
        fpsNow: 60,
        fpsMin: 60,
        dimLight: false,
        lightIntensity: 1.30,
        scaleLocked: true,
        curScale: 0.25,
        isOrbitMode: false,
        cameraActive: false
    };

    this._lastPayload = null;
    this._hudTimer = 0;
    this._isDragging = false;
    this._lastPointerX = 0;
    this._lastPointerY = 0;

    // Siapkan material unik pada VirtualCube agar warna mudah diubah oleh P4 & P5
    this._prepareCubeMaterial();
    if (this._cube) {
        this._cube.setLocalScale(0.25, 0.25, 0.25);
        this._cube.setPosition(0, 0.125, -1.2);
        this._cube.setEulerAngles(0, 25, 0);
    }
    this.applyStatusColor();

    // Ekspos instance global agar skrip P5, P6, P7 mudah tersinkronisasi
    window.__arTugas2 = this;

    this._buildBaseUi();
    this._bindDragRotate();
    this.startCamera();
    this.refreshHud();

    // Sinkronisasi awal ke Cloud JSON
    this.syncCloud();

    var self = this;
    this.on('destroy', function () {
        self.stopCamera();
        var root = document.getElementById('ar-t2-ui-root');
        if (root) root.remove();
        if (window.__arTugas2 === self) {
            window.__arTugas2 = null;
        }
    });
};

ArTugas2Playcanvas.prototype._prepareCubeMaterial = function () {
    if (!this._cube) return;
    var comp = this._cube.render || this._cube.model;
    if (comp && comp.meshInstances && comp.meshInstances.length > 0) {
        this._cubeMat = comp.meshInstances[0].material.clone();
        this._cubeMat.useLighting = true;
        this._cubeMat.metalness = 0.08;
        this._cubeMat.gloss = 0.45;
        this._cubeMat.update();
        comp.meshInstances[0].material = this._cubeMat;
    }
};

ArTugas2Playcanvas.prototype._buildBaseUi = function () {
    var oldRoot = document.getElementById('ar-t2-ui-root');
    if (oldRoot) oldRoot.remove();

    var root = document.createElement('div');
    root.id = 'ar-t2-ui-root';
    root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;';

    // Panel HUD Atas (4 Baris identik Unity + slot P7 UX)
    var hud = document.createElement('div');
    hud.id = 'ar-t2-hud';
    hud.style.cssText =
        'position:fixed;top:8px;left:8px;right:8px;max-width:460px;z-index:9999;pointer-events:auto;' +
        'background:rgba(15,23,42,0.88);color:#f8fafc;padding:10px 12px;border-radius:10px;' +
        'border:1px solid rgba(56,189,248,0.55);box-shadow:0 4px 14px rgba(0,0,0,0.35);' +
        'font-family:Consolas,ui-monospace,monospace;font-size:11.5px;line-height:1.45;';

    var linesEl = document.createElement('div');
    linesEl.id = 'ar-t2-hud-lines';
    hud.appendChild(linesEl);
    this._hudLinesEl = linesEl;

    // Bar Tombol Bawah (Ergonomi Thumb Zone)
    var bar = document.createElement('div');
    bar.id = 'ar-t2-btn-bar';
    bar.style.cssText =
        'position:fixed;bottom:12px;left:8px;right:8px;margin:0 auto;max-width:640px;z-index:9999;' +
        'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;pointer-events:auto;' +
        'padding:6px;border-radius:14px;background:rgba(15,23,42,0.55);backdrop-filter:blur(6px);';

    var self = this;
    this._btnSync = this._makeButton('p4-btn-sync', 'Sync Cloud', '#0284c7', function () {
        self.syncCloud();
    });
    this._btnReset = this._makeButton('p7-btn-reset', 'Reset Posisi Kubus', '#7c3aed', function () {
        self.resetCubeFront();
    });

    bar.appendChild(this._btnSync);
    bar.appendChild(this._btnReset);

    root.appendChild(hud);
    root.appendChild(bar);
    document.body.appendChild(root);
};

ArTugas2Playcanvas.prototype._makeButton = function (id, text, bg, onClick) {
    var old = document.getElementById(id);
    if (old) old.remove();
    var btn = document.createElement('button');
    btn.id = id;
    btn.type = 'button';
    btn.textContent = text;
    btn.style.cssText =
        'padding:8px 11px;border:0;border-radius:999px;color:#fff;font-family:system-ui,sans-serif;' +
        'font-weight:700;font-size:11px;cursor:pointer;touch-action:manipulation;' +
        'box-shadow:0 2px 6px rgba(0,0,0,0.3);background:' + bg + ';';
    btn.addEventListener('click', function (e) {
        e.stopPropagation();
        onClick();
    });
    return btn;
};

// Kamera Live WebRTC (belakang kanvas WebGL transparan)
ArTugas2Playcanvas.prototype.startCamera = function () {
    if (this.state.isOrbitMode) return;
    if (document.getElementById('ar-t2-cam-video')) {
        this.state.cameraActive = true;
        return;
    }

    var video = document.createElement('video');
    video.id = 'ar-t2-cam-video';
    video.setAttribute('autoplay', '');
    video.setAttribute('playsinline', '');
    video.muted = true;
    video.style.cssText =
        'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;pointer-events:none;background:#000;';
    document.body.prepend(video);

    var self = this;
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false
        }).then(function (stream) {
            if (self.state.isOrbitMode) {
                stream.getTracks().forEach(function (t) { t.stop(); });
                if (video.parentNode) video.remove();
                return;
            }
            video.srcObject = stream;
            video.play().catch(function () {});
            self.state.cameraActive = true;
        }).catch(function () {
            // Fallback ke kamera default (misal webcam laptop)
            navigator.mediaDevices.getUserMedia({ video: true, audio: false })
                .then(function (stream) {
                    if (self.state.isOrbitMode) {
                        stream.getTracks().forEach(function (t) { t.stop(); });
                        if (video.parentNode) video.remove();
                        return;
                    }
                    video.srcObject = stream;
                    video.play().catch(function () {});
                    self.state.cameraActive = true;
                })
                .catch(function () {
                    self.state.cameraActive = false;
                    // Beri latar gelap rapi bila izin kamera ditolak/tidak ada kamera
                    if (self.entity && self.entity.camera && !self.state.isOrbitMode) {
                        self.entity.camera.clearColor = new pc.Color(0.08, 0.11, 0.18, 1);
                    }
                });
        });
    } else {
        this.state.cameraActive = false;
        if (this.entity && this.entity.camera && !this.state.isOrbitMode) {
            this.entity.camera.clearColor = new pc.Color(0.08, 0.11, 0.18, 1);
        }
    }
};

ArTugas2Playcanvas.prototype.stopCamera = function () {
    var vid = document.getElementById('ar-t2-cam-video') || document.getElementById('p1-cam-video');
    if (vid) {
        if (vid.srcObject && vid.srcObject.getTracks) {
            var tracks = vid.srcObject.getTracks();
            for (var i = 0; i < tracks.length; i++) {
                tracks[i].stop();
            }
        }
        vid.remove();
    }
    this.state.cameraActive = false;
};

// Interaksi sentuh: Tap singkat untuk memindah posisi kubus, Drag untuk memutar 360 derajat
ArTugas2Playcanvas.prototype._bindDragRotate = function () {
    var self = this;
    this._downX = 0;
    this._downY = 0;
    this._movedDist = 0;

    window.addEventListener('pointerdown', function (e) {
        if (e.target && (e.target.tagName === 'BUTTON' || (e.target.closest && e.target.closest('#ar-t2-hud, #ar-t2-btn-bar')))) {
            return;
        }
        self._isDragging = true;
        self._downX = e.clientX;
        self._downY = e.clientY;
        self._lastPointerX = e.clientX;
        self._lastPointerY = e.clientY;
        self._movedDist = 0;
    });

    window.addEventListener('pointermove', function (e) {
        if (!self._isDragging || !self._cube) return;
        var dx = e.clientX - self._lastPointerX;
        var dy = e.clientY - self._lastPointerY;
        self._lastPointerX = e.clientX;
        self._lastPointerY = e.clientY;
        self._movedDist += Math.hypot(dx, dy);
        if (self._movedDist >= 10) {
            self._cube.rotate(dy * 0.45, dx * 0.65, 0);
        }
    });

    window.addEventListener('pointerup', function (e) {
        if (!self._isDragging) return;
        self._isDragging = false;
        if (self._movedDist < 10) {
            self._moveCubeToScreenPoint(e.clientX, e.clientY);
        }
    });

    window.addEventListener('pointercancel', function () {
        self._isDragging = false;
    });
};

ArTugas2Playcanvas.prototype._moveCubeToScreenPoint = function (clientX, clientY) {
    if (!this._cube || !this.entity || !this.entity.camera) return;
    var cam = this.entity.camera;
    var rayOrigin = new pc.Vec3();
    var rayFar = new pc.Vec3();
    cam.screenToWorld(clientX, clientY, cam.nearClip, rayOrigin);
    cam.screenToWorld(clientX, clientY, cam.farClip, rayFar);
    var rayDir = new pc.Vec3().sub2(rayFar, rayOrigin).normalize();

    var halfH = (this.state.curScale || 0.25) * 0.5;
    var targetPos = new pc.Vec3();
    var hitFloor = false;

    // Jika ketukan mengarah ke bidang lantai/meja dalam jarak wajar (0.6 - 2.6 m)
    if (rayDir.y < -0.05) {
        var tFloor = (0 - rayOrigin.y) / rayDir.y;
        if (tFloor >= 0.6 && tFloor <= 2.6) {
            targetPos.set(
                rayOrigin.x + rayDir.x * tFloor,
                halfH,
                rayOrigin.z + rayDir.z * tFloor
            );
            hitFloor = true;
        }
    }

    // Jika mengetuk area atas atau di luar rentang lantai, letakkan 1.2 m searah ketukan
    if (!hitFloor) {
        targetPos.set(
            rayOrigin.x + rayDir.x * 1.2,
            rayOrigin.y + rayDir.y * 1.2,
            rayOrigin.z + rayDir.z * 1.2
        );
    }

    this._cube.enabled = true;
    this._cube.setPosition(targetPos);
    this.state.pesan = 'Kubus dipindah ke (' +
        targetPos.x.toFixed(2) + ', ' + targetPos.y.toFixed(2) + ', ' + targetPos.z.toFixed(2) + ') m';
    this.refreshHud();
};

// P4: Sinkronisasi Cloud JSON (+ Offline Cache tanpa crash)
ArTugas2Playcanvas.prototype.syncCloud = function () {
    var self = this;
    this.state.pesan = 'Menyinkronkan Cloud JSON...';
    this.refreshHud();

    var url = (this.cloudEndpointUrl || '').trim();
    if (!url || url.indexOf('<username>') !== -1) {
        this._applyOfflineCache('URL Cloud belum diisi', 0);
        return;
    }

    var sep = url.indexOf('?') !== -1 ? '&' : '?';
    var fullUrl = url + sep + 't=' + Date.now();
    var start = performance.now();

    var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 5000) : null;

    fetch(fullUrl, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
    })
        .then(function (res) {
            if (timeoutId) clearTimeout(timeoutId);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        })
        .then(function (data) {
            var ms = Math.round(performance.now() - start);
            if (!data || !data.status_alarm) {
                self._applyOfflineCache('payload JSON kosong', ms);
                return;
            }
            self._lastPayload = data;
            try {
                localStorage.setItem('ar_t2_cloud_cache', JSON.stringify(data));
            } catch (e) {}

            self.state.offlineFallback = false;
            self.state.syncCount += 1;
            self.state.lastLatencyMs = ms;
            self.state.statusAlarm = String(data.status_alarm).toUpperCase();
            if (data.pesan) self.state.pesan = String(data.pesan);
            if (typeof data.suhu === 'number' && data.suhu > 0) self.state.suhu = data.suhu;
            if (typeof data.kelembapan === 'number' && data.kelembapan > 0) self.state.kelembapan = data.kelembapan;

            self.applyStatusColor();
            self.refreshHud();
        })
        .catch(function (err) {
            if (timeoutId) clearTimeout(timeoutId);
            var ms = Math.round(performance.now() - start);
            var reason = (err && err.name === 'AbortError') ? 'timeout' : (err && err.message ? err.message : 'koneksi terputus');
            self._applyOfflineCache(reason, ms);
        });
};

ArTugas2Playcanvas.prototype._applyOfflineCache = function (reason, ms) {
    this.state.offlineFallback = true;
    this.state.lastLatencyMs = ms;

    var cached = this._lastPayload;
    if (!cached) {
        try {
            cached = JSON.parse(localStorage.getItem('ar_t2_cloud_cache') || 'null');
        } catch (e) {
            cached = null;
        }
    }

    if (cached && cached.status_alarm) {
        this.state.statusAlarm = String(cached.status_alarm).toUpperCase();
        if (typeof cached.suhu === 'number') this.state.suhu = cached.suhu;
        if (typeof cached.kelembapan === 'number') this.state.kelembapan = cached.kelembapan;
        this.state.pesan = 'Offline Cache aktif - data terakhir (' + reason + ')';
    } else {
        this.state.pesan = 'Offline Cache aktif - akses ditolak/offline (' + reason + ')';
    }

    this.applyStatusColor();
    this.refreshHud();
};

// Warna kubus identik Unity: Hijau AMAN, Oranye SIAGA, Merah DARURAT
ArTugas2Playcanvas.prototype.applyStatusColor = function () {
    if (!this._cubeMat) return;
    var st = this.state.statusAlarm;
    var c = new pc.Color(0.13, 0.77, 0.37); // AMAN Hijau
    if (st === 'DARURAT') {
        c = new pc.Color(0.86, 0.15, 0.15); // DARURAT Merah
    } else if (st === 'SIAGA') {
        c = new pc.Color(0.92, 0.58, 0.05); // SIAGA Oranye
    }
    this._cubeMat.diffuse = c;
    this._cubeMat.update();
};

// P7: Reset posisi kubus tepat 1.2 m di depan kamera
ArTugas2Playcanvas.prototype.resetCubeFront = function () {
    if (!this._cube || !this.entity) return;
    this._cube.enabled = true;
    var halfH = (this.state.curScale || 0.25) * 0.5;

    if (this.state.isOrbitMode) {
        this._cube.setPosition(0, halfH, -1.2);
        this._cube.setEulerAngles(0, 25, 0);
    } else {
        var camPos = this.entity.getPosition();
        var fwd = this.entity.forward;
        this._cube.setPosition(
            camPos.x + fwd.x * 1.2,
            camPos.y + fwd.y * 1.2,
            camPos.z + fwd.z * 1.2
        );
        var camRot = this.entity.getEulerAngles();
        this._cube.setEulerAngles(0, camRot.y + 25, 0);
    }

    this.state.pesan = 'Posisi kubus direset 1.2 m di depan kamera';
    this.refreshHud();
};

ArTugas2Playcanvas.prototype.update = function (dt) {
    this._hudTimer += dt;
    if (this._hudTimer >= 0.2) {
        this._hudTimer = 0;
        this.refreshHud();
    }
};

ArTugas2Playcanvas.prototype.refreshHud = function () {
    if (!this._hudLinesEl) return;
    var s = this.state;
    var p = this._cube ? this._cube.getPosition() : pc.Vec3.ZERO;

    var cloudState = s.offlineFallback
        ? '<span style="color:#fbbf24;font-weight:700">OFFLINE CACHE</span>'
        : '<span style="color:#4ade80;font-weight:700">SYNC #' + s.syncCount + ' (' + s.lastLatencyMs + ' ms)</span>';

    var alarmColor = '#4ade80';
    if (s.statusAlarm === 'SIAGA') alarmColor = '#fb923c';
    else if (s.statusAlarm === 'DARURAT') alarmColor = '#f87171';

    var cahayaTag = s.dimLight
        ? '<span style="color:#93c5fd">REDUP (0.35)</span>'
        : '<span style="color:#fde047">TERANG (1.30)</span>';

    var skalaTag = s.scaleLocked
        ? 'TERKUNCI 1:1 (' + s.curScale.toFixed(2) + 'm)'
        : 'BEBAS (' + s.curScale.toFixed(2) + 'm)';

    this._hudLinesEl.innerHTML =
        '<div style="color:#38bdf8;font-weight:700">TUGAS 2 AR (P4-P7) | ' + this.namaMahasiswa + ' (' + this.nimMahasiswa + ')</div>' +
        '<div>FPS: <b>' + Math.round(s.fpsNow) + '</b> (Min ' + Math.round(s.fpsMin) + ') | Cahaya: ' + cahayaTag +
        ' | Pos: (' + p.x.toFixed(2) + ',' + p.y.toFixed(2) + ',' + p.z.toFixed(2) + ')m</div>' +
        '<div>IoT: <b style="color:' + alarmColor + '">' + s.statusAlarm + '</b> (' + s.suhu.toFixed(1) + '&deg;C, ' +
        Math.round(s.kelembapan) + '%) | ' + cloudState + ' | Skala: ' + skalaTag + '</div>' +
        '<div style="color:#e2e8f0">Info: ' + s.pesan + '</div>';
};
