/* install.js — предложение установки PWA + регистрация service worker (как в Fahrzeit).
   Баннер показывается там, где у <body> стоит data-install="banner".
   Отладка через console.js:
     localStorage.removeItem('tvwgt.installDismissed')  — вернуть баннер
     localStorage.setItem('tvwgt.installDebug','1')     — показывать всегда
*/
(function () {
  'use strict';

  var log = function () {
    try { console.log.apply(console, ['[pwa]'].concat([].slice.call(arguments))); } catch (e) {}
  };

  // ── service worker ────────────────────────────────────────
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .then(function () { log('service worker готов'); })
        .catch(function (e) { log('service worker не встал:', e.message); });
    });
  }

  if (document.body.dataset.install !== 'banner') {
    log('баннер на этой странице выключен');
    return;
  }

  // Язык баннера — по языку телефона
  var L = {
    ru: { t:'Установить WGT Generator', home:'Добавить на главный экран', go:'Установить', how:'Как?', full:'Во весь экран, без адресной строки', safari:'Через кнопку «Поделиться» в Safari', menu:'Через меню браузера', close:'Закрыть', ok:'Понятно', ti:'Установка на iPhone', ta:'Установка на Android',
      ios:['Нажми <b>Поделиться</b> внизу Safari','Выбери <b>На экран «Домой»</b>','Нажми <b>Добавить</b>'],
      and:['Открой меню браузера <b>⋮</b>','Выбери <b>Установить приложение</b> или <b>Добавить на главный экран</b>','Подтверди: <b>Установить</b>'] },
    uk: { t:'Встановити WGT Generator', home:'Додати на головний екран', go:'Встановити', how:'Як?', full:'На весь екран, без адресного рядка', safari:'Через кнопку «Поділитися» в Safari', menu:'Через меню браузера', close:'Закрити', ok:'Зрозуміло', ti:'Встановлення на iPhone', ta:'Встановлення на Android',
      ios:['Натисни <b>Поділитися</b> внизу Safari','Обери <b>На початковий екран</b>','Натисни <b>Додати</b>'],
      and:['Відкрий меню браузера <b>⋮</b>','Обери <b>Встановити застосунок</b> або <b>Додати на головний екран</b>','Підтверди: <b>Встановити</b>'] },
    de: { t:'WGT Generator installieren', home:'Zum Startbildschirm hinzufügen', go:'Installieren', how:'Wie?', full:'Vollbild, ohne Adressleiste', safari:'Über den Teilen-Button in Safari', menu:'Über das Browser-Menü', close:'Schließen', ok:'Verstanden', ti:'Installation auf dem iPhone', ta:'Installation auf Android',
      ios:['Tippe unten in Safari auf <b>Teilen</b>','Wähle <b>Zum Home-Bildschirm</b>','Tippe auf <b>Hinzufügen</b>'],
      and:['Öffne das Browser-Menü <b>⋮</b>','Wähle <b>App installieren</b> oder <b>Zum Startbildschirm zufügen</b>','Bestätige mit <b>Installieren</b>'] },
    en: { t:'Install WGT Generator', home:'Add to home screen', go:'Install', how:'How?', full:'Full screen, no address bar', safari:'Use the Share button in Safari', menu:'Use the browser menu', close:'Close', ok:'Got it', ti:'Install on iPhone', ta:'Install on Android',
      ios:['Tap <b>Share</b> at the bottom of Safari','Choose <b>Add to Home Screen</b>','Tap <b>Add</b>'],
      and:['Open the browser menu <b>⋮</b>','Choose <b>Install app</b> or <b>Add to Home screen</b>','Confirm with <b>Install</b>'] }
  };
  var T = L[(navigator.language || 'en').slice(0, 2).toLowerCase()] || L.en;

  var DEBUG = false;
  try { DEBUG = localStorage.getItem('tvwgt.installDebug') === '1'; } catch (e) {}

  // Уже установлено — ничего не показываем
  var standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches
    || window.navigator.standalone === true
    // APK из Web2APK: его early.js подменяет display-mode, но вставляется позже,
    // чем выполняется этот файл. Мост W2A и метка в user agent есть с самого начала.
    || !!window.W2A
    || / Web2APK\b/.test(navigator.userAgent);
  if (standalone && !DEBUG) {
    log('уже запущено как приложение — баннер не нужен.',
        'Если хочешь увидеть его всё равно: localStorage.setItem("tvwgt.installDebug","1")');
    return;
  }

  // Закрыл крестиком — не надоедаем неделю
  var DISMISS_KEY = 'tvwgt.installDismissed';
  var WEEK = 7 * 24 * 60 * 60 * 1000;
  if (!DEBUG) {
    try {
      var d = localStorage.getItem(DISMISS_KEY);
      if (d && Date.now() - parseInt(d, 10) < WEEK) {
        var left = Math.ceil((WEEK - (Date.now() - parseInt(d, 10))) / 86400000);
        log('баннер скрыт, ты закрыл его: осталось дней ' + left +
            '. Сброс: localStorage.removeItem("' + DISMISS_KEY + '")');
        return;
      }
    } catch (e) {}
  }

  // ── стили ─────────────────────────────────────────────────
  var css = document.createElement('style');
  css.textContent = [
    '.fz-install{',
    '  position:fixed;left:12px;right:12px;z-index:500;',
    '  bottom:calc(env(safe-area-inset-bottom,0px) + 14px);',
    '  display:none;align-items:center;gap:12px;box-sizing:border-box;',
    '  max-width:500px;margin:0 auto;',
    '  background:rgba(26,35,48,.96);color:#e8eef4;',
    '  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);',
    '  border:1px solid #233040;border-radius:18px;padding:12px 14px;',
    '  box-shadow:0 10px 34px rgba(0,0,0,.28);',
    '  font-family:sans-serif;',
    '  transform:translateY(160%);transition:transform .42s cubic-bezier(.32,1,.23,1);',
    '}',
    '.fz-install.show{display:flex;transform:translateY(0);}',
    /* Пока баннер висит, приподнимаем содержимое, чтобы он не закрывал подсказки и кнопки */
    'body.fz-install-open{padding-bottom:var(--fz-install-space,120px)!important;',
    '  transition:padding-bottom .42s cubic-bezier(.32,1,.23,1);}',
    '.fz-ic{flex:none;width:34px;height:34px;display:grid;place-items:center;}',
    '.fz-tx{flex:1;min-width:0;}',
    '.fz-t{font-size:14.5px;font-weight:600;line-height:1.25;}',
    '.fz-s{font-size:11.5px;opacity:.6;margin-top:2px;line-height:1.3;}',
    '.fz-btn{flex:none;width:auto;height:auto;margin:0;padding:9px 15px;border:0;border-radius:12px;',
    '  background:#3ddc97;color:#04140d;font-family:inherit;font-size:13px;',
    '  font-weight:600;cursor:pointer;display:block;}',
    '.fz-x{flex:none;width:26px;height:26px;margin:0;padding:0;border:0;background:none;',
    '  color:inherit;opacity:.45;font-size:15px;cursor:pointer;display:grid;place-items:center;}',
    '.fz-ov{position:fixed;inset:0;z-index:10001;background:rgba(0,0,0,.62);',
    '  display:flex;align-items:flex-end;justify-content:center;padding:14px;',
    '  box-sizing:border-box;font-family:sans-serif;}',
    '.fz-sheet{background:#1a2330;color:#e8eef4;border-radius:22px;padding:22px;',
    '  width:100%;max-width:480px;box-sizing:border-box;}',
    '.fz-sheet h3{font-size:17px;font-weight:600;text-align:center;margin:0 0 18px;}',
    '.fz-step{display:flex;align-items:center;gap:12px;margin-bottom:13px;font-size:14px;line-height:1.35;opacity:.85;}',
    '.fz-n{width:32px;height:32px;flex:none;border-radius:10px;background:#3ddc97;',
    '  color:#04140d;display:grid;place-items:center;font-weight:700;font-size:14px;}',
    '.fz-ok{width:100%;margin-top:8px;padding:13px;border:0;border-radius:14px;',
    '  background:#3ddc97;color:#04140d;font-family:inherit;font-size:15px;',
    '  font-weight:600;cursor:pointer;display:block;}'
  ].join('\n');
  document.head.appendChild(css);

  // ── баннер ────────────────────────────────────────────────
  var bar = document.createElement('div');
  bar.className = 'fz-install';
  bar.innerHTML =
    '<div class="fz-ic"><img src="/icons/icon-192.png" width="34" height="34" alt=""></div>' +
    '<div class="fz-tx">' +
      '<div class="fz-t">' + T.t + '</div>' +
      '<div class="fz-s" id="fz-sub">' + T.home + '</div>' +
    '</div>' +
    '<button class="fz-btn" id="fz-go" type="button">' + T.go + '</button>' +
    '<button class="fz-x" id="fz-x" type="button" aria-label="' + T.close + '">✕</button>';
  document.body.appendChild(bar);

  var $ = function (id) { return document.getElementById(id); };
  var show = function () {
    requestAnimationFrame(function () {
      bar.classList.add('show');
      // Высоту меряем по факту: при длинном тексте баннер переносится на две строки
      requestAnimationFrame(function () {
        var h = bar.offsetHeight || 62;
        document.body.style.setProperty('--fz-install-space', (h + 30) + 'px');
        document.body.classList.add('fz-install-open');
      });
    });
  };
  var hide = function () {
    bar.classList.remove('show');
    document.body.classList.remove('fz-install-open');
  };

  $('fz-x').onclick = function () {
    hide();
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
    log('баннер закрыт на неделю');
  };

  // ── платформа ─────────────────────────────────────────────
  var ua = navigator.userAgent;
  var isIOS = /iphone|ipad|ipod/i.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (isIOS) {
    // На iPhone установка возможна только из Safari
    var isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios|chrome/i.test(ua);
    if (!isSafari && !DEBUG) {
      log('iOS, но не Safari — установить нельзя, баннер не показываем');
      return;
    }
    $('fz-sub').textContent = T.safari;
    $('fz-go').textContent = T.how;
    $('fz-go').onclick = function () { guide('ios'); };
    setTimeout(show, 2000);
    log('iOS Safari — показываем инструкцию');
    return;
  }

  // ── Android / desktop Chrome ──────────────────────────────
  var deferred = null;
  var fired = false;

  function usePrompt(e) {
    if (fired) return;
    fired = true;
    deferred = e;
    log('предложение установки получено');
    $('fz-sub').textContent = T.full;
    $('fz-go').textContent = T.go;
    $('fz-go').onclick = function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function (r) {
        log('выбор пользователя:', r && r.outcome);
        deferred = null;
        hide();
      });
    };
    setTimeout(show, 1500);
  }

  // Событие могло прилететь до загрузки этого файла — перехватчик стоит в <head>
  window.__fzOnInstallPrompt = usePrompt;
  if (window.__fzInstallEvent) {
    log('событие было перехвачено ещё в <head>');
    usePrompt(window.__fzInstallEvent);
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    usePrompt(e);
  });

  // Firefox, Samsung Internet и прочие не присылают beforeinstallprompt —
  // им показываем ручную инструкцию, а не молчим.
  setTimeout(function () {
    if (fired) return;
    log('браузер не прислал beforeinstallprompt — показываем ручную инструкцию.',
        'Причины: приложение уже установлено, нет service worker, невалидный манифест',
        'или браузер это событие не поддерживает.');
    $('fz-sub').textContent = T.menu;
    $('fz-go').textContent = T.how;
    $('fz-go').onclick = function () { guide('android'); };
    show();
  }, 5000);

  function onInstalled() {
    hide();
    try { localStorage.removeItem(DISMISS_KEY); } catch (e) {}
    log('установлено');
  }
  window.__fzOnInstalled = onInstalled;
  window.addEventListener('appinstalled', onInstalled);

  // ── инструкция ────────────────────────────────────────────
  function guide(platform) {
    var steps = platform === 'ios' ? T.ios : T.and;
    var title = platform === 'ios' ? T.ti : T.ta;

    var ov = document.createElement('div');
    ov.className = 'fz-ov';
    ov.innerHTML =
      '<div class="fz-sheet">' +
        '<h3>' + title + '</h3>' +
        steps.map(function (t, i) {
          return '<div class="fz-step"><div class="fz-n">' + (i + 1) + '</div><div>' + t + '</div></div>';
        }).join('') +
        '<button class="fz-ok" type="button">' + T.ok + '</button>' +
      '</div>';
    document.body.appendChild(ov);
    ov.querySelector('.fz-ok').onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
  }
})();
