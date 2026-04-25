(function () {
  var config = window.HomepageApiConfig;
  var baserow = window.BaserowAdapter;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function readJson(key, fallback) {
    try {
      var value = window.localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    window.localStorage.setItem(key, JSON.stringify(value));
  }

  function mockProfile() {
    return readJson(config.localStorageKeys.profile, clone(window.HomepageContent.profile));
  }

  function mockEntries() {
    return readJson(config.localStorageKeys.entries, clone(window.HomepageContent.entries));
  }

  async function fetchApiEntries() {
    var response = await fetch(config.apiBasePath + "/entries", {
      credentials: "same-origin"
    });

    if (!response.ok) {
      throw new Error("Failed to read entries API: " + response.status);
    }

    return response.json();
  }

  async function createApiEntry(entry) {
    var response = await fetch(config.apiBasePath + "/entries", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(entry)
    });

    if (!response.ok) {
      var detail = "";
      try {
        detail = JSON.stringify(await response.json());
      } catch (error) {
        detail = await response.text();
      }
      throw new Error("Failed to create entry API: " + response.status + " " + detail);
    }

    return response.json();
  }

  async function updateApiEntry(id, entry) {
    var response = await fetch(config.apiBasePath + "/entries", {
      method: "PATCH",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(Object.assign({}, entry, { id: id }))
    });

    if (!response.ok) {
      var detail = "";
      try {
        detail = JSON.stringify(await response.json());
      } catch (error) {
        detail = await response.text();
      }
      throw new Error("Failed to update entry API: " + response.status + " " + detail);
    }

    return response.json();
  }

  async function deleteApiEntry(id) {
    var response = await fetch(config.apiBasePath + "/entries?id=" + encodeURIComponent(id), {
      method: "DELETE",
      credentials: "same-origin"
    });

    if (!response.ok) {
      var detail = "";
      try {
        detail = JSON.stringify(await response.json());
      } catch (error) {
        detail = await response.text();
      }
      throw new Error("Failed to delete entry API: " + response.status + " " + detail);
    }

    return { ok: true };
  }

  async function fetchSession() {
    var response = await fetch(config.apiBasePath + "/session", {
      credentials: "same-origin"
    });

    if (!response.ok) {
      throw new Error("Failed to read owner session: " + response.status);
    }

    return response.json();
  }

  async function loginOwner(password) {
    var response = await fetch(config.apiBasePath + "/login", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ password: password })
    });

    if (!response.ok) {
      var detail = "";
      try {
        detail = JSON.stringify(await response.json());
      } catch (error) {
        detail = await response.text();
      }
      throw new Error("Owner login failed: " + response.status + " " + detail);
    }

    return response.json();
  }

  async function logoutOwner() {
    var response = await fetch(config.apiBasePath + "/logout", {
      method: "POST",
      credentials: "same-origin"
    });

    if (!response.ok) {
      throw new Error("Owner logout failed: " + response.status);
    }

    return response.json();
  }

  window.HomepageLocalApi = {
    getProfile: async function () {
      return mockProfile();
    },

    updateProfile: async function (profile) {
      writeJson(config.localStorageKeys.profile, profile);
      return profile;
    },

    listSections: async function () {
      return clone(window.HomepageContent.sections);
    },

    listEntries: async function () {
      if (config.dataSource === "baserow") {
        return baserow.fetchEntries(config);
      }
      if (config.dataSource === "api") {
        return fetchApiEntries();
      }
      return mockEntries();
    },

    createEntry: async function (entry) {
      if (config.dataSource === "baserow") {
        throw new Error("Baserow writes must go through the protected /api/entries endpoint.");
      }
      if (config.dataSource === "api") {
        return createApiEntry(entry);
      }
      var entries = mockEntries().concat(entry);
      writeJson(config.localStorageKeys.entries, entries);
      return entry;
    },

    updateEntry: async function (id, patch) {
      if (config.dataSource === "baserow") {
        throw new Error("Baserow writes must go through the protected /api/entries endpoint.");
      }
      if (config.dataSource === "api") {
        return updateApiEntry(id, patch);
      }
      var updated;
      var entries = mockEntries().map(function (entry) {
        if (String(entry.id) !== String(id)) {
          return entry;
        }
        updated = Object.assign({}, entry, patch);
        return updated;
      });
      writeJson(config.localStorageKeys.entries, entries);
      return updated;
    },

    deleteEntry: async function (id) {
      if (config.dataSource === "baserow") {
        throw new Error("Baserow writes must go through the protected /api/entries endpoint.");
      }
      if (config.dataSource === "api") {
        return deleteApiEntry(id);
      }
      var entries = mockEntries().filter(function (entry) {
        return String(entry.id) !== String(id);
      });
      writeJson(config.localStorageKeys.entries, entries);
      return { ok: true };
    },

    replaceEntries: async function (entries) {
      if (config.dataSource === "baserow") {
        throw new Error("Baserow writes must go through the protected /api/entries endpoint.");
      }
      if (config.dataSource === "api") {
        return Promise.all(entries.map(function (entry) {
          return updateApiEntry(entry.id, entry);
        }));
      }
      writeJson(config.localStorageKeys.entries, entries);
      return entries;
    },

    resetContent: async function () {
      window.localStorage.removeItem(config.localStorageKeys.profile);
      window.localStorage.removeItem(config.localStorageKeys.entries);
    },

    getSession: fetchSession,

    loginOwner: loginOwner,

    logoutOwner: logoutOwner
  };
})();
