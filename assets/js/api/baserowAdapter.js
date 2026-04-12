(function () {
  var defaultFields = {
    title: "title",
    description: "description",
    section: "section",
    date: "date",
    tags: "tags",
    link: "link",
    sortOrder: "sort_order",
    isPublished: "is_published"
  };

  function fields(config) {
    return Object.assign({}, defaultFields, config.baserow.fields || {});
  }

  var resolvedFields = {};

  function configuredFieldName(config, key) {
    return fields(config)[key];
  }

  function fieldAliases(config, key) {
    var aliases = (config.baserow.fieldAliases || {})[key] || [];
    return [configuredFieldName(config, key)].concat(aliases);
  }

  function resolveFieldName(row, key, config) {
    var aliases = fieldAliases(config, key);
    var rowKeys = Object.keys(row);
    var exact = aliases.find(function (name) {
      return Object.prototype.hasOwnProperty.call(row, name);
    });
    if (exact) {
      resolvedFields[key] = exact;
      return exact;
    }

    var lowered = aliases.map(function (name) {
      return String(name).toLowerCase();
    });
    var loose = rowKeys.find(function (name) {
      return lowered.indexOf(String(name).toLowerCase()) >= 0;
    });
    if (loose) {
      resolvedFields[key] = loose;
      return loose;
    }

    return configuredFieldName(config, key);
  }

  function payloadFieldName(config, key) {
    return resolvedFields[key] || configuredFieldName(config, key);
  }

  function rowValue(row, key, config) {
    var name = resolveFieldName(row, key, config);
    return row[name];
  }

  function fieldValue(value) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value.value || value.name || value.id || "";
    }
    return value;
  }

  function normalizeBaserowDateToInputValue(value) {
    var raw = fieldValue(value);
    if (!raw) {
      return "";
    }
    var text = String(raw).trim();
    var match = text.match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
  }

  function normalizeInputDateToBaserowValue(value) {
    var date = normalizeBaserowDateToInputValue(value);
    return date || null;
  }

  function normalizeSection(value) {
    var raw = String(fieldValue(value) || "").trim();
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

  function sectionToBaserow(value) {
    var sectionMap = {
      want: "想做",
      doing: "在做",
      done: "做过",
      "想做": "想做",
      "在做": "在做",
      "做过": "做过"
    };
    return sectionMap[String(value || "").trim()] || "想做";
  }

  function tagsToArray(value) {
    if (Array.isArray(value)) {
      return value.map(fieldValue).filter(Boolean);
    }
    return String(fieldValue(value) || "")
      .split(",")
      .map(function (tag) {
        return tag.trim();
      })
      .filter(Boolean);
  }

  function tagsToBaserow(entry, config) {
    var tags = Array.isArray(entry.tags) ? entry.tags : [];
    var type = (config.baserow.fieldTypes || {}).tags || "text";
    if (type === "multiple_select") {
      return tags;
    }
    return tags.join(", ");
  }

  function numberToBaserow(value) {
    var number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function booleanFromBaserow(value) {
    return value !== false && value !== 0 && value !== "false";
  }

  function setPayloadValue(payload, config, key, value) {
    payload[payloadFieldName(config, key)] = value;
  }

  async function errorDetail(response) {
    try {
      return JSON.stringify(await response.json());
    } catch (error) {
      return response.text();
    }
  }

  function writeToken(config) {
    return config.baserow.writeToken || config.baserow.readToken;
  }

  window.BaserowAdapter = {
    entryFromRow: function (row, config) {
      var rawDate = rowValue(row, "date", config);
      var normalizedDate = normalizeBaserowDateToInputValue(rawDate);
      console.debug("Baserow date read", {
        rowId: row.id,
        field: payloadFieldName(config, "date"),
        rawDate: rawDate,
        normalizedDate: normalizedDate
      });

      var entry = {
        id: String(row.id),
        title: rowValue(row, "title", config) || "",
        description: rowValue(row, "description", config) || "",
        section: normalizeSection(rowValue(row, "section", config)) || "want",
        date: normalizedDate,
        tags: tagsToArray(rowValue(row, "tags", config)),
        link: rowValue(row, "link", config) || "",
        sortOrder: Number(rowValue(row, "sortOrder", config) || 0),
        isPublished: booleanFromBaserow(rowValue(row, "isPublished", config))
      };
      console.debug("Frontend entry date", {
        rowId: entry.id,
        date: entry.date
      });
      return entry;
    },

    entryToRow: function (entry, config) {
      var payload = {};
      setPayloadValue(payload, config, "title", entry.title || "");
      setPayloadValue(payload, config, "description", entry.description || "");
      setPayloadValue(payload, config, "section", sectionToBaserow(entry.section));
      setPayloadValue(payload, config, "date", normalizeInputDateToBaserowValue(entry.date));
      setPayloadValue(payload, config, "tags", tagsToBaserow(entry, config));
      setPayloadValue(payload, config, "link", entry.link || "");
      setPayloadValue(payload, config, "sortOrder", numberToBaserow(entry.sortOrder || entry.sort_order));
      setPayloadValue(payload, config, "isPublished", entry.isPublished !== false);
      console.debug("Baserow date write", {
        rowId: entry.id,
        field: payloadFieldName(config, "date"),
        inputDate: entry.date,
        baserowDate: payload[payloadFieldName(config, "date")]
      });
      return payload;
    },

    normalizeBaserowDateToInputValue: normalizeBaserowDateToInputValue,
    normalizeInputDateToBaserowValue: normalizeInputDateToBaserowValue,

    entriesEndpoint: function (config) {
      return config.baserow.apiBaseUrl + "/database/rows/table/" + config.baserow.entriesTableId + "/";
    },

    fetchEntries: async function (config) {
      if (!config.baserow.entriesTableId || !config.baserow.readToken) {
        throw new Error("Missing Baserow entriesTableId or readToken.");
      }

      var response = await fetch(this.entriesEndpoint(config) + "?user_field_names=true", {
        headers: {
          Authorization: "Token " + config.baserow.readToken
        }
      });

      if (!response.ok) {
        throw new Error("Failed to read Baserow entries: " + response.status);
      }

      var payload = await response.json();
      return (payload.results || []).map(function (row) {
        return window.BaserowAdapter.entryFromRow(row, config);
      });
    },

    createEntry: async function (config, entry) {
      var token = writeToken(config);
      if (!config.baserow.entriesTableId || !token) {
        throw new Error("Missing Baserow entriesTableId or writeToken.");
      }
      var payload = this.entryToRow(entry, config);
      console.info("Creating Baserow entry", {
        tableId: config.baserow.entriesTableId,
        payload: payload
      });

      var response = await fetch(this.entriesEndpoint(config) + "?user_field_names=true", {
        method: "POST",
        headers: {
          Authorization: "Token " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        var detail = await errorDetail(response);
        throw new Error("Failed to create Baserow entry: " + response.status + " " + detail);
      }

      return this.entryFromRow(await response.json(), config);
    },

    updateEntry: async function (config, id, entry) {
      var token = writeToken(config);
      if (!config.baserow.entriesTableId || !id || !token) {
        throw new Error("Missing Baserow entriesTableId, row id, or writeToken.");
      }
      var payload = this.entryToRow(entry, config);
      console.info("Updating Baserow entry", {
        tableId: config.baserow.entriesTableId,
        rowId: id,
        payload: payload
      });

      var response = await fetch(this.entriesEndpoint(config) + encodeURIComponent(id) + "/?user_field_names=true", {
        method: "PATCH",
        headers: {
          Authorization: "Token " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        var detail = await errorDetail(response);
        throw new Error("Failed to update Baserow entry: " + response.status + " " + detail);
      }

      return this.entryFromRow(await response.json(), config);
    },

    deleteEntry: async function (config, id) {
      var token = writeToken(config);
      if (!config.baserow.entriesTableId || !id || !token) {
        throw new Error("Missing Baserow entriesTableId, row id, or writeToken.");
      }
      console.info("Deleting Baserow entry", {
        tableId: config.baserow.entriesTableId,
        rowId: id
      });

      var response = await fetch(this.entriesEndpoint(config) + encodeURIComponent(id) + "/", {
        method: "DELETE",
        headers: {
          Authorization: "Token " + token
        }
      });

      if (!response.ok) {
        var detail = await errorDetail(response);
        throw new Error("Failed to delete Baserow entry: " + response.status + " " + detail);
      }

      return { ok: true };
    }
  };
})();
