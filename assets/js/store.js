(function () {
  var api = window.HomepageLocalApi;

  function normalizeLink(link) {
    return {
      label: link.label || "",
      href: link.href || ""
    };
  }

  function normalizeProfile(profile) {
    return {
      name: profile.name || "Wesley",
      avatar: profile.avatar || "profile.jpg",
      tagline: profile.tagline || "",
      bio: profile.bio || "",
      intro: profile.intro || "一个安静的小主页，用来放置长期项目、创作入口和生活里的轻量记录。",
      location: profile.location || "",
      links: Array.isArray(profile.links) ? profile.links.map(normalizeLink) : []
    };
  }

  function normalizeSection(value) {
    var raw = String(value || "").trim();
    var sectionMap = {
      want: "want",
      doing: "doing",
      done: "done",
      "想做": "want",
      "在做": "doing",
      "做过": "done"
    };
    return sectionMap[raw] || "";
  }

  function normalizeDate(value) {
    if (window.BaserowAdapter && window.BaserowAdapter.normalizeBaserowDateToInputValue) {
      return window.BaserowAdapter.normalizeBaserowDateToInputValue(value);
    }
    var text = String(value || "").trim();
    var match = text.match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
  }

  function normalizeEntry(entry, index) {
    var section = normalizeSection(entry.section);
    return {
      id: entry.id || "entry-" + Date.now() + "-" + index,
      title: entry.title || "未命名记录",
      description: entry.description || "",
      section: section || "want",
      link: entry.link || "",
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      date: normalizeDate(entry.date),
      sortOrder: Number.isFinite(Number(entry.sortOrder)) ? Number(entry.sortOrder) : Number(entry.sort_order || index + 1),
      isPublished: entry.isPublished !== false && entry.is_published !== false
    };
  }

  function sectionRank(section) {
    var ranks = {
      want: 1,
      doing: 2,
      done: 3
    };
    return ranks[section] || 99;
  }

  function parseDateValue(value) {
    var text = normalizeDate(value);
    if (!text) {
      return -Infinity;
    }
    var time = Date.parse(text + "T00:00:00");
    return Number.isFinite(time) ? time : -Infinity;
  }

  function sortEntries(entries) {
    return entries.slice().sort(function (a, b) {
      if (a.section !== b.section) {
        return sectionRank(a.section) - sectionRank(b.section);
      }

      var dateA = parseDateValue(a.date);
      var dateB = parseDateValue(b.date);
      if (dateA !== dateB) {
        return dateB - dateA;
      }

      if (a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder;
      }

      return String(a.id).localeCompare(String(b.id));
    });
  }

  // View sorting must not write to the stored order.
  function sortForDisplay(entries, mode) {
    if (mode === "oldest") {
      return entries.slice().sort(function (a, b) {
        var first = parseDateValue(a.date);
        var second = parseDateValue(b.date);
        if (first === second) return 0;
        if (first === -Infinity) return 1;
        if (second === -Infinity) return -1;
        return first - second;
      });
    }
    if (mode === "title") {
      var collator = new Intl.Collator("zh-Hans-u-co-pinyin", { numeric: true, sensitivity: "base" });
      return entries.slice().sort(function (a, b) {
        return collator.compare(a.title, b.title);
      });
    }
    return entries;
  }

  function nextSortOrder(entries, section, date) {
    var highest = entries.reduce(function (max, entry) {
      var order = Number(entry.sortOrder);
      return entry.section === section && entry.date === date && Number.isFinite(order)
        ? Math.max(max, order)
        : max;
    }, -10);
    return Math.max(0, highest + 10);
  }

  function renumberEntries(entries) {
    var counters = {};
    return entries.map(normalizeEntry).map(function (entry) {
      counters[entry.section] = (counters[entry.section] || 0) + 1;
      entry.sortOrder = counters[entry.section] * 10;
      return entry;
    });
  }

  window.HomepageStore = {
    sortForDisplay: sortForDisplay,
    nextSortOrder: nextSortOrder,
    loadPageData: async function () {
      var results = await Promise.all([
        api.getProfile(),
        api.listSections(),
        api.listEntries()
      ]);
      return {
        profile: normalizeProfile(results[0]),
        sections: results[1],
        entries: sortEntries(results[2].map(normalizeEntry).filter(function (entry) {
          return entry.isPublished;
        }))
      };
    },

    saveProfile: async function (profile) {
      return normalizeProfile(await api.updateProfile(normalizeProfile(profile)));
    },

    createEntry: async function (entry) {
      var normalized = normalizeEntry(Object.assign({
        isPublished: true
      }, entry), 0);
      var result = await api.createEntry(normalized);
      var entries = Array.isArray(result) ? result : await api.listEntries();
      return sortEntries(entries.map(normalizeEntry).filter(function (item) {
        return item.isPublished;
      }));
    },

    updateEntry: async function (id, entry) {
      var normalized = normalizeEntry(Object.assign({
        isPublished: true
      }, entry), 0);
      var result = await api.updateEntry(id, normalized);
      var entries = Array.isArray(result) ? result : await api.listEntries();
      return sortEntries(entries.map(normalizeEntry).filter(function (item) {
        return item.isPublished;
      }));
    },

    deleteEntry: async function (id) {
      var result = await api.deleteEntry(id);
      var entries = Array.isArray(result) ? result : await api.listEntries();
      return sortEntries(entries.map(normalizeEntry).filter(function (item) {
        return item.isPublished;
      }));
    },

    saveEntries: async function (entries) {
      var normalized = renumberEntries(entries);
      return sortEntries((await api.replaceEntries(normalized)).map(normalizeEntry));
    },

    resetContent: async function () {
      await api.resetContent();
    },

    getSession: function () {
      return api.getSession();
    },

    loginOwner: function (password) {
      return api.loginOwner(password);
    },

    logoutOwner: function () {
      return api.logoutOwner();
    }
  };
})();
