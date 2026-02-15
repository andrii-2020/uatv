// ==LampaPlugin==
// @name         Ukraine TV
// @description  Українські телеканали онлайн з категоріями та логотипами
// @version      2.1.0
// @author       Ukraine TV Plugin
// ==/LampaPlugin==

(function () {
    'use strict';

    // ── Manifest — Lampa читає назву звідси ──────────────────────
    var MANIFEST = {
        type        : 'other',
        version     : '2.1.0',
        name        : 'Ukraine TV',
        description : 'Українські телеканали онлайн',
        component   : 'ukraine_tv'
    };

    // ── Джерела M3U (пробуються по черзі) ───────────────────────
    var M3U_SOURCES = [
        'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_ukraine.m3u8',
        'https://iptv-org.github.io/iptv/countries/ua.m3u'
    ];

    // ── Категорії ────────────────────────────────────────────────
    var CATEGORY_MAP = {
        'News'          : '📰 Новини',
        'General'       : '📺 Загальні',
        'Entertainment' : '🎭 Розваги',
        'Sport'         : '⚽ Спорт',
        'Music'         : '🎵 Музика',
        'Kids'          : '🧒 Дитячі',
        'Documentary'   : '🎬 Документальні',
        'Religious'     : '✝️ Релігія',
        'Ukraine'       : '🇺🇦 Українські'
    };

    var ALL_CAT = '📋 Всі канали';

    // ============================================================
    //  M3U Парсер
    // ============================================================
    function parseM3U(text) {
        var channels = [];
        var lines = text.split('\n');
        var current = null;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();

            if (line.indexOf('#EXTINF') === 0) {
                current = {};

                var commaIdx  = line.lastIndexOf(',');
                current.name  = commaIdx >= 0 ? line.substring(commaIdx + 1).trim() : 'Канал';

                var logoM  = line.match(/tvg-logo="([^"]*)"/);
                var groupM = line.match(/group-title="([^"]*)"/);
                var nameM  = line.match(/tvg-name="([^"]*)"/);

                current.logo  = logoM  ? logoM[1]  : '';
                current.group = groupM ? groupM[1] : 'Other';
                if (nameM && nameM[1]) current.name = nameM[1];

            } else if (line && line.indexOf('#') !== 0 && current) {
                current.url = line;
                if (current.url && current.name) channels.push(current);
                current = null;
            }
        }
        return channels;
    }

    function localizeGroup(group) {
        if (!group) return '📡 Інші';
        if (CATEGORY_MAP[group]) return CATEGORY_MAP[group];
        var g = group.toLowerCase();
        for (var key in CATEGORY_MAP) {
            if (g.indexOf(key.toLowerCase()) >= 0) return CATEGORY_MAP[key];
        }
        return '📡 ' + group;
    }

    // ============================================================
    //  Завантаження плейлиста (fetch → fallback XHR)
    // ============================================================
    var _cache   = null;
    var _loading = false;
    var _queue   = [];

    function loadPlaylist(onDone, onError) {
        if (_cache) { onDone(_cache); return; }
        _queue.push({ ok: onDone, err: onError });
        if (_loading) return;
        _loading = true;
        trySource(0);
    }

    function trySource(idx) {
        if (idx >= M3U_SOURCES.length) {
            _loading = false;
            _queue.forEach(function (cb) { if (cb.err) cb.err('Не вдалося завантажити плейлист'); });
            _queue = [];
            return;
        }

        var url = M3U_SOURCES[idx];

        // Використовуємо fetch (надійніший ніж Lampa.Ajax для зовнішніх URL)
        fetch(url)
            .then(function (resp) {
                if (!resp.ok) throw new Error('HTTP ' + resp.status);
                return resp.text();
            })
            .then(function (text) {
                if (!text || text.length < 50) { trySource(idx + 1); return; }
                var channels = parseM3U(text);
                if (channels.length === 0) { trySource(idx + 1); return; }
                _cache   = channels;
                _loading = false;
                _queue.forEach(function (cb) { cb.ok(channels); });
                _queue = [];
            })
            .catch(function () {
                trySource(idx + 1);
            });
    }

    // ============================================================
    //  CSS
    // ============================================================
    var CSS = [
        '.utv-wrap{display:flex;flex-direction:column;height:100%;padding:.8em 1em;box-sizing:border-box}',

        '.utv-cats{display:flex;flex-wrap:wrap;gap:.4em;margin-bottom:.9em;flex-shrink:0}',
        '.utv-cat{padding:.35em .9em;border-radius:2em;cursor:pointer;background:rgba(255,255,255,.1);font-size:.84em;transition:background .2s;white-space:nowrap}',
        '.utv-cat:hover,.utv-cat:focus{background:rgba(229,9,20,.5);outline:none}',
        '.utv-cat.active{background:#e50914;color:#fff;font-weight:bold}',

        '.utv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:.8em;overflow-y:auto;flex:1;padding-right:.3em}',

        '.utv-card{background:rgba(255,255,255,.07);border-radius:.6em;padding:.8em .4em;cursor:pointer;text-align:center;transition:background .2s,transform .15s;display:flex;flex-direction:column;align-items:center;gap:.4em}',
        '.utv-card:hover,.utv-card:focus{background:rgba(229,9,20,.3);transform:scale(1.04);outline:2px solid #e50914}',

        '.utv-logo{width:80px;height:50px;object-fit:contain;display:block}',
        '.utv-logo-fb{width:80px;height:50px;background:rgba(255,255,255,.1);border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:1.5em}',

        '.utv-name{font-size:.75em;color:#fff;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',

        '.utv-status{display:flex;align-items:center;justify-content:center;height:200px;color:rgba(255,255,255,.6);flex-direction:column;gap:.5em;text-align:center}',
        '.utv-spin{width:36px;height:36px;border:3px solid rgba(255,255,255,.2);border-top-color:#e50914;border-radius:50%;animation:utv-r .8s linear infinite}',
        '@keyframes utv-r{to{transform:rotate(360deg)}}'
    ].join('');

    // ============================================================
    //  HTML будівельники
    // ============================================================
    function buildCats(channels) {
        var seen = {};
        channels.forEach(function (ch) { seen[localizeGroup(ch.group)] = true; });
        var list = Object.keys(seen).sort();
        list.unshift(ALL_CAT);
        return list;
    }

    function buildGrid(channels, activeGroup) {
        var list = activeGroup === ALL_CAT
            ? channels
            : channels.filter(function (ch) { return localizeGroup(ch.group) === activeGroup; });

        if (!list.length) return '<div class="utv-status">Канали не знайдено</div>';

        return list.map(function (ch) {
            var safeUrl  = encodeURIComponent(ch.url  || '');
            var safeName = encodeURIComponent(ch.name || '');
            var safeLogo = encodeURIComponent(ch.logo || '');
            var displayName = (ch.name || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');

            var logoHtml = ch.logo
                ? '<img class="utv-logo" src="' + ch.logo + '" onerror="this.style.display=\'none\';this.nextSibling.style.display=\'flex\'"><span class="utv-logo-fb" style="display:none">📺</span>'
                : '<span class="utv-logo-fb">📺</span>';

            return '<div class="utv-card selector" tabindex="0"'
                + ' data-url="' + safeUrl + '"'
                + ' data-name="' + safeName + '"'
                + ' data-logo="' + safeLogo + '">'
                + logoHtml
                + '<div class="utv-name">' + displayName + '</div>'
                + '</div>';
        }).join('');
    }

    // ============================================================
    //  Компонент Lampa
    // ============================================================
    function UkraineTVComponent() {
        var scroll      = new Lampa.Scroll({ mask: true, over: true });
        var self        = this;
        var allChannels = [];
        var activeGroup = ALL_CAT;

        this.create = function () {
            scroll.render().find('.scroll__content').html(
                '<div class="utv-wrap">'
                + '<div class="utv-cats" id="utv-cats"></div>'
                + '<div class="utv-grid" id="utv-grid">'
                + '<div class="utv-status"><div class="utv-spin"></div><span>Завантаження каналів...</span></div>'
                + '</div></div>'
            );

            loadPlaylist(
                function (chs) {
                    allChannels = chs;
                    self._renderCats();
                    self._renderGrid();
                    self._bindEvents();
                    self.start();
                },
                function (err) {
                    scroll.render().find('#utv-grid').html(
                        '<div class="utv-status">❌ ' + (err || 'Помилка') + '<br><small>Перевір підключення до інтернету</small></div>'
                    );
                }
            );
        };

        this._renderCats = function () {
            var cats = buildCats(allChannels);
            scroll.render().find('#utv-cats').html(
                cats.map(function (c, i) {
                    return '<div class="utv-cat selector' + (i === 0 ? ' active' : '') + '" data-cat="' + c + '">' + c + '</div>';
                }).join('')
            );
        };

        this._renderGrid = function () {
            scroll.render().find('#utv-grid').html(buildGrid(allChannels, activeGroup));
        };

        this._bindEvents = function () {
            scroll.render().on('click', '.utv-cat', function () {
                scroll.render().find('.utv-cat').removeClass('active');
                $(this).addClass('active');
                activeGroup = $(this).data('cat');
                scroll.render().find('#utv-grid').html(buildGrid(allChannels, activeGroup));
                scroll.render().find('.utv-card').first().focus();
            });

            scroll.render().on('click', '.utv-card', function () {
                var url   = decodeURIComponent($(this).data('url')  || '');
                var name  = decodeURIComponent($(this).data('name') || '');
                var logo  = decodeURIComponent($(this).data('logo') || '');
                if (!url) return;
                Lampa.Player.play({ url: url, title: name, poster: logo });
            });
        };

        this.start = function () {
            setTimeout(function () {
                scroll.render().find('.selector').first().focus();
            }, 150);
        };

        this.render  = function () { return scroll.render(); };
        this.pause   = function () {};
        this.stop    = function () {};
        this.destroy = function () { scroll.destroy(); };
    }

    // ============================================================
    //  Старт плагіна
    // ============================================================
    function startPlugin() {
        // Стилі
        if (!document.getElementById('utv-style')) {
            var s = document.createElement('style');
            s.id = 'utv-style';
            s.textContent = CSS;
            document.head.appendChild(s);
        }

        // Реєструємо компонент
        Lampa.Component.add('ukraine_tv', UkraineTVComponent);

        // Реєструємо manifest → Lampa показує назву плагіна
        if (Lampa.Manifest && Lampa.Manifest.plugins) {
            Lampa.Manifest.plugins.push(MANIFEST);
        }

        // Пункт у головному меню
        if (Lampa.Menu && Lampa.Menu.add) {
            Lampa.Menu.add({
                title   : 'Ukraine TV',
                subtitle: 'Українські телеканали',
                icon    : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M21 3H3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 16H3V5h18v14zM8 15l5-3-5-3v6z"/></svg>',
                action  : function () {
                    Lampa.Activity.push({
                        url      : '',
                        title    : 'Ukraine TV',
                        component: 'ukraine_tv',
                        page     : 1
                    });
                }
            });
        }

        console.log('[Ukraine TV] v' + MANIFEST.version + ' готовий ✅');
    }

    // Чекаємо готовності Lampa
    if (window.appready) {
        startPlugin();
    } else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') startPlugin();
        });
    }

})();
