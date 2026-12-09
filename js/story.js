(function () {
  'use strict';

  var FONT_DISPLAY = '"Cormorant Garamond", Georgia, serif';
  var FONT_BODY = '"Spectral", Georgia, serif';
  var FONT_UI = '"Inter Tight", -apple-system, BlinkMacSystemFont, sans-serif';

  var CFG = {
    damping: 0.09,
    sensitivity: 1.0,
    lift: 0.28,
    shadow: 1.0,
    autoSettle: true
  };

  var viewEl, canvas, ctx, wrap, indicator, btnPrev, btnNext, progressTrack, progressFill, backBtn, backLabelEl, homeLink;
  var active = false;
  var rafId = null;
  var initialized = false;
  var onBackCb = null;
  var onLooksCb = null;

  var SPREADS = [
    {
      label: 'ОБКЛАДИНКА',
      left: null,
      right: {
        imgSrc: 'img/story/cover_front.jpg',
        isCover: true,
        customRender: renderFrontCoverType
      }
    },
    {
      label: 'ВСТУП',
      left: {
        imgSrc: 'img/story/s0_left.jpg',
        customRender: renderIntroLeftType
      },
      right: {
        imgSrc: 'img/story/s0_right.jpg'
      }
    },
    {
      label: '01 / ВІДЧИНЕНІ ДВЕРІ',
      left: {
        imgSrc: 'img/story/s1_left.jpg',
        customRender: renderSpread01LeftType
      },
      right: {
        imgSrc: 'img/story/s1_right.jpg'
      }
    },
    {
      label: '02 / НЕ ДО КІНЦЯ РОЗГАДАНЕ',
      left: {
        imgSrc: 'img/story/s2_left.jpg',
        customRender: renderSpread02LeftType
      },
      right: {
        imgSrc: 'img/story/s2_right.jpg',
        customRender: renderSpread02RightType
      }
    },
    {
      label: '03 / ВСЕРЕДИНІ СЮЖЕТУ',
      left: {
        imgSrc: 'img/story/s3_left.jpg',
        cropRight: 0.05,
        customRender: renderSpread03LeftType,
        cta: {
          text: 'УВІЙТИ В ОБРАЗИ  →',
          x: 0.115,
          y: 0.875,
          w: 0.44,
          h: 0.055
        }
      },
      right: {
        imgSrc: 'img/story/s3_right.jpg'
      }
    },
    {
      label: 'ЗВОРОТ',
      left: {
        imgSrc: 'img/story/cover_back.jpg',
        isCover: true,
        customRender: renderBackCoverType
      },
      right: null
    }
  ];

  var SPREAD_COUNT = SPREADS.length;
  var MAX_POS = SPREAD_COUNT - 1;

  var imageCache = new Map();
  var pageCanvasCache = new Map();
  var pageCacheVersion = 0;
  var paperPattern = null;

  function invalidatePageCache() {
    pageCacheVersion++;
  }

  function preloadImages() {
    SPREADS.forEach(function (sp) {
      [sp.left, sp.right].forEach(function (side) {
        if (side && side.imgSrc && !imageCache.has(side.imgSrc)) {
          var im = new Image();
          im.onload = invalidatePageCache;
          im.src = side.imgSrc;
          imageCache.set(side.imgSrc, im);
        }
      });
    });
  }

  var state = {
    pos: 0,
    targetPos: 0,
    velocity: 0,
    hoverPeek: 0,
    hoverPeekTarget: 0,
    hoverSide: 1,
    hoverY: 0.85,
    hoverCta: false,
    dragging: false,
    pointerDown: false,
    pointerId: null,
    dragDir: 1,
    dragBaseSpread: 0,
    dragAnchorTop: false,
    turnAnchorTop: false,
    dragPoint: null,
    dragStartX: 0,
    dragStartY: 0,
    dragShiftX: 0,
    dragMoved: false,
    lastWheelTime: 0,
    wheelActive: false,
    introStart: null,
    introOpened: false,
    introCancelled: false,
    closeSwirlStart: null,
    closeSwirlDir: 1,
    prevTargetSpread: 0,
    pose: { tx: 0, ty: 0, rot: 0, scale: 1, alpha: 1 }
  };

  var geom = { dpr: 1, cw: 900, ch: 620, ox: 60, oy: 40, pw: 380, ph: 510 };
  var lastTickTime = 0;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function smoothstep(t) {
    var c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  function formatNum(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function getCenterShift(pos) {
    var W = geom.pw;
    if (pos < 1) return -W * 0.5 * (1 - smoothstep(pos));
    if (pos > MAX_POS - 1) return W * 0.5 * smoothstep(pos - (MAX_POS - 1));
    return 0;
  }

  function drawTrackedText(targetCtx, text, x, y, tracking, align) {
    var chars = Array.from(text);
    var totalW = 0;
    var widths = chars.map(function (ch) {
      var w = targetCtx.measureText(ch).width;
      totalW += w;
      return w;
    });
    totalW += tracking * Math.max(0, chars.length - 1);

    var cursorX = x;
    if (align === 'center') cursorX = x - totalW * 0.5;
    else if (align === 'right') cursorX = x - totalW;

    targetCtx.textAlign = 'left';
    for (var i = 0; i < chars.length; i++) {
      targetCtx.fillText(chars[i], cursorX, y);
      cursorX += widths[i] + tracking;
    }
    return totalW;
  }

  function drawWrappedParagraphs(targetCtx, paragraphs, opts) {
    var x = opts.x, y = opts.y, maxW = opts.maxW, font = opts.font, lineHeight = opts.lineHeight, paraGap = opts.paraGap, color = opts.color, align = opts.align;
    targetCtx.save();
    targetCtx.font = font;
    targetCtx.fillStyle = color;
    targetCtx.textBaseline = 'top';
    targetCtx.textAlign = align || 'left';

    var curY = y;
    for (var p = 0; p < paragraphs.length; p++) {
      var words = paragraphs[p].split(/\s+/);
      var line = '';
      for (var i = 0; i < words.length; i++) {
        var test = line ? line + ' ' + words[i] : words[i];
        if (targetCtx.measureText(test).width > maxW && line) {
          targetCtx.fillText(line, x, curY);
          line = words[i];
          curY += lineHeight;
        } else {
          line = test;
        }
      }
      if (line) {
        targetCtx.fillText(line, x, curY);
        curY += lineHeight;
      }
      if (p < paragraphs.length - 1) {
        curY += paraGap != null ? paraGap : lineHeight * 0.52;
      }
    }
    targetCtx.restore();
    return curY;
  }

  function renderFrontCoverType(targetCtx, x, y, W, H) {
    targetCtx.save();
    targetCtx.textBaseline = 'top';

    var mastSize = H * 0.148;
    targetCtx.font = '400 ' + mastSize.toFixed(1) + 'px ' + FONT_DISPLAY;
    var mastGrad = targetCtx.createLinearGradient(x + W * 0.06, y, x + W * 0.94, y);
    mastGrad.addColorStop(0, 'rgba(18, 17, 16, 0.96)');
    mastGrad.addColorStop(0.32, 'rgba(22, 21, 20, 0.94)');
    mastGrad.addColorStop(0.55, 'rgba(165, 164, 160, 0.92)');
    mastGrad.addColorStop(1, 'rgba(232, 231, 228, 0.95)');
    targetCtx.fillStyle = mastGrad;
    targetCtx.shadowColor = 'rgba(0, 0, 0, 0.22)';
    targetCtx.shadowBlur = H * 0.012;
    drawTrackedText(targetCtx, 'MISTL', x + W * 0.5, y + H * 0.055, W * 0.025, 'center');
    targetCtx.shadowBlur = 0;

    var metaSize = H * 0.0175;
    targetCtx.font = '500 ' + metaSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(24, 23, 21, 0.88)';
    var lx = x + W * 0.068;
    var lh = metaSize * 1.38;
    drawTrackedText(targetCtx, 'FICTION /', lx, y + H * 0.455, metaSize * 0.1, 'left');
    drawTrackedText(targetCtx, 'WORLDBUILDING', lx, y + H * 0.455 + lh, metaSize * 0.1, 'left');
    drawTrackedText(targetCtx, 'ISSUE', lx, y + H * 0.455 + lh * 2, metaSize * 0.1, 'left');

    var idxSize = H * 0.0185;
    targetCtx.font = '500 ' + idxSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(24, 23, 21, 0.86)';
    drawTrackedText(targetCtx, '01', lx, y + H * 0.635, idxSize * 0.12, 'left');
    drawTrackedText(targetCtx, '02', lx, y + H * 0.635 + idxSize * 1.48, idxSize * 0.12, 'left');
    drawTrackedText(targetCtx, '03', lx, y + H * 0.635 + idxSize * 2.96, idxSize * 0.12, 'left');

    var dateSize = H * 0.0175;
    targetCtx.font = '400 ' + dateSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(242, 240, 236, 0.9)';
    drawTrackedText(targetCtx, '01 / 2026', lx, y + H * 0.922, dateSize * 0.12, 'left');
    targetCtx.restore();
  }

  function renderIntroLeftType(targetCtx, x, y, W, H) {
    targetCtx.save();
    targetCtx.textBaseline = 'top';
    var centerX = x + W * 0.565;

    var titleSize = H * 0.086;
    targetCtx.font = '400 ' + titleSize.toFixed(1) + 'px ' + FONT_DISPLAY;
    targetCtx.fillStyle = 'rgba(16, 15, 13, 0.96)';
    drawTrackedText(targetCtx, 'MISTL', centerX, y + H * 0.305, W * 0.018, 'center');

    var subSize = H * 0.0165;
    targetCtx.font = '500 ' + subSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(20, 19, 17, 0.9)';
    drawTrackedText(targetCtx, 'A PLACE TO IMAGINE.', centerX, y + H * 0.41, subSize * 0.22, 'center');

    targetCtx.strokeStyle = 'rgba(20, 19, 17, 0.28)';
    targetCtx.lineWidth = 0.9;
    targetCtx.beginPath();
    targetCtx.moveTo(centerX - W * 0.075, y + H * 0.472);
    targetCtx.lineTo(centerX + W * 0.075, y + H * 0.472);
    targetCtx.stroke();

    var bodySize = Math.max(11.5, H * 0.0248);
    drawWrappedParagraphs(
      targetCtx,
      [
        'У дитинстві найбільше захоплювало одне: хтось вигадав цілий світ із власним повітрям, правилами й тінями — і зміг відчинити двері, щоб ти опинилася всередині. Цей проєкт влаштований так само. Це не сповідь про «я створила бренд». Це спроба зібрати світ, у який можна зайти.'
      ],
      {
        x: x + W * 0.235,
        y: y + H * 0.515,
        maxW: W * 0.67,
        font: '400 ' + bodySize.toFixed(2) + 'px ' + FONT_BODY,
        lineHeight: bodySize * 1.48,
        color: 'rgba(16, 15, 13, 0.95)'
      }
    );
    targetCtx.restore();
  }

  function renderSpread01LeftType(targetCtx, x, y, W, H) {
    targetCtx.save();
    targetCtx.textBaseline = 'top';
    var lx = x + W * 0.095;

    var kickerSize = H * 0.0155;
    targetCtx.font = '500 ' + kickerSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(22, 21, 19, 0.84)';
    drawTrackedText(targetCtx, 'FICTION / WORLDBUILDING ISSUE', lx, y + H * 0.055, kickerSize * 0.14, 'left');

    var headSize = H * 0.056;
    var headLines = ['ЧУЖИЙ', 'СВІТ', 'У ТЕМНОМУ', 'ПОЛЯРНОМУ', 'СВІТЛІ'];
    targetCtx.font = '400 ' + headSize.toFixed(1) + 'px ' + FONT_DISPLAY;
    targetCtx.fillStyle = 'rgba(15, 14, 12, 0.97)';
    var hy = y + H * 0.112;
    for (var i = 0; i < headLines.length; i++) {
      targetCtx.fillText(headLines[i], lx, hy);
      hy += headSize * 1.02;
    }

    var ruleY = y + H * 0.425;
    targetCtx.strokeStyle = 'rgba(20, 19, 17, 0.28)';
    targetCtx.lineWidth = 0.9;
    targetCtx.beginPath();
    targetCtx.moveTo(lx, ruleY);
    targetCtx.lineTo(lx + W * 0.16, ruleY);
    targetCtx.stroke();

    var subSize = H * 0.018;
    targetCtx.font = '500 ' + subSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(16, 15, 13, 0.95)';
    drawTrackedText(targetCtx, '01 / ВІДЧИНЕНІ ДВЕРІ', lx, y + H * 0.448, subSize * 0.12, 'left');

    var bodySize = Math.max(11.2, H * 0.0235);
    drawWrappedParagraphs(
      targetCtx,
      [
        'Коли читаєш хорошу книжку, тебе тримає не біографія автора на останній сторінці. Тебе тримає простір між рядками: як пахне кімната, чому в кутку стоїть тінь, що саме не промовляється вголос і яке відчуття залишається, коли закриваєш сторінку.',
        'Нам завжди хотілося зробити не «ще один магазин із речами», а місце, схоже на уривок із чужої фантазії. Де силует, темна шкіра, срібло й сірий серпанок працюють як декорації та мова одного вигаданого світу — без зайвого шуму й дешевої яскравості.'
      ],
      {
        x: lx,
        y: y + H * 0.495,
        maxW: W * 0.81,
        font: '400 ' + bodySize.toFixed(2) + 'px ' + FONT_BODY,
        lineHeight: bodySize * 1.42,
        paraGap: bodySize * 0.65,
        color: 'rgba(16, 15, 13, 0.95)'
      }
    );
    targetCtx.restore();
  }

  function renderSpread02LeftType(targetCtx, x, y, W, H) {
    targetCtx.save();
    targetCtx.textBaseline = 'top';
    var lx = x + W * 0.09;

    var secSize = H * 0.021;
    targetCtx.font = '500 ' + secSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(15, 14, 12, 0.96)';
    drawTrackedText(targetCtx, '02 / НЕ ДО КІНЦЯ', lx, y + H * 0.056, secSize * 0.11, 'left');
    drawTrackedText(targetCtx, 'РОЗГАДАНЕ', lx, y + H * 0.056 + secSize * 1.35, secSize * 0.11, 'left');

    var bodySize = Math.max(11.2, H * 0.0232);
    drawWrappedParagraphs(
      targetCtx,
      [
        'Тут немає готової інструкції, «правильної» моралі чи гучного пояснення, навіщо все придумано саме так. Навіть сама ідея цього світу тримається на тонкій межі: трохи виділитися, трохи загубитися в тумані, подивитися на знайомі речі під незвичним кутом і не поспішати ставити крапку.'
      ],
      {
        x: lx,
        y: y + H * 0.138,
        maxW: W * 0.82,
        font: '400 ' + bodySize.toFixed(2) + 'px ' + FONT_BODY,
        lineHeight: bodySize * 1.4,
        color: 'rgba(16, 15, 13, 0.95)'
      }
    );
    targetCtx.restore();
  }

  function renderSpread02RightType(targetCtx, x, y, W, H) {
    targetCtx.save();
    var rx = x + W * 0.41;
    var maxW = W * 0.51;

    var quoteSize = Math.max(13, H * 0.032);
    var quoteEndY = drawWrappedParagraphs(
      targetCtx,
      [
        '«Найцікавіші світи — ті, де ти опиняєшся всередині ще до того, як встигнеш зрозуміти всі їхні правила.»'
      ],
      {
        x: rx,
        y: y + H * 0.072,
        maxW: maxW,
        font: 'italic 500 ' + quoteSize.toFixed(2) + 'px ' + FONT_DISPLAY,
        lineHeight: quoteSize * 1.22,
        color: 'rgba(14, 13, 11, 0.97)'
      }
    );

    var ruleY = quoteEndY + H * 0.02;
    targetCtx.strokeStyle = 'rgba(20, 19, 17, 0.3)';
    targetCtx.lineWidth = 0.9;
    targetCtx.beginPath();
    targetCtx.moveTo(rx, ruleY);
    targetCtx.lineTo(rx + W * 0.11, ruleY);
    targetCtx.stroke();

    var bodySize = Math.max(11.2, H * 0.0234);
    drawWrappedParagraphs(
      targetCtx,
      [
        'Можливо, цей світ і не має одного точного визначення. Можливо, його сенс у тому, щоб кожен, хто сюди заходить, побачив у ньому щось своє — фрагмент чужої уяви, який раптом відгукнувся.'
      ],
      {
        x: rx,
        y: ruleY + H * 0.022,
        maxW: maxW,
        font: '400 ' + bodySize.toFixed(2) + 'px ' + FONT_BODY,
        lineHeight: bodySize * 1.42,
        color: 'rgba(16, 15, 13, 0.95)'
      }
    );
    targetCtx.restore();
  }

  function renderSpread03LeftType(targetCtx, x, y, W, H) {
    targetCtx.save();
    targetCtx.textBaseline = 'top';
    var lx = x + W * 0.115;

    var secSize = H * 0.021;
    targetCtx.font = '500 ' + secSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(15, 14, 12, 0.96)';
    drawTrackedText(targetCtx, '03 / ВСЕРЕДИНІ', lx, y + H * 0.068, secSize * 0.11, 'left');
    drawTrackedText(targetCtx, 'СЮЖЕТУ', lx, y + H * 0.068 + secSize * 1.35, secSize * 0.11, 'left');

    var bodySize = Math.max(11.5, H * 0.0242);
    drawWrappedParagraphs(
      targetCtx,
      [
        'Ми не кличемо в «ідеальну реальність» і не обіцяємо глянцевих відповідей. Ми просто залишаємо прочинені двері у світ, де форма чітка, повітря прохолодне, а кожен образ — як окрема сцена з тексту, який ще дописується.'
      ],
      {
        x: lx,
        y: y + H * 0.155,
        maxW: W * 0.77,
        font: '400 ' + bodySize.toFixed(2) + 'px ' + FONT_BODY,
        lineHeight: bodySize * 1.46,
        color: 'rgba(16, 15, 13, 0.95)'
      }
    );
    targetCtx.restore();
  }

  function renderBackCoverType(targetCtx, x, y, W, H) {
    targetCtx.save();
    targetCtx.textBaseline = 'top';
    var centerX = x + W * 0.5;

    var mastSize = H * 0.095;
    targetCtx.font = '400 ' + mastSize.toFixed(1) + 'px ' + FONT_DISPLAY;
    targetCtx.fillStyle = 'rgba(18, 17, 15, 0.92)';
    drawTrackedText(targetCtx, 'MISTL', centerX, y + H * 0.455, W * 0.02, 'center');

    var metaSize = H * 0.0145;
    targetCtx.font = '500 ' + metaSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(22, 21, 19, 0.86)';
    drawTrackedText(targetCtx, 'FICTION / WORLDBUILDING ISSUE', centerX, y + H * 0.805, metaSize * 0.15, 'center');

    var bcW = W * 0.27;
    var bcH = H * 0.062;
    var bcX = centerX - bcW * 0.5;
    var bcY = y + H * 0.838;
    var pattern = [
      2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 1, 1, 2, 2, 1, 3, 1, 1,
      2, 1, 3, 1, 2, 1, 1, 2, 1, 3, 2, 1, 1, 2, 1, 2, 2, 1, 1, 2
    ];
    var totalUnits = pattern.reduce(function (a, b) { return a + b; }, 0);
    var unitW = bcW / totalUnits;
    var curX = bcX;
    targetCtx.fillStyle = 'rgba(18, 17, 15, 0.88)';
    for (var i = 0; i < pattern.length; i++) {
      var barW = pattern[i] * unitW;
      if (i % 2 === 0) {
        var isGuard = i < 4 || i > pattern.length - 5 || (i >= 18 && i <= 21);
        targetCtx.fillRect(curX, bcY, Math.max(0.8, barW), isGuard ? bcH * 1.08 : bcH);
      }
      curX += barW;
    }

    var numSize = H * 0.013;
    targetCtx.font = '400 ' + numSize.toFixed(1) + 'px ' + FONT_UI;
    targetCtx.fillStyle = 'rgba(22, 21, 19, 0.86)';
    drawTrackedText(targetCtx, '0 1 2 0 2 6   M I S T L', centerX, bcY + bcH + H * 0.008, numSize * 0.16, 'center');
    targetCtx.restore();
  }

  function createPaperPattern() {
    var off = document.createElement('canvas');
    off.width = 160;
    off.height = 160;
    var octx = off.getContext('2d');
    var img = octx.createImageData(160, 160);
    var data = img.data;
    var seed = 1337;
    for (var i = 0; i < data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      var v = seed & 255;
      var tone = v > 128 ? 255 : 185;
      data[i] = tone;
      data[i + 1] = tone - 2;
      data[i + 2] = tone - 4;
      data[i + 3] = 4;
    }
    octx.putImageData(img, 0, 0);
    return ctx.createPattern(off, 'repeat');
  }

  function resize() {
    if (!wrap || !canvas) return;
    var rect = wrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    geom.dpr = Math.min(window.devicePixelRatio || 1, 2);
    geom.cw = Math.max(320, rect.width);
    geom.ch = Math.max(260, rect.height);
    canvas.width = Math.round(geom.cw * geom.dpr);
    canvas.height = Math.round(geom.ch * geom.dpr);

    var padX = Math.max(20, geom.cw * 0.05);
    var padY = Math.max(22, geom.ch * 0.06);
    var availW = geom.cw - padX * 2;
    var availH = geom.ch - padY * 2;

    var pageAspect = 0.75;
    var spreadAspect = pageAspect * 2;
    var spreadW = availW;
    var spreadH = spreadW / spreadAspect;
    if (spreadH > availH) {
      spreadH = availH;
      spreadW = spreadH * spreadAspect;
    }

    geom.pw = spreadW / 2;
    geom.ph = spreadH;
    geom.ox = (geom.cw - spreadW) / 2;
    geom.oy = (geom.ch - spreadH) / 2;

    if (!paperPattern) paperPattern = createPaperPattern();
    invalidatePageCache();
  }

  function constrainCorner(px, py, anchorTop) {
    var W = geom.pw, H = geom.ph;
    var spineNearY = anchorTop ? 0 : H;
    var spineFarY = anchorTop ? H : 0;

    var dx = px - W, dy = py - spineNearY;
    var dist = Math.hypot(dx, dy);
    if (dist > W) {
      var s = W / dist;
      px = W + dx * s;
      py = spineNearY + dy * s;
    }

    var diag = Math.hypot(W, H);
    dx = px - W;
    dy = py - spineFarY;
    dist = Math.hypot(dx, dy);
    if (dist > diag) {
      var s2 = diag / dist;
      px = W + dx * s2;
      py = spineFarY + dy * s2;
    }

    var cx = 2 * W, cy = anchorTop ? 0 : H;
    if (Math.hypot(px - cx, py - cy) < 0.8) px = cx - 0.8;
    return { x: px, y: py };
  }

  function cornerFromProgress(frac, liftStrength, anchorTop) {
    var W = geom.pw, H = geom.ph;
    var t = clamp(frac, 0, 1);
    var px = 2 * W * (1 - t);
    var arc = Math.sin(Math.PI * Math.pow(t, 0.82));
    var liftPx = H * liftStrength * arc;
    var py = anchorTop ? liftPx : H - liftPx;
    return constrainCorner(px, py, anchorTop);
  }

  function drawPageImage(targetCtx, img, pageDef, x, y, W, H) {
    if (!img || !img.complete || img.naturalWidth === 0) return false;
    var cropR = pageDef.cropRight || 0;
    var iw = img.naturalWidth * (1 - cropR);
    var ih = img.naturalHeight;
    var scale = Math.max(W / iw, H / ih);
    var sw = W / scale, sh = H / scale;
    var sx = (iw - sw) * 0.5, sy = (ih - sh) * 0.5;
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(img, sx, sy, sw, sh, x, y, W, H);
    return true;
  }

  function drawCta(targetCtx, cta, x, y, W, H, isHovered) {
    if (!cta) return;
    var cx = x + W * cta.x;
    var cy = y + H * cta.y;
    var fs = Math.max(10, H * 0.0195);

    targetCtx.save();
    targetCtx.font = '500 ' + fs.toFixed(2) + 'px ' + FONT_UI;
    targetCtx.textBaseline = 'middle';
    targetCtx.fillStyle = isHovered ? 'rgba(12, 11, 10, 1)' : 'rgba(18, 17, 15, 0.92)';
    var textW = drawTrackedText(targetCtx, cta.text, cx, cy + H * cta.h * 0.5, fs * 0.12, 'left');

    var lineY = cy + H * cta.h * 0.5 + fs * 0.78;
    targetCtx.strokeStyle = isHovered ? 'rgba(12, 11, 10, 0.95)' : 'rgba(18, 17, 15, 0.45)';
    targetCtx.lineWidth = isHovered ? 1.3 : 0.9;
    targetCtx.beginPath();
    targetCtx.moveTo(cx, lineY);
    targetCtx.lineTo(cx + textW, lineY);
    targetCtx.stroke();
    targetCtx.restore();
  }

  function renderPageContent(targetCtx, pageDef, x, y, W, H, side) {
    targetCtx.fillStyle = '#e6e4df';
    targetCtx.fillRect(x, y, W, H);

    var img = pageDef.imgSrc ? imageCache.get(pageDef.imgSrc) : null;
    drawPageImage(targetCtx, img, pageDef, x, y, W, H);

    if (typeof pageDef.customRender === 'function') {
      pageDef.customRender(targetCtx, x, y, W, H);
    }
    if (pageDef.cta) {
      drawCta(targetCtx, pageDef.cta, x, y, W, H, state.hoverCta);
    }
    if (paperPattern) {
      targetCtx.fillStyle = paperPattern;
      targetCtx.fillRect(x, y, W, H);
    }

    if (!pageDef.isCover) {
      var gutterW = W * 0.1;
      if (side === 'left') {
        var g = targetCtx.createLinearGradient(x + W - gutterW, y, x + W, y);
        g.addColorStop(0, 'rgba(18, 16, 14, 0)');
        g.addColorStop(0.65, 'rgba(18, 16, 14, 0.04)');
        g.addColorStop(0.92, 'rgba(18, 16, 14, 0.13)');
        g.addColorStop(1, 'rgba(12, 10, 8, 0.22)');
        targetCtx.fillStyle = g;
        targetCtx.fillRect(x + W - gutterW, y, gutterW, H);
      } else {
        var g2 = targetCtx.createLinearGradient(x, y, x + gutterW, y);
        g2.addColorStop(0, 'rgba(12, 10, 8, 0.20)');
        g2.addColorStop(0.08, 'rgba(18, 16, 14, 0.11)');
        g2.addColorStop(0.4, 'rgba(18, 16, 14, 0.03)');
        g2.addColorStop(1, 'rgba(18, 16, 14, 0)');
        targetCtx.fillStyle = g2;
        targetCtx.fillRect(x, y, gutterW, H);
      }
    } else {
      var spineEdgeW = W * 0.04;
      if (side === 'right') {
        var g3 = targetCtx.createLinearGradient(x, y, x + spineEdgeW, y);
        g3.addColorStop(0, 'rgba(0, 0, 0, 0.2)');
        g3.addColorStop(0.35, 'rgba(255, 255, 255, 0.12)');
        g3.addColorStop(1, 'rgba(0, 0, 0, 0)');
        targetCtx.fillStyle = g3;
        targetCtx.fillRect(x, y, spineEdgeW, H);
      } else {
        var g4 = targetCtx.createLinearGradient(x + W - spineEdgeW, y, x + W, y);
        g4.addColorStop(0, 'rgba(0, 0, 0, 0)');
        g4.addColorStop(0.65, 'rgba(255, 255, 255, 0.12)');
        g4.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
        targetCtx.fillStyle = g4;
        targetCtx.fillRect(x + W - spineEdgeW, y, spineEdgeW, H);
      }
    }

    targetCtx.strokeStyle = 'rgba(20, 19, 17, 0.08)';
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    if (side === 'left') {
      targetCtx.moveTo(x + 0.5, y);
      targetCtx.lineTo(x + 0.5, y + H);
    } else {
      targetCtx.moveTo(x + W - 0.5, y);
      targetCtx.lineTo(x + W - 0.5, y + H);
    }
    targetCtx.stroke();
  }

  function drawPage(targetCtx, pageDef, x, y, W, H, side) {
    if (!pageDef) return;
    var pxW = Math.max(1, Math.round(W * geom.dpr));
    var pxH = Math.max(1, Math.round(H * geom.dpr));
    var key = (pageDef.imgSrc || 'blank') + '|' + side + (pageDef.cta ? (state.hoverCta ? '|cta1' : '|cta0') : '');

    var entry = pageCanvasCache.get(key);
    if (!entry || entry.version !== pageCacheVersion || entry.w !== pxW || entry.h !== pxH) {
      var off = entry ? entry.canvas : document.createElement('canvas');
      off.width = pxW;
      off.height = pxH;
      var octx = off.getContext('2d');
      octx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);
      octx.clearRect(0, 0, W, H);
      renderPageContent(octx, pageDef, 0, 0, W, H, side);
      entry = { canvas: off, version: pageCacheVersion, w: pxW, h: pxH };
      pageCanvasCache.set(key, entry);
    }
    targetCtx.drawImage(entry.canvas, x, y, W, H);
  }

  function drawPaperStack(spreadPos) {
    var W = geom.pw, H = geom.ph;
    var maxThickness = Math.max(4, Math.min(9, W * 0.02));

    var leftAlpha = smoothstep(clamp((spreadPos - 0.94) / 0.06, 0, 1));
    var rightAlpha = 1 - smoothstep(clamp((spreadPos - (MAX_POS - 1)) / 0.08, 0, 1));
    var leftThick = Math.round(maxThickness * clamp(spreadPos / MAX_POS, 0, 1) * leftAlpha);
    var rightThick = Math.round(maxThickness * clamp((MAX_POS - spreadPos) / MAX_POS, 0, 1) * rightAlpha);

    if (rightAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha *= rightAlpha;
      ctx.shadowColor = 'rgba(18, 16, 13, ' + (0.22 * CFG.shadow) + ')';
      ctx.shadowBlur = 38;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = 'rgba(190, 188, 184, 0.9)';
      ctx.fillRect(W, 2, W + rightThick, H - 2);
      ctx.restore();
    }

    if (leftAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha *= leftAlpha;
      ctx.shadowColor = 'rgba(18, 16, 13, ' + (0.22 * CFG.shadow) + ')';
      ctx.shadowBlur = 38;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = 'rgba(190, 188, 184, 0.9)';
      ctx.fillRect(-leftThick, 2, W + leftThick, H - 2);
      ctx.restore();
    }

    for (var i = leftThick; i >= 1; i--) {
      var shade = 216 + (i % 2 === 0 ? 14 : 4);
      ctx.fillStyle = 'rgb(' + shade + ',' + (shade - 1) + ',' + (shade - 3) + ')';
      ctx.fillRect(-i, i * 0.35, 1.2, H - i * 0.5);
    }

    for (var j = rightThick; j >= 1; j--) {
      var shade2 = 214 + (j % 2 === 0 ? 14 : 4);
      ctx.fillStyle = 'rgb(' + shade2 + ',' + (shade2 - 1) + ',' + (shade2 - 3) + ')';
      ctx.fillRect(W * 2 + j - 1, j * 0.35, 1.2, H - j * 0.5);
    }
  }

  function clipHalfPlane(mx, my, nx, ny, sign) {
    var big = Math.max(geom.pw, geom.ph) * 6;
    var tx = -ny, ty = nx;
    var sx = nx * sign, sy = ny * sign;
    ctx.beginPath();
    ctx.moveTo(mx - tx * big, my - ty * big);
    ctx.lineTo(mx + tx * big, my + ty * big);
    ctx.lineTo(mx + tx * big + sx * big, my + ty * big + sy * big);
    ctx.lineTo(mx - tx * big + sx * big, my - ty * big + sy * big);
    ctx.closePath();
    ctx.clip();
  }

  function renderCurl(baseSpread, P, anchorTop, progressEstimate) {
    var W = geom.pw, H = geom.ph;
    var cx = 2 * W, cy = anchorTop ? 0 : H;
    var dx = cx - P.x, dy = cy - P.y;
    var dist = Math.hypot(dx, dy);
    if (dist < 0.8) return;

    var nx = dx / dist, ny = dy / dist;
    var mx = (cx + P.x) * 0.5, my = (cy + P.y) * 0.5;
    var curSpread = SPREADS[baseSpread];
    var nextSpread = SPREADS[baseSpread + 1];
    var liftFactor = Math.sin(Math.PI * clamp(progressEstimate, 0, 1));
    var shadowMul = CFG.shadow;

    drawPage(ctx, curSpread.left, 0, 0, W, H, 'left');
    if (curSpread.right) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(W, 0, W, H);
      ctx.clip();
      clipHalfPlane(mx, my, nx, ny, -1);
      drawPage(ctx, curSpread.right, W, 0, W, H, 'right');
      ctx.restore();
    }

    if (nextSpread.right) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(W, 0, W, H);
      ctx.clip();
      clipHalfPlane(mx, my, nx, ny, +1);
      drawPage(ctx, nextSpread.right, W, 0, W, H, 'right');

      var underShadowW = Math.max(18, W * (0.14 + 0.24 * liftFactor));
      var gUnder = ctx.createLinearGradient(mx, my, mx + nx * underShadowW, my + ny * underShadowW);
      gUnder.addColorStop(0, 'rgba(18, 16, 13, ' + (0.28 * (0.35 + 0.65 * liftFactor) * shadowMul) + ')');
      gUnder.addColorStop(0.28, 'rgba(18, 16, 13, ' + (0.12 * (0.35 + 0.65 * liftFactor) * shadowMul) + ')');
      gUnder.addColorStop(1, 'rgba(18, 16, 13, 0)');
      ctx.fillStyle = gUnder;
      ctx.fillRect(W - 4, -4, W + 8, H + 8);
      ctx.restore();
    }

    var r00 = 1 - 2 * nx * nx;
    var r01 = -2 * nx * ny;
    var r10 = -2 * nx * ny;
    var r11 = 1 - 2 * ny * ny;
    var rtx = mx - (r00 * mx + r01 * my);
    var rty = my - (r10 * mx + r11 * my);

    ctx.save();
    ctx.beginPath();
    ctx.rect(-14, -24, W * 2 + 28, H + 48);
    ctx.clip();
    clipHalfPlane(mx, my, nx, ny, -1);

    ctx.save();
    ctx.transform(r00, r10, r01, r11, rtx, rty);
    clipHalfPlane(mx, my, nx, ny, +1);
    ctx.shadowColor = 'rgba(16, 14, 11, ' + (0.25 * liftFactor * shadowMul) + ')';
    ctx.shadowBlur = Math.max(10, W * 0.095 * liftFactor);
    ctx.shadowOffsetX = -nx * (10 * liftFactor);
    ctx.shadowOffsetY = 8 * liftFactor;
    ctx.fillStyle = 'rgba(0,0,0,0.01)';
    ctx.fillRect(W, 0, W, H);
    ctx.restore();
    ctx.restore();

    if (nextSpread.left) {
      ctx.save();
      ctx.transform(r00, r10, r01, r11, rtx, rty);
      ctx.beginPath();
      ctx.rect(W, 0, W, H);
      ctx.clip();
      clipHalfPlane(mx, my, nx, ny, +1);

      ctx.save();
      ctx.translate(2 * W, 0);
      ctx.scale(-1, 1);
      drawPage(ctx, nextSpread.left, 0, 0, W, H, 'left');
      ctx.restore();

      var rollW = Math.max(24, W * (0.16 + 0.16 * liftFactor));
      var gRoll = ctx.createLinearGradient(mx, my, mx + nx * rollW, my + ny * rollW);
      var curlAlpha = 0.25 + 0.75 * liftFactor;
      gRoll.addColorStop(0, 'rgba(22, 20, 17, ' + (0.2 * curlAlpha * shadowMul) + ')');
      gRoll.addColorStop(0.14, 'rgba(255, 255, 255, ' + (0.42 * curlAlpha) + ')');
      gRoll.addColorStop(0.36, 'rgba(255, 255, 255, ' + (0.14 * curlAlpha) + ')');
      gRoll.addColorStop(0.75, 'rgba(30, 27, 23, ' + (0.05 * curlAlpha * shadowMul) + ')');
      gRoll.addColorStop(1, 'rgba(30, 27, 23, 0)');
      ctx.fillStyle = gRoll;
      ctx.fillRect(W - 4, -4, W + 8, H + 8);

      ctx.strokeStyle = 'rgba(24, 22, 19, ' + (0.1 * curlAlpha) + ')';
      ctx.lineWidth = 1;
      ctx.strokeRect(W + 0.5, 0.5, W - 1, H - 1);
      ctx.restore();
    }
  }

  function computePose(now, dt) {
    var tx = 0, ty = 0, rot = 0, scale = 1, alpha = 1;

    if (state.introStart !== null && !state.introCancelled) {
      var elapsed = (now - state.introStart) / 1000;
      var swirlDur = 1.25;
      alpha = smoothstep(elapsed / 0.35);

      if (elapsed < swirlDur) {
        var u = elapsed / swirlDur;
        var env = Math.pow(1 - u, 1.7);
        tx += Math.sin(u * Math.PI * 1.8) * 9 * env;
        ty += -Math.cos(u * Math.PI * 1.6) * 7 * env + (1 - smoothstep(u * 1.4)) * 8;
        rot += Math.sin(u * Math.PI * 1.6 - 0.5) * 0.045 * env;
        scale *= 0.955 + 0.045 * smoothstep(u * 1.2);
      }

      if (!state.introOpened && elapsed >= 0.85) {
        state.introOpened = true;
        state.turnAnchorTop = false;
        state.targetPos = 1;
        state.prevTargetSpread = 1;
      }

      if (elapsed >= swirlDur + 0.35) state.introStart = null;
    }

    if (state.closeSwirlStart !== null) {
      var elapsed2 = (now - state.closeSwirlStart) / 1000;
      var dur = 2.0;
      var nearBack = clamp((state.pos - (MAX_POS - 0.55)) / 0.55, 0, 1);
      var nearFront = clamp((0.55 - state.pos) / 0.55, 0, 1);
      var closedWeight = state.closeSwirlDir === 1 ? smoothstep(nearBack) : smoothstep(nearFront);

      if (elapsed2 < dur && closedWeight > 0.01) {
        var u2 = elapsed2 / dur;
        var env2 = Math.sin(Math.PI * Math.pow(u2, 0.78)) * Math.pow(1 - u2, 0.65) * closedWeight;
        var dir = state.closeSwirlDir;
        tx += Math.sin(u2 * Math.PI * 1.6) * 8 * env2 * dir;
        ty += -Math.sin(u2 * Math.PI * 1.4) * 6 * env2;
        rot += Math.sin(u2 * Math.PI * 1.6) * 0.04 * env2 * dir;
        scale *= 1 - 0.025 * smoothstep(u2 * 1.2) * closedWeight;
      } else if (elapsed2 >= dur) {
        state.closeSwirlStart = null;
      }
    }

    var atBack = smoothstep(clamp((state.pos - (MAX_POS - 0.25)) / 0.25, 0, 1));
    var atFront = smoothstep(clamp((0.25 - state.pos) / 0.25, 0, 1));
    var closedRest = Math.max(atBack, atFront);
    if (closedRest > 0.01 && !state.dragging) {
      var t = now / 1000;
      tx += Math.sin(t * 0.85) * 2.5 * closedRest;
      ty += Math.cos(t * 0.7) * 2.8 * closedRest;
      rot += Math.sin(t * 0.65) * 0.0085 * closedRest;
      scale *= 1 - 0.025 * atBack;
    }

    var poseLerp = 1 - Math.exp(-8 * dt);
    state.pose.tx += (tx - state.pose.tx) * poseLerp;
    state.pose.ty += (ty - state.pose.ty) * poseLerp;
    state.pose.rot += (rot - state.pose.rot) * poseLerp;
    state.pose.scale += (scale - state.pose.scale) * poseLerp;
    state.pose.alpha = alpha;
  }

  function triggerCloseSwirlIfNeeded(newTarget) {
    var rounded = Math.round(clamp(newTarget, 0, MAX_POS));
    if (rounded !== state.prevTargetSpread) {
      if (rounded === MAX_POS && state.prevTargetSpread < MAX_POS) {
        state.closeSwirlStart = performance.now();
        state.closeSwirlDir = 1;
      } else if (rounded === 0 && state.prevTargetSpread > 0) {
        state.closeSwirlStart = performance.now();
        state.closeSwirlDir = -1;
      } else if (rounded > 0 && rounded < MAX_POS) {
        state.closeSwirlStart = null;
      }
      state.prevTargetSpread = rounded;
    }
  }

  function render() {
    ctx.save();
    ctx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);
    ctx.clearRect(0, 0, geom.cw, geom.ch);

    var p = state.pose;
    ctx.globalAlpha = p.alpha;

    var centerX = geom.cw * 0.5;
    var centerY = geom.ch * 0.5;
    ctx.translate(centerX + p.tx, centerY + p.ty);
    if (Math.abs(p.rot) > 0.0001) ctx.rotate(p.rot);
    if (Math.abs(p.scale - 1) > 0.0001) ctx.scale(p.scale, p.scale);
    ctx.translate(-centerX, -centerY);

    var shiftX = getCenterShift(state.pos);
    ctx.translate(geom.ox + shiftX, geom.oy);

    var W = geom.pw, H = geom.ph;
    drawPaperStack(state.pos);

    if (state.dragging && state.dragPoint) {
      var base = state.dragBaseSpread;
      var frac = clamp(1 - state.dragPoint.x / (2 * W), 0, 1);
      renderCurl(base, state.dragPoint, state.dragAnchorTop, frac);
    } else {
      var clampedPos = clamp(state.pos, 0, MAX_POS);
      var b = Math.floor(clampedPos);
      var f = clampedPos - b;
      if (b >= MAX_POS) { b = MAX_POS; f = 0; }

      var isResting = f < 0.001 && Math.abs(state.targetPos - state.pos) < 0.002;
      if (isResting && state.hoverPeek > 0.002 && state.hoverSide === 1 && b < MAX_POS) {
        var peekP = cornerFromProgress(state.hoverPeek, CFG.lift * 1.15, state.hoverY < 0.5);
        renderCurl(b, peekP, state.hoverY < 0.5, state.hoverPeek);
      } else if (isResting && state.hoverPeek > 0.002 && state.hoverSide === -1 && b > 0) {
        var peekFrac = 1 - state.hoverPeek;
        var peekP2 = cornerFromProgress(peekFrac, CFG.lift * 1.15, state.hoverY < 0.5);
        renderCurl(b - 1, peekP2, state.hoverY < 0.5, peekFrac);
      } else if (f <= 0.0008) {
        drawPage(ctx, SPREADS[b].left, 0, 0, W, H, 'left');
        drawPage(ctx, SPREADS[b].right, W, 0, W, H, 'right');
      } else if (f >= 0.9992) {
        var next = Math.min(b + 1, MAX_POS);
        drawPage(ctx, SPREADS[next].left, 0, 0, W, H, 'left');
        drawPage(ctx, SPREADS[next].right, W, 0, W, H, 'right');
      } else {
        var P = cornerFromProgress(f, CFG.lift, state.turnAnchorTop);
        renderCurl(b, P, state.turnAnchorTop, f);
      }
    }

    ctx.restore();
  }

  function updateUI() {
    var rounded = Math.round(clamp(state.pos, 0, MAX_POS));
    var sp = SPREADS[rounded];
    if (indicator) indicator.textContent = sp.label + ' · ' + formatNum(rounded + 1) + ' / ' + formatNum(SPREAD_COUNT);
    if (btnPrev) btnPrev.disabled = state.targetPos <= 0.01;
    if (btnNext) btnNext.disabled = state.targetPos >= MAX_POS - 0.01;
    var pct = (clamp(state.pos, 0, MAX_POS) / MAX_POS) * 100;
    if (progressFill) progressFill.style.width = pct.toFixed(2) + '%';
    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(rounded));
  }

  function tick(now) {
    if (!active) { rafId = null; return; }
    var dt = clamp((now - lastTickTime) / 1000, 0.001, 0.05);
    lastTickTime = now;

    if (CFG.autoSettle && state.wheelActive && !state.dragging && now - state.lastWheelTime > 170) {
      state.wheelActive = false;
      var frac = state.targetPos - Math.floor(state.targetPos);
      var snapped = Math.round(state.targetPos);
      if (state.velocity > 0.18 && frac > 0.2) snapped = Math.ceil(state.targetPos);
      if (state.velocity < -0.18 && frac < 0.8) snapped = Math.floor(state.targetPos);
      state.targetPos = clamp(snapped, 0, MAX_POS);
      triggerCloseSwirlIfNeeded(state.targetPos);
    }

    if (!state.dragging) {
      var omega = 1.95 + CFG.damping * 20;
      var diff = state.targetPos - state.pos;
      var accel = diff * omega * omega - 2 * omega * state.velocity;
      state.velocity += accel * dt;
      state.pos += state.velocity * dt;

      if (Math.abs(diff) < 0.0004 && Math.abs(state.velocity) < 0.002) {
        state.pos = state.targetPos;
        state.velocity = 0;
      }
    }

    var peekLerp = 1 - Math.exp(-10 * dt);
    state.hoverPeek += (state.hoverPeekTarget - state.hoverPeek) * peekLerp;

    computePose(now, dt);
    render();
    updateUI();
    rafId = requestAnimationFrame(tick);
  }

  function getLocalPointer(e, customShiftX) {
    var rect = canvas.getBoundingClientRect();
    var shiftX = customShiftX != null ? customShiftX : getCenterShift(state.pos);
    return {
      x: e.clientX - rect.left - (geom.ox + shiftX),
      y: e.clientY - rect.top - geom.oy
    };
  }

  function isPointOverCta(pt) {
    var rounded = Math.round(clamp(state.pos, 0, MAX_POS));
    if (Math.abs(state.pos - rounded) > 0.04) return null;
    var left = SPREADS[rounded].left;
    if (!left || !left.cta) return null;
    var c = left.cta;
    var W = geom.pw, H = geom.ph;
    if (pt.x >= W * c.x && pt.x <= W * (c.x + c.w) && pt.y >= H * c.y && pt.y <= H * (c.y + c.h)) {
      return c;
    }
    return null;
  }

  function goToSpread(idx) {
    state.introCancelled = true;
    state.wheelActive = false;
    state.turnAnchorTop = false;
    state.targetPos = clamp(idx, 0, MAX_POS);
    triggerCloseSwirlIfNeeded(state.targetPos);
  }

  function onWheel(e) {
    if (!active) return;
    e.preventDefault();
    if (state.dragging) return;
    var rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    var norm = e.deltaMode === 1 ? rawDelta * 28 : rawDelta;
    var step = (norm / 860) * CFG.sensitivity;

    state.introCancelled = true;
    state.turnAnchorTop = false;
    state.targetPos = clamp(state.targetPos + step, 0, MAX_POS);
    state.lastWheelTime = performance.now();
    state.wheelActive = true;
    state.hoverPeekTarget = 0;
    triggerCloseSwirlIfNeeded(state.targetPos);
  }

  function onKeyDown(e) {
    if (!active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (onBackCb) onBackCb();
    } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
      e.preventDefault();
      goToSpread(Math.round(state.targetPos) + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      goToSpread(Math.round(state.targetPos) - 1);
    } else if (e.key === 'Home') {
      goToSpread(0);
    } else if (e.key === 'End') {
      goToSpread(MAX_POS);
    }
  }

  function initDom() {
    if (initialized) return;
    initialized = true;
    viewEl = document.getElementById('story-view');
    canvas = document.getElementById('story-canvas');
    ctx = canvas.getContext('2d');
    wrap = document.getElementById('story-wrap');
    indicator = document.getElementById('story-indicator');
    btnPrev = document.getElementById('story-prev');
    btnNext = document.getElementById('story-next');
    progressTrack = document.getElementById('story-track');
    progressFill = document.getElementById('story-fill');
    backBtn = document.getElementById('story-back');
    backLabelEl = document.getElementById('story-back-label');
    homeLink = document.getElementById('story-home');

    preloadImages();

    canvas.addEventListener('pointermove', function (e) {
      if (!active) return;
      var W = geom.pw, H = geom.ph;
      if (state.pointerDown) {
        var pt = getLocalPointer(e, state.dragShiftX);
        if (!state.dragging) {
          if (Math.hypot(pt.x - state.dragStartX, pt.y - state.dragStartY) > 8) {
            state.dragging = true;
            state.dragMoved = true;
            state.hoverPeekTarget = 0;
            canvas.classList.add('is-dragging');
          } else {
            return;
          }
        }
        var targetPt = constrainCorner(pt.x, pt.y, state.dragAnchorTop);
        if (!state.dragPoint) {
          state.dragPoint = targetPt;
        } else {
          state.dragPoint = {
            x: state.dragPoint.x + (targetPt.x - state.dragPoint.x) * 0.38,
            y: state.dragPoint.y + (targetPt.y - state.dragPoint.y) * 0.38
          };
        }
        var frac = clamp(1 - state.dragPoint.x / (2 * W), 0, 1);
        state.pos = state.dragBaseSpread + frac;
        state.targetPos = state.pos;
        state.velocity = 0;
        return;
      }

      var pt2 = getLocalPointer(e);
      var ctaHit = isPointOverCta(pt2);
      state.hoverCta = Boolean(ctaHit);
      canvas.classList.toggle('is-cta', state.hoverCta);
      if (ctaHit) { state.hoverPeekTarget = 0; return; }

      var rounded = Math.round(clamp(state.pos, 0, MAX_POS));
      var inY = pt2.y >= 0 && pt2.y <= H;
      var nearRight = inY && pt2.x > W * 1.62 && pt2.x <= W * 2.08;
      var nearLeft = inY && pt2.x >= -W * 0.08 && pt2.x < W * 0.38;

      if (nearRight && rounded < MAX_POS && SPREADS[rounded].right) {
        state.hoverSide = 1;
        state.hoverY = clamp(pt2.y / H, 0.08, 0.92);
        state.hoverPeekTarget = 0.04;
      } else if (nearLeft && rounded > 0 && SPREADS[rounded].left) {
        state.hoverSide = -1;
        state.hoverY = clamp(pt2.y / H, 0.08, 0.92);
        state.hoverPeekTarget = 0.04;
      } else {
        state.hoverPeekTarget = 0;
      }
    });

    canvas.addEventListener('pointerleave', function () {
      if (!state.dragging && !state.pointerDown) {
        state.hoverPeekTarget = 0;
        state.hoverCta = false;
        canvas.classList.remove('is-cta');
      }
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (!active || e.button !== 0) return;
      var lockedShiftX = getCenterShift(state.pos);
      var pt = getLocalPointer(e, lockedShiftX);
      var W = geom.pw, H = geom.ph;

      var ctaHit = isPointOverCta(pt);
      if (ctaHit) {
        if (onLooksCb) onLooksCb();
        return;
      }

      var currentSpread = Math.round(clamp(state.pos, 0, MAX_POS));
      var hasLeft = Boolean(SPREADS[currentSpread].left);
      var hasRight = Boolean(SPREADS[currentSpread].right);
      var minX = hasLeft ? -30 : W - 20;
      var maxX = hasRight ? W * 2 + 30 : W + 20;
      if (pt.x < minX || pt.x > maxX || pt.y < -20 || pt.y > H + 20) return;

      var isRightSide = pt.x >= W;
      if (isRightSide && currentSpread < MAX_POS && hasRight) {
        state.introCancelled = true;
        state.pointerDown = true;
        state.pointerId = e.pointerId;
        state.dragging = false;
        state.dragDir = 1;
        state.dragBaseSpread = currentSpread;
        state.dragAnchorTop = pt.y < H * 0.5;
        state.turnAnchorTop = state.dragAnchorTop;
        state.dragStartX = pt.x;
        state.dragStartY = pt.y;
        state.dragShiftX = lockedShiftX;
        state.dragMoved = false;
        state.dragPoint = null;
        canvas.setPointerCapture(e.pointerId);
      } else if (!isRightSide && currentSpread > 0 && hasLeft) {
        state.introCancelled = true;
        state.pointerDown = true;
        state.pointerId = e.pointerId;
        state.dragging = false;
        state.dragDir = -1;
        state.dragBaseSpread = currentSpread - 1;
        state.dragAnchorTop = pt.y < H * 0.5;
        state.turnAnchorTop = state.dragAnchorTop;
        state.dragStartX = pt.x;
        state.dragStartY = pt.y;
        state.dragShiftX = lockedShiftX;
        state.dragMoved = false;
        state.dragPoint = null;
        canvas.setPointerCapture(e.pointerId);
      }
    });

    function finishDrag(e) {
      if (!state.pointerDown && !state.dragging) return;
      var W = geom.pw;
      if (!state.dragMoved || !state.dragging) {
        state.targetPos = clamp(
          state.dragDir === 1 ? state.dragBaseSpread + 1 : state.dragBaseSpread,
          0,
          MAX_POS
        );
        state.hoverPeekTarget = 0;
      } else {
        var frac = state.dragPoint ? clamp(1 - state.dragPoint.x / (2 * W), 0, 1) : 0;
        if (state.dragDir === 1) {
          state.targetPos = frac > 0.3 ? state.dragBaseSpread + 1 : state.dragBaseSpread;
        } else {
          state.targetPos = frac < 0.7 ? state.dragBaseSpread : state.dragBaseSpread + 1;
        }
        state.pos = state.dragBaseSpread + frac;
      }
      triggerCloseSwirlIfNeeded(state.targetPos);
      state.pointerDown = false;
      state.dragging = false;
      state.dragPoint = null;
      canvas.classList.remove('is-dragging');
      if (e && e.pointerId != null && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    }

    canvas.addEventListener('pointerup', finishDrag);
    canvas.addEventListener('pointercancel', finishDrag);

    btnPrev.addEventListener('click', function () { goToSpread(Math.round(state.targetPos) - 1); });
    btnNext.addEventListener('click', function () { goToSpread(Math.round(state.targetPos) + 1); });
    progressTrack.addEventListener('click', function (e) {
      var rect = progressTrack.getBoundingClientRect();
      var ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      goToSpread(Math.round(ratio * MAX_POS));
    });

    backBtn.addEventListener('click', function () {
      if (onBackCb) onBackCb();
    });

    window.addEventListener('resize', function () {
      if (active) resize();
    });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        invalidatePageCache();
        if (active) render();
      });
    }
  }

  function open(opts) {
    initDom();
    opts = opts || {};
    onBackCb = opts.onBack || null;
    onLooksCb = opts.onLooks || null;

    if (backLabelEl) {
      backLabelEl.textContent = opts.backLabel || 'Назад';
    }
    if (homeLink) {
      homeLink.hidden = Boolean(opts.hideHomeLink);
    }

    // Reset to Front Cover and launch gentle swirl-and-auto-open entrance
    state.pos = 0;
    state.targetPos = 0;
    state.velocity = 0;
    state.hoverPeek = 0;
    state.hoverPeekTarget = 0;
    state.hoverCta = false;
    state.dragging = false;
    state.pointerDown = false;
    state.dragPoint = null;
    state.wheelActive = false;
    state.introStart = performance.now();
    state.introOpened = false;
    state.introCancelled = false;
    state.closeSwirlStart = null;
    state.prevTargetSpread = 0;
    state.pose = { tx: 0, ty: 8, rot: -0.02, scale: 0.955, alpha: 0 };

    viewEl.hidden = false;
    document.body.classList.add('story-open');
    active = true;

    requestAnimationFrame(function () {
      resize();
      viewEl.classList.add('in');
      lastTickTime = performance.now();
      if (!rafId) rafId = requestAnimationFrame(tick);
    });
  }

  function close() {
    if (!initialized || !active) return;
    active = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    viewEl.classList.remove('in');
    document.body.classList.remove('story-open');
    setTimeout(function () {
      if (!active && viewEl) viewEl.hidden = true;
    }, 450);
  }

  window.MISTL_STORY = {
    open: open,
    close: close,
    isOpen: function () { return active; }
  };
})();
