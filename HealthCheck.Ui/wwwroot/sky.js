// Runs before the first paint, so the sky has the visitor's own time of day from the start.
const root = document.documentElement;
const paintSky = () => { const h = new Date().getHours(); root.dataset.sky = h < 5 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk'; };
paintSky();
root.dataset.view = location.hash === '#numbers' ? 'numbers' : 'land'; // without scripts there is no view, and everything shows
