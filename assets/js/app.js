(function () {
  var store = window.HomepageStore;
  var profile = null;
  var sections = [];
  var entries = [];
  var isOwner = false;
  var entriesReadOnly = false;
  var editMode = false;
  var editingProfile = false;
  var entriesPerPage = 10;
  var pendingDeleteId = "";
  var catalogOrder = ["done", "doing", "want"];
  var catalogLabels = { done: "已完成", doing: "在做", want: "想做" };
  var coverThemes = [
    { match: /deckdown|markdown|演示|幻灯|排版|讲练|白板/i, artwork: "crane" },
    { match: /textlingo|语言|翻译|单词/i, artwork: "mixer" },
    { match: /pinwall|便签|看板/i, artwork: "concrete" },
    { match: /bilinote|音频|视频|转写/i, artwork: "lift" },
    { match: /花园|garden|笔记/i, artwork: "helmet" },
    { match: /投票|问卷|表单|poll/i, artwork: "rebar" }
  ];
  var coverArtworks = coverThemes.map(function (theme) { return theme.artwork; }).concat([
    "excavator", "roller", "dump-truck", "wheelbarrow",
    "bulldozer", "forklift", "jackhammer", "skid-steer",
    "bricks", "pipes", "generator", "cones",
    "measure", "survey", "barrier", "welder"
  ]);

  var profileRoot = document.querySelector("[data-profile]");
  var introRoot = document.querySelector("[data-records-intro]");
  var sectionsRoot = document.querySelector("[data-sections]");
  var catalogNav = document.querySelector("[data-catalog-nav]");
  var toolSearch = document.querySelector("[data-tool-search]");
  var toolSort = document.querySelector("[data-tool-sort]");
  var sortToggle = toolSort.querySelector(".catalog-sort-toggle");
  var sortMenu = toolSort.querySelector(".catalog-sort-menu");
  var sortOptions = toolSort.querySelectorAll("[data-sort-mode]");
  var sortMode = "default";
  var yearRoot = document.querySelector("[data-year]");
  var editToggle = document.querySelector("[data-edit-toggle]");
  var entryModal = document.querySelector("[data-entry-modal]");
  var modalEntryForm = document.querySelector("[data-modal-entry-form]");
  var deleteModal = document.querySelector("[data-delete-modal]");
  var deleteTitle = document.querySelector("[data-delete-title]");
  var deleteStatus = document.querySelector("[data-delete-status]");
  var loginModal = document.querySelector("[data-login-modal]");
  var loginForm = document.querySelector("[data-login-form]");
  var loginStatus = document.querySelector("[data-login-status]");

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function attrs(entry) {
    return 'data-entry-id="' + escapeHtml(entry.id) + '" data-section="' + escapeHtml(entry.section) + '"';
  }

  function linksToText(links) {
    return links.map(function (link) {
      return link.label + " | " + link.href;
    }).join("\n");
  }

  function textToLinks(value) {
    return value
      .split("\n")
      .map(function (line) {
        var parts = line.split("|");
        return {
          label: (parts[0] || "").trim(),
          href: parts.slice(1).join("|").trim()
        };
      })
      .filter(function (link) {
        return link.label && link.href;
      });
  }

  function tagsFromText(value) {
    return value
      .split(",")
      .map(function (tag) {
        return tag.trim();
      })
      .filter(Boolean);
  }

  function currentDateText() {
    var now = new Date();
    var pad = function (value) {
      return String(value).padStart(2, "0");
    };
    return [
      now.getFullYear(),
      "-",
      pad(now.getMonth() + 1),
      "-",
      pad(now.getDate())
    ].join("");
  }

  function currentSectionId() {
    return routeSectionId(sections);
  }

  function routeSectionId(sectionList) {
    var route = decodeURIComponent(window.location.pathname).replace(/^\/+|\/+$/g, "");
    return sectionList.some(function (section) {
      return section.id === route;
    }) ? route : "";
  }

  async function loadPageData() {
    var data = await store.loadPageData();
    profile = data.profile;
    sections = data.sections;
    entries = data.entries;
  }

  async function loadOwnerSession() {
    try {
      var session = await store.getSession();
      entriesReadOnly = Boolean(session && session.entriesReadOnly);
      isOwner = Boolean(session && session.isOwner);
      if (!isOwner) {
        editMode = false;
        editingProfile = false;
      }
    } catch (error) {
      console.error(error);
      isOwner = false;
      editMode = false;
      editingProfile = false;
    }
  }

  function publicHref(value) {
    try {
      var url = new URL(value, window.location.origin);
      return value && (url.protocol === "https:" || url.protocol === "http:") ? url.href : "";
    } catch (error) {
      return "";
    }
  }

  function renderLinks(links) {
    return links
      .map(function (link) {
        var href = publicHref(link.href);
        return href ? '<a class="profile-link" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(link.label) + "</a>" : "";
      })
      .join("");
  }

  function renderProfileView() {
    var editAction = isOwner && editMode
      ? '<div class="edit-actions profile-edit-actions"><button class="text-button" type="button" data-profile-edit>编辑个人信息</button></div>'
      : "";

    profileRoot.innerHTML =
      '<img class="profile-avatar" src="' + escapeHtml(publicHref(profile.avatar) || "/profile.jpg") + '" alt="" width="44" height="44" />' +
      '<div class="profile-body">' +
      '<h2>' + escapeHtml(profile.name) + "</h2>" +
      '<div class="profile-links">' + renderLinks(profile.links) + "</div>" +
      editAction +
      "</div>";
  }

  function renderProfileForm() {
    profileRoot.innerHTML =
      '<form class="profile-form" data-profile-form>' +
      '<label>名称<input name="name" type="text" value="' + escapeHtml(profile.name) + '" required /></label>' +
      '<label>头像路径<input name="avatar" type="text" value="' + escapeHtml(profile.avatar) + '" /></label>' +
      '<label>链接，每行一个：名称 | URL<textarea name="links" rows="6">' + escapeHtml(linksToText(profile.links)) + "</textarea></label>" +
      '<div class="form-actions"><button class="small-button primary-small" type="submit">保存</button><button class="small-button" type="button" data-profile-cancel>取消</button></div>' +
      "</form>";
  }

  function renderProfile() {
    profileRoot.classList.remove("is-skeleton", "is-mobile-skeleton");
    if (isOwner && editMode && editingProfile) {
      renderProfileForm();
    } else {
      renderProfileView();
    }
  }

  function skeletonBar(className) {
    return '<span class="skeleton-bar ' + className + '"></span>';
  }

  function skeletonEntry(index) {
    var titleClass = index % 3 === 0 ? "skeleton-title is-wide" : "skeleton-title";
    var descClass = index % 2 === 0 ? "skeleton-desc" : "skeleton-desc is-short";
    return (
      '<li class="entry-item skeleton-entry" aria-hidden="true">' +
      '<div class="skeleton-preview"></div>' +
      '<div class="entry-main">' +
      skeletonBar(titleClass) +
      skeletonBar(descClass) +
      "</div>" +
      "</li>"
    );
  }

  function skeletonEntryList(count) {
    var items = [];
    for (var index = 0; index < count; index += 1) {
      items.push(skeletonEntry(index));
    }
    return items.join("");
  }

  function fallbackSections() {
    return sections.length ? sections : window.HomepageContent.sections;
  }

  function renderProfileSkeleton() {
    profileRoot.classList.toggle("is-mobile-skeleton", isMobileViewport());
    profileRoot.classList.add("is-skeleton");
    profileRoot.innerHTML =
      '<span class="skeleton-avatar"></span>' +
      '<div class="profile-body">' +
      skeletonBar("skeleton-name") +
      '<div class="profile-links skeleton-links">' +
      skeletonBar("skeleton-link") +
      skeletonBar("skeleton-link") +
      skeletonBar("skeleton-link is-short") +
      "</div>" +
      "</div>";
  }

  function renderIntroSkeleton() {
    introRoot.classList.toggle("is-mobile-skeleton", isMobileViewport());
    introRoot.classList.add("is-skeleton");
    introRoot.innerHTML = skeletonBar("skeleton-page-title");
  }

  function renderSkeletonSection(isHome) {
    var head = isHome
      ? '<div class="section-head skeleton-section-head">' +
        skeletonBar("skeleton-section-title") +
        skeletonBar("skeleton-more") +
        "</div>"
      : "";
    var pager = !isHome
      ? '<nav class="pagination skeleton-pagination" aria-hidden="true">' +
        skeletonBar("skeleton-page-button") +
        skeletonBar("skeleton-page-dot") +
        skeletonBar("skeleton-page-dot") +
        skeletonBar("skeleton-page-button") +
        "</nav>"
      : "";
    return (
      '<section class="record-section skeleton-section" aria-hidden="true">' +
      head +
      '<ol class="entry-list">' + skeletonEntryList(3) + "</ol>" +
      pager +
      "</section>"
    );
  }

  function renderContentSkeleton() {
    var sourceSections = fallbackSections();
    var routeSection = routeSectionId(sourceSections);
    var isHome = !routeSection;
    var visibleSections = isHome
      ? orderedSections(sourceSections)
      : sourceSections.filter(function (section) {
        return section.id === routeSection;
      });
    renderIntroSkeleton();
    sectionsRoot.setAttribute("aria-busy", "true");
    sectionsRoot.classList.add("is-skeleton");
    sectionsRoot.classList.toggle("is-mobile-skeleton", isMobileViewport());
    sectionsRoot.innerHTML = visibleSections.map(function () {
      return renderSkeletonSection(isHome);
    }).join("");
    yearRoot.textContent = new Date().getFullYear();
  }

  function entryFields(entry, sectionId) {
    var current = entry || {
      id: "",
      title: "",
      description: "",
      section: sectionId || "want",
      link: "",
      tags: [],
      date: currentDateText()
    };

    return (
      '<input type="hidden" name="id" value="' + escapeHtml(current.id) + '" />' +
      '<input type="hidden" name="section" value="' + escapeHtml(current.section) + '" />' +
      '<div class="form-row">' +
      '<div class="field-group"><span id="entry-section-label">状态</span>' + sectionPicker(current.section) + "</div>" +
      '<label>日期<input name="date" type="date" value="' + escapeHtml(current.date) + '" /></label>' +
      "</div>" +
      '<label>标题<input name="title" type="text" value="' + escapeHtml(current.title) + '" required /></label>' +
      '<label>工具简介<textarea name="description" rows="3">' + escapeHtml(current.description) + "</textarea></label>" +
      '<label>标签，用逗号分隔<input name="tags" type="text" value="' + escapeHtml(current.tags.join(", ")) + '" /></label>' +
      '<label>应用链接<input name="link" type="text" inputmode="url" value="' + escapeHtml(current.link) + '" /></label>' +
      '<p class="form-status" data-form-status></p>' +
      '<div class="form-actions"><button class="small-button primary-small" type="submit">保存</button><button class="small-button" type="button" data-form-cancel>取消</button></div>'
    );
  }

  function sectionPicker(current) {
    return '<div class="section-picker" role="group" aria-labelledby="entry-section-label">' + orderedSections(sections).map(function (section) {
      var selected = section.id === current ? ' aria-pressed="true"' : ' aria-pressed="false"';
      return '<button class="section-choice" type="button" data-section-choice="' + escapeHtml(section.id) + '"' + selected + ">" + catalogLabels[section.id] + "</button>";
    }).join("") + "</div>";
  }

  function preferredCover(entry) {
    var details = [entry.title].concat(entry.tags, entry.description).join(" ");
    var design = coverThemes.find(function (theme) {
      return theme.match.test(entry.title);
    }) || coverThemes.find(function (theme) {
      return theme.match.test(details);
    });
    return design && design.artwork;
  }

  function coverOffset(entry) {
    var identity = String(entry.id || entry.title);
    var hash = Array.from(identity).reduce(function (seed, character) {
      return (Math.imul(seed, 31) + character.codePointAt(0)) >>> 0;
    }, 0);
    return hash % coverArtworks.length;
  }

  function assignCovers() {
    var assignments = new Map();
    var usage = new Map();
    var ordered = entries.slice().sort(function (a, b) {
      return String(a.id).localeCompare(String(b.id), "en", { numeric: true });
    });

    function assign(entry, artwork) {
      assignments.set(entry.id, artwork);
      usage.set(artwork, (usage.get(artwork) || 0) + 1);
    }

    // Reserve matching equipment before distributing the remaining covers.
    ordered.forEach(function (entry) {
      var preferred = preferredCover(entry);
      if (preferred && !usage.has(preferred)) {
        assign(entry, preferred);
      }
    });
    ordered.forEach(function (entry) {
      if (assignments.has(entry.id)) return;
      var offset = coverOffset(entry);
      var best = coverArtworks[offset];
      for (var step = 1; step < coverArtworks.length; step += 1) {
        var candidate = coverArtworks[(offset + step) % coverArtworks.length];
        if ((usage.get(candidate) || 0) < (usage.get(best) || 0)) best = candidate;
      }
      assign(entry, best);
    });
    return assignments;
  }

  function renderCover(entry, artwork) {
    var name = entry.title.split(/[:：]/, 1)[0].trim() || entry.title;
    return '<div class="entry-cover cover-' + artwork + '" aria-hidden="true">' +
      '<img class="cover-art" src="/assets/worksite/' + artwork + '.webp" alt="" width="450" height="450" loading="lazy" decoding="async" />' +
      '<span class="cover-label">' + escapeHtml(name) + '</span></div>';
  }

  function renderEntry(entry, index, sectionEntries, artwork) {
    var href = publicHref(entry.link);
    var previousEntry = sectionEntries[index - 1];
    var nextEntry = sectionEntries[index + 1];
    var canMoveUp = previousEntry && previousEntry.date === entry.date;
    var canMoveDown = nextEntry && nextEntry.date === entry.date;
    var controls = isOwner && editMode && !entriesReadOnly
      ? '<div class="entry-actions">' +
        '<button class="text-button" type="button" data-entry-edit>编辑</button>' +
        '<button class="text-button" type="button" data-entry-delete>删除</button>' +
        (searchQuery() || sortMode !== "default" ? "" :
          '<button class="text-button" type="button" data-entry-up' + (canMoveUp ? "" : " disabled") + '>上移</button>' +
          '<button class="text-button" type="button" data-entry-down' + (canMoveDown ? "" : " disabled") + '>下移</button>') +
        "</div>"
      : "";

    return (
      '<li class="entry-item" ' + attrs(entry) + '>' +
      (href ? '<a class="entry-link" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer" aria-label="打开 ' + escapeHtml(entry.title) + '">' : '<div class="entry-link">') +
      renderCover(entry, artwork) +
      '<div class="entry-main">' +
      '<h3>' + escapeHtml(entry.title) + '</h3>' +
      (entry.description ? '<p>' + escapeHtml(entry.description) + "</p>" : "") +
      '</div>' + (href ? '</a>' : '</div>') +
      controls +
      "</li>"
    );
  }

  function sectionHref(sectionId) {
    return "/" + sectionId;
  }

  function currentPage() {
    var params = new URLSearchParams(window.location.search);
    var page = Number(params.get("page") || 1);
    return Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  }

  function sectionPageHref(sectionId, page) {
    return sectionHref(sectionId) + (page > 1 ? "?page=" + page : "");
  }

  function renderPagination(sectionId, page, totalPages) {
    if (totalPages <= 1) {
      return "";
    }
    var items = [];
    items.push(page > 1
      ? '<a class="page-link" href="' + sectionPageHref(sectionId, page - 1) + '">上一页</a>'
      : '<span class="page-link is-disabled">上一页</span>');
    for (var index = 1; index <= totalPages; index += 1) {
      items.push(index === page
        ? '<span class="page-link is-current">' + index + "</span>"
        : '<a class="page-link" href="' + sectionPageHref(sectionId, index) + '">' + index + "</a>");
    }
    items.push(page < totalPages
      ? '<a class="page-link" href="' + sectionPageHref(sectionId, page + 1) + '">下一页</a>'
      : '<span class="page-link is-disabled">下一页</span>');
    return '<nav class="pagination" aria-label="分页">' + items.join("") + "</nav>";
  }

  function orderedSections(source) {
    return source.slice().sort(function (a, b) {
      return catalogOrder.indexOf(a.id) - catalogOrder.indexOf(b.id);
    });
  }

  function renderCatalogNav() {
    var active = currentSectionId();
    var links = [{ id: "", title: "全部工具" }].concat(orderedSections(sections).map(function (section) {
      return { id: section.id, title: catalogLabels[section.id] };
    }));
    catalogNav.innerHTML = links.map(function (item) {
      var count = item.id ? entries.filter(function (entry) { return entry.section === item.id; }).length : entries.length;
      return '<a href="' + sectionHref(item.id) + '"' + (active === item.id ? ' aria-current="page"' : "") +
        '>' + item.title + '<span class="nav-count">' + count + '</span></a>';
    }).join("");
  }

  function searchQuery() {
    return toolSearch.value.trim().toLowerCase();
  }

  function renderSection(section, covers) {
    var query = searchQuery();
    var sectionEntries = entries.filter(function (entry) {
      return entry.section === section.id && (!query || [entry.title, entry.description].concat(entry.tags).join(" ").toLowerCase().includes(query));
    });
    sectionEntries = store.sortForDisplay(sectionEntries, sortMode);
    var routeSection = currentSectionId();
    var isHome = !routeSection;
    var page = isHome || query ? 1 : currentPage();
    var totalPages = Math.max(1, Math.ceil(sectionEntries.length / entriesPerPage));
    page = Math.min(page, totalPages);
    var visibleEntries = query ? sectionEntries : isHome
      ? sectionEntries.slice(0, 3)
      : sectionEntries.slice((page - 1) * entriesPerPage, page * entriesPerPage);
    var moreLink = isHome && !query && sectionEntries.length > 3
      ? '<a class="more-link" href="' + sectionHref(section.id) + '">查看全部 <span aria-hidden="true">→</span></a>'
      : "";
    var pagination = isHome || query ? "" : renderPagination(section.id, page, totalPages);
    var body = visibleEntries.length
      ? visibleEntries.map(function (entry) {
        return renderEntry(entry, sectionEntries.indexOf(entry), sectionEntries, covers.get(entry.id));
      }).join("")
      : '<li class="empty-item">这个分类还没有工具。</li>';

    if (query && !visibleEntries.length) {
      return "";
    }

    var isDetail = !isHome;
    return (
      '<section class="record-section" data-section-id="' + escapeHtml(section.id) + '">' +
      (isDetail ? "" :
      '<div class="section-head">' +
      '<h2><a href="' + sectionHref(section.id) + '">' + escapeHtml(catalogLabels[section.id]) + '</a> <span class="section-count">' + sectionEntries.length + '</span></h2>' +
      moreLink +
      "</div>") +
      '<ol class="entry-list">' + body + "</ol>" +
      pagination +
      "</section>"
    );
  }

  function renderIntro() {
    introRoot.classList.remove("is-skeleton", "is-mobile-skeleton");
    var routeSection = currentSectionId();
    introRoot.innerHTML =
      '<h1>' + (catalogLabels[routeSection] || "我的工具箱") + '</h1>' +
      (isOwner && !entriesReadOnly ? '<button class="small-button primary-small inline-add" type="button" data-add-entry="' + escapeHtml(routeSection) + '">＋ 新增工具</button>' : "");
  }

  function renderOwnerBar() {
    var existing = document.querySelector("[data-owner-bar]");
    if (existing) {
      existing.remove();
    }
    if (!isOwner || !editMode) {
      return;
    }

    var bar = document.createElement("div");
    bar.className = "owner-bar";
    bar.dataset.ownerBar = "";
    bar.innerHTML = '<span>' + (entriesReadOnly ? "工具列表由 Markdown 笔记更新。" : "编辑模式：修改会保存到当前数据源。") +
      '</span><button class="text-button" type="button" data-owner-logout>退出登录</button>';
    document.querySelector(".records").prepend(bar);
  }

  function renderCatalog() {
    sectionsRoot.classList.remove("is-skeleton", "is-mobile-skeleton");
    sectionsRoot.removeAttribute("aria-busy");
    var routeSection = currentSectionId();
    var visibleSections = routeSection
      ? sections.filter(function (section) {
        return section.id === routeSection;
      })
      : orderedSections(sections);
    var covers = assignCovers();
    sectionsRoot.innerHTML = visibleSections.map(function (section) {
      return renderSection(section, covers);
    }).join("") ||
      '<p class="empty-item" role="status">没有找到匹配的工具。</p>';
  }

  function render() {
    renderProfile();
    renderIntro();
    renderCatalogNav();
    renderCatalog();
    yearRoot.textContent = new Date().getFullYear();
    var editLabel = isOwner ? (editMode ? "退出编辑" : entriesReadOnly ? "编辑个人信息" : "编辑工具") : "站长登录";
    editToggle.setAttribute("aria-label", editLabel);
    editToggle.title = editLabel;
    editToggle.dataset.mode = isOwner ? (editMode ? "active" : "edit") : "login";
    document.body.classList.toggle("is-editing", isOwner && editMode);
    renderOwnerBar();
  }

  function legacyHashPath() {
    var hash = window.location.hash || "";
    if (!hash.startsWith("#/")) {
      return "";
    }
    var path = hash.slice(1);
    var route = path.replace(/^\//, "").split("?")[0];
    if (!sections.some(function (section) {
      return section.id === route;
    })) {
      return "";
    }
    return path;
  }

  function redirectLegacyHashRoute() {
    var path = legacyHashPath();
    if (path) {
      window.history.replaceState(null, "", path);
    }
  }

  function internalRouteHref(anchor) {
    if (!anchor || anchor.target || anchor.hasAttribute("download")) {
      return "";
    }
    var url = new URL(anchor.href, window.location.origin);
    if (url.origin !== window.location.origin) {
      return "";
    }
    var route = decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g, "");
    if (url.pathname === "/" || sections.some(function (section) {
      return section.id === route;
    })) {
      return url.pathname + url.search;
    }
    return "";
  }

  function navigateTo(path) {
    if (path === window.location.pathname + window.location.search) {
      return;
    }
    window.history.pushState(null, "", path);
    closeEntryModal();
    closeDeleteModal();
    toolSearch.value = "";
    if (profile) {
      render();
    } else {
      renderContentSkeleton();
    }
  }

  async function saveEntries(nextEntries) {
    renderContentSkeleton();
    try {
      entries = await store.saveEntries(nextEntries);
      render();
    } catch (error) {
      render();
      throw error;
    }
  }

  async function createEntry(entry) {
    renderContentSkeleton();
    try {
      entries = await store.createEntry(entry);
      render();
    } catch (error) {
      render();
      throw error;
    }
  }

  async function updateEntry(id, entry) {
    renderContentSkeleton();
    try {
      entries = await store.updateEntry(id, entry);
      render();
    } catch (error) {
      render();
      throw error;
    }
  }

  async function deleteEntry(id) {
    renderContentSkeleton();
    try {
      entries = await store.deleteEntry(id);
      render();
    } catch (error) {
      render();
      throw error;
    }
  }

  function entryFromForm(form) {
    var id = form.elements.id.value;
    var existing = entries.find(function (entry) {
      return String(entry.id) === id;
    });
    var selectedSection = form.elements.section.value;
    var selectedDate = form.elements.date.value.trim();
    var nextSortOrder = existing && existing.section === selectedSection && existing.date === selectedDate
      ? existing.sortOrder
      : store.nextSortOrder(entries, selectedSection, selectedDate);
    var entry = {
      id: id || "entry-" + Date.now(),
      title: form.elements.title.value.trim(),
      description: form.elements.description.value.trim(),
      section: selectedSection,
      link: form.elements.link.value.trim(),
      tags: tagsFromText(form.elements.tags.value),
      date: selectedDate,
      sortOrder: nextSortOrder
    };
    console.debug("Entry form submit date", {
      id: entry.id,
      date: entry.date
    });
    return entry;
  }

  function moveEntry(id, direction) {
    var current = entries.find(function (entry) {
      return String(entry.id) === id;
    });
    if (!current) {
      return;
    }
    var sectionEntries = entries.filter(function (entry) {
      return entry.section === current.section;
    });
    var index = sectionEntries.findIndex(function (entry) {
      return entry === current;
    });
    var targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sectionEntries.length || sectionEntries[targetIndex].date !== current.date) {
      return;
    }

    var target = sectionEntries[targetIndex];
    var nextEntries = entries.slice();
    var currentGlobalIndex = nextEntries.findIndex(function (entry) {
      return entry.id === current.id;
    });
    var targetGlobalIndex = nextEntries.findIndex(function (entry) {
      return entry.id === target.id;
    });
    if (currentGlobalIndex < 0 || targetGlobalIndex < 0) {
      return;
    }
    nextEntries[currentGlobalIndex] = target;
    nextEntries[targetGlobalIndex] = current;
    void saveEntries(nextEntries).catch(function (error) {
      console.error(error);
      window.alert("调整顺序失败，请重试。");
    });
  }

  editToggle.addEventListener("click", function () {
    if (!isOwner) {
      openLoginModal();
      return;
    }
    editMode = !editMode;
    editingProfile = false;
    closeEntryModal();
    closeDeleteModal();
    render();
  });

  function openLoginModal() {
    loginStatus.textContent = "";
    loginModal.hidden = false;
    loginForm.elements.password.value = "";
    loginForm.elements.password.focus();
  }

  function closeLoginModal() {
    loginStatus.textContent = "";
    loginModal.hidden = true;
  }

  function isMobileViewport() {
    return window.matchMedia("(max-width: 680px)").matches;
  }

  function openEntryModal(sectionId) {
    document.getElementById("entry-modal-title").textContent = "新增工具";
    modalEntryForm.innerHTML = entryFields(null, sectionId || currentSectionId() || "doing");
    entryModal.classList.toggle("is-mobile-entry", isMobileViewport());
    entryModal.hidden = false;
    modalEntryForm.elements.title.focus();
  }

  function openEditModal(entry) {
    document.getElementById("entry-modal-title").textContent = "编辑工具";
    console.debug("Editing form date fill", {
      id: entry.id,
      date: entry.date
    });
    modalEntryForm.innerHTML = entryFields(entry);
    entryModal.classList.toggle("is-mobile-entry", isMobileViewport());
    entryModal.hidden = false;
    modalEntryForm.elements.title.focus();
  }

  function closeEntryModal() {
    entryModal.hidden = true;
    entryModal.classList.remove("is-mobile-entry");
    modalEntryForm.innerHTML = "";
  }

  function openDeleteModal(entry) {
    pendingDeleteId = entry.id;
    deleteTitle.textContent = entry.title;
    deleteStatus.textContent = "";
    deleteModal.hidden = false;
  }

  function closeDeleteModal() {
    pendingDeleteId = "";
    deleteTitle.textContent = "";
    deleteStatus.textContent = "";
    deleteModal.hidden = true;
  }

  document.addEventListener("click", function (event) {
    var anchor = event.target.closest("a");
    var routeHref = internalRouteHref(anchor);
    if (routeHref && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      navigateTo(routeHref);
      return;
    }

    var entryItem = event.target.closest("[data-entry-id]");

    if (event.target.matches("[data-profile-edit]")) {
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      editingProfile = true;
      render();
      return;
    }

    if (event.target.matches("[data-profile-cancel]")) {
      editingProfile = false;
      render();
      return;
    }

    if (event.target.matches("[data-add-entry]")) {
      if (!isOwner) {
        openLoginModal();
        return;
      }
      openEntryModal(event.target.dataset.addEntry);
      return;
    }

    if (event.target.matches("[data-form-cancel]")) {
      closeEntryModal();
      render();
      return;
    }

    if (event.target.matches("[data-modal-close]") || event.target.matches("[data-entry-modal]")) {
      closeEntryModal();
      return;
    }

    if (event.target.matches("[data-delete-cancel]") || event.target.matches("[data-delete-modal]")) {
      closeDeleteModal();
      return;
    }

    if (event.target.matches("[data-login-cancel]") || event.target.matches("[data-login-modal]")) {
      closeLoginModal();
      return;
    }

    if (event.target.matches("[data-owner-logout]")) {
      void (async function () {
        try {
          await store.logoutOwner();
        } catch (error) {
          console.error(error);
        }
        isOwner = false;
        editMode = false;
        editingProfile = false;
        closeEntryModal();
        closeDeleteModal();
        render();
      })();
      return;
    }

    if (event.target.matches("[data-entry-edit]") && entryItem) {
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      var editEntry = entries.find(function (entry) {
        return String(entry.id) === entryItem.dataset.entryId;
      });
      if (editEntry) {
        openEditModal(editEntry);
      }
      return;
    }

    if (event.target.matches("[data-entry-delete]") && entryItem) {
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      var deleteEntryTarget = entries.find(function (entry) {
        return String(entry.id) === entryItem.dataset.entryId;
      });
      if (deleteEntryTarget) {
        openDeleteModal(deleteEntryTarget);
      }
      return;
    }

    if (event.target.matches("[data-delete-confirm]")) {
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      if (!pendingDeleteId) {
        return;
      }
      deleteStatus.textContent = "删除中...";
      void (async function () {
        var deletingId = pendingDeleteId;
        try {
          await deleteEntry(deletingId);
          console.info("Entry deleted successfully", { id: deletingId });
          closeDeleteModal();
        } catch (error) {
          console.error(error);
          deleteStatus.textContent = error.message || "删除失败，请查看浏览器控制台。";
        }
      })();
      return;
    }

    if (event.target.matches("[data-entry-up]") && entryItem) {
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      moveEntry(entryItem.dataset.entryId, "up");
      return;
    }

    if (event.target.matches("[data-entry-down]") && entryItem) {
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      moveEntry(entryItem.dataset.entryId, "down");
      return;
    }

  });

  document.addEventListener("click", function (event) {
    var choice = event.target.closest("[data-section-choice]");
    if (!choice) {
      return;
    }
    var form = choice.closest("[data-entry-form]");
    if (!form) {
      return;
    }
    form.elements.section.value = choice.dataset.sectionChoice;
    form.querySelectorAll("[data-section-choice]").forEach(function (button) {
      button.setAttribute("aria-pressed", button === choice ? "true" : "false");
    });
  });

  document.addEventListener("submit", function (event) {
    if (event.target.matches("[data-profile-form]")) {
      event.preventDefault();
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      var form = event.target;
      void (async function () {
        profile = await store.saveProfile(Object.assign({}, profile, {
          name: form.elements.name.value.trim(),
          avatar: form.elements.avatar.value.trim(),
          links: textToLinks(form.elements.links.value)
        }));
        editingProfile = false;
        render();
      })();
      return;
    }

    if (event.target.matches("[data-entry-form]")) {
      event.preventDefault();
      if (!isOwner || (!editMode && event.target.elements.id.value)) {
        var blockedStatus = event.target.querySelector("[data-form-status]");
        if (blockedStatus) {
          blockedStatus.textContent = "请先以 owner 身份登录。";
        }
        openLoginModal();
        return;
      }
      var entryFormElement = event.target;
      var status = entryFormElement.querySelector("[data-form-status]");
      var submit = entryFormElement.querySelector('[type="submit"]');
      if (submit.disabled) {
        return;
      }
      submit.disabled = true;
      var nextEntry = entryFromForm(entryFormElement);
      var exists = entries.some(function (entry) {
        return String(entry.id) === String(nextEntry.id);
      });
      if (status) {
        status.textContent = "保存中...";
      }
      void (async function () {
        try {
          if (exists) {
            await updateEntry(nextEntry.id, nextEntry);
          } else {
            await createEntry(nextEntry);
          }
          console.info("Entry saved successfully", nextEntry);
          if (status) {
            status.textContent = "保存成功。";
          }
          closeEntryModal();
        } catch (error) {
          console.error(error);
          if (status) {
            status.textContent = error.message || "保存失败，请查看浏览器控制台。";
          }
        } finally {
          submit.disabled = false;
        }
      })();
    }

    if (event.target.matches("[data-login-form]")) {
      event.preventDefault();
      loginStatus.textContent = "登录中...";
      void (async function () {
        try {
          var session = await store.loginOwner(event.target.elements.password.value);
          entriesReadOnly = Boolean(session && session.entriesReadOnly);
          isOwner = Boolean(session && session.isOwner);
          editMode = isOwner;
          editingProfile = false;
          closeLoginModal();
          render();
        } catch (error) {
          console.error(error);
          loginStatus.textContent = "登录失败，请检查密码。";
        }
      })();
    }
  });

  function setSortMenuOpen(open) {
    sortMenu.hidden = !open;
    sortToggle.setAttribute("aria-expanded", String(open));
  }

  sortToggle.addEventListener("click", function () {
    setSortMenuOpen(sortMenu.hidden);
  });
  toolSort.addEventListener("click", function (event) {
    var option = event.target.closest("[data-sort-mode]");
    if (!option) return;
    var nextMode = option.dataset.sortMode;
    setSortMenuOpen(false);
    sortToggle.focus();
    if (nextMode === sortMode) return;
    sortMode = nextMode;
    sortOptions.forEach(function (button) {
      button.setAttribute("aria-pressed", String(button === option));
    });
    if (currentPage() > 1) {
      var url = new URL(window.location.href);
      url.searchParams.delete("page");
      window.history.replaceState(null, "", url);
    }
    if (profile && !sectionsRoot.hasAttribute("aria-busy")) {
      renderCatalog();
    }
  });

  document.addEventListener("click", function (event) {
    if (!sortMenu.hidden && !toolSort.contains(event.target)) setSortMenuOpen(false);
  });
  toolSort.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || sortMenu.hidden) return;
    event.preventDefault();
    setSortMenuOpen(false);
    sortToggle.focus();
  });

  toolSearch.addEventListener("input", function () {
    if (profile && !sectionsRoot.hasAttribute("aria-busy")) {
      renderCatalog();
    }
  });

  window.addEventListener("popstate", function () {
    closeEntryModal();
    closeDeleteModal();
    toolSearch.value = "";
    if (profile) {
      render();
    }
  });

  void (async function init() {
    try {
      renderProfileSkeleton();
      renderContentSkeleton();
      await Promise.all([loadPageData(), loadOwnerSession()]);
      redirectLegacyHashRoute();
      render();
    } catch (error) {
      console.error(error);
      profileRoot.innerHTML = "";
      introRoot.innerHTML = '<p>数据读取失败，请查看浏览器控制台。</p>';
      sectionsRoot.innerHTML = "";
      sectionsRoot.removeAttribute("aria-busy");
    }
  })();
})();
