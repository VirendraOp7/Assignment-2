// Wait until the whole HTML document is loaded before running
document.addEventListener('DOMContentLoaded', () => {

  // Store references to important UI elements for easy access
  const ui = {
    weatherBox: document.getElementById('weather-content'),       // Weather display area
    weatherRefresh: document.getElementById('refresh-weather'),   // Weather refresh button
    weatherStatus: document.getElementById('wx-stale-badge'),     // Weather "fresh/stale" status badge
    currencyForm: document.getElementById('fx-form'),             // Currency conversion form
    selectFrom: document.getElementById('from'),                  // "From" currency dropdown
    selectTo: document.getElementById('to'),                      // "To" currency dropdown
    inputAmount: document.getElementById('amount'),               // Amount input field
    rateDisplay: document.getElementById('rate-line'),            // Exchange rate text
    conversionOutput: document.getElementById('fx-result'),       // Conversion result
    swapCurrencies: document.getElementById('swap'),              // Button to swap currencies
  };

  /* -----------------------
     Storage Helper Functions
  ------------------------ */

  // Save data to localStorage with timestamp
  const saveLocal = (key, val) => {
    try {
      localStorage.setItem(key, JSON.stringify({ time: Date.now(), val }));
    } catch {}
  };

  // Load data from localStorage if not expired
  const loadLocal = (key, ttl) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const { time, val } = JSON.parse(raw);
      if (typeof ttl === 'number' && Date.now() - time > ttl) return null;
      return val;
    } catch { return null; }
  };

  // Save data to sessionStorage with timestamp
  const saveSession = (key, val) => {
    try {
      sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), val }));
    } catch {}
  };

  // Load data from sessionStorage
  const loadSession = key => {
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw).val : null;
    } catch { return null; }
  };

  /* -----------------------
     Utility Functions
  ------------------------ */

  // Debounce: delay execution until user stops interacting
  const debounce = (fn, delay) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), delay);
    };
  };

  // Cooldown: ensure a minimum gap between API calls
  const makeCooldown = minGap => {
    let lastRun = 0;
    return () => {
      const now = Date.now();
      if (now - lastRun < minGap) return false;
      lastRun = now;
      return true;
    };
  };

  // Fetch with timeout: abort request if it takes too long
  const fetchTimeout = (url, ms = 8000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
  };

  /* -----------------------
     WEATHER SECTION
  ------------------------ */
  if (ui.weatherBox) {
    // Calgary coordinates
    const YYC = { lat: 51.0447, lon: -114.0719 };

    // Weather API endpoint
    const WX_URL = `https://api.open-meteo.com/v1/forecast?latitude=${YYC.lat}&longitude=${YYC.lon}&current=temperature_2m,weather_code&timezone=auto`;

    // Map of weather codes to text descriptions
    const WX_MAP = {
      0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
      45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Moderate drizzle',
      55: 'Dense drizzle', 56: 'Light freezing drizzle', 57: 'Dense freezing drizzle',
      61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
      66: 'Light freezing rain', 67: 'Heavy freezing rain',
      71: 'Light snow', 73: 'Moderate snow', 75: 'Heavy snow', 77: 'Snow grains',
      80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
      85: 'Slight snow showers', 86: 'Heavy snow showers',
      95: 'Thunderstorm', 96: 'Storm + light hail', 99: 'Storm + heavy hail'
    };

    // Keys for caching
    const LOCAL_KEY = 'wx_cache_v2';
    const SESSION_KEY = 'wx_session_v2';

    // Caching durations
    const MAX_AGE = 15 * 60 * 1000; // 15 minutes
    const WARN_AGE = 10 * 60 * 1000; // 10 minutes

    // Weather refresh control
    const canRefreshWeather = makeCooldown(3000);
    let weatherBusy = false;

    // Update "Fresh" / "Stale" badge
    const updateStatusBadge = ts => {
      if (!ui.weatherStatus) return;
      const age = Date.now() - ts;
      if (age > WARN_AGE) {
        ui.weatherStatus.textContent = 'Stale';
        ui.weatherStatus.className = 'badge badge-warn';
      } else {
        ui.weatherStatus.textContent = 'Fresh';
        ui.weatherStatus.className = 'badge badge-ok';
      }
    };

    // Render weather data in the UI
    const showWeather = data => {
      const when = new Date(data.ts);
      updateStatusBadge(data.ts);
      ui.weatherBox.innerHTML = `
        <div>
          <strong>${data.city}, ${data.country}</strong><br>
          ${Math.round(data.temp_c)}°C — ${data.desc}<br>
          <span class="timestamp">Updated: ${when.toLocaleString()}</span>
        </div>
      `;
    };

    // Fetch weather data (with caching)
    const getWeather = async (force = false) => {
      if (weatherBusy) return;

      // Try session cache first
      if (!force) {
        const sess = loadSession(SESSION_KEY);
        if (sess) showWeather(sess);

        // Try localStorage cache if not expired
        const local = loadLocal(LOCAL_KEY, MAX_AGE);
        if (local) { showWeather(local); return; }
      }

      if (!canRefreshWeather()) return;

      weatherBusy = true;
      try {
        ui.weatherBox.innerHTML = '<em>Loading weather…</em>';
        const res = await fetchTimeout(WX_URL, 8000);
        if (!res.ok) throw new Error('Weather fetch failed');

        const json = await res.json();
        const cur = json.current;

        const payload = {
          city: 'Calgary',
          country: 'CA',
          temp_c: cur?.temperature_2m,
          desc: WX_MAP[cur?.weather_code] || 'Unknown',
          ts: cur?.time ? new Date(cur.time).getTime() : Date.now()
        };

        // Save to cache
        saveLocal(LOCAL_KEY, payload);
        saveSession(SESSION_KEY, payload);

        showWeather(payload);
      } catch (err) {
        console.error('[Weather]', err);
        ui.weatherBox.innerHTML = '<em>Weather unavailable.</em>';
      } finally {
        weatherBusy = false;
      }
    };

    // Handle weather refresh button click
    if (ui.weatherRefresh) ui.weatherRefresh.addEventListener('click', () => getWeather(true));

    // Initial weather fetch
    getWeather();
  }

  /* -----------------------
     CURRENCY EXCHANGE SECTION
  ------------------------ */
  if (ui.currencyForm && ui.selectFrom && ui.selectTo && ui.inputAmount && ui.rateDisplay && ui.conversionOutput) {
    // List of currencies to display
    const FX_LIST = ['USD', 'CAD', 'EUR', 'GBP', 'JPY', 'AUD', 'CHF', 'CNY', 'MXN', 'BRL', 'INR', 'KRW'];

    // Populate dropdown menus if empty
    if (!ui.selectFrom.options.length) {
      for (const cur of FX_LIST) {
        const optA = new Option(cur, cur);
        const optB = new Option(cur, cur);
        ui.selectFrom.append(optA);
        ui.selectTo.append(optB);
      }
      ui.selectFrom.value = 'USD';
      ui.selectTo.value = 'CAD';
    }

    // Cache settings
    const RATE_TTL = 60 * 60 * 1000; // 1 hour
    const localKey = b => `fx_cache_${b.toUpperCase()}`;
    const sessKey = b => `fx_session_${b.toUpperCase()}`;
    const canFetchRates = makeCooldown(2000);
    let rateBusy = false;

    /* --- Normalization functions ---
       Each API returns data in a slightly different format.
       These functions normalize them into a common shape.
    */
    const normHost = j => j?.base && j?.rates ? { base: j.base.toUpperCase(), rates: j.rates, ts: Date.now() } : null;
    const normFrank = j => j?.base && j?.rates ? { base: j.base.toUpperCase(), rates: j.rates, ts: Date.now() } : null;
    const normErApi = j => j?.base_code && j?.rates ? { base: j.base_code.toUpperCase(), rates: j.rates, ts: Date.now() } : null;
    const normCdn = (j, base) => {
      if (j && j[base.toLowerCase()]) {
        const rates = Object.fromEntries(Object.entries(j[base.toLowerCase()]).map(([k, v]) => [k.toUpperCase(), v]));
        return { base: base.toUpperCase(), rates, ts: Date.now() };
      }
      return null;
    };
    const normFloat = (j, base) => {
      if (!j || typeof j !== 'object') return null;
      const rates = {};
      for (const [k, v] of Object.entries(j)) if (v?.rate) rates[k.toUpperCase()] = v.rate;
      return Object.keys(rates).length ? { base: base.toUpperCase(), rates, ts: Date.now() } : null;
    };

    // Try multiple currency rate providers
    const fetchRatesFromProviders = async base => {
      base = base.toUpperCase();
      try {
        const res = await fetchTimeout(`https://api.exchangerate.host/latest?base=${encodeURIComponent(base)}`, 8000);
        if (res.ok) { const j = await res.json(); const norm = normHost(j); if (norm) return norm; }
      } catch {}

      try {
        const res = await fetchTimeout(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`, 8000);
        if (res.ok) { const j = await res.json(); const norm = normFrank(j); if (norm) return norm; }
      } catch {}

      try {
        const res = await fetchTimeout(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`, 8000);
        if (res.ok) { const j = await res.json(); const norm = normErApi(j); if (norm) return norm; }
      } catch {}

      try {
        const res = await fetchTimeout(
          `https://cdn.jsdelivr.net/gh/fawazahmed0/currency-api@1/latest/currencies/${base.toLowerCase()}.json`, 8000
        );
        if (res.ok) { const j = await res.json(); const norm = normCdn(j, base); if (norm) return norm; }
      } catch {}

      try {
        const res = await fetchTimeout(`https://www.floatrates.com/daily/${base.toLowerCase()}.json`, 8000);
        if (res.ok) { const j = await res.json(); const norm = normFloat(j, base); if (norm) return norm; }
      } catch {}

      return null; // No providers succeeded
    };

    // Get currency rates (with caching)
    const getRates = async base => {
      base = base.toUpperCase();
      const keyLocal = localKey(base);
      const keySess = sessKey(base);

      const sData = loadSession(keySess); if (sData) return sData;
      const lData = loadLocal(keyLocal, RATE_TTL); if (lData) return lData;
      if (rateBusy || !canFetchRates()) return loadLocal(keyLocal, Infinity) || null;

      rateBusy = true;
      try {
        const result = await fetchRatesFromProviders(base);
        if (!result) return null;
        saveLocal(keyLocal, result);
        saveSession(keySess, result);
        return result;
      } catch (err) {
        console.error('[Rates]', err);
        return null;
      } finally {
        rateBusy = false;
      }
    };

    // Perform currency conversion
    const doConversion = debounce(async () => {
      const from = ui.selectFrom.value;
      const to = ui.selectTo.value;
      const amt = parseFloat((ui.inputAmount.value || '0').replace(',', '.')) || 0;

      const data = await getRates(from);
      if (!data?.rates) {
        ui.rateDisplay.textContent = 'Unable to get rates.';
        ui.conversionOutput.textContent = '';
        return;
      }

      const rate = data.rates[to];
      if (!rate) {
        ui.rateDisplay.textContent = `No rate for ${to}.`;
        ui.conversionOutput.textContent = '';
        return;
      }

      ui.rateDisplay.innerHTML = `<span class="rate">1 ${from} = ${rate.toFixed(4)} ${to}</span>`;
      ui.conversionOutput.textContent = `${amt.toFixed(2)} ${from} → ${(amt * rate).toFixed(2)} ${to}`;
    }, 200);

    // Handle form submission
    ui.currencyForm.addEventListener('submit', e => { e.preventDefault(); doConversion(); });

    // Trigger conversion when user changes inputs
    [ui.selectFrom, ui.selectTo, ui.inputAmount].forEach(el => el.addEventListener('input', doConversion));

    // Swap currencies
    if (ui.swapCurrencies) {
      ui.swapCurrencies.addEventListener('click', () => {
        const tmp = ui.selectFrom.value;
        ui.selectFrom.value = ui.selectTo.value;
        ui.selectTo.value = tmp;
        doConversion();
      });
    }

    // Initial conversion on page load
    doConversion();
  }
});
