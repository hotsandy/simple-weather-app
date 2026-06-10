// Configuration and State
const DEFAULT_CITY = {
  name: 'Bengaluru',
  country: 'India',
  latitude: 12.9716,
  longitude: 77.5946
};

let currentState = {
  activeLocation: DEFAULT_CITY,
  weatherData: null,
  searchDebounceTimeout: null,
  theme: localStorage.getItem('theme') || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'),
  favorites: JSON.parse(localStorage.getItem('favorites')) || []
};

const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const suggestionsDropdown = document.getElementById('suggestions');
const loadingScreen = document.getElementById('loading-screen');
const dashboardContent = document.getElementById('dashboard-content');
const errorScreen = document.getElementById('error-screen');
const errorMsg = document.getElementById('error-msg');
const retryBtn = document.getElementById('retry-btn');

const themeToggleBtn = document.getElementById('theme-toggle');
const favToggleBtn = document.getElementById('fav-toggle-btn');
const favoritesBar = document.getElementById('favorites-bar');
const favoritesList = document.getElementById('favorites-list');
const toastContainer = document.getElementById('toast-container');

// Elements to Update
const cityNameEl = document.getElementById('city-name');
const currentDateEl = document.getElementById('current-date');
const currentTempEl = document.getElementById('current-temp');
const weatherDescEl = document.getElementById('weather-desc');
const weatherIconLargeEl = document.getElementById('weather-icon-large');
const tempMaxEl = document.getElementById('temp-max');
const tempMinEl = document.getElementById('temp-min');

const feelsLikeEl = document.getElementById('feels-like');
const humidityEl = document.getElementById('humidity');
const humidityDescEl = document.getElementById('humidity-desc');
const windSpeedEl = document.getElementById('wind-speed');
const windDirEl = document.getElementById('wind-dir');
const sunriseTimeEl = document.getElementById('sunrise-time');
const sunsetTimeEl = document.getElementById('sunset-time');

const hourlyForecastList = document.getElementById('hourly-forecast-list');
const dailyForecastList = document.getElementById('daily-forecast-list');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(currentState.theme);
  setupEventListeners();
  renderFavoritesBar();
  loadWeather(DEFAULT_CITY);
});

// Setup Events
function setupEventListeners() {
  // Search input typing with debounce
  cityInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    clearTimeout(currentState.searchDebounceTimeout);
    
    if (query.length < 2) {
      hideSuggestions();
      return;
    }
    
    currentState.searchDebounceTimeout = setTimeout(() => {
      fetchCitySuggestions(query);
    }, 300);
  });
  
  // Hiding suggestions when clicking outside
  document.addEventListener('click', (e) => {
    if (!cityInput.contains(e.target) && !suggestionsDropdown.contains(e.target)) {
      hideSuggestions();
    }
  });

  // Focus search input triggers suggestions if there is text
  cityInput.addEventListener('focus', () => {
    if (cityInput.value.trim().length >= 2) {
      suggestionsDropdown.classList.add('visible');
    }
  });

  // Search button triggers search on current text
  searchBtn.addEventListener('click', () => {
    const query = cityInput.value.trim();
    if (query.length >= 2) {
      searchCityDirectly(query);
    }
  });

  // Enter key in input
  cityInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const query = cityInput.value.trim();
      if (query.length >= 2) {
        searchCityDirectly(query);
      }
    }
  });

  // Retry Button
  retryBtn.addEventListener('click', () => {
    errorScreen.classList.add('hidden');
    loadWeather(currentState.activeLocation);
  });

  // Theme Toggle
  themeToggleBtn.addEventListener('click', () => {
    toggleTheme();
  });

  // Favorite Toggle
  favToggleBtn.addEventListener('click', () => {
    toggleFavorite();
  });
}

// Get Geolocation Weather
function getCurrentLocationWeather() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          name: 'Your Location',
          country: '',
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        };
        // Perform reverse geocoding to find city name if possible, or just call "Your Location"
        fetch(`https://geocoding-api.open-meteo.com/v1/search?name=London&count=1`) // dummy ping to check api
          .then(() => {
            loadWeather(coords);
          })
          .catch(() => loadWeather(DEFAULT_CITY));
      },
      (error) => {
        console.log('Geolocation declined or failed. Using London as default.', error);
        loadWeather(DEFAULT_CITY);
      },
      { timeout: 5000 }
    );
  } else {
    loadWeather(DEFAULT_CITY);
  }
}

// Fetch City Suggestions
async function fetchCitySuggestions(query) {
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Geocoding response failed');
    
    const data = await response.json();
    if (data.results && data.results.length > 0) {
      renderSuggestions(data.results);
    } else {
      hideSuggestions();
    }
  } catch (err) {
    console.error('Error fetching suggestions:', err);
    hideSuggestions();
  }
}

// Direct search for first matching city on enter
async function searchCityDirectly(query) {
  hideSuggestions();
  showLoading();
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.results && data.results.length > 0) {
      const city = data.results[0];
      const location = {
        name: city.name,
        country: city.country || '',
        latitude: city.latitude,
        longitude: city.longitude
      };
      cityInput.value = `${city.name}${city.country ? ', ' + city.country : ''}`;
      loadWeather(location);
    } else {
      showError(`No locations found matching "${query}"`);
    }
  } catch (err) {
    showError('Network error. Please check your connection.');
  }
}

// Render Suggestions Dropdown
function renderSuggestions(results) {
  suggestionsDropdown.innerHTML = '';
  results.forEach(result => {
    const btn = document.createElement('button');
    btn.className = 'suggestion-item';
    
    const locationName = result.name;
    const adminArea = result.admin1 ? `, ${result.admin1}` : '';
    const country = result.country ? `, ${result.country}` : '';
    
    btn.innerHTML = `
      <span class="city-title">${locationName}</span>
      <span class="city-country">${adminArea}${country}</span>
    `;
    
    btn.addEventListener('click', () => {
      const location = {
        name: result.name,
        country: result.country || '',
        latitude: result.latitude,
        longitude: result.longitude
      };
      cityInput.value = `${result.name}${country}`;
      hideSuggestions();
      loadWeather(location);
    });
    
    suggestionsDropdown.appendChild(btn);
  });
  suggestionsDropdown.classList.add('visible');
}

function hideSuggestions() {
  suggestionsDropdown.classList.remove('visible');
}

// Load Weather Data
async function loadWeather(location) {
  currentState.activeLocation = location;
  showLoading();
  
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,weather_code,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch weather data');
    
    const data = await response.json();
    currentState.weatherData = data;
    renderWeather(data, location);
  } catch (err) {
    showError('Failed to fetch weather data. Please try again.');
    console.error(err);
  }
}

// Show Loading State
function showLoading() {
  errorScreen.classList.add('hidden');
  dashboardContent.classList.add('hidden');
  loadingScreen.classList.remove('hidden');
}

// Show Error State
function showError(msg) {
  loadingScreen.classList.add('hidden');
  dashboardContent.classList.add('hidden');
  errorMsg.textContent = msg;
  errorScreen.classList.remove('hidden');
}

// Render Weather View
function renderWeather(data, location) {
  loadingScreen.classList.add('hidden');
  dashboardContent.classList.remove('hidden');

  // Check if current location is favorited
  const isCurrentFav = currentState.favorites.some(
    fav => fav.name === location.name && (fav.country === location.country || (!fav.country && !location.country))
  );
  if (isCurrentFav) {
    favToggleBtn.classList.add('active');
  } else {
    favToggleBtn.classList.remove('active');
  }
  
  const current = data.current;
  const daily = data.daily;
  const hourly = data.hourly;
  
  // 1. Current Weather Panel Updates
  cityNameEl.textContent = location.name;
  if (location.country) {
    const subText = document.createElement('span');
    subText.style.fontSize = '0.9rem';
    subText.style.color = 'var(--text-secondary)';
    subText.style.fontWeight = '400';
    subText.style.marginLeft = '0.5rem';
    subText.textContent = location.country;
    cityNameEl.appendChild(subText);
  }
  
  // Format Date
  const dateObj = new Date(current.time);
  const options = { weekday: 'long', month: 'short', day: 'numeric' };
  currentDateEl.textContent = dateObj.toLocaleDateString('en-US', options);
  
  currentTempEl.textContent = Math.round(current.temperature_2m);
  const condition = getWeatherCondition(current.weather_code, current.is_day);
  weatherDescEl.textContent = condition.description;
  
  // Set Large Weather Icon
  weatherIconLargeEl.innerHTML = condition.iconSvg;
  
  // Range (Today's max/min)
  tempMaxEl.textContent = Math.round(daily.temperature_2m_max[0]) + '°';
  tempMinEl.textContent = Math.round(daily.temperature_2m_min[0]) + '°';
  
  // 2. Weather Details / Cards
  feelsLikeEl.textContent = Math.round(current.apparent_temperature) + '°C';
  
  humidityEl.textContent = current.relative_humidity_2m + '%';
  const dewPoint = Math.round(current.temperature_2m - ((100 - current.relative_humidity_2m) / 5));
  humidityDescEl.textContent = `The dew point is approx ${dewPoint}°C`;
  
  windSpeedEl.textContent = Math.round(current.wind_speed_10m) + ' km/h';
  windDirEl.textContent = `Blowing from ${getWindDirection(current.wind_direction_10m)}`;
  
  // Format Sunrise / Sunset
  const formatTime = (isoString) => {
    const time = new Date(isoString);
    return time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };
  sunriseTimeEl.textContent = formatTime(daily.sunrise[0]);
  sunsetTimeEl.textContent = formatTime(daily.sunset[0]);
  
  // 3. Hourly Forecast (Render next 24 hours)
  hourlyForecastList.innerHTML = '';
  // Find index of current hour
  const currentHourString = current.time.substring(0, 13) + ':00';
  let startIndex = hourly.time.findIndex(t => t.startsWith(currentHourString));
  if (startIndex === -1) startIndex = 0;
  
  for (let i = 0; i < 24; i++) {
    const idx = startIndex + i;
    if (idx >= hourly.time.length) break;
    
    const timeStr = hourly.time[idx];
    const temp = Math.round(hourly.temperature_2m[idx]);
    const wCode = hourly.weather_code[idx];
    
    // Check if the hour is day or night
    const hour = new Date(timeStr).getHours();
    const isDay = hour > 6 && hour < 20 ? 1 : 0;
    
    const cond = getWeatherCondition(wCode, isDay);
    
    const item = document.createElement('div');
    item.className = `hourly-item ${i === 0 ? 'active' : ''}`;
    
    const displayTime = i === 0 ? 'Now' : new Date(timeStr).toLocaleTimeString([], { hour: 'numeric' });
    
    item.innerHTML = `
      <span class="time">${displayTime}</span>
      <div class="icon-wrapper">${cond.iconSvgMini}</div>
      <span class="temp">${temp}°</span>
    `;
    hourlyForecastList.appendChild(item);
  }
  
  // 4. 5-Day Forecast
  dailyForecastList.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const wCode = daily.weather_code[i];
    const maxT = Math.round(daily.temperature_2m_max[i]);
    const minT = Math.round(daily.temperature_2m_min[i]);
    const dayTime = daily.time[i];
    
    const date = new Date(dayTime);
    let dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    if (i === 0) dayName = 'Today';
    
    const cond = getWeatherCondition(wCode, 1); // assume day for daily summary
    
    const item = document.createElement('div');
    item.className = 'daily-item';
    item.innerHTML = `
      <span class="day-name">${dayName}</span>
      <div class="weather-info">
        <div class="icon-wrapper">${cond.iconSvgMini}</div>
        <span class="weather-desc">${cond.description}</span>
      </div>
      <div class="temp-limits">
        <span class="max-temp">${maxT}°</span>
        <span class="min-temp">${minT}°</span>
      </div>
    `;
    dailyForecastList.appendChild(item);
  }
}

// Wind direction helper
function getWindDirection(deg) {
  const directions = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'];
  const index = Math.round(((deg % 360) / 45)) % 8;
  return directions[index];
}

// Weather Condition Mapper based on WMO Code
function getWeatherCondition(code, isDay) {
  const isNight = isDay === 0;
  
  // Definitions of weather types with descriptions and SVG graphics
  let description = 'Unknown';
  let iconSvg = '';
  let iconSvgMini = '';
  
  // Generate SVG templates
  const svgStartLarge = `<svg class="svg-icon" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">`;
  const svgStartMini = `<svg class="svg-icon" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style="width: 28px; height: 28px;">`;
  const svgEnd = `</svg>`;
  
  // SVG Elements
  const sunEl = `
    <g class="anim-sun">
      <circle cx="32" cy="32" r="12" fill="#ffb300" stroke="#ff8f00" stroke-width="2"/>
      <path d="M32 8V12M32 52V56M12 32H8M56 32H52M17.86 17.86L20.69 20.69M43.31 43.31L46.14 46.14M17.86 43.31L20.69 40.48M43.31 17.86L46.14 15.03" stroke="#ff8f00" stroke-width="3" stroke-linecap="round"/>
    </g>
  `;
  
  const moonEl = `
    <path d="M42 36.5c-7.46 0-13.5-6.04-13.5-13.5 0-3.66 1.46-6.98 3.83-9.42-6.62 1.15-11.83 6.94-11.83 13.92 0 7.73 6.27 14 14 14 6.98 0 12.77-5.21 13.92-11.83-2.44 2.37-5.76 3.83-9.42 3.83z" fill="#eceff1" stroke="#cfd8dc" stroke-width="2" stroke-linejoin="round"/>
  `;
  
  const cloudFrontEl = `
    <path class="anim-cloud" d="M46 42a7.5 7.5 0 0 0 0-15h-.7A11.5 11.5 0 0 0 23 23.6a7.5 7.5 0 0 0-6.7 5.9A9.5 9.5 0 0 0 18 42h28z" fill="#ffffff" fill-opacity="0.9" stroke="#cfd8dc" stroke-width="1.5" stroke-linejoin="round"/>
  `;
  
  const cloudBackEl = `
    <path class="anim-cloud-back" d="M38 34a5.5 5.5 0 0 0 0-11h-.5A8.5 8.5 0 0 0 21.2 20.5a5.5 5.5 0 0 0-4.9 4.3A7 7 0 0 0 17.5 34h20.5z" fill="#b0bec5" fill-opacity="0.6" stroke="#90a4ae" stroke-width="1.5" stroke-linejoin="round"/>
  `;
  
  const rainDropsEl = `
    <g>
      <path class="anim-rain-drop" d="M22 46v4" stroke="#0288d1" stroke-width="3" stroke-linecap="round"/>
      <path class="anim-rain-drop" d="M32 48v4" stroke="#0288d1" stroke-width="3" stroke-linecap="round"/>
      <path class="anim-rain-drop" d="M42 46v4" stroke="#0288d1" stroke-width="3" stroke-linecap="round"/>
    </g>
  `;
  
  const heavyRainDropsEl = `
    <g>
      <path class="anim-rain-drop" d="M20 46v6" stroke="#01579b" stroke-width="3" stroke-linecap="round"/>
      <path class="anim-rain-drop" d="M28 48v6" stroke="#01579b" stroke-width="3" stroke-linecap="round"/>
      <path class="anim-rain-drop" d="M36 46v6" stroke="#01579b" stroke-width="3" stroke-linecap="round"/>
      <path class="anim-rain-drop" d="M44 48v6" stroke="#01579b" stroke-width="3" stroke-linecap="round"/>
    </g>
  `;
  
  const snowFlakesEl = `
    <g>
      <path class="anim-snow-flake" d="M22 46h.01M22 50h.01" stroke="#e0f7fa" stroke-width="4" stroke-linecap="round"/>
      <path class="anim-snow-flake" d="M32 47h.01M32 52h.01" stroke="#e0f7fa" stroke-width="4" stroke-linecap="round"/>
      <path class="anim-snow-flake" d="M42 46h.01M42 50h.01" stroke="#e0f7fa" stroke-width="4" stroke-linecap="round"/>
    </g>
  `;
  
  const lightningEl = `
    <path class="anim-thunder" d="M30 43l-4 6h6l-2 7 8-9h-6z" fill="#ffea00" stroke="#ffd600" stroke-width="1.5" stroke-linejoin="round"/>
  `;
  
  const fogLinesEl = `
    <g stroke="#b0bec5" stroke-width="3" stroke-linecap="round">
      <line x1="18" y1="42" x2="46" y2="42" stroke-opacity="0.8"/>
      <line x1="22" y1="47" x2="42" y2="47" stroke-opacity="0.6"/>
      <line x1="16" y1="37" x2="48" y2="37" stroke-opacity="0.4"/>
    </g>
  `;

  // Determine weather code logic
  if (code === 0) { // Clear sky
    description = isNight ? 'Clear' : 'Sunny';
    iconSvg = isNight ? moonEl : sunEl;
  } 
  else if (code === 1 || code === 2) { // Mainly clear / Partly cloudy
    description = isNight ? 'Mainly Clear' : 'Partly Cloudy';
    iconSvg = isNight ? moonEl + cloudFrontEl : sunEl + cloudFrontEl;
  } 
  else if (code === 3) { // Overcast
    description = 'Overcast';
    iconSvg = cloudBackEl + cloudFrontEl;
  } 
  else if (code === 45 || code === 48) { // Fog
    description = 'Foggy';
    iconSvg = cloudFrontEl + fogLinesEl;
  } 
  else if (code === 51 || code === 53 || code === 55 || code === 56 || code === 57) { // Drizzle / Freezing drizzle
    description = 'Drizzle';
    iconSvg = cloudBackEl + cloudFrontEl + rainDropsEl;
  } 
  else if (code === 61 || code === 63 || code === 80 || code === 81) { // Rain: slight, moderate / rain showers
    description = 'Rain Showers';
    iconSvg = cloudBackEl + cloudFrontEl + rainDropsEl;
  } 
  else if (code === 65 || code === 82) { // Heavy rain / Heavy showers
    description = 'Heavy Rain';
    iconSvg = cloudBackEl + cloudFrontEl + heavyRainDropsEl;
  } 
  else if (code === 66 || code === 67) { // Freezing rain
    description = 'Freezing Rain';
    iconSvg = cloudBackEl + cloudFrontEl + rainDropsEl;
  }
  else if (code === 71 || code === 73 || code === 75 || code === 77 || code === 85 || code === 86) { // Snow
    description = 'Snowing';
    iconSvg = cloudBackEl + cloudFrontEl + snowFlakesEl;
  } 
  else if (code === 95 || code === 96 || code === 99) { // Thunderstorm
    description = 'Thunderstorm';
    iconSvg = cloudBackEl + cloudFrontEl + lightningEl + rainDropsEl;
  }
  else {
    description = 'Cloudy';
    iconSvg = cloudBackEl + cloudFrontEl;
  }
  
  return {
    description,
    iconSvg: svgStartLarge + iconSvg + svgEnd,
    iconSvgMini: svgStartMini + iconSvg + svgEnd
  };
}

// Theme Functions
function applyTheme(theme) {
  currentState.theme = theme;
  if (theme === 'light') {
    document.body.classList.add('light-theme');
  } else {
    document.body.classList.remove('light-theme');
  }
  localStorage.setItem('theme', theme);
}

function toggleTheme() {
  const newTheme = currentState.theme === 'light' ? 'dark' : 'light';
  applyTheme(newTheme);
  showToast(`Switched to ${newTheme} mode`, 'info');
}

// Favorites Functions
function toggleFavorite() {
  const loc = currentState.activeLocation;
  // Don't favorite dummy "Your Location" unless it has actual city name or coords
  if (loc.name === 'Your Location' && !loc.country) {
    showToast("Cannot favorite search-free geolocation. Search for a specific city first.", "warning");
    return;
  }

  const index = currentState.favorites.findIndex(
    fav => fav.name === loc.name && fav.country === loc.country
  );

  if (index >= 0) {
    // Remove from favorites
    currentState.favorites.splice(index, 1);
    localStorage.setItem('favorites', JSON.stringify(currentState.favorites));
    favToggleBtn.classList.remove('active');
    renderFavoritesBar();
    showToast(`${loc.name} removed from favorites`, 'info');
  } else {
    // Add to favorites
    if (currentState.favorites.length >= 5) {
      showToast("Maximum of 5 favorites allowed. Remove one to add another.", "warning");
      return;
    }
    currentState.favorites.push({
      name: loc.name,
      country: loc.country,
      latitude: loc.latitude,
      longitude: loc.longitude
    });
    localStorage.setItem('favorites', JSON.stringify(currentState.favorites));
    favToggleBtn.classList.add('active');
    renderFavoritesBar();
    showToast(`${loc.name} added to favorites!`, 'success');
  }
}

function renderFavoritesBar() {
  favoritesList.innerHTML = '';
  const favs = currentState.favorites;
  
  if (favs.length === 0) {
    favoritesBar.classList.add('hidden');
    return;
  }
  
  favoritesBar.classList.remove('hidden');
  favs.forEach((fav, idx) => {
    const pill = document.createElement('button');
    pill.className = 'fav-pill glass';
    pill.innerHTML = `
      <span class="fav-name">${fav.name}</span>
      <span class="remove-fav" data-index="${idx}">&times;</span>
    `;
    
    // Load weather on pill click
    pill.addEventListener('click', () => {
      cityInput.value = `${fav.name}${fav.country ? ', ' + fav.country : ''}`;
      loadWeather(fav);
    });
    
    // Remove favorite on cross click
    const removeBtn = pill.querySelector('.remove-fav');
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent loading weather
      const removedName = favs[idx].name;
      currentState.favorites.splice(idx, 1);
      localStorage.setItem('favorites', JSON.stringify(currentState.favorites));
      renderFavoritesBar();
      
      // Update star button if we just removed the currently active city
      const currentLoc = currentState.activeLocation;
      if (currentLoc.name === fav.name && currentLoc.country === fav.country) {
        favToggleBtn.classList.remove('active');
      }
      
      showToast(`${removedName} removed from favorites`, 'info');
    });
    
    favoritesList.appendChild(pill);
  });
}

// Toast Notification Function
function showToast(message, type = 'info') {
  // Clear any existing toasts to avoid stack cluttering
  const existingToasts = toastContainer.querySelectorAll('.toast');
  if (existingToasts.length >= 3) {
    existingToasts[0].remove();
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  let icon = '';
  if (type === 'success') {
    icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:1.1rem; height:1.1rem; color:var(--accent-green);"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
  } else if (type === 'warning') {
    icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:1.1rem; height:1.1rem; color:var(--accent-orange);"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
  } else {
    icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:1.1rem; height:1.1rem; color:var(--accent-blue);"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;
  }
  
  toast.innerHTML = `
    ${icon}
    <span>${message}</span>
  `;
  
  toastContainer.appendChild(toast);
  
  // Slide out after 2.8s, then remove
  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 2800);
}
