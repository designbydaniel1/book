(() => {
  const bmaBooks = Array.isArray(window.BOOKS_DATA) ? window.BOOKS_DATA : [];
  const kbBooks = Array.isArray(window.KOSHERBOOKS_DATA) ? window.KOSHERBOOKS_DATA : [];
  const books = [...bmaBooks, ...kbBooks];
  const seriesList = Array.isArray(window.KOSHERBOOKS_SERIES_DATA) ? window.KOSHERBOOKS_SERIES_DATA : [];

  // Map lowercase series name -> matching individual books (for counts & top-3 cover stack)
  const seriesBooksMap = new Map();
  const seriesBookCounts = new Map();
  books.forEach((b) => {
    const key = (b.series || "").trim().toLowerCase();
    if (!key) return;
    if (!seriesBooksMap.has(key)) seriesBooksMap.set(key, []);
    seriesBooksMap.get(key).push(b);
    seriesBookCounts.set(key, (seriesBookCounts.get(key) || 0) + 1);
  });

  // Set of lowercase series names that have a Series overview record
  const seriesOverviewSet = new Set(
    seriesList.map((s) => (s.series || "").trim().toLowerCase()).filter(Boolean)
  );

  // Slug helpers for clean shareable URLs (#/series/harry-potter/books)
  function slugifySeries(name) {
    return String(name || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  const seriesBySlug = new Map();
  seriesList.forEach((s) => {
    const slug = slugifySeries(s.series);
    if (slug && !seriesBySlug.has(slug)) {
      seriesBySlug.set(slug, s.series);
    }
  });

  const PAGE_SIZE = 40;
  let visibleCount = PAGE_SIZE;
  let lastFiltered = [];

  const RATING_META = {
    OK: { cls: "badge-ok", order: 1 },
    "OK?": { cls: "badge-okq", order: 2 },
    "OK??": { cls: "badge-okqq", order: 3 },
    "N?": { cls: "badge-nq", order: 4 },
    N: { cls: "badge-n", order: 5 },
    C: { cls: "badge-c", order: 6 }
  };

  const state = {
    mode: "all", // "all" | "books" | "series"
    query: "",
    reviewer: "all",
    ratings: [],
    grade: "any",
    teen: "all",
    category: "all",
    updates: "all",
    sort: "rating",
    seriesSequential: "all",
    seriesStatus: "all",
    seriesGrade: "any",
    seriesTeen: "all",
    seriesSort: "series"
  };

  // DOM refs
  const tabAllBtn = document.getElementById("tabAllBtn");
  const tabBooksBtn = document.getElementById("tabBooksBtn");
  const tabSeriesBtn = document.getElementById("tabSeriesBtn");
  const bookFiltersGrid = document.getElementById("bookFiltersGrid");
  const seriesFiltersGrid = document.getElementById("seriesFiltersGrid");

  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  const reviewerSelect = document.getElementById("reviewerSelect");
  const ratingMultiSelect = document.getElementById("ratingMultiSelect");
  const ratingToggleBtn = document.getElementById("ratingToggleBtn");
  const ratingToggleText = document.getElementById("ratingToggleText");
  const ratingMenu = document.getElementById("ratingMenu");
  const gradeSelect = document.getElementById("gradeSelect");
  const teenSelect = document.getElementById("teenSelect");
  const categorySelect = document.getElementById("categorySelect");
  const updatesSelect = document.getElementById("updatesSelect");
  const updatesFilterGroup = document.getElementById("updatesFilterGroup");
  const sortSelect = document.getElementById("sortSelect");

  const activeFilterChips = document.getElementById("activeFilterChips");
  const filtersPanel = document.getElementById("filtersPanel");
  const mobileFiltersToggleBtn = document.getElementById("mobileFiltersToggleBtn");
  const mobileFiltersBadge = document.getElementById("mobileFiltersBadge");

  const seriesSequentialSelect = document.getElementById("seriesSequentialSelect");
  const seriesStatusSelect = document.getElementById("seriesStatusSelect");
  const seriesGradeSelect = document.getElementById("seriesGradeSelect");
  const seriesTeenSelect = document.getElementById("seriesTeenSelect");
  const seriesSortSelect = document.getElementById("seriesSortSelect");

  const seriesBackBar = document.getElementById("seriesBackBar");
  const backToSeriesBtn = document.getElementById("backToSeriesBtn");
  const seriesBackLabel = document.getElementById("seriesBackLabel");

  const isbnBanner = document.getElementById("isbnBanner");
  const categoryStatusBar = document.getElementById("categoryStatusBar");
  const scanBtn = document.getElementById("scanBtn");
  const scannerModal = document.getElementById("scannerModal");
  const closeScannerBtn = document.getElementById("closeScannerBtn");
  const scannerStatus = document.getElementById("scannerStatus");
  const scannerVideo = document.getElementById("scannerVideo");
  const html5QrReader = document.getElementById("html5QrReader");
  const manualIsbnForm = document.getElementById("manualIsbnForm");
  const manualIsbnInput = document.getElementById("manualIsbnInput");

  // Stores Series tab context when jumping from Series -> Books
  let seriesReturnContext = null;

  // Active ISBN lookup state (when user types/scans a 10- or 13-digit ISBN)
  let activeIsbn = null;
  let activeIsbnQueryTitle = "";
  let isbnDebounceTimer = null;

  // URL routing guard to avoid feedback loops
  let isApplyingRoute = false;

  function buildHashUrl() {
    if (activeIsbn) {
      return `#/isbn/${encodeURIComponent(activeIsbn)}`;
    }

    const params = new URLSearchParams();
    if (state.mode === "series") {
      if (state.query.trim()) params.set("q", state.query.trim());
      if (state.seriesSequential !== "all") params.set("seq", state.seriesSequential);
      if (state.seriesStatus !== "all") params.set("status", state.seriesStatus);
      if (state.seriesGrade !== "any") params.set("grade", state.seriesGrade);
      if (state.seriesTeen !== "all") params.set("teen", state.seriesTeen);
      if (state.seriesSort !== "series") params.set("sort", state.seriesSort);
      const qs = params.toString();
      return qs ? `#/series?${qs}` : "#/series";
    }

    if (seriesReturnContext && seriesReturnContext.seriesName) {
      const slug = slugifySeries(seriesReturnContext.seriesName);
      if (state.reviewer !== "all") params.set("reviewer", state.reviewer);
      if (state.ratings.length > 0) params.set("rating", state.ratings.join(","));
      if (state.grade !== "any") params.set("grade", state.grade);
      if (state.teen !== "all") params.set("teen", state.teen);
      if (state.category !== "all") params.set("category", state.category);
      if (state.updates !== "all") params.set("updates", state.updates);
      if (state.sort !== "rating") params.set("sort", state.sort);
      const qs = params.toString();
      return qs ? `#/series/${slug}/books?${qs}` : `#/series/${slug}/books`;
    }

    if (state.query.trim()) params.set("q", state.query.trim());
    if (state.reviewer !== "all") params.set("reviewer", state.reviewer);
    if (state.ratings.length > 0) params.set("rating", state.ratings.join(","));
    if (state.grade !== "any") params.set("grade", state.grade);
    if (state.teen !== "all") params.set("teen", state.teen);
    if (state.category !== "all") params.set("category", state.category);
    if (state.updates !== "all") params.set("updates", state.updates);
    if (state.sort !== "rating") params.set("sort", state.sort);
    const qs = params.toString();
    const baseHash = state.mode === "all" ? "#/all" : "#/books";
    return qs ? `${baseHash}?${qs}` : baseHash;
  }

  function syncUrl(push = false) {
    if (isApplyingRoute) return;
    const nextHash = buildHashUrl();
    if (window.location.hash === nextHash) return;
    const url = `${window.location.pathname}${window.location.search}${nextHash}`;
    if (push) {
      history.pushState(null, "", url);
    } else {
      history.replaceState(null, "", url);
    }
  }

  function applyRouteFromHash() {
    isApplyingRoute = true;
    try {
      const raw = (window.location.hash || "").replace(/^#/, "");
      const [pathPart, queryPart = ""] = raw.split("?");
      const path = (pathPart || "/all").replace(/\/+$/, "") || "/all";
      const params = new URLSearchParams(queryPart);

      clearTimeout(isbnDebounceTimer);
      clearIsbnState();
      seriesReturnContext = null;

      // #/isbn/<isbn>
      const isbnMatch = path.match(/^\/isbn\/([0-9Xx-]+)$/);
      if (isbnMatch) {
        const isbn = extractIsbn(isbnMatch[1]);
        if (isbn) {
          searchInput.value = isbn;
          state.query = isbn;
          state.mode = "books";
          syncModeUI();
          syncRatingOptions();
          lookupIsbn(isbn);
          return;
        }
      }

      // #/series/<slug>/books
      const seriesBooksMatch = path.match(/^\/series\/([^/]+)\/books$/);
      if (seriesBooksMatch) {
        const slug = decodeURIComponent(seriesBooksMatch[1]);
        const seriesName = seriesBySlug.get(slug) || slug.replace(/-/g, " ");
        state.mode = "books";
        state.query = seriesName;
        state.reviewer = params.get("reviewer") || "all";
        state.ratings = parseRatingsParam(params.get("rating"));
        state.grade = params.get("grade") || "any";
        state.teen = params.get("teen") || "all";
        state.category = params.get("category") || "all";
        state.updates = params.get("updates") || "all";
        state.sort = params.get("sort") || "rating";
        seriesReturnContext = { query: "", scrollY: 0, seriesName };

        searchInput.value = seriesName;
        reviewerSelect.value = state.reviewer;
        syncRatingOptions();
        gradeSelect.value = state.grade;
        teenSelect.value = state.teen;
        syncCategoryOptions();
        categorySelect.value = state.category;
        updatesSelect.value = state.updates;
        sortSelect.value = state.sort;
        syncModeUI();
        render();
        return;
      }

      // #/series
      if (path === "/series") {
        state.mode = "series";
        state.query = params.get("q") || "";
        state.seriesSequential = params.get("seq") || "all";
        state.seriesStatus = params.get("status") || "all";
        state.seriesGrade = params.get("grade") || "any";
        state.seriesTeen = params.get("teen") || "all";
        state.seriesSort = params.get("sort") || "series";

        searchInput.value = state.query;
        seriesSequentialSelect.value = state.seriesSequential;
        seriesStatusSelect.value = state.seriesStatus;
        seriesGradeSelect.value = state.seriesGrade;
        seriesTeenSelect.value = state.seriesTeen;
        seriesSortSelect.value = state.seriesSort;
        syncModeUI();
        render();
        return;
      }

      // Default: #/all or #/books
      state.mode = path === "/books" ? "books" : "all";
      state.query = params.get("q") || "";
      state.reviewer = params.get("reviewer") || "all";
      state.ratings = parseRatingsParam(params.get("rating"));
      state.grade = params.get("grade") || "any";
      state.teen = params.get("teen") || "all";
      state.category = params.get("category") || "all";
      state.updates = params.get("updates") || "all";
      state.sort = params.get("sort") || "rating";

      searchInput.value = state.query;
      reviewerSelect.value = state.reviewer;
      syncRatingOptions();
      gradeSelect.value = state.grade;
      teenSelect.value = state.teen;
      syncCategoryOptions();
      categorySelect.value = state.category;
      updatesSelect.value = state.updates;
      sortSelect.value = state.sort;
      syncModeUI();
      render();
    } finally {
      isApplyingRoute = false;
    }
  }

  const resultsCount = document.getElementById("resultsCount");
  const resetFiltersBtn = document.getElementById("resetFiltersBtn");
  const emptyResetBtn = document.getElementById("emptyResetBtn");
  const resultsList = document.getElementById("resultsList");
  const loadMoreWrap = document.getElementById("loadMoreWrap");
  const loadMoreBtn = document.getElementById("loadMoreBtn");
  const emptyState = document.getElementById("emptyState");

  const guideModal = document.getElementById("guideModal");
  const openGuideBtn = document.getElementById("openGuideBtn");
  const closeGuideBtn = document.getElementById("closeGuideBtn");
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const themeIcon = themeToggleBtn.querySelector(".theme-icon");

  const SUN_ICON = `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  const MOON_ICON = `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;

  // Theme handling (light / dark, persisted in localStorage)
  const THEME_KEY = "book-finder-theme";
  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    themeToggleBtn.setAttribute("aria-pressed", String(isDark));
    themeToggleBtn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    themeToggleBtn.setAttribute("title", isDark ? "Switch to light mode" : "Switch to dark mode");
    themeIcon.innerHTML = isDark ? SUN_ICON : MOON_ICON;
  }

  function getInitialTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") return saved;
    } catch (_) {
      // ignore storage errors
    }
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  applyTheme(getInitialTheme());

  themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {
      // ignore storage errors
    }
  });

  /**
   * Parse grade strings like "2-4", "6+", "K-1", "6-HS", "7-12" into [min, max].
   * Returns null if blank or unrecognized.
   */
  function parseGradeRange(raw) {
    const text = (raw || "").trim().toUpperCase();
    if (!text) return null;

    const toNum = (token) => {
      if (token === "K") return 0;
      if (token === "HS") return 12;
      const n = Number.parseInt(token, 10);
      return Number.isNaN(n) ? null : n;
    };

    // Pattern: "6+" or "K+"
    const plusMatch = text.match(/^(K|\d+)\s*\+$/);
    if (plusMatch) {
      const min = toNum(plusMatch[1]);
      return min === null ? null : [min, 12];
    }

    // Pattern: "2-4", "K-1", "6-HS"
    const rangeMatch = text.match(/^(K|\d+)\s*[-–]\s*(K|HS|\d+)$/);
    if (rangeMatch) {
      const min = toNum(rangeMatch[1]);
      const max = toNum(rangeMatch[2]);
      if (min === null || max === null) return null;
      return [Math.min(min, max), Math.max(min, max)];
    }

    // Single grade like "4" or "K"
    const single = toNum(text);
    if (single !== null) return [single, single];

    return null;
  }

  function matchesGrade(bookGrade, selected) {
    if (selected === "any") return true;
    if (selected === "unlisted") return !(bookGrade || "").trim();

    const range = parseGradeRange(bookGrade);
    if (!range) return false;
    const target = Number.parseInt(selected, 10);
    return target >= range[0] && target <= range[1];
  }

  function getReviewer(book) {
    return (book.reviewedBy || "Bnos Malka Academy").trim();
  }

  function hasActiveFilters() {
    if (state.mode === "series") {
      return (
        state.query.trim().length > 0 ||
        state.seriesSequential !== "all" ||
        state.seriesStatus !== "all" ||
        state.seriesGrade !== "any" ||
        state.seriesTeen !== "all"
      );
    }
    return (
      state.query.trim().length > 0 ||
      state.reviewer !== "all" ||
      state.ratings.length > 0 ||
      state.grade !== "any" ||
      state.teen !== "all" ||
      state.category !== "all" ||
      state.updates !== "all"
    );
  }

  function getFilteredSeries() {
    const q = state.query.trim().toLowerCase();

    const filtered = seriesList.filter((item) => {
      if (state.seriesSequential === "sequential" && !item.sequential) return false;
      if (state.seriesSequential === "standalone" && item.sequential) return false;

      if (state.seriesStatus === "inappropriate" && !item.inappropriate) return false;
      if (state.seriesStatus === "exclude-inappropriate" && item.inappropriate) return false;

      if (!matchesGrade(item.grade, state.seriesGrade)) return false;

      if (state.seriesTeen === "teen" && !item.teen) return false;
      if (state.seriesTeen === "non-teen" && item.teen) return false;

      if (q) {
        const haystack = `${item.series} ${item.author} ${item.grade} ${item.comments}`.toLowerCase();
        return q.split(/\s+/).every((term) => haystack.includes(term));
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (state.seriesSort === "author") {
        return a.author.localeCompare(b.author) || a.series.localeCompare(b.series);
      }
      return a.series.localeCompare(b.series);
    });

    return filtered;
  }

  function getFilteredBooks() {
    const q = state.query.trim().toLowerCase();

    const filtered = books.filter((book) => {
      if (state.reviewer !== "all" && getReviewer(book) !== state.reviewer) {
        return false;
      }

      if (state.ratings.length > 0) {
        const val = (book.rating || "").trim();
        const isUnrated = !val;
        const matched = isUnrated
          ? state.ratings.includes("unrated")
          : state.ratings.includes(val);
        if (!matched) return false;
      }

      if (!matchesGrade(book.grade, state.grade)) {
        return false;
      }

      if (state.teen === "teen" && !book.teen) return false;
      if (state.teen === "non-teen" && book.teen) return false;

      if (state.category !== "all") {
        const cats = getBookCategories(book);
        if (!cats.includes(state.category)) return false;
      }

      if (state.updates === "any2015" && !book.newChg2015) return false;
      if (state.updates === "new" && book.newChg2015 !== "new") return false;
      if (state.updates === "chg" && book.newChg2015 !== "chg") return false;

      if (q) {
        const effectiveQ = activeIsbn && activeIsbnQueryTitle ? activeIsbnQueryTitle.toLowerCase() : q;
        const catLabels = getBookCategories(book).map(getCategoryLabel).join(" ");
        const haystack = `${book.title} ${book.author} ${book.series || ""} ${book.comments} ${book.grade} ${getReviewer(book)} ${book.ratingRaw || ""} ${catLabels}`.toLowerCase();
        return effectiveQ.split(/\s+/).every((term) => haystack.includes(term));
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (state.sort === "title") {
        return a.title.localeCompare(b.title);
      }
      if (state.sort === "rating") {
        const rA = RATING_META[a.rating]?.order ?? 99;
        const rB = RATING_META[b.rating]?.order ?? 99;
        if (rA !== rB) return rA - rB;
        return a.author.localeCompare(b.author) || a.title.localeCompare(b.title);
      }
      // Default: Author A–Z
      return a.author.localeCompare(b.author) || a.title.localeCompare(b.title);
    });

    return filtered;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function highlightText(str) {
    const raw = String(str || "");
    const safe = escapeHtml(raw);
    const q = (activeIsbn && activeIsbnQueryTitle ? activeIsbnQueryTitle : state.query).trim();
    if (!q) return safe;
    const terms = q
      .split(/\s+/)
      .filter((t) => t.length >= 2)
      .map((t) => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (terms.length === 0) return safe;
    const re = new RegExp(`(${terms.join("|")})`, "gi");
    return safe.replace(re, `<mark class="search-hl">$1</mark>`);
  }

  function syncUpdatesVisibility() {
    const show = state.reviewer === "Bnos Malka Academy";
    if (updatesFilterGroup) updatesFilterGroup.hidden = !show;
    bookFiltersGrid.classList.toggle("is-bma", show);
    if (!show && state.updates !== "all") {
      state.updates = "all";
      updatesSelect.value = "all";
    }
  }

  function renderActiveFilterChips() {
    const chips = [];
    if (state.mode === "series") {
      if (state.seriesSequential !== "all") {
        chips.push({
          label: state.seriesSequential === "sequential" ? "Sequential only" : "Non-sequential only",
          clear: () => {
            state.seriesSequential = "all";
            seriesSequentialSelect.value = "all";
          }
        });
      }
      if (state.seriesStatus !== "all") {
        chips.push({
          label: state.seriesStatus === "inappropriate" ? "Inappropriate only" : "Exclude Inappropriate",
          clear: () => {
            state.seriesStatus = "all";
            seriesStatusSelect.value = "all";
          }
        });
      }
      if (state.seriesGrade !== "any") {
        const gLabel = state.seriesGrade === "unlisted" ? "Grade: Unlisted" : state.seriesGrade === "0" ? "Grade: K" : `Grade ${state.seriesGrade}`;
        chips.push({
          label: gLabel,
          clear: () => {
            state.seriesGrade = "any";
            seriesGradeSelect.value = "any";
          }
        });
      }
      if (state.seriesTeen !== "all") {
        chips.push({
          label: state.seriesTeen === "teen" ? "Only Teen Series" : "Only non-Teen Series",
          clear: () => {
            state.seriesTeen = "all";
            seriesTeenSelect.value = "all";
          }
        });
      }
    } else {
      if (state.reviewer !== "all") {
        chips.push({
          label: state.reviewer,
          clear: () => {
            state.reviewer = "all";
            reviewerSelect.value = "all";
            syncRatingOptions();
            syncUpdatesVisibility();
          }
        });
      }
      if (state.ratings.length > 0) {
        const opts = RATING_OPTIONS[state.reviewer] || RATING_OPTIONS.all;
        state.ratings.forEach((val) => {
          const opt = opts.find((o) => o.value === val);
          const label = opt ? opt.label : val;
          chips.push({
            label,
            clear: () => {
              state.ratings = state.ratings.filter((r) => r !== val);
              syncRatingOptions();
            }
          });
        });
      }
      if (state.grade !== "any") {
        const gLabel = state.grade === "unlisted" ? "Grade: Unlisted" : state.grade === "0" ? "Grade: K" : `Grade ${state.grade}`;
        chips.push({
          label: gLabel,
          clear: () => {
            state.grade = "any";
            gradeSelect.value = "any";
          }
        });
      }
      if (state.teen !== "all") {
        chips.push({
          label: state.teen === "teen" ? "Only Teen Books" : "Only non-Teen Books",
          clear: () => {
            state.teen = "all";
            teenSelect.value = "all";
          }
        });
      }
      if (state.category !== "all") {
        chips.push({
          label: `Category: ${getCategoryLabel(state.category)}`,
          clear: () => {
            state.category = "all";
            categorySelect.value = "all";
          }
        });
      }
      if (state.updates !== "all") {
        const uOpt = updatesSelect.options[updatesSelect.selectedIndex];
        chips.push({
          label: uOpt ? `2015: ${uOpt.text}` : state.updates,
          clear: () => {
            state.updates = "all";
            updatesSelect.value = "all";
          }
        });
      }
    }

    if (mobileFiltersBadge) {
      mobileFiltersBadge.hidden = chips.length === 0;
      mobileFiltersBadge.textContent = String(chips.length);
    }

    if (!activeFilterChips) return;
    if (chips.length === 0) {
      activeFilterChips.hidden = true;
      activeFilterChips.innerHTML = "";
      return;
    }

    activeFilterChips.hidden = false;
    activeFilterChips.innerHTML = "";
    chips.forEach((chip) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-chip";
      btn.innerHTML = `${escapeHtml(chip.label)} <span aria-hidden="true">×</span>`;
      btn.setAttribute("aria-label", `Remove filter: ${chip.label}`);
      btn.addEventListener("click", () => {
        chip.clear();
        render();
      });
      activeFilterChips.appendChild(btn);
    });
  }

  // ---- Book Enrichment: Open Library (primary) + Google Books (fallback cover + link) ----
  const META_CACHE_KEY = "book-finder-meta-cache-v4";
  const META_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const metaInFlight = new Set();
  const metaQueue = [];
  let metaActive = 0;
  const META_CONCURRENCY = 3;
  let isScanningCategories = false;
  let categoryScanRemaining = 0;
  let categoryScanTotal = 0;

  const CATEGORY_DEFS = [
    { slug: "science-fiction", label: "Science Fiction", re: /\b(science[\s-]fiction|sci[\s-]fi|dystopi\w*|space opera|time travel|aliens?|robots?|cyberpunk)\b/i },
    { slug: "fantasy", label: "Fantasy & Magic", re: /\b(fantasy|magic|magical|wizards?|dragons?|fairies|fairy tales?|mytholog\w*|supernatural|sorcery)\b/i },
    { slug: "mystery", label: "Mystery & Detective", re: /\b(myster(y|ies)|detectives?|crime|espionage|spies|spy|thrillers?|suspense|whodunit)\b/i },
    { slug: "adventure", label: "Adventure & Action", re: /\b(adventure|action|survival|pirates?|quests?|explorers?|exploration)\b/i },
    { slug: "historical-fiction", label: "Historical Fiction", re: /\bhistorical fiction\b/i },
    { slug: "biography", label: "Biography", re: /\b(biograph\w*|autobiograph\w*|memoirs?)\b/i },
    { slug: "history", label: "History", re: /\b(history|historical|world war|civil war|holocaust|ancient|colonial)\b/i },
    { slug: "science-nature", label: "Science & Nature", re: /\b(science(?!\s*fiction)|nature|astronomy|space(?!\s*opera)|dinosaurs?|technology|inventions?|physics|chemistry|biology|ecology|weather)\b/i },
    { slug: "humor", label: "Humor", re: /\b(humor|humorous|comedy|funny|jokes?|satire)\b/i },
    { slug: "horror", label: "Horror & Scary", re: /\b(horror|scary|ghosts?|vampires?|monsters?|haunted)\b/i },
    { slug: "classics", label: "Classics", re: /\bclassics?\b/i },
    { slug: "graphic-novels", label: "Graphic Novels & Comics", re: /\b(graphic novels?|comics?|comic books?|manga)\b/i },
    { slug: "animals", label: "Animals", re: /\b(animals?|dogs?|cats?|horses?|pets?|wildlife)\b/i },
    { slug: "sports", label: "Sports", re: /\b(sports?|baseball|basketball|soccer|football|hockey|tennis|olympics?)\b/i },
    { slug: "poetry", label: "Poetry", re: /\b(poetry|poems?|verse|nursery rhymes?)\b/i },
    { slug: "nonfiction", label: "Nonfiction", re: /\b(non[\s-]?fiction|juvenile nonfiction)\b/i }
  ];

  const CATEGORY_LABELS = new Map(CATEGORY_DEFS.map((c) => [c.slug, c.label]));

  function getCategoryLabel(slug) {
    return CATEGORY_LABELS.get(slug) || slug;
  }

  function extractCategories(olSubjects, gbCategories) {
    const tokens = [];
    const pushRaw = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((entry) => {
        const s = String(entry || "").trim();
        if (!s || /^nyt:|^reading level|^accessible book|^protected daisy|^in library/i.test(s)) return;
        s.split("/").forEach((part) => {
          const clean = part.trim();
          if (clean) tokens.push(clean);
        });
      });
    };
    pushRaw(olSubjects);
    pushRaw(gbCategories);

    const matched = [];
    const seen = new Set();
    for (const def of CATEGORY_DEFS) {
      if (tokens.some((tok) => def.re.test(tok))) {
        if (!seen.has(def.slug)) {
          seen.add(def.slug);
          matched.push(def.slug);
        }
      }
    }
    return matched;
  }

  function getBookCategories(book) {
    const cached = metaCache[bookKey(book)];
    if (!cached || !cached.data || !Array.isArray(cached.data.categories)) return [];
    return cached.data.categories;
  }

  function getCategoryCounts() {
    const counts = new Map();
    let scannedCount = 0;
    books.forEach((b) => {
      const cached = metaCache[bookKey(b)];
      if (cached && Date.now() - cached.ts < META_CACHE_TTL_MS) {
        scannedCount++;
        const cats = cached.data && Array.isArray(cached.data.categories) ? cached.data.categories : [];
        cats.forEach((slug) => {
          counts.set(slug, (counts.get(slug) || 0) + 1);
        });
      }
    });
    return { counts, scannedCount };
  }

  function syncCategoryOptions() {
    if (!categorySelect) return;
    const { counts } = getCategoryCounts();
    const prev = state.category || "all";
    const opts = [`<option value="all">All categories</option>`];
    CATEGORY_DEFS.forEach((def) => {
      const n = counts.get(def.slug) || 0;
      const label = n > 0 ? `${def.label} (${n})` : def.label;
      opts.push(`<option value="${escapeHtml(def.slug)}">${escapeHtml(label)}</option>`);
    });
    categorySelect.innerHTML = opts.join("");
    const valid = prev === "all" || CATEGORY_LABELS.has(prev);
    state.category = valid ? prev : "all";
    categorySelect.value = state.category;
  }

  function renderCategoryStatusBar() {
    if (!categoryStatusBar) return;
    if (state.mode === "series" || state.category === "all") {
      categoryStatusBar.hidden = true;
      categoryStatusBar.innerHTML = "";
      return;
    }

    const { counts, scannedCount } = getCategoryCounts();
    const matchCount = counts.get(state.category) || 0;
    const remaining = Math.max(0, books.length - scannedCount);
    const label = getCategoryLabel(state.category);

    let textHtml = `Showing cached <strong>${escapeHtml(label)}</strong> matches from <strong>${scannedCount.toLocaleString()}</strong> of ${books.length.toLocaleString()} books checked via Open Library / Google Books (${matchCount} found).`;
    if (isScanningCategories) {
      const done = Math.max(0, categoryScanTotal - categoryScanRemaining);
      textHtml = `Scanning Open Library &amp; Google Books for categories… <strong>${done}/${categoryScanTotal}</strong> checked (${matchCount} ${escapeHtml(label)} found so far).`;
    } else if (remaining === 0) {
      textHtml = `All ${books.length.toLocaleString()} books have been checked for <strong>${escapeHtml(label)}</strong> (${matchCount} found).`;
    }

    const btnHtml =
      remaining > 0
        ? `<button type="button" id="scanMoreCategoriesBtn" class="category-scan-btn" ${isScanningCategories ? "disabled" : ""}>${
            isScanningCategories ? "Scanning…" : `Scan next ${Math.min(40, remaining)} books`
          }</button>`
        : "";

    categoryStatusBar.hidden = false;
    categoryStatusBar.innerHTML = `<span>${textHtml}</span>${btnHtml}`;

    const scanMoreBtn = document.getElementById("scanMoreCategoriesBtn");
    if (scanMoreBtn) {
      scanMoreBtn.addEventListener("click", () => scanMoreCategories(40));
    }
  }

  function scanMoreCategories(batchSize = 40) {
    if (isScanningCategories) return;
    const targets = [];
    for (let i = 0; i < books.length && targets.length < batchSize; i++) {
      const b = books[i];
      const key = bookKey(b);
      const cached = metaCache[key];
      if (cached && Date.now() - cached.ts < META_CACHE_TTL_MS) continue;
      if (metaInFlight.has(key)) continue;
      targets.push({ book: b, key });
    }
    if (targets.length === 0) {
      renderCategoryStatusBar();
      return;
    }

    isScanningCategories = true;
    categoryScanTotal = targets.length;
    categoryScanRemaining = targets.length;
    renderCategoryStatusBar();

    targets.forEach(({ book, key }) => {
      metaInFlight.add(key);
      metaQueue.push({ book, card: null, key, isCategoryScan: true });
    });
    pumpMetaQueue();
  }

  function loadMetaCache() {
    try {
      const raw = localStorage.getItem(META_CACHE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveMetaCache(cache) {
    try {
      localStorage.setItem(META_CACHE_KEY, JSON.stringify(cache));
    } catch (_) {
      // ignore quota/storage errors
    }
  }

  const metaCache = loadMetaCache();

  function bookKey(book) {
    return `${book.author}::${book.title}`.toLowerCase();
  }

  function cleanTitleForSearch(title) {
    return (title || "")
      .replace(/#\s*\d+/g, "")
      .replace(/\bSpecial Edition\b/gi, "")
      .replace(/\bSeries\b/gi, "")
      .replace(/\s*[-–:]\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function cleanAuthorForSearch(author) {
    const a = (author || "").trim();
    if (!a) return "";
    // Convert "Abbott, Tony" -> "Tony Abbott"
    if (a.includes(",")) {
      const parts = a.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) return `${parts[1]} ${parts[0]}`;
    }
    return a;
  }

  function renderCoverPlaceholder(title) {
    const short = cleanTitleForSearch(title).slice(0, 26);
    return `<div class="book-cover-placeholder">${escapeHtml(short || "No cover")}</div>`;
  }

  function toHttps(url) {
    if (!url) return null;
    return String(url).replace(/^http:\/\//i, "https://");
  }

  function isPlaceholderCoverUrl(url) {
    if (!url) return true;
    return /no_cover_thumb|image_not_available|nophoto|blank\.gif/i.test(String(url));
  }

  function isInvalidLoadedImage(img, url) {
    const w = img.naturalWidth || 0;
    const h = img.naturalHeight || 0;
    if (w < 50 || h < 50) return true;
    // Google Books sometimes returns a 128x171 / 128x166 / 575x750 "image not available" graphic
    if (/books\.google\./i.test(url || "")) {
      if ((w === 128 && (h === 166 || h === 171)) || (w === 575 && h === 750)) return true;
    }
    return false;
  }

  function applyMetaToCard(card, book, data) {
    if (!card || !card.isConnected) return;
    const coverWrap = card.querySelector(".book-cover-wrap");
    const metaEl = card.querySelector(".book-ol-meta");

    const coverCandidates = [];
    if (data && data.coverUrl && !isPlaceholderCoverUrl(data.coverUrl)) {
      coverCandidates.push(data.coverUrl);
    }
    if (
      data &&
      data.fallbackCoverUrl &&
      data.fallbackCoverUrl !== data.coverUrl &&
      !isPlaceholderCoverUrl(data.fallbackCoverUrl)
    ) {
      coverCandidates.push(data.fallbackCoverUrl);
    }

    if (coverCandidates.length > 0 && coverWrap) {
      let idx = 0;
      const tryNextCover = () => {
        if (idx >= coverCandidates.length) {
          coverWrap.innerHTML = renderCoverPlaceholder(book.title);
          return;
        }
        const src = coverCandidates[idx++];
        const img = document.createElement("img");
        img.className = "book-cover";
        img.src = src;
        img.alt = `Cover of ${book.title}`;
        img.loading = "lazy";
        img.addEventListener("error", tryNextCover);
        img.addEventListener("load", () => {
          if (isInvalidLoadedImage(img, src)) tryNextCover();
        });
        coverWrap.innerHTML = "";
        coverWrap.appendChild(img);
      };
      tryNextCover();
    } else if (coverWrap) {
      coverWrap.innerHTML = renderCoverPlaceholder(book.title);
    }

    if (metaEl) {
      if (!data) {
        metaEl.innerHTML = "";
        return;
      }
      const parts = [];
      if (data.year) parts.push(`<span>${escapeHtml(data.year)}</span>`);
      if (data.pages) parts.push(`<span>${escapeHtml(data.pages)} pages</span>`);
      if (data.openLibraryUrl) {
        parts.push(
          `<a href="${escapeHtml(data.openLibraryUrl)}" target="_blank" rel="noopener noreferrer">Open Library ↗</a>`
        );
      }
      if (data.googleBooksUrl) {
        parts.push(
          `<a href="${escapeHtml(data.googleBooksUrl)}" target="_blank" rel="noopener noreferrer">Google Books ↗</a>`
        );
      }
      metaEl.innerHTML = parts.join(`<span class="book-ol-dot" aria-hidden="true">·</span>`);
    }

    const catsEl = card.querySelector(".book-categories");
    if (catsEl) {
      const cats = data && Array.isArray(data.categories) ? data.categories.slice(0, 3) : [];
      if (cats.length === 0) {
        catsEl.innerHTML = "";
      } else {
        catsEl.innerHTML = "";
        cats.forEach((slug) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "category-tag";
          btn.textContent = getCategoryLabel(slug);
          btn.title = `Filter by ${getCategoryLabel(slug)}`;
          btn.addEventListener("click", () => {
            state.category = slug;
            syncCategoryOptions();
            categorySelect.value = slug;
            render();
            window.scrollTo({ top: 0, behavior: "smooth" });
          });
          catsEl.appendChild(btn);
        });
      }
    }
  }

  async function fetchOpenLibrary(title, author) {
    try {
      const params = new URLSearchParams({
        title,
        limit: "1",
        fields: "key,title,first_publish_year,number_of_pages_median,cover_i,isbn,subject"
      });
      if (author) params.set("author", author);

      const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`);
      if (!res.ok) return null;
      const json = await res.json();
      const doc = json && Array.isArray(json.docs) ? json.docs[0] : null;
      if (!doc) return null;

      let coverUrl = null;
      if (doc.cover_i) {
        coverUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg?default=false`;
      } else if (Array.isArray(doc.isbn) && doc.isbn[0]) {
        coverUrl = `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(doc.isbn[0])}-L.jpg?default=false`;
      }

      return {
        coverUrl,
        year: doc.first_publish_year || null,
        pages: doc.number_of_pages_median || null,
        url: doc.key ? `https://openlibrary.org${doc.key}` : null,
        subjects: Array.isArray(doc.subject) ? doc.subject : []
      };
    } catch (_) {
      return null;
    }
  }

  async function fetchGoogleBooks(title, author) {
    try {
      const queryParts = [`intitle:${title}`];
      if (author) queryParts.push(`inauthor:${author}`);
      const params = new URLSearchParams({
        q: queryParts.join(" "),
        maxResults: "1",
        printType: "books"
      });

      const res = await fetch(`https://www.googleapis.com/books/v1/volumes?${params.toString()}`);
      if (!res.ok) return null;
      const json = await res.json();
      const item = json && Array.isArray(json.items) ? json.items[0] : null;
      if (!item || !item.volumeInfo) return null;

      const info = item.volumeInfo;
      const rawThumb =
        (info.imageLinks && (info.imageLinks.thumbnail || info.imageLinks.smallThumbnail)) || null;
      const yearMatch = String(info.publishedDate || "").match(/^\d{4}/);

      return {
        coverUrl: toHttps(rawThumb),
        year: yearMatch ? yearMatch[0] : null,
        pages: info.pageCount || null,
        url: toHttps(info.infoLink || info.previewLink || null),
        categories: Array.isArray(info.categories) ? info.categories : []
      };
    } catch (_) {
      return null;
    }
  }

  async function fetchBookMetadata(book) {
    const title = cleanTitleForSearch(book.title);
    const author = cleanAuthorForSearch(book.author);

    const [ol, gb] = await Promise.all([
      fetchOpenLibrary(title, author),
      fetchGoogleBooks(title, author)
    ]);

    if (!ol && !gb) return null;

    const olCover = ol && ol.coverUrl ? ol.coverUrl : null;
    const gbCover = gb && gb.coverUrl ? gb.coverUrl : null;

    return {
      coverUrl: olCover || gbCover,
      fallbackCoverUrl: olCover && gbCover ? gbCover : null,
      year: (ol && ol.year) || (gb && gb.year) || null,
      pages: (ol && ol.pages) || (gb && gb.pages) || null,
      openLibraryUrl: ol && ol.url ? ol.url : null,
      googleBooksUrl: gb && gb.url ? gb.url : null,
      categories: extractCategories(ol && ol.subjects, gb && gb.categories)
    };
  }

  function applyCoverToSlot(slotEl, title, data) {
    if (!slotEl || !slotEl.isConnected) return;
    const candidates = [];
    if (data && data.coverUrl && !isPlaceholderCoverUrl(data.coverUrl)) {
      candidates.push(data.coverUrl);
    }
    if (
      data &&
      data.fallbackCoverUrl &&
      data.fallbackCoverUrl !== data.coverUrl &&
      !isPlaceholderCoverUrl(data.fallbackCoverUrl)
    ) {
      candidates.push(data.fallbackCoverUrl);
    }
    if (candidates.length === 0) {
      slotEl.innerHTML = renderCoverPlaceholder(title);
      return;
    }

    let idx = 0;
    const tryNext = () => {
      if (idx >= candidates.length) {
        slotEl.innerHTML = renderCoverPlaceholder(title);
        return;
      }
      const src = candidates[idx++];
      const img = document.createElement("img");
      img.src = src;
      img.alt = `Cover of ${title}`;
      img.loading = "lazy";
      img.addEventListener("error", tryNext);
      img.addEventListener("load", () => {
        if (isInvalidLoadedImage(img, src)) tryNext();
      });
      slotEl.innerHTML = "";
      slotEl.appendChild(img);
    };
    tryNext();
  }

  function enrichSeriesCard(card, item) {
    const key = (item.series || "").trim().toLowerCase();
    const matched = seriesBooksMap.get(key) || [];
    let targets = matched.slice(0, 3);

    if (targets.length === 0) {
      const author = /various/i.test(item.author || "") ? "" : item.author || "";
      targets = [{ title: item.series, author }];
    }

    const slots = [
      card.querySelector(".slot-center"),
      card.querySelector(".slot-left"),
      card.querySelector(".slot-right")
    ];

    targets.forEach((book, i) => {
      const slot = slots[i];
      if (!slot) return;
      const mKey = bookKey(book);
      const cached = metaCache[mKey];
      if (cached && Date.now() - cached.ts < META_CACHE_TTL_MS) {
        applyCoverToSlot(slot, book.title, cached.data);
        return;
      }
      if (metaInFlight.has(mKey)) return;
      metaInFlight.add(mKey);
      metaQueue.push({ book, card, key: mKey, slot });
      pumpMetaQueue();
    });
  }

  function pumpMetaQueue() {
    while (metaActive < META_CONCURRENCY && metaQueue.length > 0) {
      const { book, card, key, slot, isCategoryScan } = metaQueue.shift();
      metaActive++;
      fetchBookMetadata(book)
        .then((data) => {
          metaCache[key] = { ts: Date.now(), data };
          saveMetaCache(metaCache);
          if (slot) {
            applyCoverToSlot(slot, book.title, data);
          } else if (card) {
            applyMetaToCard(card, book, data);
          }
          syncCategoryOptions();
          if (
            isCategoryScan &&
            state.category !== "all" &&
            data &&
            Array.isArray(data.categories) &&
            data.categories.includes(state.category)
          ) {
            render();
          }
        })
        .catch(() => {
          // Leave placeholder silently if network/API is unavailable
        })
        .finally(() => {
          metaActive--;
          metaInFlight.delete(key);
          if (isCategoryScan) {
            categoryScanRemaining = Math.max(0, categoryScanRemaining - 1);
            if (categoryScanRemaining === 0) {
              isScanningCategories = false;
            }
          }
          if (state.category !== "all") {
            renderCategoryStatusBar();
          }
          pumpMetaQueue();
        });
    }
  }

  function enrichCardWithOpenLibrary(card, book) {
    const key = bookKey(book);
    const cached = metaCache[key];
    if (cached && Date.now() - cached.ts < META_CACHE_TTL_MS) {
      applyMetaToCard(card, book, cached.data);
      return;
    }
    if (metaInFlight.has(key)) return;
    metaInFlight.add(key);
    metaQueue.push({ book, card, key });
    pumpMetaQueue();
  }

  const RATING_OPTIONS = {
    all: [
      { value: "all", label: "All ratings" },
      { value: "OK", label: "OK / Acceptable" },
      { value: "OK?", label: "OK? / Generally Acceptable" },
      { value: "OK??", label: "OK?? / Questionable" },
      { value: "N?", label: "N? / Problematic" },
      { value: "N", label: "N / Not Acceptable" },
      { value: "C", label: "C / Classic" },
      { value: "unrated", label: "Unrated" }
    ],
    "Bnos Malka Academy": [
      { value: "all", label: "All ratings" },
      { value: "OK", label: "OK" },
      { value: "OK?", label: "OK?" },
      { value: "OK??", label: "OK??" },
      { value: "N?", label: "N?" },
      { value: "N", label: "N" },
      { value: "C", label: "C" }
    ],
    "KosherBooks.org": [
      { value: "all", label: "All ratings" },
      { value: "OK", label: "Acceptable" },
      { value: "OK?", label: "Generally Acceptable" },
      { value: "OK??", label: "Questionable" },
      { value: "N?", label: "Problematic" },
      { value: "N", label: "Not Acceptable" },
      { value: "C", label: "Classic" },
      { value: "unrated", label: "Unrated" }
    ]
  };

  function parseRatingsParam(raw) {
    if (!raw || raw === "all") return [];
    const allowed = new Set(["OK", "OK?", "OK??", "N?", "N", "C", "unrated"]);
    const seen = new Set();
    const out = [];
    String(raw)
      .split(",")
      .map((s) => s.trim())
      .filter((s) => allowed.has(s))
      .forEach((s) => {
        if (!seen.has(s)) {
          seen.add(s);
          out.push(s);
        }
      });
    return out;
  }

  function setRatingMenuOpen(open) {
    if (!ratingMenu || !ratingToggleBtn) return;
    ratingMenu.hidden = !open;
    ratingToggleBtn.setAttribute("aria-expanded", String(open));
  }

  function updateRatingToggleLabel() {
    if (!ratingToggleText) return;
    const options = (RATING_OPTIONS[state.reviewer] || RATING_OPTIONS.all).filter(
      (opt) => opt.value !== "all"
    );
    if (state.ratings.length === 0) {
      ratingToggleText.textContent = "All ratings";
      return;
    }
    if (state.ratings.length === 1) {
      const opt = options.find((o) => o.value === state.ratings[0]);
      ratingToggleText.textContent = opt ? opt.label : state.ratings[0];
      return;
    }
    ratingToggleText.textContent = `${state.ratings.length} ratings selected`;
  }

  function syncRatingOptions() {
    const options = (RATING_OPTIONS[state.reviewer] || RATING_OPTIONS.all).filter(
      (opt) => opt.value !== "all"
    );
    const validValues = new Set(options.map((opt) => opt.value));
    state.ratings = state.ratings.filter((val) => validValues.has(val));

    // Also update the "Rating (...)" sort option text to match the active reviewer's scale
    const ratingSortOpt = sortSelect && sortSelect.querySelector('option[value="rating"]');
    if (ratingSortOpt) {
      if (state.reviewer === "KosherBooks.org") {
        ratingSortOpt.textContent = "Rating (Acceptable → Not Acceptable)";
      } else if (state.reviewer === "Bnos Malka Academy") {
        ratingSortOpt.textContent = "Rating (OK → N)";
      } else {
        ratingSortOpt.textContent = "Rating (OK / Acceptable → N)";
      }
    }

    updateRatingToggleLabel();
    if (!ratingMenu) return;

    const selectedSet = new Set(state.ratings);
    ratingMenu.innerHTML = "";

    const header = document.createElement("div");
    header.className = "multi-select-header";
    const statusSpan = document.createElement("span");
    statusSpan.textContent =
      state.ratings.length === 0
        ? "Select one or more"
        : `${state.ratings.length} selected`;
    header.appendChild(statusSpan);

    if (state.ratings.length > 0) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "multi-select-clear";
      clearBtn.textContent = "Clear";
      clearBtn.addEventListener("click", () => {
        state.ratings = [];
        syncRatingOptions();
        render();
      });
      header.appendChild(clearBtn);
    }
    ratingMenu.appendChild(header);

    options.forEach((opt) => {
      const label = document.createElement("label");
      label.className = "multi-select-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = opt.value;
      checkbox.checked = selectedSet.has(opt.value);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          if (!state.ratings.includes(opt.value)) {
            state.ratings.push(opt.value);
          }
        } else {
          state.ratings = state.ratings.filter((v) => v !== opt.value);
        }
        // Keep selection order aligned with the rating options order
        const orderMap = new Map(options.map((o, idx) => [o.value, idx]));
        state.ratings.sort((a, b) => (orderMap.get(a) ?? 99) - (orderMap.get(b) ?? 99));
        syncRatingOptions();
        render();
      });

      const textSpan = document.createElement("span");
      textSpan.textContent = opt.label;

      label.appendChild(checkbox);
      label.appendChild(textSpan);
      ratingMenu.appendChild(label);
    });
  }

  function getRatingLabel(book) {
    const reviewer = getReviewer(book);
    if (reviewer === "KosherBooks.org") {
      return (book.ratingRaw || "").trim() || "Unrated";
    }
    return (book.rating || "").trim() || "Unrated";
  }

  function buildBookCard(book) {
    const card = document.createElement("article");
    card.className = "book-card";

    const reviewer = getReviewer(book);
    const reviewerCls = reviewer === "KosherBooks.org" ? "badge-rev-kb" : "badge-rev-bma";
    const reviewerBadge = `<span class="badge ${reviewerCls}">${escapeHtml(reviewer)}</span>`;

    const ratingVal = (book.rating || "").trim();
    const ratingCls = ratingVal ? (RATING_META[ratingVal]?.cls ?? "badge-grade") : "badge-grade";
    const ratingLabel = getRatingLabel(book);
    const ratingBadge = `<span class="badge ${ratingCls}">${escapeHtml(ratingLabel)}</span>`;

    const gradeBadge = book.grade
      ? `<span class="badge badge-grade">Grade ${escapeHtml(book.grade)}</span>`
      : `<span class="badge badge-grade">Grade unlisted</span>`;

    const teenBadge = book.teen ? `<span class="badge badge-teen">Teen</span>` : "";

    let updateBadge = "";
    if (book.newChg2015 === "new") {
      updateBadge = `<span class="badge badge-new">New 2015</span>`;
    } else if (book.newChg2015 === "chg") {
      updateBadge = `<span class="badge badge-chg">Updated 2015</span>`;
    }

    const subParts = [];
    if (book.author) subParts.push(highlightText(book.author));
    if (book.reviewDate) subParts.push(`Reviewed ${escapeHtml(book.reviewDate)}`);
    const authorLine = subParts.join(` <span class="book-ol-dot" aria-hidden="true">·</span> `);

    const seriesKey = (book.series || "").trim().toLowerCase();
    const hasSeriesOverview = seriesKey && seriesOverviewSet.has(seriesKey);
    const seriesLine = book.series
      ? hasSeriesOverview
        ? `<p class="book-series">Series: <button type="button" class="series-link-btn" data-series="${escapeHtml(book.series)}">${highlightText(book.series)} →</button></p>`
        : `<p class="book-series">Series: <span>${highlightText(book.series)}</span></p>`
      : "";

    const rawComments = book.comments || "";
    const isLongComment = rawComments.length > 260 || rawComments.split("\n").length > 3;
    const commentsText = rawComments
      ? highlightText(rawComments)
      : "<em>No comment provided.</em>";

    card.innerHTML = `
      <div class="book-cover-wrap">
        ${renderCoverPlaceholder(book.title)}
      </div>
      <div class="book-body">
        <div class="book-top">
          <div class="book-heading">
            <h2 class="book-title">${highlightText(book.title)}</h2>
            <p class="book-author">${authorLine}</p>
            ${seriesLine}
            <p class="book-ol-meta" aria-live="polite"></p>
            <div class="book-categories" aria-label="Book categories"></div>
          </div>
          <div class="book-meta">
            ${reviewerBadge}
            ${teenBadge}
            ${updateBadge}
            ${gradeBadge}
            ${ratingBadge}
          </div>
        </div>
        <p class="book-comments ${isLongComment ? "is-clamped" : ""}">${commentsText}</p>
        ${
          isLongComment
            ? `<button type="button" class="toggle-comment-btn" aria-expanded="false">Read more</button>`
            : ""
        }
      </div>
    `;

    const toggleBtn = card.querySelector(".toggle-comment-btn");
    if (toggleBtn) {
      const commentEl = card.querySelector(".book-comments");
      toggleBtn.addEventListener("click", () => {
        const expanded = commentEl.classList.toggle("is-clamped") === false;
        toggleBtn.setAttribute("aria-expanded", String(expanded));
        toggleBtn.textContent = expanded ? "Show less" : "Read more";
      });
    }

    const seriesJumpBtn = card.querySelector(".series-link-btn");
    if (seriesJumpBtn) {
      seriesJumpBtn.addEventListener("click", () => {
        const name = seriesJumpBtn.getAttribute("data-series") || "";
        seriesReturnContext = null;
        state.mode = "series";
        state.query = name;
        searchInput.value = name;
        syncModeUI();
        render();
        syncUrl(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    return card;
  }

  function buildSeriesCard(item) {
    const card = document.createElement("article");
    card.className = "book-card";

    const reviewerBadge = `<span class="badge badge-rev-kb">KosherBooks.org</span>`;
    const seqBadge = item.sequential ? `<span class="badge badge-seq">Sequential</span>` : "";
    const inappBadge = item.inappropriate ? `<span class="badge badge-inapp">Inappropriate</span>` : "";
    const teenBadge = item.teen ? `<span class="badge badge-teen">Teen</span>` : "";
    const gradeBadge = item.grade
      ? `<span class="badge badge-grade">Grade ${escapeHtml(item.grade)}</span>`
      : `<span class="badge badge-grade">Grade unlisted</span>`;

    const rawComments = item.comments || "";
    const isLongComment = rawComments.length > 260 || rawComments.split("\n").length > 3;
    const commentsText = rawComments
      ? highlightText(rawComments)
      : "<em>No series overview comment provided.</em>";

    const seriesKey = (item.series || "").trim().toLowerCase();
    const matchedBooks = seriesBooksMap.get(seriesKey) || [];
    const matchCount = seriesBookCounts.get(seriesKey) || 0;
    const viewBooksBtn =
      matchCount > 0
        ? `<button type="button" class="series-link-btn view-series-books-btn" data-series="${escapeHtml(item.series)}">View ${matchCount} ${matchCount === 1 ? "book" : "books"} in this series →</button>`
        : "";

    const centerTitle = (matchedBooks[0] && matchedBooks[0].title) || item.series;
    const leftTitle = (matchedBooks[1] && matchedBooks[1].title) || "";
    const rightTitle = (matchedBooks[2] && matchedBooks[2].title) || "";

    const leftHtml = `<div class="series-cover-slot slot-left">${
      leftTitle ? renderCoverPlaceholder(leftTitle) : renderCoverPlaceholder("")
    }</div>`;
    const rightHtml = `<div class="series-cover-slot slot-right">${
      rightTitle ? renderCoverPlaceholder(rightTitle) : renderCoverPlaceholder("")
    }</div>`;

    card.innerHTML = `
      <div class="series-cover-stack" aria-hidden="true">
        ${leftHtml}
        <div class="series-cover-slot slot-center">${renderCoverPlaceholder(centerTitle)}</div>
        ${rightHtml}
      </div>
      <div class="book-body">
        <div class="book-top">
          <div class="book-heading">
            <h2 class="book-title">${highlightText(item.series)}</h2>
            <p class="book-author">${highlightText(item.author || "Various authors")}</p>
          </div>
          <div class="book-meta">
            ${reviewerBadge}
            ${seqBadge}
            ${inappBadge}
            ${teenBadge}
            ${gradeBadge}
          </div>
        </div>
        <p class="book-comments ${isLongComment ? "is-clamped" : ""}">${commentsText}</p>
        <div class="series-card-footer">
          ${
            isLongComment
              ? `<button type="button" class="toggle-comment-btn" aria-expanded="false">Read more</button>`
              : ""
          }
          ${viewBooksBtn}
        </div>
      </div>
    `;

    const toggleBtn = card.querySelector(".toggle-comment-btn");
    if (toggleBtn) {
      const commentEl = card.querySelector(".book-comments");
      toggleBtn.addEventListener("click", () => {
        const expanded = commentEl.classList.toggle("is-clamped") === false;
        toggleBtn.setAttribute("aria-expanded", String(expanded));
        toggleBtn.textContent = expanded ? "Show less" : "Read more";
      });
    }

    const viewBtn = card.querySelector(".view-series-books-btn");
    if (viewBtn) {
      viewBtn.addEventListener("click", () => {
        const name = viewBtn.getAttribute("data-series") || "";
        seriesReturnContext = {
          query: state.query,
          scrollY: window.scrollY || 0,
          seriesName: name
        };
        state.mode = "books";
        state.query = name;
        searchInput.value = name;
        syncModeUI();
        render();
        syncUrl(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    return card;
  }

  function syncModeUI() {
    const isAll = state.mode === "all";
    const isBooks = state.mode === "books";
    const isSeries = state.mode === "series";
    tabAllBtn.setAttribute("aria-selected", String(isAll));
    tabAllBtn.setAttribute("tabindex", isAll ? "0" : "-1");
    tabBooksBtn.setAttribute("aria-selected", String(isBooks));
    tabBooksBtn.setAttribute("tabindex", isBooks ? "0" : "-1");
    tabSeriesBtn.setAttribute("aria-selected", String(isSeries));
    tabSeriesBtn.setAttribute("tabindex", isSeries ? "0" : "-1");
    bookFiltersGrid.hidden = isSeries;
    seriesFiltersGrid.hidden = !isSeries;
    searchInput.placeholder = isSeries
      ? "Search series by name, author, or comment note… (press /)"
      : "Search by title, author, series, note, or ISBN… (press /)";

    if (!isSeries && seriesReturnContext) {
      seriesBackBar.hidden = false;
      seriesBackLabel.innerHTML = `Viewing books in <strong>${escapeHtml(seriesReturnContext.seriesName)}</strong>`;
    } else {
      seriesBackBar.hidden = true;
    }
  }

  function updateLoadMore(filteredCount) {
    const shown = Math.min(visibleCount, filteredCount);
    const remaining = filteredCount - shown;
    if (remaining > 0) {
      loadMoreWrap.hidden = false;
      loadMoreBtn.textContent = `Show ${Math.min(PAGE_SIZE, remaining)} more (${remaining.toLocaleString()} remaining)`;
    } else {
      loadMoreWrap.hidden = true;
    }
  }

  function updateResultsCount(filteredCount) {
    const isAll = state.mode === "all";
    const isSeries = state.mode === "series";
    const noun = isAll ? "items" : isSeries ? "series" : "books";
    const total = isAll ? books.length + seriesList.length : isSeries ? seriesList.length : books.length;
    const shown = Math.min(visibleCount, filteredCount);
    if (filteredCount === 0) {
      resultsCount.textContent = `0 of ${total.toLocaleString()} ${noun}`;
    } else if (filteredCount === total && shown === total) {
      resultsCount.textContent = `Showing all ${total.toLocaleString()} ${noun}`;
    } else if (shown < filteredCount) {
      resultsCount.textContent = `Showing ${shown.toLocaleString()} of ${filteredCount.toLocaleString()} matching ${noun} (${total.toLocaleString()} total)`;
    } else {
      resultsCount.textContent = `Showing ${filteredCount.toLocaleString()} of ${total.toLocaleString()} ${noun}`;
    }
  }

  function getFilteredAll() {
    const q = state.query.trim().toLowerCase();
    const matchedBooks = getFilteredBooks().map((data) => ({ kind: "book", data }));
    const includeSeries =
      state.reviewer !== "Bnos Malka Academy" &&
      state.ratings.length === 0 &&
      state.category === "all" &&
      state.updates === "all";
    const matchedSeries = includeSeries
      ? seriesList
          .filter((item) => {
            if (!matchesGrade(item.grade, state.grade)) return false;
            if (state.teen === "teen" && !item.teen) return false;
            if (state.teen === "non-teen" && item.teen) return false;
            if (q) {
              const hay = `${item.series} ${item.author} ${item.grade} ${item.comments}`.toLowerCase();
              return q.split(/\s+/).every((t) => hay.includes(t));
            }
            return true;
          })
          .sort((a, b) => a.series.localeCompare(b.series))
          .map((data) => ({ kind: "series", data }))
      : [];
    // Show matching Series first when searching/browsing All, then Books
    return [...matchedSeries, ...matchedBooks];
  }

  function render() {
    // Cancel pending card-specific metadata lookups for cards about to be replaced,
    // while keeping any active batch category scan entries intact.
    for (let i = metaQueue.length - 1; i >= 0; i--) {
      if (!metaQueue[i].isCategoryScan) {
        metaInFlight.delete(metaQueue[i].key);
        metaQueue.splice(i, 1);
      }
    }

    syncUrl(false);

    visibleCount = PAGE_SIZE;
    const isAll = state.mode === "all";
    const isSeries = state.mode === "series";
    lastFiltered = isAll ? getFilteredAll() : isSeries ? getFilteredSeries() : getFilteredBooks();
    const filteredCount = lastFiltered.length;

    clearSearchBtn.hidden = state.query.length === 0;
    resetFiltersBtn.hidden = !hasActiveFilters();
    syncUpdatesVisibility();
    renderActiveFilterChips();
    renderCategoryStatusBar();
    updateResultsCount(filteredCount);

    if (filteredCount === 0) {
      resultsList.innerHTML = "";
      loadMoreWrap.hidden = true;
      emptyState.hidden = false;
      return;
    }

    emptyState.hidden = true;

    const fragment = document.createDocumentFragment();
    const pendingBooks = [];
    const pendingSeries = [];
    const slice = lastFiltered.slice(0, visibleCount);

    slice.forEach((entry) => {
      if (isAll) {
        if (entry.kind === "series") {
          const card = buildSeriesCard(entry.data);
          fragment.appendChild(card);
          pendingSeries.push({ card, item: entry.data });
        } else {
          const card = buildBookCard(entry.data);
          fragment.appendChild(card);
          pendingBooks.push({ card, book: entry.data });
        }
      } else if (isSeries) {
        const card = buildSeriesCard(entry);
        fragment.appendChild(card);
        pendingSeries.push({ card, item: entry });
      } else {
        const card = buildBookCard(entry);
        fragment.appendChild(card);
        pendingBooks.push({ card, book: entry });
      }
    });

    resultsList.innerHTML = "";
    resultsList.appendChild(fragment);
    updateLoadMore(filteredCount);

    pendingSeries.forEach(({ card, item }) => enrichSeriesCard(card, item));
    pendingBooks.forEach(({ card, book }) => enrichCardWithOpenLibrary(card, book));
  }

  function loadMore() {
    const prev = visibleCount;
    visibleCount += PAGE_SIZE;
    const isAll = state.mode === "all";
    const isSeries = state.mode === "series";
    const slice = lastFiltered.slice(prev, visibleCount);
    if (slice.length === 0) {
      updateLoadMore(lastFiltered.length);
      return;
    }

    const fragment = document.createDocumentFragment();
    const pendingBooks = [];
    const pendingSeries = [];

    slice.forEach((entry) => {
      if (isAll) {
        if (entry.kind === "series") {
          const card = buildSeriesCard(entry.data);
          fragment.appendChild(card);
          pendingSeries.push({ card, item: entry.data });
        } else {
          const card = buildBookCard(entry.data);
          fragment.appendChild(card);
          pendingBooks.push({ card, book: entry.data });
        }
      } else if (isSeries) {
        const card = buildSeriesCard(entry);
        fragment.appendChild(card);
        pendingSeries.push({ card, item: entry });
      } else {
        const card = buildBookCard(entry);
        fragment.appendChild(card);
        pendingBooks.push({ card, book: entry });
      }
    });

    resultsList.appendChild(fragment);
    updateResultsCount(lastFiltered.length);
    updateLoadMore(lastFiltered.length);

    pendingSeries.forEach(({ card, item }) => enrichSeriesCard(card, item));
    pendingBooks.forEach(({ card, book }) => enrichCardWithOpenLibrary(card, book));
  }

  function resetAllFilters() {
    clearTimeout(isbnDebounceTimer);
    clearIsbnState();
    state.query = "";
    searchInput.value = "";

    if (state.mode === "series") {
      state.seriesSequential = "all";
      state.seriesStatus = "all";
      state.seriesGrade = "any";
      state.seriesTeen = "all";
      state.seriesSort = "series";

      seriesSequentialSelect.value = "all";
      seriesStatusSelect.value = "all";
      seriesGradeSelect.value = "any";
      seriesTeenSelect.value = "all";
      seriesSortSelect.value = "series";
    } else {
      state.reviewer = "all";
      state.ratings = [];
      state.grade = "any";
      state.teen = "all";
      state.category = "all";
      state.updates = "all";
      state.sort = "rating";
      seriesReturnContext = null;

      reviewerSelect.value = "all";
      syncRatingOptions();
      gradeSelect.value = "any";
      teenSelect.value = "all";
      syncCategoryOptions();
      categorySelect.value = "all";
      updatesSelect.value = "all";
      sortSelect.value = "rating";
      syncModeUI();
    }

    render();
  }

  // Events
  backToSeriesBtn.addEventListener("click", () => {
    const ctx = seriesReturnContext;
    seriesReturnContext = null;
    state.mode = "series";
    if (ctx) {
      state.query = ctx.query;
      searchInput.value = ctx.query;
    }
    syncModeUI();
    render();
    syncUrl(true);
    if (ctx && typeof ctx.scrollY === "number") {
      requestAnimationFrame(() => window.scrollTo({ top: ctx.scrollY, behavior: "auto" }));
    }
  });

  tabAllBtn.addEventListener("click", () => {
    if (state.mode === "all") return;
    seriesReturnContext = null;
    state.mode = "all";
    syncModeUI();
    render();
    syncUrl(true);
  });

  tabBooksBtn.addEventListener("click", () => {
    if (state.mode === "books") return;
    state.mode = "books";
    syncModeUI();
    render();
    syncUrl(true);
  });

  tabSeriesBtn.addEventListener("click", () => {
    if (state.mode === "series") return;
    seriesReturnContext = null;
    state.mode = "series";
    syncModeUI();
    render();
    syncUrl(true);
  });

  // Keyboard navigation for All / Books / Series tablist (ArrowLeft / ArrowRight / Home / End)
  const tabButtons = [tabAllBtn, tabBooksBtn, tabSeriesBtn];
  tabButtons.forEach((tab, idx) => {
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        let nextIdx = idx;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabButtons.length;
        else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = tabButtons.length - 1;
        tabButtons[nextIdx].focus();
        tabButtons[nextIdx].click();
      }
    });
  });

  seriesSequentialSelect.addEventListener("change", (e) => {
    state.seriesSequential = e.target.value;
    render();
  });

  seriesStatusSelect.addEventListener("change", (e) => {
    state.seriesStatus = e.target.value;
    render();
  });

  seriesGradeSelect.addEventListener("change", (e) => {
    state.seriesGrade = e.target.value;
    render();
  });

  seriesTeenSelect.addEventListener("change", (e) => {
    state.seriesTeen = e.target.value;
    render();
  });

  seriesSortSelect.addEventListener("change", (e) => {
    state.seriesSort = e.target.value;
    render();
  });
  // ---- ISBN Lookup (Open Library + Google Books) & Barcode/QR Scanner ----
  function extractIsbn(raw) {
    const text = String(raw || "").trim();
    if (!text) return null;
    // Strip common prefixes like "ISBN:", "ISBN-13:", "ISBN 10"
    const stripped = text.replace(/\bISBN(?:[- ]?(?:10|13))?\s*:?\s*/gi, " ");
    // Match a standalone 13-digit or 10-digit ISBN (with optional hyphens/spaces)
    const m13 = stripped.match(/(?:^|\D)(97[89][\d -]{10,16}\d)(?:\D|$)/);
    if (m13) {
      const digits = m13[1].replace(/\D/g, "");
      if (digits.length === 13) return digits;
    }
    const mAny13 = stripped.match(/(?:^|\D)(\d[\d -]{11,16}\d)(?:\D|$)/);
    if (mAny13) {
      const digits = mAny13[1].replace(/\D/g, "");
      if (digits.length === 13) return digits;
    }
    const m10 = stripped.match(/(?:^|\D)(\d[\d -]{8,12}[\dXx])(?:\D|$)/);
    if (m10) {
      const digits = m10[1].replace(/[^0-9Xx]/g, "").toUpperCase();
      if (/^\d{9}[\dX]$/.test(digits)) return digits;
    }
    return null;
  }

  function clearIsbnState() {
    activeIsbn = null;
    activeIsbnQueryTitle = "";
    isbnBanner.hidden = true;
    isbnBanner.innerHTML = "";
  }

  async function fetchIsbnFromOpenLibrary(isbn) {
    try {
      const res = await fetch(`https://openlibrary.org/isbn/${encodeURIComponent(isbn)}.json`);
      if (!res.ok) return null;
      const doc = await res.json();
      let author = "";
      if (Array.isArray(doc.authors) && doc.authors[0] && doc.authors[0].key) {
        try {
          const aRes = await fetch(`https://openlibrary.org${doc.authors[0].key}.json`);
          if (aRes.ok) {
            const aDoc = await aRes.json();
            author = aDoc.name || "";
          }
        } catch (_) {
          // ignore author fetch failure
        }
      }
      return {
        title: doc.title || "",
        author,
        coverUrl: `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(isbn)}-L.jpg?default=false`,
        url: `https://openlibrary.org/isbn/${encodeURIComponent(isbn)}`
      };
    } catch (_) {
      return null;
    }
  }

  async function fetchIsbnFromGoogleBooks(isbn) {
    try {
      const res = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}&maxResults=1`
      );
      if (!res.ok) return null;
      const json = await res.json();
      const item = json && Array.isArray(json.items) ? json.items[0] : null;
      if (!item || !item.volumeInfo) return null;
      const info = item.volumeInfo;
      const thumb =
        (info.imageLinks && (info.imageLinks.thumbnail || info.imageLinks.smallThumbnail)) || null;
      return {
        title: info.title || "",
        author: Array.isArray(info.authors) ? info.authors.join(", ") : "",
        coverUrl: toHttps(thumb),
        url: toHttps(info.infoLink || info.previewLink || null)
      };
    } catch (_) {
      return null;
    }
  }

  function renderIsbnBanner(isbn, info, matchCount) {
    if (!info) {
      isbnBanner.hidden = false;
      isbnBanner.innerHTML = `
        <div class="isbn-banner-body">
          <p class="isbn-banner-eyebrow">ISBN ${escapeHtml(isbn)}</p>
          <p class="isbn-banner-title">No book found for this ISBN</p>
          <p class="isbn-banner-meta">Check the digits or search by title/author instead.</p>
        </div>
      `;
      return;
    }

    const links = [];
    if (info.olUrl) {
      links.push(`<a href="${escapeHtml(info.olUrl)}" target="_blank" rel="noopener noreferrer">Open Library ↗</a>`);
    }
    if (info.gbUrl) {
      links.push(`<a href="${escapeHtml(info.gbUrl)}" target="_blank" rel="noopener noreferrer">Google Books ↗</a>`);
    }

    const statusHtml =
      matchCount > 0
        ? `<p class="isbn-banner-status is-found">Found ${matchCount} matching ${matchCount === 1 ? "review" : "reviews"} below</p>`
        : `<p class="isbn-banner-status is-missing">Not in the reviewed list yet — read with parent discretion.</p>`;

    const coverHtml = info.coverUrl
      ? `<img src="${escapeHtml(info.coverUrl)}" alt="Cover of ${escapeHtml(info.title)}" onerror="this.remove()" />`
      : renderCoverPlaceholder(info.title);

    isbnBanner.hidden = false;
    isbnBanner.innerHTML = `
      <div class="isbn-banner-cover">${coverHtml}</div>
      <div class="isbn-banner-body">
        <p class="isbn-banner-eyebrow">ISBN Lookup · ${escapeHtml(isbn)}</p>
        <h3 class="isbn-banner-title">${escapeHtml(info.title)}</h3>
        <p class="isbn-banner-meta">${escapeHtml(info.author || "Unknown author")}</p>
        ${links.length ? `<div class="isbn-banner-links">${links.join(`<span class="book-ol-dot" aria-hidden="true">·</span>`)}</div>` : ""}
        ${statusHtml}
      </div>
    `;
  }

  async function lookupIsbn(isbn) {
    activeIsbn = isbn;
    activeIsbnQueryTitle = "";

    // Always search Books tab for ISBN lookups
    if (state.mode !== "books") {
      state.mode = "books";
      syncModeUI();
    }

    isbnBanner.hidden = false;
    isbnBanner.innerHTML = `
      <div class="isbn-banner-body">
        <p class="isbn-banner-eyebrow">ISBN Lookup · ${escapeHtml(isbn)}</p>
        <p class="isbn-banner-meta">Looking up book details…</p>
      </div>
    `;

    const [ol, gb] = await Promise.all([
      fetchIsbnFromOpenLibrary(isbn),
      fetchIsbnFromGoogleBooks(isbn)
    ]);

    // Ignore stale response if user cleared or typed another ISBN
    if (activeIsbn !== isbn) return;

    if (!ol && !gb) {
      renderIsbnBanner(isbn, null, 0);
      render();
      return;
    }

    const title = (ol && ol.title) || (gb && gb.title) || "";
    const author = (ol && ol.author) || (gb && gb.author) || "";
    // Drop subtitle after ":" / "(" / "[" so edition suffixes don't hide matching reviews
    const baseTitle = title.split(/[:(\[]/)[0].trim() || title;
    const cleanedTitle = cleanTitleForSearch(baseTitle);
    activeIsbnQueryTitle = cleanedTitle;

    const filtered = getFilteredBooks();
    render();
    renderIsbnBanner(
      isbn,
      {
        title,
        author,
        coverUrl: (ol && ol.coverUrl) || (gb && gb.coverUrl) || null,
        olUrl: ol && ol.url,
        gbUrl: gb && gb.url
      },
      filtered.length
    );
  }

  function handleQueryChange(val) {
    state.query = val;
    clearSearchBtn.hidden = val.length === 0;
    clearTimeout(isbnDebounceTimer);
    const isbn = extractIsbn(val);
    if (isbn) {
      isbnDebounceTimer = setTimeout(() => lookupIsbn(isbn), 250);
    } else {
      clearIsbnState();
      render();
    }
  }

  // Camera Scanner (native BarcodeDetector with html5-qrcode fallback for iOS Safari)
  let cameraStream = null;
  let scanRafId = null;
  let html5QrInstance = null;

  function loadHtml5QrcodeScript() {
    if (window.Html5Qrcode) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Could not load scanner library"));
      document.head.appendChild(s);
    });
  }

  async function stopScanner() {
    if (scanRafId) {
      cancelAnimationFrame(scanRafId);
      scanRafId = null;
    }
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    if (scannerVideo) {
      scannerVideo.srcObject = null;
    }
    if (html5QrInstance) {
      try {
        await html5QrInstance.stop();
        html5QrInstance.clear();
      } catch (_) {
        // ignore stop errors
      }
      html5QrInstance = null;
    }
  }

  function onScanSuccess(decodedText) {
    const raw = String(decodedText || "").trim();
    if (!raw) return;
    stopScanner();
    scannerModal.close();
    searchInput.value = raw;
    handleQueryChange(raw);
    const isbn = extractIsbn(raw);
    if (isbn) {
      clearTimeout(isbnDebounceTimer);
      lookupIsbn(isbn);
    }
  }

  async function startScanner() {
    const guideBox = scannerModal.querySelector(".scanner-guide-box");
    scannerStatus.textContent = "Starting camera…";
    scannerVideo.hidden = false;
    html5QrReader.hidden = true;
    if (guideBox) guideBox.hidden = false;

    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      scannerStatus.textContent = "Camera unavailable here (requires HTTPS or localhost). Type the ISBN below.";
      return;
    }

    // Only use native BarcodeDetector if it actually supports ISBN (ean_13) on this browser
    let canUseNativeIsbn = false;
    if ("BarcodeDetector" in window && typeof window.BarcodeDetector.getSupportedFormats === "function") {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        canUseNativeIsbn = supported.includes("ean_13");
      } catch (_) {
        canUseNativeIsbn = false;
      }
    }

    if (canUseNativeIsbn) {
      try {
        const detector = new window.BarcodeDetector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "qr_code"]
        });
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
        scannerVideo.srcObject = cameraStream;
        await scannerVideo.play();
        scannerStatus.textContent = "Hold the book’s back-cover ISBN barcode inside the frame.";

        const tick = async () => {
          if (!cameraStream || !scannerModal.open) return;
          try {
            const codes = await detector.detect(scannerVideo);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              onScanSuccess(codes[0].rawValue);
              return;
            }
          } catch (_) {
            // ignore transient frame errors
          }
          scanRafId = requestAnimationFrame(tick);
        };
        scanRafId = requestAnimationFrame(tick);
        return;
      } catch (err) {
        await stopScanner();
        if (err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")) {
          scannerStatus.textContent = "Camera permission was denied. Allow camera access in your browser settings, or type the ISBN below.";
          return;
        }
        // Otherwise fall through to html5-qrcode fallback
      }
    }

    // Cross-browser fallback (iOS Safari, Firefox, desktop Chrome/macOS) via html5-qrcode
    try {
      scannerStatus.textContent = "Loading barcode scanner…";
      await loadHtml5QrcodeScript();
      scannerVideo.hidden = true;
      html5QrReader.hidden = false;
      if (guideBox) guideBox.hidden = true;

      const formats = window.Html5QrcodeSupportedFormats
        ? [
            window.Html5QrcodeSupportedFormats.EAN_13,
            window.Html5QrcodeSupportedFormats.EAN_8,
            window.Html5QrcodeSupportedFormats.UPC_A,
            window.Html5QrcodeSupportedFormats.UPC_E,
            window.Html5QrcodeSupportedFormats.QR_CODE
          ]
        : undefined;

      html5QrInstance = new window.Html5Qrcode("html5QrReader", formats ? { formatsToSupport: formats } : undefined);

      // Prefer rear camera on mobile, gracefully fall back to any available camera on laptops/desktops
      const startConfig = {
        fps: 10,
        qrbox: (vw, vh) => ({
          width: Math.max(120, Math.min(280, Math.floor(vw * 0.8))),
          height: Math.max(80, Math.min(160, Math.floor(vh * 0.55)))
        }),
        aspectRatio: 1.3333
      };

      try {
        await html5QrInstance.start(
          { facingMode: "environment" },
          startConfig,
          (text) => onScanSuccess(text),
          () => {}
        );
      } catch (_) {
        const cams = await window.Html5Qrcode.getCameras();
        if (!cams || cams.length === 0) {
          throw new Error("No camera found on this device.");
        }
        const preferred =
          cams.find((c) => /back|rear|environment/i.test(c.label || "")) || cams[0];
        await html5QrInstance.start(
          preferred.id,
          startConfig,
          (text) => onScanSuccess(text),
          () => {}
        );
      }

      scannerStatus.textContent = "Hold the book’s back-cover ISBN barcode inside the frame.";
    } catch (err) {
      await stopScanner();
      const msg =
        err && (err.name === "NotAllowedError" || /permission|denied/i.test(String(err.message || err)))
          ? "Camera permission was denied. Allow camera access in your browser settings, or type the ISBN below."
          : err && /No camera/i.test(String(err.message || err))
          ? "No camera detected on this device. Type the ISBN below."
          : "Could not start the camera scanner. Type the ISBN below.";
      scannerStatus.textContent = msg;
    }
  }

  // Show Scan button only on devices/contexts that actually support camera scanning
  (function detectScannerSupport() {
    if (!scanBtn) return;
    const hasGetUserMedia =
      window.isSecureContext &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function";
    if (!hasGetUserMedia) {
      scanBtn.hidden = true;
      return;
    }
    if (typeof navigator.mediaDevices.enumerateDevices === "function") {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          // On some mobile browsers (iOS Safari), enumerateDevices returns [] before permission
          if (devices.length === 0) {
            scanBtn.hidden = false;
            return;
          }
          const hasCamera = devices.some((d) => d.kind === "videoinput");
          scanBtn.hidden = !hasCamera;
        })
        .catch(() => {
          scanBtn.hidden = false;
        });
    } else {
      scanBtn.hidden = false;
    }
  })();

  scanBtn.addEventListener("click", () => {
    manualIsbnInput.value = "";
    if (typeof scannerModal.showModal === "function") {
      scannerModal.showModal();
    } else {
      scannerModal.setAttribute("open", "");
    }
    startScanner();
  });

  closeScannerBtn.addEventListener("click", () => {
    stopScanner();
    scannerModal.close();
  });

  scannerModal.addEventListener("close", () => {
    stopScanner();
  });

  scannerModal.addEventListener("click", (e) => {
    const rect = scannerModal.getBoundingClientRect();
    const clickedOutside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (clickedOutside) {
      stopScanner();
      scannerModal.close();
    }
  });

  manualIsbnForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = manualIsbnInput.value.trim();
    if (!val) return;
    stopScanner();
    scannerModal.close();
    searchInput.value = val;
    handleQueryChange(val);
    const isbn = extractIsbn(val);
    if (isbn) {
      clearTimeout(isbnDebounceTimer);
      lookupIsbn(isbn);
    }
  });

  searchInput.addEventListener("input", (e) => {
    handleQueryChange(e.target.value);
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const isbn = extractIsbn(searchInput.value);
      if (isbn) {
        e.preventDefault();
        clearTimeout(isbnDebounceTimer);
        lookupIsbn(isbn);
      }
    }
  });

  clearSearchBtn.addEventListener("click", () => {
    clearTimeout(isbnDebounceTimer);
    clearIsbnState();
    state.query = "";
    searchInput.value = "";
    searchInput.focus();
    render();
  });

  if (mobileFiltersToggleBtn && filtersPanel) {
    mobileFiltersToggleBtn.addEventListener("click", () => {
      const open = filtersPanel.classList.toggle("is-open");
      mobileFiltersToggleBtn.setAttribute("aria-expanded", String(open));
    });
  }

  reviewerSelect.addEventListener("change", (e) => {
    state.reviewer = e.target.value;
    syncRatingOptions();
    syncUpdatesVisibility();
    render();
  });

  if (ratingToggleBtn && ratingMultiSelect && ratingMenu) {
    ratingToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = ratingMenu.hidden;
      setRatingMenuOpen(willOpen);
    });

    document.addEventListener("click", (e) => {
      if (!ratingMenu.hidden && !ratingMultiSelect.contains(e.target)) {
        setRatingMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !ratingMenu.hidden) {
        setRatingMenuOpen(false);
        ratingToggleBtn.focus();
      }
    });
  }

  gradeSelect.addEventListener("change", (e) => {
    state.grade = e.target.value;
    render();
  });

  teenSelect.addEventListener("change", (e) => {
    state.teen = e.target.value;
    render();
  });

  if (categorySelect) {
    categorySelect.addEventListener("change", (e) => {
      state.category = e.target.value;
      render();
    });
  }

  updatesSelect.addEventListener("change", (e) => {
    state.updates = e.target.value;
    render();
  });

  sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    render();
  });

  resetFiltersBtn.addEventListener("click", resetAllFilters);
  emptyResetBtn.addEventListener("click", resetAllFilters);
  loadMoreBtn.addEventListener("click", loadMore);

  // Rating guide modal
  openGuideBtn.addEventListener("click", () => {
    if (typeof guideModal.showModal === "function") {
      guideModal.showModal();
    } else {
      guideModal.setAttribute("open", "");
    }
  });

  closeGuideBtn.addEventListener("click", () => {
    guideModal.close();
  });

  guideModal.addEventListener("click", (e) => {
    const rect = guideModal.getBoundingClientRect();
    const clickedOutside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (clickedOutside) guideModal.close();
  });

  // Keyboard shortcut: "/" focuses search
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "/" &&
      document.activeElement !== searchInput &&
      !guideModal.open &&
      !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)
    ) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  window.addEventListener("hashchange", applyRouteFromHash);

  applyRouteFromHash();
  if (!window.location.hash) {
    syncUrl(false);
  }
})();
