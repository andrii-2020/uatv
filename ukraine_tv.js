(function () {
    'use strict';

    // ============================================================
    //  UKRAINE TV — Lampa Plugin v2.0
    //  Автоматично завантажує M3U плейлист і парсить канали
    // ============================================================

    var PLUGIN_VERSION = '2.0.0';

    // Джерела M3U (пробуються по черзі)
    var M3U_SOURCES = [
        // Free-TV/IPTV — тільки українські канали з логотипами (перевірене джерело)
        'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_ukraine.m3u8',
        // iptv-org — фільтр по країні UA
        'https://iptv-org.github.io/iptv/countries/ua.m3u'
    ];

    // Мапа категорій (group-title → локалізована назва)
    var CATEGORY_MAP = {
        'Ukraine'       : '🇺🇦 Українські',
        'News'          : '📰 Новини',
        'General'       : '📺 Загальні',
        'Entertainment' : '🎭 Розваги',
        'Sport'         : '⚽ Спорт',
        'Music'         : '🎵 Музика',
        'Kids'          : '🧒 Дитячі',
        'Documentary'   : '🎬 Документальні',
        'Religious'     : '✝️ Релігія'
    };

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

                // Назва каналу
                var commaIdx = line.lastIndexOf(',');
                current.name = commaIdx >= 0 ? line.substring(commaIdx + 1).trim() : 'Канал';

                // Атрибути
                var logoMatch  = line.match(/tvg-logo="([^"]*)"/);
                var groupMatch = line.match(/group-title="([^"]*)"/);
                var nameMatch  = line.match(/tvg-name="([^"]*)"/);
                var idMatch    = line.match(/tvg-id="([^"]*)"/);

                current.logo  = logoMatch  ? logoMatch[1]  : '';
                current.group = groupMatch ? groupMatch[1] : 'Other';
                current.id    = idMatch    ? idMatch[1]    : current.name;
                if (nameMatch && nameMatch[1]) current.name = nameMatch[1];

            } else if (line && line.indexOf('#') !== 0 && current) {
                current.url = line;
                channels.push(current);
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
    //  Завантаження та кешування плейлиста
    // ============================================================
    var _cache    = null;
    var _loading  = false;
    var _queue    = [];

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

        Lampa.Ajax.get(M3U_SOURCES[idx], function (data) {
            if (!data || data.length < 50) { trySource(idx + 1); return; }
            var channels = parseM3U(data);
            if (channels.length === 0) { trySource(idx + 1); return; }

            _cache   = channels;
            _loading = false;
            _queue.forEach(function (cb) { cb.ok(channels); });
            _queue   = [];
        }, function () {
            trySource(idx + 1);
        });
    }

    // ============================================================
    //  CSS стилі
    // ============================================================
    var CSS = [
        '.utv-wrap{display:flex;flex-direction:column;height:100%;padding:.8em 1em;box-sizing:border-box}',

        '.utv-cats{display:flex;flex-wrap:wrap;gap:.4em;margin-bottom:.9em;flex-shrink:0}',
        '.utv-cat{padding:.35em .9em;border-radius:2em;cursor:pointer;background:rgba(255,255,255,.1);font-size:.84em;transition:background .2s;white-space:nowrap}',
        '.utv-cat:hover,.utv-cat:focus{background:rgba(229,9,20,.5);outline:none}',
        '.utv-cat.active{background:#e50914;color:#fff;font-weight:bold}',

        '.utv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:.8em;overflow-y:auto;flex:1}',

        '.utv-card{background:rgba(255,255,255,.07);border-radius:.6em;padding:.8em .4em;cursor:pointer;text-align:center;transition:background .2s,transform .15s;display:flex;flex-direction:column;align-items:center;gap:.4em}',
        '.utv-card:hover,.utv-card:focus{background:rgba(229,9,20,.3);transform:scale(1.04);outline:2px solid #e50914}',

        '.utv-logo{width:80px;height:50px;object-fit:contain;display:block}',
        '.utv-logo-fb{width:80px;height:50px;background:rgba(255,255,255,.1);border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:1.5em}',

        '.utv-name{font-size:.75em;color:#fff;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',

        '.utv-status{display:flex;align-items:center;justify-content:center;height:200px;font-size:1em;color:rgba(255,255,255,.6);flex-direction:column;gap:.5em}',
        '.utv-spin{width:36px;height:36px;border:3px solid rgba(255,255,255,.2);border-top-color:#e50914;border-radius:50%;animation:utv-r .8s linear infinite}',
        '@keyframes utv-r{to{transform:rotate(360deg)}}'
    ].join('');

    // ============================================================
    //  Побудова HTML
    // ============================================================
    function buildCats(channels) {
        var seen = {};
        channels.forEach(function (ch) {
            var loc = localizeGroup(ch.group);
            seen[loc] = true;
        });
        var list = Object.keys(seen).sort();
        list.unshift('📋 Всі канали');
        return list;
    }

    function buildGrid(channels, activeGroup) {
        var list = activeGroup === '📋 Всі канали'
            ? channels
            : channels.filter(function (ch) { return localizeGroup(ch.group) === activeGroup; });

        if (!list.length) return '<div class="utv-status">Канали не знайдено</div>';

        return list.map(function (ch) {
            var logo = ch.logo
                ? '<img class="utv-logo" src="' + ch.logo + '" onerror="this.style.display=\'none\';this.nextSibling.style.display=\'flex\'"><span class="utv-logo-fb" style="display:none">📺</span>'
                : '<span class="utv-logo-fb">📺</span>';

            return '<div class="utv-card selector" tabindex="0"'
                + ' data-url="' + encodeURIComponent(ch.url) + '"'
                + ' data-name="' + encodeURIComponent(ch.name) + '"'
                + ' data-logo="' + encodeURIComponent(ch.logo || '') + '">'
                + logo
                + '<div class="utv-name">' + ch.name + '</div>'
                + '</div>';
        }).join('');
    }

    // ============================================================
    //  Компонент Lampa
    // ============================================================
    function UkraineTVComponent() {
        var scroll      = new Lampa.Scroll({ mask: true, over: true });
        var network     = new Lampa.Reguest();
        var self        = this;
        var allChannels = [];
        var activeGroup = '📋 Всі канали';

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
                        '<div class="utv-status">❌ ' + err + '</div>'
                    );
                }
            );
        };

        this._renderCats = function () {
            var cats = buildCats(allChannels);
            var html = cats.map(function (c, i) {
                return '<div class="utv-cat selector' + (i === 0 ? ' active' : '') + '" data-cat="' + c + '">' + c + '</div>';
            }).join('');
            scroll.render().find('#utv-cats').html(html);
        };

        this._renderGrid = function () {
            scroll.render().find('#utv-grid').html(buildGrid(allChannels, activeGroup));
        };

        this._bindEvents = function () {
            scroll.render().find('#utv-cats').on('click', '.utv-cat', function () {
                scroll.render().find('.utv-cat').removeClass('active');
                $(this).addClass('active');
                activeGroup = $(this).data('cat');
                scroll.render().find('#utv-grid').html(buildGrid(allChannels, activeGroup));
                self._bindCardClicks();
                scroll.render().find('.utv-card').first().focus();
            });
            self._bindCardClicks();
        };

        this._bindCardClicks = function () {
            scroll.render().find('#utv-grid').off('click', '.utv-card').on('click', '.utv-card', function () {
                Lampa.Player.play({
                    url   : decodeURIComponent($(this).data('url')),
                    title : decodeURIComponent($(this).data('name')),
                    poster: decodeURIComponent($(this).data('logo'))
                });
            });
        };

        this.start   = function () {
            setTimeout(function () {
                scroll.render().find('.selector').first().focus();
            }, 150);
        };
        this.render  = function () { return scroll.render(); };
        this.pause   = function () {};
        this.stop    = function () {};
        this.destroy = function () { network.clear(); scroll.destroy(); };
    }

    // ============================================================
    //  Старт плагіна
    // ============================================================
    function startPlugin() {
        if (!document.getElementById('utv-style')) {
            var s = document.createElement('style');
            s.id = 'utv-style';
            s.textContent = CSS;
            document.head.appendChild(s);
        }

        Lampa.Component.add('ukraine_tv', UkraineTVComponent);

        if (Lampa.Menu && Lampa.Menu.add) {
            Lampa.Menu.add({
                title   : '🇺🇦 Ukraine TV',
                subtitle: 'Онлайн телебачення',
                icon    : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M21 3H3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 16H3V5h18v14zM8 15l5-3-5-3v6z"/></svg>',
                action  : function () {
                    Lampa.Activity.push({
                        url      : '',
                        title    : '🇺🇦 Ukraine TV',
                        component: 'ukraine_tv',
                        page     : 1
                    });
                }
            });
        }

        console.log('[Ukraine TV] v' + PLUGIN_VERSION + ' готовий ✅');
    }

    if (window.appready) {
        startPlugin();
    } else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') startPlugin();
        });
    }

})();
