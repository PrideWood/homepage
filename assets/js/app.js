(function () {
  var store = window.HomepageStore;
  var profile = null;
  var sections = [];
  var entries = [];
  var isOwner = false;
  var editMode = false;
  var editingProfile = false;
  var entriesPerPage = 10;
  var pendingDeleteId = "";
  var skeletonTimer = 0;

  var profileRoot = document.querySelector("[data-profile]");
  var introRoot = document.querySelector("[data-records-intro]");
  var sectionsRoot = document.querySelector("[data-sections]");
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
    return [
      'data-entry-id="' + escapeHtml(entry.id) + '"',
      'data-id="' + escapeHtml(entry.id) + '"',
      'data-title="' + escapeHtml(entry.title) + '"',
      'data-description="' + escapeHtml(entry.description) + '"',
      'data-section="' + escapeHtml(entry.section) + '"',
      'data-link="' + escapeHtml(entry.link) + '"',
      'data-tags="' + escapeHtml(entry.tags.join(", ")) + '"',
      'data-date="' + escapeHtml(entry.date) + '"'
    ].join(" ");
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
    var route = decodeURIComponent(window.location.pathname).replace(/^\/+|\/+$/g, "");
    return sections.some(function (section) {
      return section.id === route;
    }) ? route : "";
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

  function renderLinks(links, compact) {
    return links
      .map(function (link) {
        var className = compact ? "top-link" : "profile-link";
        return '<a class="' + className + '" href="' + escapeHtml(link.href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(link.label) + "</a>";
      })
      .join("");
  }

  function renderProfileView() {
    var editAction = isOwner && editMode
      ? '<div class="edit-actions profile-edit-actions"><button class="text-button" type="button" data-profile-edit>编辑个人信息</button></div>'
      : "";

    profileRoot.innerHTML =
      '<img class="profile-avatar" src="' + escapeHtml(profile.avatar) + '" alt="' + escapeHtml(profile.name) + '" />' +
      '<div class="profile-body">' +
      '<p class="profile-label">个人信息</p>' +
      '<h2>' + escapeHtml(profile.name) + "</h2>" +
      '<p class="tagline">' + escapeHtml(profile.tagline) + "</p>" +
      '<p class="bio">' + escapeHtml(profile.bio) + "</p>" +
      '<p class="profile-meta">' + escapeHtml(profile.location) + "</p>" +
      '<div class="profile-links">' + renderLinks(profile.links, false) + "</div>" +
      editAction +
      "</div>";
  }

  function renderProfileForm() {
    profileRoot.innerHTML =
      '<form class="profile-form" data-profile-form>' +
      '<label>名称<input name="name" type="text" value="' + escapeHtml(profile.name) + '" required /></label>' +
      '<label>头像路径<input name="avatar" type="text" value="' + escapeHtml(profile.avatar) + '" /></label>' +
      '<label>签名<input name="tagline" type="text" value="' + escapeHtml(profile.tagline) + '" /></label>' +
      '<label>位置<input name="location" type="text" value="' + escapeHtml(profile.location) + '" /></label>' +
      '<label>简介<textarea name="bio" rows="4">' + escapeHtml(profile.bio) + "</textarea></label>" +
      '<label>首页说明<textarea name="intro" rows="3">' + escapeHtml(profile.intro) + "</textarea></label>" +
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

  function skeletonEntry(index, mobile) {
    var titleClass = index % 3 === 0 ? "skeleton-title is-wide" : "skeleton-title";
    var descClass = index % 2 === 0 ? "skeleton-desc" : "skeleton-desc is-short";
    var description = mobile ? "" : skeletonBar(descClass);
    var entryClass = mobile ? "entry-item skeleton-entry skeleton-mobile-entry" : "entry-item skeleton-entry";
    return (
      '<li class="' + entryClass + '" aria-hidden="true">' +
      '<div class="entry-main">' +
      skeletonBar(titleClass) +
      description +
      "</div>" +
      '<div class="entry-meta">' +
      skeletonBar("skeleton-date") +
      skeletonBar("skeleton-tags") +
      "</div>" +
      "</li>"
    );
  }

  function skeletonEntryList(count) {
    var mobile = isMobileViewport();
    var items = [];
    for (var index = 0; index < count; index += 1) {
      items.push(skeletonEntry(index, mobile));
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
      skeletonBar("skeleton-label") +
      skeletonBar("skeleton-name") +
      skeletonBar("skeleton-profile-line") +
      skeletonBar("skeleton-profile-line is-short") +
      '<div class="profile-links skeleton-links">' +
      skeletonBar("skeleton-link") +
      skeletonBar("skeleton-link") +
      skeletonBar("skeleton-link is-short") +
      "</div>" +
      "</div>";
  }

  function renderIntroSkeleton(routeSection) {
    introRoot.classList.toggle("is-mobile-skeleton", isMobileViewport());
    introRoot.classList.add("is-skeleton");
    if (routeSection) {
      introRoot.innerHTML =
        skeletonBar("skeleton-kicker") +
        skeletonBar("skeleton-page-title");
      return;
    }
    introRoot.innerHTML =
      '<div class="intro-line">' +
      skeletonBar("skeleton-intro") +
      "</div>";
  }

  function renderSkeletonSection(section, isHome) {
    var mobile = isMobileViewport();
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
    var sectionClass = mobile ? "record-section skeleton-section skeleton-mobile-section" : "record-section skeleton-section";
    return (
      '<section class="' + sectionClass + '" data-section-id="' + escapeHtml(section.id) + '">' +
      head +
      '<ol class="entry-list">' + skeletonEntryList(isHome ? 3 : entriesPerPage) + "</ol>" +
      pager +
      "</section>"
    );
  }

  function renderContentSkeleton() {
    var sourceSections = fallbackSections();
    var routeSection = routeSectionId(sourceSections);
    var isHome = !routeSection;
    var visibleSections = isHome
      ? sourceSections
      : sourceSections.filter(function (section) {
        return section.id === routeSection;
      });
    renderIntroSkeleton(routeSection);
    sectionsRoot.classList.add("is-skeleton");
    sectionsRoot.classList.toggle("is-mobile-skeleton", isMobileViewport());
    sectionsRoot.innerHTML = visibleSections.map(function (section) {
      return renderSkeletonSection(section, isHome);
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
      '<label>分区' + sectionPicker(current.section) + "</label>" +
      '<label>日期<input name="date" type="date" value="' + escapeHtml(current.date) + '" /></label>' +
      "</div>" +
      '<label>标题<input name="title" type="text" value="' + escapeHtml(current.title) + '" required /></label>' +
      '<label>简短说明<textarea name="description" rows="3" required>' + escapeHtml(current.description) + "</textarea></label>" +
      '<label>标签，用逗号分隔<input name="tags" type="text" value="' + escapeHtml(current.tags.join(", ")) + '" /></label>' +
      '<label>链接<input name="link" type="text" value="' + escapeHtml(current.link) + '" /></label>' +
      '<p class="form-status" data-form-status></p>' +
      '<div class="form-actions"><button class="small-button primary-small" type="submit">保存</button><button class="small-button" type="button" data-form-cancel>取消</button></div>'
    );
  }

  function sectionPicker(current) {
    return '<div class="section-picker" data-section-picker>' + sections.map(function (section) {
      var selected = section.id === current ? ' aria-pressed="true"' : ' aria-pressed="false"';
      return '<button class="section-choice" type="button" data-section-choice="' + escapeHtml(section.id) + '"' + selected + ">" + escapeHtml(section.title) + "</button>";
    }).join("") + "</div>";
  }

  function renderEntry(entry, index, sectionEntries) {
    var title = entry.link
      ? '<a href="' + escapeHtml(entry.link) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(entry.title) + "</a>"
      : escapeHtml(entry.title);
    var tags = entry.tags && entry.tags.length
      ? '<span class="entry-tags">' + entry.tags.map(escapeHtml).join(" / ") + "</span>"
      : "";
    var date = entry.date ? '<time>' + escapeHtml(entry.date) + "</time>" : "";
    var previousEntry = sectionEntries[index - 1];
    var nextEntry = sectionEntries[index + 1];
    var canMoveUp = Boolean(previousEntry) && previousEntry.date === entry.date;
    var canMoveDown = Boolean(nextEntry) && nextEntry.date === entry.date;
    var controls = isOwner && editMode
      ? '<div class="entry-actions">' +
        '<button class="text-button" type="button" data-entry-edit>编辑</button>' +
        '<button class="text-button" type="button" data-entry-delete>删除</button>' +
        '<button class="text-button" type="button" data-entry-up' + (canMoveUp ? "" : " disabled") + '>上移</button>' +
        '<button class="text-button" type="button" data-entry-down' + (canMoveDown ? "" : " disabled") + '>下移</button>' +
        "</div>"
      : "";

    return (
      '<li class="entry-item" ' + attrs(entry) + '>' +
      '<div class="entry-main">' +
      '<h3>' + title + "</h3>" +
      '<p>' + escapeHtml(entry.description) + "</p>" +
      controls +
      "</div>" +
      '<div class="entry-meta">' + date + tags + "</div>" +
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

  function renderSection(section) {
    var sectionEntries = entries.filter(function (entry) {
      return entry.section === section.id;
    });
    var routeSection = currentSectionId();
    var isHome = !routeSection;
    var page = isHome ? 1 : currentPage();
    var totalPages = Math.max(1, Math.ceil(sectionEntries.length / entriesPerPage));
    page = Math.min(page, totalPages);
    var visibleEntries = isHome
      ? sectionEntries.slice(0, 3)
      : sectionEntries.slice((page - 1) * entriesPerPage, page * entriesPerPage);
    var moreLink = isHome && sectionEntries.length > 3
      ? '<a class="more-link" href="' + sectionHref(section.id) + '">查看更多</a>'
      : "";
    var sectionNote = section.note
      ? '<p>' + escapeHtml(section.note) + "</p>"
      : "";
    var pagination = isHome ? "" : renderPagination(section.id, page, totalPages);
    var body = visibleEntries.length
      ? visibleEntries.map(function (entry, index) {
        return renderEntry(entry, index, visibleEntries);
      }).join("")
      : '<li class="empty-item">暂时还没有记录。</li>';

    var isDetail = !isHome;
    return (
      '<section class="record-section" data-section-id="' + escapeHtml(section.id) + '">' +
      (isDetail ? "" :
      '<div class="section-head">' +
      '<h2><a href="' + sectionHref(section.id) + '">' + escapeHtml(section.title) + "</a></h2>" +
      sectionNote +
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
    var section = sections.find(function (item) {
      return item.id === routeSection;
    });
    if (section) {
      var note = section.note
        ? '<p>' + escapeHtml(section.note) + "</p>"
        : "";
      introRoot.innerHTML =
        '<p class="kicker"><a href="/">Personal Log</a></p>' +
        '<h1 class="section-page-title">' + escapeHtml(section.title) + "</h1>" +
        note;
      return;
    }

    introRoot.innerHTML =
      '<div class="intro-line">' +
      '<p>' + escapeHtml(profile.intro) + "</p>" +
      (isOwner ? '<button class="inline-add" type="button" data-add-entry>新增记录</button>' : "") +
      "</div>";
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
    bar.innerHTML = '<span>编辑模式：修改会保存到当前数据源。</span><button class="text-button" type="button" data-owner-logout>退出登录</button>';
    document.querySelector(".records").insertBefore(bar, document.querySelector(".records-intro"));
  }

  function render() {
    window.clearTimeout(skeletonTimer);
    sectionsRoot.classList.remove("is-skeleton", "is-mobile-skeleton");
    renderProfile();
    renderIntro();
    var routeSection = currentSectionId();
    var visibleSections = routeSection
      ? sections.filter(function (section) {
        return section.id === routeSection;
      })
      : sections;
    sectionsRoot.innerHTML = visibleSections.map(renderSection).join("");
    yearRoot.textContent = new Date().getFullYear();
    editToggle.textContent = isOwner && editMode ? "退出编辑" : "编辑";
    document.body.classList.toggle("is-editing", isOwner && editMode);
    renderOwnerBar();
  }

  function renderAfterSkeleton(delay) {
    window.clearTimeout(skeletonTimer);
    renderContentSkeleton();
    skeletonTimer = window.setTimeout(function () {
      render();
    }, delay || 180);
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
    renderAfterSkeleton();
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
      return entry.id === id;
    });
    var selectedSection = form.elements.section.value;
    var selectedDate = form.elements.date.value.trim();
    var nextSortOrder = existing ? existing.sortOrder : 0;
    if (!existing) {
      var sameDayEntries = entries.filter(function (entry) {
        return entry.section === selectedSection && entry.date === selectedDate;
      });
      nextSortOrder = sameDayEntries.length
        ? Math.min.apply(null, sameDayEntries.map(function (entry) {
          return Number(entry.sortOrder) || 0;
        })) - 1
        : 0;
    }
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
      return entry.id === id;
    });
    if (!current) {
      return;
    }
    var sectionEntries = entries.filter(function (entry) {
      return entry.section === current.section;
    });
    var index = sectionEntries.findIndex(function (entry) {
      return entry.id === id;
    });
    var targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sectionEntries.length) {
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
    saveEntries(nextEntries);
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
    return window.matchMedia && window.matchMedia("(max-width: 820px)").matches;
  }

  function openEntryModal(sectionId) {
    document.getElementById("entry-modal-title").textContent = "新增记录";
    modalEntryForm.innerHTML = entryFields(null, sectionId || currentSectionId() || "want");
    entryModal.classList.toggle("is-mobile-entry", isMobileViewport());
    entryModal.hidden = false;
    modalEntryForm.elements.title.focus();
  }

  function openEditModal(entry) {
    document.getElementById("entry-modal-title").textContent = "编辑记录";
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
    if (routeHref) {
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
        return entry.id === entryItem.dataset.id;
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
        return entry.id === entryItem.dataset.id;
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
      void moveEntry(entryItem.dataset.id, "up");
      return;
    }

    if (event.target.matches("[data-entry-down]") && entryItem) {
      if (!isOwner || !editMode) {
        openLoginModal();
        return;
      }
      void moveEntry(entryItem.dataset.id, "down");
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
        profile = await store.saveProfile({
          name: form.elements.name.value.trim(),
          avatar: form.elements.avatar.value.trim(),
          tagline: form.elements.tagline.value.trim(),
          bio: form.elements.bio.value.trim(),
          intro: form.elements.intro.value.trim(),
          location: form.elements.location.value.trim(),
          links: textToLinks(form.elements.links.value)
        });
        editingProfile = false;
        render();
      })();
      return;
    }

    if (event.target.matches("[data-entry-form]")) {
      event.preventDefault();
      if (!isOwner || !editMode) {
        var blockedStatus = event.target.querySelector("[data-form-status]");
        if (blockedStatus) {
          blockedStatus.textContent = "请先以 owner 身份登录。";
        }
        openLoginModal();
        return;
      }
      var entryFormElement = event.target;
      var status = entryFormElement.querySelector("[data-form-status]");
      var nextEntry = entryFromForm(entryFormElement);
      var exists = entries.some(function (entry) {
        return entry.id === nextEntry.id;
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
        }
      })();
    }

    if (event.target.matches("[data-login-form]")) {
      event.preventDefault();
      loginStatus.textContent = "登录中...";
      void (async function () {
        try {
          var session = await store.loginOwner(event.target.elements.password.value);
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

  window.addEventListener("popstate", function () {
    closeEntryModal();
    closeDeleteModal();
    renderAfterSkeleton();
  });

  void (async function init() {
    try {
      renderProfileSkeleton();
      renderContentSkeleton();
      await loadPageData();
      redirectLegacyHashRoute();
      await loadOwnerSession();
      render();
    } catch (error) {
      console.error(error);
      profileRoot.innerHTML = "";
      introRoot.innerHTML = '<p>数据读取失败，请查看浏览器控制台。</p>';
      sectionsRoot.innerHTML = "";
    }
  })();
})();
