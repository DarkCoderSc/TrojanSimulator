// Both classic skins pack their ticker characters in 5 × 6 cells.
// Keep the original glyphs and colors, including the punctuation and umlauts.
const glyphs = new Map();
[
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ"@',
  "0123456789….:()-'!_+\\/[]^&%,=$#",
  'ÅÖÄ?*',
].forEach((row, y) => Array.from(row).forEach((char, x) => glyphs.set(char, [x * 5, y * 6])));

function textCells(text) {
  const title = text.toUpperCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-');
  return Array.from(title, char => {
    if (/\s/.test(char)) return null;
    return glyphs.get(char) || glyphs.get(char.normalize('NFD')[0]) || glyphs.get('?');
  });
}

// VISCOLOR lists each skin's analyzer colors from the top down.
const base = {
  numbers: './base-2.91/NUMBERS.BMP', text: './base-2.91/TEXT.BMP',
  playlist: './base-2.91/PLEDIT.BMP',
  title: './base-2.91/TITLEBAR.BMP', main: './base-2.91/MAIN.BMP', frame: './base-2.91/GEN.BMP',
  analyzer: [
    '#ef3110','#ce2910','#d65a00','#d66600','#d67300','#c67b08','#dea518','#d6b521',
    '#bdde29','#94de21','#29ce10','#32be10','#39b510','#319c08','#299400','#188408',
  ],
  osc: ['#ffffff','#d6d6de','#b5bdbd','#a0aaaf','#949ca5'],
  peak: '#969696', barWidth: 1, step: 1,
};
const classified = {
  numbers: './classified/nums_ex.bmp', text: './classified/text.bmp',
  playlist: './classified/pledit.bmp',
  title: './classified/titlebar.bmp', main: './classified/main.bmp', frame: './classified/gen.bmp',
  analyzer: Array.from({length: 16}, (_, i) => i % 2 && i !== 15 ? '#274987' : '#fff'),
  osc: Array(5).fill('#fff'),
  peak: '#fff', barWidth: 3, step: 4,
};

// Join PLEDIT's footer tiles without their cyan separator. Keep the outside
// edges of the four original buttons and extend an unlettered column between
// them to make one continuous face for the clickable playlist name.
function drawPlaylistFooter(canvas, sheet, silver) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, 0, 72, 125, 38, 0, 0, 125, 38);
  ctx.drawImage(sheet, 126, 72, 150, 38, 125, 0, 150, 38);
  if (silver) ctx.drawImage(sheet, 19, 80, 1, 20, 20, 8, 94, 20);
  else ctx.drawImage(sheet, 31, 80, 1, 18, 17, 8, 103, 18);
}

function drawAboutTitle(ctx, title, active) {
  ctx.drawImage(title, 27, active ? 0 : 15, 275, 14, 0, 0, 275, 14);
}

// Assemble the 275px frame before scaling the window. Filtering a scaled
// GEN sheet directly picks up the cyan dividers around its individual tiles.
export function drawAboutFrame(ctx, {title, main, frame}, silver, active) {
  ctx.imageSmoothingEnabled = false;
  const bodyHeight = ctx.canvas.height - 14;
  drawAboutTitle(ctx, title, active);
  if (!bodyHeight) return;
  ctx.save();
  ctx.translate(0, 14);

  // Continue the shared TITLEBAR down to the last row of its bevel.
  const top = silver ? 4 : 1;
  ctx.drawImage(main, 0, 14, 275, top, 0, 0, 275, top);

  // WebKit decodes the last row of Classic's centre tile as cyan.
  // The right corner starts with three identical columns of the same bevel.
  const foot = bodyHeight - 14;
  ctx.drawImage(frame, 0, 42, 125, 14, 0, foot, 125, 14);
  ctx.drawImage(frame, 1, 57, 1, 14, 125, foot, 25, 14);
  ctx.drawImage(frame, 0, 57, 125, 14, 150, foot, 125, 14);

  // Match the inset to the caption. The Classic footer starts its
  // highlight three pixels too far right. Classified has a 2px lip.
  if (silver) {
    ctx.drawImage(frame, 127, 72, 25, 2, 8, top, 259, 2);
    ctx.fillRect(8, top + 2, 259, foot - top);
  } else {
    ctx.fillRect(7, top, 260, foot - top);
    ctx.drawImage(main, 268, 15, 1, 1, 268, 0, 1, 1);
    ctx.drawImage(frame, 10, 42, 3, 1, 7, foot, 3, 1);
  }

  // Run the rails over the black caps on the silver corners. Blend
  // into the darker metal at the foot or the shadow under Classic's title.
  const end = silver ? foot + 1 : foot;
  const left = silver ? 8 : 7;
  ctx.drawImage(frame, 127, 42, left, 1, 0, top, left, end - top);
  ctx.drawImage(frame, 139, 42, 8, 1, 267, top, 8, end - top);
  const fade = Math.min(32, end - top);
  for (let i = 0; i < fade; i++) {
    ctx.globalAlpha = 1 - i / fade;
    if (silver) {
      ctx.drawImage(frame, 0, 43, 8, 1, 0, end - 1 - i, 8, 1);
      ctx.drawImage(frame, 117, 58, 8, 1, 267, end - 1 - i, 8, 1);
    } else {
      ctx.drawImage(main, 0, 15, 7, 1, 0, top + i, 7, 1);
    }
  }
  ctx.restore();
}

function createAboutFrame(canvas) {
  const panel = canvas.parentElement;
  const sheets = {title:new Image(), main:new Image(), frame:new Image()};
  let skin, active = true;
  function paint() {
    const height = canvas.offsetHeight;
    if (!height || (canvas.height === height && panel.classList.contains('framed'))) return;
    if (Object.values(sheets).some(image => !image.complete || !image.naturalWidth)) return;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = getComputedStyle(panel).getPropertyValue('--surface').trim();
    drawAboutFrame(ctx, sheets, skin === classified, active);
    panel.classList.add('framed');
  }
  new ResizeObserver(paint).observe(canvas);
  return {
    setSkin(next) {
      skin = next;
      panel.classList.remove('framed');
      for (const [name, image] of Object.entries(sheets)) {
        image.onload = paint;
        image.src = new URL(skin[name], import.meta.url);
      }
    },
    setActive(value) {
      if (value === active) return;
      active = value;
      if (panel.classList.contains('framed')) drawAboutTitle(canvas.getContext('2d'), sheets.title, active);
    },
  };
}

function drawClock(canvas, numbers, time, remaining) {
  if (!numbers.complete || !numbers.naturalWidth) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // MAIN already has the colon. The leftmost cell normally holds a minus
  // sign and can also accommodate a third minute digit on long tracks.
  const digits = time.replace(':', '').padStart(4, '0').slice(-5);
  const x = [0, 12, 24, 42, 54];
  for (let i = 0; i < digits.length; i++) {
    ctx.drawImage(numbers, Number(digits[i]) * 9, 0, 9, 13, x[5 - digits.length + i], 0, 9, 13);
  }
  if (remaining && digits.length === 4) {
    if (numbers.naturalWidth >= 108) ctx.drawImage(numbers, 99, 0, 9, 13, 0, 0, 9, 13);
    else ctx.drawImage(numbers, 18, 6, 9, 1, 0, 6, 9, 1);
  }
}

// An animated display only. No stream samples, recordings or device audio
// are used. Adjacent columns share a beat envelope, with separate peak decay.
export function createDisplay({spectrum, miniSpectrum, ticker, compactTrack, digits, bitrate, sampleRate, balance, aboutFrame, playlistFooter}) {
  const about = createAboutFrame(aboutFrame);
  const meter = spectrum.getContext('2d'), mini = miniSpectrum.getContext('2d');
  const line = ticker.getContext('2d'), compact = compactTrack.getContext('2d');
  const heights = new Float32Array(75), peaks = new Float32Array(75);
  const modes = ['Spectrum analyzer','Oscilloscope','Visualization off'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let mode = 0, playing = false, active = false, hidden = false, timer;
  let strip = [], notice, expires = 0, offset = 0, nextScroll = 0, frame = 0;
  let skin, shaded = false, time = '0:00', remaining = false;
  const font = new Image(), numbers = new Image(), playlist = new Image();
  playlist.onload = () => drawPlaylistFooter(playlistFooter, playlist, skin === classified);
  numbers.onload = () => drawClock(digits, numbers, time, remaining);
  font.onload = () => {
    drawText(bitrate.getContext('2d'), textCells('128'));
    drawText(sampleRate.getContext('2d'), textCells('48'));
    paintCompactTrack();
    run();
  };

  // Draw only the visible cells, even for long track and artist names.
  function drawText(pen, cells, left = 0) {
    if (!font.complete || !font.naturalWidth) return;
    for (let i = Math.max(0, Math.floor(-left / 5)); i < cells.length; i++) {
      const x = left + i * 5;
      if (x >= pen.canvas.width) break;
      if (cells[i]) pen.drawImage(font, cells[i][0], cells[i][1], 5, 6, x, 0, 5, 6);
    }
  }

  function paintCompactTrack() {
    if (!font.complete || !font.naturalWidth) return;
    const limit = Math.floor(compactTrack.width / 5);
    compact.clearRect(0, 0, compactTrack.width, compactTrack.height);
    drawText(compact, strip.length > limit ? [...strip.slice(0, limit - 1), glyphs.get('…')] : strip);
  }

  function paintTitle(now) {
    if (now >= expires) notice = null;
    if (!font.complete || !font.naturalWidth) return;
    line.clearRect(0, 0, ticker.width, ticker.height);
    if (notice) return drawText(line, notice);
    const width = strip.length * 5;
    if (width > ticker.width && playing && now >= nextScroll && !reduced.matches) {
      offset = (offset + 1) % (width + 21);
      nextScroll = now + (offset ? 55 : 1200);
    }
    drawText(line, strip, -offset);
    if (offset > 0) drawText(line, strip, width + 21 - offset);
  }
  function drawMeter(advance = true) {
    const ctx = shaded ? mini : meter;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (mode === 2 || !active) return;
    if (shaded || mode === 1) {
      const center = Math.floor(ctx.canvas.height / 2);
      let last = center;
      for (let i = 0; i < ctx.canvas.width; i++) {
        const wave = 4 * Math.sin(i * .21 + frame * .32) + 2.5 * Math.sin(i * .56 - frame * .19);
        const y = Math.round(center + wave * center / 8);
        ctx.fillStyle = skin.osc[Math.floor(Math.abs(wave) / 2)];
        ctx.fillRect(i, Math.min(last, y), 1, Math.abs(y - last) + 1);
        last = y;
      }
      return;
    }
    // Playback can start in windowshade. Seed the first full-size frame even
    // when reduced motion or pause prevents a subsequent animation tick.
    if (advance || !heights.some(Boolean)) updateHeights();
    for (let i = 0; i < heights.length; i += skin.step) {
      for (let j = 0; j < Math.floor(heights[i]); j++) {
        ctx.fillStyle = skin.analyzer[15 - j];
        ctx.fillRect(i, 15 - j, skin.barWidth, 1);
      }
      ctx.fillStyle = skin.peak;
      if (peaks[i] >= 1) ctx.fillRect(i, 16 - Math.floor(peaks[i]), skin.barWidth, 1);
    }
  }
  function updateHeights() {
    const beat = Math.pow(.5 + .5 * Math.cos(frame * .59), 4);
    const tilt = balance.valueAsNumber * .017;
    for (let i = 0; i < 75; i++) {
      const band = i / 75;
      const pan = tilt * (band - .5);
      const wave = .46 + .25 * Math.sin(frame * .28 + i * .29) + .13 * Math.cos(frame * .6 + i * 1.52);
      const harmonic = Math.pow(.5 + .5 * Math.sin(i * 1.67 + .3 * Math.sin(frame * .17)), 5);
      const power = (wave + .88 * harmonic + beat * (.51 - band * .35)) * (1 - band ** 3 * .55);
      const target = (power * (7 + 7 * Math.random()) - 2.1) * Math.max(0, 1 + pan);
      heights[i] = Math.max(0, Math.min(16, target), heights[i] - 2.8);
      peaks[i] = Math.max(heights[i], peaks[i] - .67);
    }
  }
  function run() {
    clearTimeout(timer);
    if (hidden || document.hidden) return;
    const now = performance.now();
    if (!shaded) paintTitle(now);
    if (playing && !reduced.matches && mode !== 2) {
      frame++;
      drawMeter();
      timer = setTimeout(run, 45);
    } else if (!shaded && playing && !reduced.matches && strip.length * 5 > ticker.width) {
      timer = setTimeout(run, 60);
    } else if (!shaded && notice) timer = setTimeout(run, expires - now + 1);
  }
  document.addEventListener('visibilitychange', run);
  reduced.addEventListener('change', run);
  return {
    setSkin(id) {
      const next = id === 'classified' ? classified : base;
      if (next === skin) return;
      skin = next;
      about.setSkin(skin);
      playlist.src = new URL(skin.playlist, import.meta.url);
      numbers.src = new URL(skin.numbers, import.meta.url);
      font.src = new URL(skin.text, import.meta.url);
      drawMeter(false);
    },
    setAboutActive: about.setActive,
    setShaded(value) {
      shaded = value;
      drawMeter(false);
      run();
    },
    clock(value, showRemaining) {
      time = value;
      remaining = showRemaining;
      drawClock(digits, numbers, time, remaining);
    },
    track(label) {
      strip = textCells(label);
      paintCompactTrack();
      offset = 0;
      nextScroll = performance.now() + 1200;
      notice = null;
      run();
    },
    flash(text) {
      notice = textCells(text);
      expires = performance.now() + 1500;
      run();
    },
    state(started, running) {
      active = started;
      playing = running;
      if (!active) {
        heights.fill(0);
        peaks.fill(0);
        drawMeter();
      } else if (reduced.matches && playing) drawMeter();
      run();
    },
    hide(value) { hidden = value; run(); },
    cycle() {
      mode = (mode + 1) % modes.length;
      drawMeter();
      this.flash(modes[mode]);
      return modes[mode];
    },
  };
}
