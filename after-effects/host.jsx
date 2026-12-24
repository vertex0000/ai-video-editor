// Runs inside After Effects: builds comps and layers from a plan (see docs/ae/record.js and docs/ae/plan.js). ExtendScript, so old JavaScript only.
var aiVideoEditor = (function () {
  function quote(s) {
    return "\"" + String(s).replace(/[\\"]/g, "\\$&").replace(/[\x00-\x1f\u2028\u2029]/g, " ") + "\"";
  }
  function active() {
    var c = app.project ? app.project.activeItem : null;
    return c && c instanceof CompItem ? c : null;
  }
  function safe(fn) {
    return function (arg) {
      try { return "OK|" + fn(arg); } catch (err) { return "ERROR|" + (err.plain || (err.message || err) + (err.line ? " (line " + err.line + ")" : "")); }
    };
  }
  function stop(text) { var e = new Error(text); e.plain = text; throw e; }

  function info() {
    var c = active();
    return "{\"plugin\":2,\"version\":" + quote(app.version) + (c ? ",\"W\":" + c.width + ",\"H\":" + c.height + ",\"fps\":" + c.frameRate + ",\"name\":" + quote(c.name) + ",\"selected\":" + c.selectedLayers.length : "") + "}";
  }
  function place() { return quote(new File(Folder.temp.fsName + "/ai-video-editor-plan.json").fsName); }

  // ---------- keys ----------
  function same(v) { return v; }
  /** list: [[seconds, value], ...] */
  function animate(prop, list, from, map, hold) {
    var i, times = [], values = [], none = [];
    map = map || same;
    if (list.length === 1) { prop.setValue(map(list[0][1])); return; }
    for (i = 0; i < list.length; i++) { times.push(list[i][0] + from); values.push(map(list[i][1])); }
    prop.setValuesAtTimes(times, values);
    if (hold) for (i = 1; i <= prop.numKeys; i++) prop.setInterpolationTypeAtKey(i, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
    else if (prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL || prop.propertyValueType === PropertyValueType.TwoD_SPATIAL) {
      for (i = 0; i < values[0].length; i++) none.push(0);
      if (prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL && none.length === 2) none.push(0);
      for (i = 1; i <= prop.numKeys; i++) { prop.setSpatialAutoBezierAtKey(i, false); prop.setSpatialTangentsAtKey(i, none, none); } // straight lines between the keys
    }
  }
  function outline(closed, move) {
    return function (points) {
      var s = new Shape(), v = [], a = [], b = [], i, q;
      for (i = 0; i < points.length; i++) {
        q = move ? move(points[i]) : points[i];
        v.push([q[0], q[1]]);
        a.push([q[2] - q[0], q[3] - q[1]]);
        b.push([q[4] - q[0], q[5] - q[1]]);
      }
      s.vertices = v;
      s.inTangents = a;
      s.outTangents = b;
      s.closed = closed;
      return s;
    };
  }
  function addMask(layer, list, from, mode, move) {
    var mask = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    mask.maskMode = mode;
    animate(mask.property("ADBE Mask Shape"), list, from, outline(true, move));
  }
  function effect(layer, name, label) {
    var fx = layer.property("ADBE Effect Parade").addProperty(name);
    if (label) fx.name = label;
    return fx;
  }

  // ---------- fonts ----------
  var known = {}, missing = {};
  function font(d) {
    var style = d.font.split("-")[1], names = [style, style.replace("ExtraBold", "Extra Bold").replace("Italic", " Italic").replace(/^ /, "")], i, found;
    if (known[d.font]) return known[d.font];
    known[d.font] = d.font;
    if (app.fonts) {
      found = app.fonts.getFontsByPostScriptName(d.font);
      if (found && found.length && !found[0].isSubstitute) return d.font;
      names.push(style.replace("Italic", " Italic").replace(/^ /, ""));
      for (i = 0; i < names.length; i++) {
        found = app.fonts.getFontsByFamilyNameAndStyleName(d.family, names[i]);
        if (found && found.length && !found[0].isSubstitute) { known[d.font] = found[0].postScriptName; return known[d.font]; }
      }
      missing[d.family] = true;
    }
    return d.font;
  }

  // ---------- layers ----------
  var SIDES = { left: "LEFT_JUSTIFY", center: "CENTER_JUSTIFY", right: "RIGHT_JUSTIFY" };
  function addText(comp, l) {
    var layer = comp.layers.addText(l.doc[0][1].text), prop = layer.property("ADBE Text Properties").property("ADBE Text Document"), shrink = 1, wide;
    function write(d) {
      var doc = prop.value;
      doc.resetCharStyle();
      doc.resetParagraphStyle();
      doc.text = d.text;
      doc.font = font(d);
      doc.fontSize = Math.max(0.1, Math.min(1296, d.size * shrink));
      doc.tracking = d.spacing;
      doc.applyFill = true;
      doc.fillColor = d.color;
      if (d.line) {
        doc.applyStroke = true;
        doc.strokeColor = d.line.color;
        doc.strokeWidth = d.line.width;
        doc.strokeOverFill = false;
      } else doc.applyStroke = false;
      doc.justification = ParagraphJustification[SIDES[d.align]];
      return doc;
    }
    prop.setValue(write(l.doc[0][1]));
    if (missing[l.doc[0][1].family]) { // another font takes its place: keep the text inside its space
      wide = layer.sourceRectAtTime(0, false).width;
      if (wide > l.doc[0][1].width * 1.03) shrink = l.doc[0][1].width / wide;
    }
    if (l.doc.length > 1 || shrink < 1) animate(prop, l.doc, 0, write, true);
    return layer;
  }
  function addShape(comp, l) {
    var layer = comp.layers.addShape(), group = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group"), i, p, rep;
    function inside() { return layer.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group"); } // asked for again each time: adding to a group makes older references invalid
    group.name = l.name;
    for (i = 0; i < l.paths.length; i++) animate(inside().addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape"), l.paths[i].keys, 0, outline(l.paths[i].closed));
    function paint(c) { return [c[0], c[1], c[2], 1]; }
    if (l.line) {
      p = inside().addProperty("ADBE Vector Graphic - Stroke");
      animate(p.property("ADBE Vector Stroke Color"), l.color, 0, paint);
      animate(p.property("ADBE Vector Stroke Width"), l.line.width, 0);
      p.property("ADBE Vector Stroke Line Cap").setValue({ butt: 1, round: 2, square: 3 }[l.line.cap]);
      p.property("ADBE Vector Stroke Line Join").setValue({ miter: 1, round: 2, bevel: 3 }[l.line.join]);
    } else animate(inside().addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color"), l.color, 0, paint);
    if (l.repeat) for (i = 0; i < 2; i++) {
      if ((i ? l.repeat.ny : l.repeat.nx) < 2) continue;
      rep = inside().addProperty("ADBE Vector Filter - Repeater");
      rep.property("ADBE Vector Repeater Copies").setValue(i ? l.repeat.ny : l.repeat.nx);
      rep.property("ADBE Vector Repeater Transform").property("ADBE Vector Repeater Position").setValue(i ? [0, l.repeat.dy] : [l.repeat.dx, 0]);
    }
    return layer;
  }
  function fill(comp, layers) {
    var i, n, l, layer, move, fx, max, list;
    for (i = 0; i < layers.length; i++) {
      l = layers[i];
      layer = l.kind === "text" ? addText(comp, l) : addShape(comp, l);
      layer.name = String(l.name).substr(0, 60);
      move = layer.property("ADBE Transform Group");
      animate(move.property("ADBE Position"), l.position, 0);
      animate(move.property("ADBE Scale"), l.scale, 0);
      animate(move.property("ADBE Rotate Z"), l.rotation, 0);
      animate(move.property("ADBE Opacity"), l.opacity, 0);
      if (l.masks) for (n = 0; n < l.masks.length; n++) addMask(layer, l.masks[n], 0, n ? MaskMode.INTERSECT : MaskMode.ADD);
      if (l.fade) {
        fx = effect(layer, "ADBE Ramp");
        animate(fx.property(1), l.fade.from, 0);
        fx.property(2).setValue([l.fade.a[0], l.fade.a[1], l.fade.a[2], 1]);
        animate(fx.property(3), l.fade.to, 0);
        fx.property(4).setValue([l.fade.b[0], l.fade.b[1], l.fade.b[2], 1]);
      }
      if (l.blur) {
        fx = effect(layer, "ADBE Gaussian Blur 2");
        fx.property(1).setValue(l.blur);
        fx.property(3).setValue(0); // "repeat edge pixels" would cut the blur off in a square
      }
      if (l.shadow) {
        fx = effect(layer, "ADBE Drop Shadow", l.shadow.x || l.shadow.y ? "Shadow" : "Glow");
        fx.property(1).setValue([l.shadow.color[0], l.shadow.color[1], l.shadow.color[2], 1]);
        max = fx.property(2).hasMax ? fx.property(2).maxValue : 255; // this one is counted to 255 in scripts
        list = l.shadow.alpha;
        animate(fx.property(2), list, 0, function (v) { return v * max / 100; }, true);
        fx.property(3).setValue(Math.atan2(l.shadow.x, -l.shadow.y) * 180 / Math.PI);
        fx.property(4).setValue(Math.sqrt(l.shadow.x * l.shadow.x + l.shadow.y * l.shadow.y));
        fx.property(5).setValue(l.shadow.blur * 1.6);
      }
      layer.outPoint = Math.min(l.out, comp.duration);
      layer.inPoint = l["in"];
    }
  }
  function shelf() {
    var i, it;
    for (i = 1; i <= app.project.numItems; i++) { it = app.project.item(i); if (it instanceof FolderItem && it.name === "AI Video Editor") return it; }
    return app.project.items.addFolder("AI Video Editor");
  }
  function newComp(name, plan, layers) {
    var c = app.project.items.addComp(name, plan.W, plan.H, 1, Math.max(plan.seconds, 1 / plan.fps), plan.fps);
    c.parentFolder = shelf();
    fill(c, layers);
    return c;
  }

  // ---------- transitions ----------
  function push(layer, tracks, comp, from) {
    var move = layer.property("ADBE Transform Group"), a = move.property("ADBE Anchor Point").valueAtTime(from, false), p = move.property("ADBE Position").valueAtTime(from, false), s = move.property("ADBE Scale").valueAtTime(from, false);
    var kx = s[0] / 100 || 1, ky = s[1] / 100 || 1, mid = [a[0] + (comp.width / 2 - p[0]) / kx, a[1] + (comp.height / 2 - p[1]) / ky], fx, i, x = 0, y = 0;
    for (i = 0; i < tracks.blurX.length; i++) x = Math.max(x, tracks.blurX[i][1]);
    for (i = 0; i < tracks.blurY.length; i++) y = Math.max(y, tracks.blurY[i][1]);
    if (x > 1 || y > 1) {
      if (x > 1 && y > 1) { fx = effect(layer, "ADBE Gaussian Blur 2", "AI transition blur"); animate(fx.property(1), tracks.blurX, from); fx.property(3).setValue(1); } else {
        fx = effect(layer, "ADBE Motion Blur", "AI transition blur");
        fx.property(1).setValue(x > 1 ? 90 : 0);
        animate(fx.property(2), x > 1 ? tracks.blurX : tracks.blurY, from, function (v) { return v / Math.abs(x > 1 ? kx : ky); });
      }
    }
    fx = effect(layer, "ADBE Geometry2", "AI transition");
    fx.property(1).setValue(mid);
    animate(fx.property(2), tracks.move, from, function (v) { return [mid[0] + v[0] / kx, mid[1] + v[1] / ky]; });
    animate(fx.property(4), tracks.scale, from);
    animate(fx.property(8), tracks.rotate, from);
    animate(fx.property(9), tracks.opacity, from);
    return function (q) { var out = [], n; for (n = 0; n < 6; n += 2) out.push(a[0] + (q[n] - p[0]) / kx, a[1] + (q[n + 1] - p[1]) / ky); return out; };
  }
  /** The comps with the colours of a transition are made once, however many cuts use them. */
  function colours(plan) {
    return { over: plan.over.length ? newComp("Transition, " + plan.name, plan, plan.over) : null, behind: plan.behind.length ? newComp("Transition, " + plan.name + ", back", plan, plan.behind) : null };
  }
  function transition(plan) {
    var comp = active(), two, a, b;
    if (!comp) stop("Open the comp with your video first.");
    two = comp.selectedLayers;
    if (two.length !== 2) stop("Select the two layers that meet at the cut, then try again.");
    a = two[0].inPoint <= two[1].inPoint ? two[0] : two[1];
    b = a === two[0] ? two[1] : two[0];
    if (a.inPoint === b.inPoint) stop("The two layers start at the same time. One has to follow the other.");
    if (!a.hasVideo || !b.hasVideo || !(a instanceof AVLayer) || !(b instanceof AVLayer)) stop("Select two video layers.");
    if (a.locked || b.locked) stop("One of the two layers is locked. Unlock it first.");
    if (a.outPoint < b.inPoint - comp.frameDuration * 1.5) stop("There is a gap between the two layers. Move them together first.");
    join(comp, a, b, plan, colours(plan));
    return comp.name;
  }
  function join(comp, a, b, plan, sheets) {
    var cut = b.inPoint, one = comp.frameDuration, last, remap, value, toLayer, i, extra;
    // the last picture of the first layer stays on screen while the second one comes in; the first layer itself is not changed
    last = a.duplicate();
    last.name = a.name.substr(0, 40) + " (last picture)";
    if (last.hasAudio) last.audioEnabled = false;
    if (last.canSetTimeRemapEnabled) {
      last.timeRemapEnabled = true;
      remap = last.property("ADBE Time Remapping");
      value = remap.valueAtTime(Math.min(cut, a.outPoint) - one, false);
      while (remap.numKeys > 1) remap.removeKey(remap.numKeys);
      if (remap.numKeys) remap.setValueAtKey(1, value); else remap.setValue(value);
    }
    last.outPoint = cut + plan.seconds;
    last.inPoint = cut;
    if (plan.oldOnTop) last.moveBefore(b); else last.moveAfter(b);
    push(last, plan.old, comp, cut);
    toLayer = push(b, plan["new"], comp, cut);
    for (i = 0; i < plan.masks.length; i++) addMask(b, plan.masks[i], cut, MaskMode.ADD, toLayer);
    if (sheets.over) {
      extra = comp.layers.add(sheets.over);
      extra.startTime = cut;
      extra.moveBefore(plan.oldOnTop ? last : b);
    }
    if (sheets.behind) {
      extra = comp.layers.add(sheets.behind);
      extra.startTime = cut;
      extra.moveAfter(plan.oldOnTop ? b : last);
    }
  }

  // ---------- cuts on the beats ----------
  /** One long layer is split on the beats. Several layers are put one after the other, each as long as the wanted number of beats. */
  function onBeats(plan) {
    var comp = active(), picked, clips = [], parts = [], beats = plan.beats, i, l, k, n, length, next, sheets, made = 0, left = 0;
    if (!comp) stop("Open the comp with your clips first.");
    picked = comp.selectedLayers;
    for (i = 0; i < picked.length; i++) if (picked[i] instanceof AVLayer && picked[i].hasVideo) clips.push(picked[i]);
    if (!clips.length) stop("Select the video layers to cut, then try again.");
    for (i = 0; i < clips.length; i++) if (clips[i].locked) stop("The layer \"" + clips[i].name + "\" is locked. Unlock it first.");
    clips.sort(function (a, b) { return a.inPoint - b.inPoint || a.index - b.index; });
    if (clips.length === 1) {
      l = clips[0];
      parts.push(l);
      for (k = 0; k < beats.length; k += plan.every) {
        if (beats[k] <= l.inPoint + 0.2 || beats[k] >= l.outPoint - 0.2) continue;
        next = l.duplicate();
        next.inPoint = beats[k];
        l.outPoint = beats[k];
        l = next;
        parts.push(l);
      }
      if (parts.length < 2) stop("No beat falls inside this layer. Put it under the music first.");
    } else {
      k = 0;
      for (i = 0; i < clips.length; i++) {
        l = clips[i];
        if (k >= beats.length - 1) { left = clips.length - i; break; }
        length = l.source instanceof FootageItem && l.source.mainSource.isStill ? 1e9 : l.outPoint - l.inPoint;
        n = Math.min(plan.every, beats.length - 1 - k);
        while (n > 1 && beats[k + n] - beats[k] > length + 0.001) n--;
        if (beats[k + n] - beats[k] > length + 0.001) { left++; continue; } // shorter than one beat
        l.startTime += beats[k] - l.inPoint;
        l.outPoint = beats[k + n];
        k += n;
        parts.push(l);
      }
      if (parts.length < 2) stop("The clips are too short for the beats of this music.");
    }
    if (plan.look) {
      sheets = colours(plan.look);
      for (i = 1; i < parts.length; i++) join(comp, parts[i - 1], parts[i], plan.look, sheets);
    }
    made = parts.length - 1;
    return "{\"cuts\":" + made + ",\"left\":" + left + "}";
  }

  // ---------- scenes and captions ----------
  function add(plan) {
    var comp = active(), made, layer, from, op;
    if (!comp) { comp = app.project.items.addComp("AI Video Editor", plan.W, plan.H, 1, Math.max(10, plan.seconds), plan.fps); comp.openInViewer(); }
    from = plan.atStart ? 0 : comp.time;
    made = newComp(plan.name, plan, plan.layers);
    layer = comp.layers.add(made);
    layer.startTime = from;
    if (plan.sheet) addMask(layer, plan.sheet, from, MaskMode.ADD);
    if (plan.fadeOut) {
      op = layer.property("ADBE Transform Group").property("ADBE Opacity");
      op.setValueAtTime(from + plan.seconds - plan.fadeOut, 100);
      op.setValueAtTime(from + plan.seconds, 0);
    }
    return comp.name;
  }
  // ---------- animations for text that is already there ----------
  /** How far a letter, word or line still is from its place, from 100 to 0, as an expression. The same sums as amount() in docs/ae/moves.js. */
  function amount(m) {
    var dur = Math.max(0.01, Number(m.dur) || 0.5), each = Math.max(0, Number(m.each) || 0); // only numbers may get into the expression
    var one = "var i = textIndex - 1, n = textTotal, d = " + dur + ", s = Math.min(" + each + ", 1.5 / n), t = time - inPoint;\n";
    if (m.by === "all") one = one.replace("textIndex - 1, n = textTotal", "0, n = 1");
    if (m.loop) return one + "100 * Math.sin(2 * Math.PI * (t / d) - i * 0.6);";
    return one + "function left(x) {\n  x = Math.min(1, Math.max(0, x));\n  " + {
      out: "return Math.pow(1 - x, 3);",
      back: "var y = x - 1; return -(2.7 * y * y * y + 1.7 * y * y);",
      bounce: "var y = x < 1 / 2.75 ? 7.5625 * x * x : x < 2 / 2.75 ? 7.5625 * Math.pow(x - 1.5 / 2.75, 2) + 0.75 : x < 2.5 / 2.75 ? 7.5625 * Math.pow(x - 2.25 / 2.75, 2) + 0.9375 : 7.5625 * Math.pow(x - 2.625 / 2.75, 2) + 0.984375; return 1 - y;",
      step: "return x > 0 ? 0 : 1;"
    }[m.ease] + "\n}\nvar a = left((t - i * s) / d);\n" + (m.out ? "var e = (time - (outPoint - d - (n - 1) * s) - i * s) / d;\nif (e > 0) a = " + (m.ease === "step" ? "1" : "Math.pow(Math.min(1, e), 3)") + ";\n" : "") + "100 * a;";
  }
  var MINE = "AI text animation";
  function clear(all) {
    var i, n = 0;
    for (i = all.numProperties; i >= 1; i--) if (all.property(i).name === MINE) { all.property(i).remove(); n++; }
    return n;
  }
  function textMove(plan) {
    var comp = active(), layers = [], i, k, m = plan.move, done = 0, all, more, size, group, add, sel, prop, from, v;
    if (!comp) stop("Open the comp with your text first.");
    for (i = 0; i < comp.selectedLayers.length; i++) if (comp.selectedLayers[i] instanceof TextLayer) layers.push(comp.selectedLayers[i]);
    if (!layers.length) stop("Select a text layer first, then try again.");
    for (i = 0; i < layers.length; i++) if (layers[i].locked) stop("The layer \"" + layers[i].name + "\" is locked. Unlock it first.");
    for (i = 0; i < layers.length; i++) {
      all = layers[i].property("ADBE Text Properties").property("ADBE Text Animators");
      k = clear(all); // another style takes the place of the one before
      if (plan.remove) { if (k) done++; continue; }
      size = layers[i].property("ADBE Text Properties").property("ADBE Text Document").value.fontSize;
      from = m.from;
      if (from.scale !== undefined || from.rotate) { // turn and grow around the middle of each letter, word or line
        more = layers[i].property("ADBE Text Properties").property("ADBE Text More Options");
        more.property("ADBE Text Anchor Point Option").setValue({ letters: 1, words: 2, lines: 3, all: 4 }[m.by]);
        more.property("ADBE Text Anchor Point Align").setValue([0, -35]);
      }
      all.addProperty("ADBE Text Animator").name = MINE;
      group = function () { return all.property(all.numProperties); }; // asked for again each time, as with shapes
      add = function (name, value) { group().property("ADBE Text Animator Properties").addProperty(name).setValue(value); };
      if (from.x || from.y) add("ADBE Text Position 3D", [(from.x || 0) * size, (from.y || 0) * size, 0]);
      if (from.scale !== undefined) add("ADBE Text Scale 3D", [from.scale, from.scale, 100]);
      if (from.rotate) add("ADBE Text Rotation", from.rotate);
      if (from.opacity !== undefined) add("ADBE Text Opacity", from.opacity);
      if (from.blur) add("ADBE Text Blur", [from.blur * size, from.blur * size]);
      if (from.tracking) add("ADBE Text Tracking Amount", from.tracking);
      group().property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
      sel = group().property("ADBE Text Selectors").property(1);
      sel.property("ADBE Text Range Type2").setValue({ letters: 2, words: 3, lines: 4, all: 4 }[m.by]);
      prop = group().property("ADBE Text Selectors").property(1).property("ADBE Text Expressible Amount");
      prop.expression = amount(m);
      if (prop.expressionError) { v = prop.expressionError; clear(all); stop("After Effects did not accept the animation: " + v); }
      done++;
    }
    if (plan.remove && !done) stop("The selected text has no animation from this panel.");
    return "{\"done\":" + done + "}";
  }

  // ---------- sound, for captions ----------
  function heard() {
    var comp = active(), l;
    if (!comp) stop("Open the comp with your video first.");
    if (comp.selectedLayers.length !== 1) stop("Select one layer with speech, then try again.");
    l = comp.selectedLayers[0];
    if (!(l instanceof AVLayer) || !l.hasAudio) stop("The selected layer has no sound.");
    return { comp: comp, layer: l };
  }
  /** Where the sound of the selected layer is. A file that is played as it is can be read directly; anything else is rendered first. */
  function sound() {
    var h = heard(), l = h.layer, src = l.source, file = src instanceof FootageItem && src.mainSource instanceof FileSource && !l.timeRemapEnabled ? src.file : null;
    return "{\"file\":" + (file && file.exists ? quote(file.fsName) : "null") + ",\"size\":" + (file ? file.length : 0) + ",\"start\":" + l.startTime + ",\"stretch\":" + l.stretch / 100 + ",\"in\":" + l.inPoint + ",\"out\":" + l.outPoint + "}";
  }
  function renderSound() {
    var h = heard(), from = h.layer.inPoint, to = Math.min(h.layer.outPoint, h.comp.duration), queue = app.project.renderQueue, off = [], temp, copy, item, om, i, name = null, file, path;
    temp = app.project.items.addComp("AI Video Editor sound", 16, 16, 1, Math.max(0.1, to - from), h.comp.frameRate);
    try {
      h.layer.copyToComp(temp);
      copy = temp.layer(1);
      copy.audioEnabled = true;
      copy.startTime -= from;
      for (i = 1; i <= queue.numItems; i++) if (queue.item(i).status === RQItemStatus.QUEUED) { queue.item(i).render = false; off.push(queue.item(i)); }
      item = queue.items.add(temp);
      om = item.outputModule(1);
      for (i = 0; i < om.templates.length; i++) if (/^(wav|wave|aiff)/i.test(om.templates[i])) { name = om.templates[i]; if (/^wav/i.test(name)) break; }
      if (!name) stop("After Effects can't read the sound of this layer. Use an MP4, MP3 or WAV file, or the words file from the editor.");
      om.applyTemplate(name);
      file = new File(Folder.temp.fsName + "/ai-video-editor-sound" + (/^wav/i.test(name) ? ".wav" : ".aif"));
      if (file.exists) file.remove();
      om.file = file;
      queue.render();
      path = om.file.fsName;
    } finally {
      if (item) item.remove();
      for (i = 0; i < off.length; i++) off[i].render = true;
      temp.remove();
      h.comp.openInViewer();
    }
    return "{\"file\":" + quote(path) + ",\"start\":" + from + ",\"stretch\":1,\"in\":" + from + ",\"out\":" + to + "}";
  }

  function build(path) {
    var file = new File(path), text, plan, name, list = [], k;
    file.encoding = "UTF-8";
    if (!file.open("r")) stop("The plan could not be read.");
    text = file.read();
    file.close();
    file.remove();
    plan = eval("(" + text + ")"); // written by shell.js with JSON.stringify, so it can only be data
    known = {};
    missing = {};
    if (!app.project) app.newProject();
    app.beginUndoGroup("AI Video Editor: " + plan.name);
    try {
      if (plan.type === "beats") return onBeats(plan);
      if (plan.type === "text") return textMove(plan);
      name = plan.type === "transition" ? transition(plan) : add(plan);
    } finally { app.endUndoGroup(); }
    for (k in missing) if (missing.hasOwnProperty(k)) list.push(quote(k));
    return "{\"comp\":" + quote(name) + ",\"missing\":[" + list.join(",") + "]}";
  }
  return { info: safe(info), sound: safe(sound), renderSound: safe(renderSound), place: safe(place), build: safe(build) };
})();
