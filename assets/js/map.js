{{- $links := dict -}}
{{- range where site.RegularPages "Layout" "building" -}}
{{- $links = merge $links (dict .Params.building .RelPermalink) -}}
{{- end -}}
(function () {
    var buildings = {{ site.Data.buildings | jsonify }};
    var links = {{ $links | jsonify }};
    var style = { color: '#a3238e', weight: 2, fillOpacity: 0.1 };
    var focusStyle = { color: '#a3238e', weight: 3, fillOpacity: 0.35 };
    var dimStyle = { color: '#a3238e', weight: 1, opacity: 0.4, fillOpacity: 0.05 };

    document.querySelectorAll('[data-campus-map]').forEach(function (el) {
        var focus = el.dataset.building;
        el.hidden = false;
        var map = L.map(el, {
            scrollWheelZoom: !focus,
            dragging: !(focus && L.Browser.mobile)
        }).setView([50.8131, 4.3817], 16);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);

        Object.keys(buildings).forEach(function (name) {
            var look = !focus ? style : name === focus ? focusStyle : dimStyle;
            var link = name !== focus && links[name];
            var polygon = L.polygon(buildings[name], Object.assign({ interactive: !!link }, look)).bindTooltip(
                name,
                { permanent: true, direction: 'center', className: 'map-label' }
            ).addTo(map);
            if (link) {
                polygon.on('click', function () { window.location.href = link; });
            }
            if (name === focus) {
                map.fitBounds(polygon.getBounds(), { padding: [40, 40], maxZoom: 18 });
            }
        });
    });
})();
