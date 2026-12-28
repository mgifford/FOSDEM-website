(() => {
    const home = 'Europe/Brussels';
    const heading = document.querySelector('.article h1');
    const times = [...document.querySelectorAll('.time-range time, .gantt-hour time')];
    const valid = (zone) => { try { return Boolean(new Intl.DateTimeFormat('en', { timeZone: zone })); } catch (e) { return false; } };
    const store = (zone) => { try { if (zone === home) localStorage.removeItem('timezone'); else localStorage.setItem('timezone', zone); } catch (e) {} };
    const format = (zone, options) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options });

    const param = new URLSearchParams(location.search).get('tz');
    if (param === '' || valid(param)) store(param || home);
    let shown = valid(param) ? param : home;
    try { shown = localStorage.getItem('timezone') || shown; } catch (e) {}
    if (!valid(shown)) shown = home;
    const other = shown === home ? Intl.DateTimeFormat().resolvedOptions().timeZone : shown;

    const offset = (zone) => format(zone, { timeZoneName: 'longOffset' }).format(new Date(times[0]?.dateTime));
    if (!heading || !times.length || offset(other) === offset(home)) return;

    const name = (zone) => (zone === home ? 'Brussels' : zone.replaceAll('_', ' '));
    const homeDate = format(home, { dateStyle: 'short' });
    const label = document.createElement('span');
    const button = document.createElement('button');
    const switcher = document.createElement('p');
    switcher.className = 'tz-switch';
    button.type = 'button';
    switcher.append(label, ' ', button);
    heading.after(switcher);

    const show = (zone) => {
        const clock = format(zone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        const date = format(zone, { dateStyle: 'short' });
        const day = format(zone, { weekday: 'short' });
        times.forEach((time) => {
            const instant = new Date(time.dateTime);
            const text = clock.format(instant);
            time.textContent = date.format(instant) === homeDate.format(instant) ? text : `${day.format(instant)} ${text}`;
        });
        label.textContent = `Times in ${name(zone)}.`;
        button.textContent = `Show in ${name(zone === home ? other : home)}`;
    };

    show(shown);
    button.addEventListener('click', () => {
        shown = shown === home ? other : home;
        store(shown);
        show(shown);
    });
})();
