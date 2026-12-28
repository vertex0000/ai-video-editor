// The installed part of the panel. It shows the panel page from the website, so new looks arrive without installing anything,
// and hands the plans that page makes to After Effects. The page can only send data: no code from the internet runs in After Effects.
(function () {
  "use strict";
  var LIVE = "https://vertex0000.github.io/ai-video-editor/ae/index.html", COPY = "web/ae/index.html"; // the copy that was installed, for when there is no internet
  var ae = window.__adobe_cep__, note = document.getElementById("note"), frame = null, live = false, ready = false, timer = null;

  function open(url, isLive) {
    if (frame) frame.remove();
    ready = false;
    live = isLive;
    frame = document.createElement("iframe");
    frame.src = url;
    document.body.appendChild(frame);
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (ready) return;
      if (isLive) open(COPY, false); else note.textContent = "The panel could not start. Close it and open it again from Window > Extensions.";
    }, isLive ? 9000 : 15000);
  }
  function run(code, done) {
    if (!ae) return done("ERROR|This page only works inside After Effects.");
    ae.evalScript(code, done);
  }
  // JSON is also valid ExtendScript, apart from these two characters
  function literal(v) { return JSON.stringify(v).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029"); }

  // ---------- the sound of a layer, as numbers at 16000 a second ----------
  function read(path, done) {
    var x = new XMLHttpRequest(), url = "file://" + (path.charAt(0) === "/" ? "" : "/") + path.replace(/\\/g, "/").split("/").map(encodeURIComponent).join("/").replace(/^(\/?[A-Za-z])%3A/, "$1:");
    x.open("GET", url);
    x.responseType = "arraybuffer";
    x.onload = function () { done(x.response && x.response.byteLength ? x.response : null); };
    x.onerror = function () { done(null); };
    x.send();
  }
  /** AIFF, which After Effects writes and browsers can't read: 16 bit numbers, high byte first. */
  function aiff(buf) {
    var v = new DataView(buf), at = 12, ch = 0, bits = 0, rate = 0, ctx = new OfflineAudioContext(1, 1, 16000), out, n, i, c, sum, step, from, id, size;
    if (v.getUint32(0) !== 0x464F524D) return null;
    while (at + 8 <= v.byteLength) {
      id = v.getUint32(at); size = v.getUint32(at + 4);
      if (id === 0x434F4D4D) { ch = v.getUint16(at + 8); bits = v.getUint16(at + 14); rate = (v.getUint32(at + 18) / 2147483648) * Math.pow(2, v.getUint16(at + 16) - 16383); }
      if (id === 0x53534E44 && ch && bits % 8 === 0) {
        step = ch * bits / 8; from = at + 16; n = Math.floor(Math.min(size - 8, v.byteLength - from) / step);
        out = ctx.createBuffer(1, Math.max(1, n), rate);
        var data = out.getChannelData(0);
        for (i = 0; i < n; i++) { for (sum = 0, c = 0; c < ch; c++) sum += v.getInt16(from + i * step + c * bits / 8) / 32768; data[i] = sum / ch; }
        return out;
      }
      at += 8 + size + (size % 2);
    }
    return null;
  }
  function samples(sound) { // any number of channels and any speed -> one channel at 16000
    var ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * 16000)), 16000), s = ctx.createBufferSource();
    s.buffer = sound;
    s.connect(ctx.destination);
    s.start();
    return ctx.startRendering().then(function (b) { return b.getChannelData(0); });
  }
  function listen(id) {
    function send(info, data) { frame.contentWindow.postMessage({ answer: id, value: { samples: data, start: info.start, stretch: info.stretch, from: info["in"], to: info.out } }, "*", [data.buffer]); }
    function fail(text) { frame.contentWindow.postMessage({ answer: id, error: text }, "*"); }
    function load(info, orElse) {
      read(info.file, function (buf) {
        if (!buf) return orElse();
        var made = null;
        try { made = aiff(buf); } catch (e) { made = null; }
        (made ? Promise.resolve(made) : new OfflineAudioContext(1, 1, 16000).decodeAudioData(buf)).then(samples).then(function (d) { send(info, d); }).catch(orElse);
      });
    }
    function ask(code, then) { run(code, function (t) { t = String(t); if (t.indexOf("OK|") === 0) then(JSON.parse(t.slice(3))); else fail(t.replace(/^ERROR\|/, "")); }); }
    function render() { ask("aiVideoEditor.renderSound()", function (info) { load(info, function () { fail("The sound of this layer can't be read. Use the words file from the editor instead."); }); }); }
    ask("aiVideoEditor.sound()", function (info) { if (info.file && info.size < 6e8) load(info, render); else render(); });
  }

  // ---------- the Windows app, which asks Claude. Only these requests can be made, and only to this computer ----------
  var place = null; // where the app is: { port, key }
  function app(what, body, answer, again) {
    function go() {
      var x = new XMLHttpRequest();
      x.open("POST", "http://127.0.0.1:" + place.port + "/api/panel/" + what + "?key=" + place.key);
      x.setRequestHeader("Content-Type", "text/plain");
      x.timeout = 30000;
      x.onload = function () {
        var got = null;
        try { got = JSON.parse(x.responseText); } catch (err) { got = null; }
        if (x.status === 200 && got) return answer("OK|" + x.responseText);
        if (x.status === 403 && !again) { place = null; return app(what, body, answer, true); } // the app was started again
        if (x.status === 404 || x.status === 403) return answer("ERROR|The Windows app is too old. Install the new one, then try again.");
        answer("ERROR|" + ((got && got.error) || "The Windows app gave no answer."));
      };
      x.onerror = x.ontimeout = function () { if (!again) { place = null; app(what, body, answer, true); } else answer("ERROR|APP_CLOSED"); };
      x.send(literal(body || {}));
    }
    if (place) return go();
    run("aiVideoEditor.windowsApp()", function (t) {
      t = String(t);
      if (t.indexOf("OK|") === 0) try { place = JSON.parse(t.slice(3)); } catch (err) { place = null; }
      if (place) go(); else answer("ERROR|APP_CLOSED");
    });
  }
  /** Puts the sounds of an edit into the user's documents. files: { name: WAV file in base64 } */
  function keepSounds(files, answer) {
    run("aiVideoEditor.soundFolder()", function (t) {
      t = String(t);
      if (t.indexOf("OK|") !== 0) return answer(t);
      var folder = JSON.parse(t.slice(3)).replace(/\\/g, "/"), out = {}, name, path;
      for (name in files) {
        if (!/^[a-z]{2,20}$/.test(name)) continue;
        path = folder + "/" + name + ".wav";
        if (window.cep.fs.stat(path).err && window.cep.fs.writeFile(path, files[name], window.cep.encoding.Base64).err) return answer("ERROR|The sounds could not be saved.");
        out[name] = path;
      }
      answer("OK|" + JSON.stringify(out));
    });
  }

  window.addEventListener("message", function (e) {
    if (!frame || e.source !== frame.contentWindow || (live && e.origin !== "https://vertex0000.github.io")) return;
    var m = e.data;
    if (!m || typeof m !== "object") return;
    function answer(text) {
      var at = String(text).indexOf("|"), kind = String(text).slice(0, at), rest = String(text).slice(at + 1), value = null, error = null;
      if (kind === "OK") { try { value = JSON.parse(rest); } catch (err) { error = "After Effects gave an answer that can't be read."; } } else error = kind === "ERROR" ? rest : "After Effects did not answer. Close the panel and open it again.";
      if (frame) frame.contentWindow.postMessage({ answer: m.id, value: value, error: error }, "*");
    }
    if (m.ask === "ready") { ready = true; note.remove(); frame.className = "on"; }
    else if (m.ask === "info") run("aiVideoEditor.info()", answer);
    else if (m.ask === "listen") listen(m.id);
    else if (m.ask === "look") run("aiVideoEditor.look()", answer);
    else if (m.ask === "app" && /^(hello|make|study|forget|job|stop)$/.test(m.what)) app(m.what, m.body, answer);
    else if (m.ask === "sounds") keepSounds(m.files || {}, answer);
    else if (m.ask === "pick") {
      var got = window.cep.fs.showOpenDialogEx(false, false, "Choose a reel", "", ["mp4", "mov", "m4v", "webm", "mkv"], "Videos");
      answer("OK|" + JSON.stringify((got.data && got.data[0]) || null));
    }
    else if (m.ask === "build") {
      run("aiVideoEditor.place()", function (path) { // a plan is too long for one call, so it goes through a temporary file
        path = String(path);
        if (path.indexOf("OK|") !== 0) return answer(path);
        var file = JSON.parse(path.slice(3)), res = window.cep.fs.writeFile(file, literal(m.plan));
        if (res.err) return answer("ERROR|The temporary file could not be written.");
        run("aiVideoEditor.build(" + literal(file) + ")", answer);
      });
    } else if (m.ask === "font" && /^[A-Za-z0-9 ]+$/.test(m.name)) window.cep.util.openURLInDefaultBrowser("https://fonts.google.com/specimen/" + m.name.replace(/ /g, "+"));
  });
  open(LIVE, true);
})();
