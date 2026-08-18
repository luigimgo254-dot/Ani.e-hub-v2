const API = 'https://api.jikan.moe/v4';
const PAGE_SIZE = 24;
const FAV_KEY = 'animehub:favorites:v2';
const THEME_KEY = 'animehub:theme';

const $ = (selector) => document.querySelector(selector);
const grid = $('#grid');
const favoriteGrid = $('#favoriteGrid');
const statusEl = $('#status');
const countEl = $('#count');
const search = $('#search');
const sortSelect = $('#sort');
const loadMoreBtn = $('#loadMoreBtn');
const apiState = $('#apiState');
const modal = $('#modal');
const modalLoading = $('#modalLoading');
const modalBanner = $('#modalBanner');
const modalPoster = $('#modalPoster');
const modalTitle = $('#modalTitle');
const modalMeta = $('#modalMeta');
const modalSynopsis = $('#modalSynopsis');
const modalGenres = $('#modalGenres');
const statsGrid = $('#statsGrid');
const trailerWrap = $('#trailerWrap');
const trailer = $('#trailer');
const trailerLabel = $('#trailerLabel');
const trailerExternal = $('#trailerExternal');
const watchBtn = $('#watchBtn');
const infoBtn = $('#infoBtn');
const favoriteBtn = $('#favoriteBtn');
const watchStatus = $('#watchStatus');
const providerList = $('#providerList');

let allAnime = [];
let visibleAnime = [];
let page = 1;
let currentQuery = '';
let activeFilter = 'all';
let currentAnime = null;
let favorites = loadFavorites();
let requestSerial = 0;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function imageOf(item) {
  return item?.images?.webp?.large_image_url || item?.images?.jpg?.large_image_url || item?.images?.webp?.image_url || item?.images?.jpg?.image_url || '';
}

function bannerOf(item) {
  return item?.images?.jpg?.large_image_url || item?.images?.webp?.large_image_url || imageOf(item);
}

function posterFallback() {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><rect width="400" height="600" fill="#171a29"/><text x="50%" y="50%" fill="#9da3b7" font-size="24" text-anchor="middle" font-family="Arial">No image</text></svg>')}`;
}

function trailerInfo(item) {
  const embed = item?.trailer?.embed_url || null;
  const external = item?.trailer?.url || (item?.trailer?.youtube_id ? `https://www.youtube.com/watch?v=${item.trailer.youtube_id}` : null);
  return { embed, external };
}

function justWatchUrl(title) {
  return `https://www.justwatch.com/us/search?q=${encodeURIComponent(title)}`;
}

function loadFavorites() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]').map(Number).filter(Boolean); } catch { return []; }
}

function saveFavorites() {
  localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
}

function isFavorite(id) { return favorites.includes(Number(id)); }

function toggleFavorite(id) {
  id = Number(id);
  favorites = isFavorite(id) ? favorites.filter(x => x !== id) : [...favorites, id];
  saveFavorites();
  renderPage();
  renderFavorites();
  updateFavoriteButton();
}

function getYear(item) { return item?.year || item?.aired?.prop?.from?.year || 0; }
function getTitle(item) { return item?.title || item?.title_english || 'Untitled Anime'; }
function getMembers(item) { return item?.members || 0; }

function sortItems(items) {
  const copy = [...items];
  switch (sortSelect.value) {
    case 'title-asc': return copy.sort((a,b) => getTitle(a).localeCompare(getTitle(b)));
    case 'year-desc': return copy.sort((a,b) => getYear(b) - getYear(a));
    case 'members-desc': return copy.sort((a,b) => getMembers(b) - getMembers(a));
    default: return copy.sort((a,b) => (b.score || 0) - (a.score || 0));
  }
}

function applyFilters() {
  const q = currentQuery.toLowerCase();
  let items = allAnime.filter(a => {
    const haystack = [getTitle(a), a.title_english, a.title_japanese, ...(a.genres || []).map(g => g.name)].filter(Boolean).join(' ').toLowerCase();
    const matchesSearch = !q || haystack.includes(q);
    let matchesFilter = true;
    if (activeFilter === 'airing') matchesFilter = a.status === 'Currently Airing';
    if (activeFilter === 'tv') matchesFilter = a.type === 'TV';
    if (activeFilter === 'movie') matchesFilter = a.type === 'Movie';
    if (activeFilter === 'favorite') matchesFilter = isFavorite(a.mal_id);
    return matchesSearch && matchesFilter;
  });
  visibleAnime = sortItems(items);
}

function cardTemplate(a, compact = false) {
  const img = imageOf(a) || posterFallback();
  const title = escapeHtml(getTitle(a));
  const genres = escapeHtml((a.genres || []).slice(0,3).map(g => g.name).join(' • ') || 'No genres listed');
  return `<article class="card" data-id="${a.mal_id}" tabindex="0" aria-label="Open ${title}">
    <img class="poster" loading="lazy" src="${img}" alt="${title} cover" onerror="this.onerror=null;this.src='${posterFallback()}'">
    <button class="favorite-toggle ${isFavorite(a.mal_id) ? 'active' : ''}" data-fav-id="${a.mal_id}" type="button" aria-label="${isFavorite(a.mal_id) ? 'Remove from' : 'Save to'} favorites">${isFavorite(a.mal_id) ? '★' : '☆'}</button>
    <div class="card-body"><h3>${title}</h3><div class="meta">⭐ ${a.score ?? '—'} • ${getYear(a) || '—'} • ${a.type || 'Unknown'}<br>${genres}</div></div>
  </article>`;
}

function bindCards(container) {
  container.querySelectorAll('.card').forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('[data-fav-id]')) return;
      const id = Number(card.dataset.id);
      const item = allAnime.find(a => Number(a.mal_id) === id);
      if (item) openAnime(item);
    });
    card.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-fav-id]')) return;
      e.preventDefault();
      const id = Number(card.dataset.id);
      const item = allAnime.find(a => Number(a.mal_id) === id);
      if (item) openAnime(item);
    });
  });
  container.querySelectorAll('[data-fav-id]').forEach(button => {
    button.addEventListener('click', e => {
      e.stopPropagation();
      toggleFavorite(Number(button.dataset.favId));
    });
  });
}

function renderPage() {
  applyFilters();
  const shown = visibleAnime.slice(0, page * PAGE_SIZE);
  countEl.textContent = shown.length;
  if (!shown.length) {
    grid.innerHTML = $('#emptyTemplate').content.cloneNode(true).firstElementChild.outerHTML;
  } else {
    grid.innerHTML = shown.map(a => cardTemplate(a)).join('');
    bindCards(grid);
  }
  statusEl.textContent = `${shown.length} of ${visibleAnime.length} matching title${visibleAnime.length === 1 ? '' : 's'} loaded.`;
  loadMoreBtn.hidden = shown.length >= visibleAnime.length;
  loadMoreBtn.disabled = shown.length >= visibleAnime.length;
}

function renderFavorites() {
  const items = favorites.map(id => allAnime.find(a => Number(a.mal_id) === id)).filter(Boolean);
  favoriteGrid.innerHTML = items.length ? items.map(a => cardTemplate(a, true)).join('') : '<div class="empty-state"><div class="empty-icon">☆</div><h3>No favorites yet</h3><p>Tap the star on an anime card to save it here.</p></div>';
  const hint = $('#favoriteHint');
  hint.textContent = items.length ? `${items.length} favorite${items.length === 1 ? '' : 's'} saved on this device.` : 'Save anime from the cards to build your own collection on this device.';
  if (items.length) bindCards(favoriteGrid);
}

async function fetchJson(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (res.status === 429 && attempt < retries) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
        continue;
      }
      if (!res.ok) throw new Error(`Request failed: ${res.status}`);
      return await res.json();
    } catch (error) {
      if (attempt === retries) throw error;
      await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw new Error('Request failed');
}

async function loadInitial() {
  apiState.textContent = 'Loading';
  try {
    const first = await fetchJson(`${API}/top/anime?limit=${PAGE_SIZE}`);
    allAnime = first.data || [];
    apiState.textContent = 'Live';
    apiState.classList.remove('error');
    page = 1;
    renderPage();
    renderFavorites();
  } catch (error) {
    console.error(error);
    apiState.textContent = 'Offline';
    apiState.classList.add('error');
    statusEl.textContent = 'Could not load live anime data. Check your connection and refresh.';
    grid.innerHTML = '<div class="empty-state"><div class="empty-icon">!</div><h3>Could not connect</h3><p>The live anime service did not respond. Try refreshing in a moment.</p></div>';
  }
}

async function searchRemote(query) {
  const serial = ++requestSerial;
  if (!query) {
    page = 1;
    renderPage();
    return;
  }
  statusEl.textContent = `Searching for “${query}”…`;
  try {
    const result = await fetchJson(`${API}/anime?q=${encodeURIComponent(query)}&limit=${PAGE_SIZE}&sfw=true&order_by=members&sort=desc`);
    if (serial !== requestSerial) return;
    allAnime = result.data || [];
    page = 1;
    renderPage();
    renderFavorites();
  } catch (error) {
    if (serial !== requestSerial) return;
    statusEl.textContent = 'Search failed. Showing the titles you already loaded.';
    renderPage();
  }
}

async function loadMore() {
  loadMoreBtn.disabled = true;
  const nextPage = Math.floor(allAnime.length / PAGE_SIZE) + 1;
  try {
    let result;
    if (currentQuery) {
      result = await fetchJson(`${API}/anime?q=${encodeURIComponent(currentQuery)}&limit=${PAGE_SIZE}&page=${nextPage}&sfw=true&order_by=members&sort=desc`);
    } else {
      result = await fetchJson(`${API}/top/anime?limit=${PAGE_SIZE}&page=${nextPage}`);
    }
    const incoming = result.data || [];
    const seen = new Set(allAnime.map(a => a.mal_id));
    allAnime = allAnime.concat(incoming.filter(a => !seen.has(a.mal_id)));
    page += 1;
    renderPage();
  } catch (error) {
    statusEl.textContent = 'Could not load more titles right now.';
    loadMoreBtn.disabled = false;
  }
}

async function openAnime(anime) {
  currentAnime = anime;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  modalLoading.hidden = false;
  modalBanner.src = bannerOf(anime) || posterFallback();
  modalBanner.alt = `${getTitle(anime)} banner`;
  modalPoster.src = imageOf(anime) || posterFallback();
  modalPoster.alt = `${getTitle(anime)} cover`;
  modalTitle.textContent = getTitle(anime);
  modalMeta.textContent = `⭐ ${anime.score ?? '—'} • ${anime.type || 'Anime'} • ${anime.episodes ?? '?'} episodes • ${anime.status || 'Unknown'}`;
  modalSynopsis.textContent = anime.synopsis || 'No synopsis is available for this title.';
  modalGenres.innerHTML = (anime.genres || []).map(g => `<span class="tag">${escapeHtml(g.name)}</span>`).join('');
  statsGrid.innerHTML = [
    ['Rank', anime.rank ? `#${anime.rank}` : '—'],
    ['Popularity', anime.popularity ? `#${anime.popularity}` : '—'],
    ['Members', Number(anime.members || 0).toLocaleString()],
    ['Year', getYear(anime) || '—']
  ].map(([label, value]) => `<div class="stat-box"><b>${escapeHtml(value)}</b><span>${label}</span></div>`).join('');
  updateFavoriteButton();
  watchBtn.href = justWatchUrl(getTitle(anime));
  infoBtn.href = anime.url || `https://myanimelist.net/anime/${anime.mal_id}`;
  await Promise.allSettled([loadStreaming(anime.mal_id, getTitle(anime)), loadFullDetails(anime.mal_id)]);
  modalLoading.hidden = true;
}

async function loadFullDetails(id) {
  try {
    const result = await fetchJson(`${API}/anime/${id}/full`);
    const full = result.data;
    if (!currentAnime || Number(currentAnime.mal_id) !== Number(id)) return;
    const info = trailerInfo(full);
    setTrailer(info, full?.trailer?.title || 'Promotional video');
    modalBanner.src = bannerOf(full) || modalBanner.src;
    if (full.synopsis) modalSynopsis.textContent = full.synopsis;
    if (full.genres) modalGenres.innerHTML = full.genres.map(g => `<span class="tag">${escapeHtml(g.name)}</span>`).join('');
    statsGrid.innerHTML = [
      ['Rank', full.rank ? `#${full.rank}` : '—'],
      ['Popularity', full.popularity ? `#${full.popularity}` : '—'],
      ['Members', Number(full.members || 0).toLocaleString()],
      ['Score', full.score ?? '—']
    ].map(([label, value]) => `<div class="stat-box"><b>${escapeHtml(value)}</b><span>${label}</span></div>`).join('');
  } catch (error) {
    setTrailer(trailerInfo(currentAnime), 'Promotional video');
  }
}

function setTrailer(info, label) {
  trailerLabel.textContent = '';
  trailerExternal.hidden = true;
  if (info.embed) {
    trailerWrap.hidden = false;
    trailer.src = info.embed;
    trailerLabel.textContent = label || '';
    if (info.external) {
      trailerExternal.href = info.external;
      trailerExternal.hidden = false;
    }
  } else {
    trailerWrap.hidden = true;
    trailer.removeAttribute('src');
  }
}

async function loadStreaming(id, title) {
  try {
    watchStatus.textContent = 'Checking provider availability…';
    providerList.innerHTML = '';
    const result = await fetchJson(`${API}/anime/${id}/streaming`, 1);
    const providers = result.data || [];
    if (!currentAnime || Number(currentAnime.mal_id) !== Number(id)) return;
    if (!providers.length) {
      watchStatus.textContent = 'No provider was returned by the anime data source. Use JustWatch to check your region.';
      return;
    }
    watchStatus.textContent = 'Provider links reported for this title:';
    providerList.innerHTML = providers.map(p => `<a class="provider-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.name)} ↗</a>`).join('');
  } catch (error) {
    watchStatus.textContent = 'Provider data is unavailable right now. Use JustWatch to check your region.';
  }
}

function updateFavoriteButton() {
  if (!currentAnime) return;
  favoriteBtn.textContent = isFavorite(currentAnime.mal_id) ? '★ Remove Favorite' : '☆ Save Favorite';
}

function closeModal() {
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  trailer.removeAttribute('src');
  currentAnime = null;
}

function applyTheme() {
  const theme = localStorage.getItem(THEME_KEY) || 'dark';
  document.documentElement.classList.toggle('light', theme === 'light');
  $('#themeBtn').textContent = theme === 'light' ? '☀' : '☾';
}

$('#themeBtn').addEventListener('click', () => {
  const next = document.documentElement.classList.contains('light') ? 'dark' : 'light';
  localStorage.setItem(THEME_KEY, next);
  applyTheme();
});

$('#randomBtn').addEventListener('click', () => {
  const pool = visibleAnime.length ? visibleAnime : allAnime;
  if (pool.length) openAnime(pool[Math.floor(Math.random() * pool.length)]);
});

search.addEventListener('input', () => {
  currentQuery = search.value.trim();
  window.clearTimeout(search._timer);
  search._timer = window.setTimeout(() => searchRemote(currentQuery), 300);
});

sortSelect.addEventListener('change', () => { page = 1; renderPage(); });
loadMoreBtn.addEventListener('click', loadMore);
favoriteBtn.addEventListener('click', () => { if (currentAnime) toggleFavorite(currentAnime.mal_id); });

document.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeModal));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

document.querySelectorAll('.filter-chip').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip').forEach(x => x.classList.remove('active'));
    button.classList.add('active');
    activeFilter = button.dataset.filter;
    page = 1;
    renderPage();
    if (activeFilter === 'favorite') document.querySelector('#catalogue').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

applyTheme();
loadInitial();
